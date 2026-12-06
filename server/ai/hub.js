'use strict';
// AI 300명 관리: 불러오기·처음 만들기, 접속 시간대, 매칭 후보, 실력 값, 가상 대국, 순위표용 값
// (기획서 'AI 플레이어 300명', 'AI 레이팅이 실시간으로 움직이는 방식')
const { generateAIs, MODES } = require('./generate');
const { elo, expected } = require('../rating');
const { checkName, publicProfile, PROVISIONAL_GAMES, HISTORY_MAX } = require('../accounts');

const env = (k, d) => (process.env[k] ? Number(process.env[k]) : d);
// 접속 시간대 (한국 시간, 시). 끝이 24를 넘으면 다음 날 새벽까지
const WINDOWS = { morning: [6, 12], day: [10, 18], evening: [18, 24], night: [21, 27], dawn: [0, 8], allday: [6, 27] };
// 성향 상성 (가상 대국 승률에 더하는 레이팅 점수, 행 기준)
const EDGE = {
  attack: { defense: -15, position: 20, trap: -10, balance: 0, attack: 0 },
  defense: { attack: 15, position: -10, trap: 20, balance: 0, defense: 0 },
  position: { attack: -20, defense: 10, trap: 15, balance: 0, position: 0 },
  trap: { attack: 10, defense: -20, position: -15, balance: 0, trap: 0 },
  balance: { attack: 0, defense: 0, position: 0, trap: 0, balance: 0 },
};
// 레이팅(실력)별 엔진 설정: 봇 11명 표를 이어 붙인 것 [레이팅, 깊이, 온도, 아무 수 확률, 그냥 내주기 확률, 후보 수]
const SKILL = [
  [200, 1, 260, 0.20, 0.20, 10], [500, 2, 170, 0.11, 0.06, 8], [800, 3, 115, 0.06, 0.03, 8], [1100, 4, 75, 0.03, 0.015, 6],
  [1400, 6, 48, 0.016, 0.006, 5], [1600, 7, 36, 0.011, 0.004, 5], [1800, 8, 26, 0.007, 0.002, 4], [2000, 10, 17, 0.004, 0.001, 4],
  [2200, 12, 12, 0.002, 0, 4], [2500, 14, 6, 0, 0, 3], [2800, 16, 2, 0, 0, 2],
];
const kstHour = (t) => new Date(t + 9 * 3600e3).getUTCHours();
const hash = (a, b) => { let h = (a ^ Math.imul(b, 2654435761)) >>> 0; h = Math.imul(h ^ (h >>> 16), 2246822507) >>> 0; h = Math.imul(h ^ (h >>> 13), 3266489909) >>> 0; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const rnd = (a, b) => a + Math.random() * (b - a);

class AiHub {
  constructor(store) {
    this.store = store;
    this.ais = new Map();
    this.busy = new Set();          // 실제 대국 중인 AI
    this.listeners = [];
    this.ready = this.init().catch((e) => { console.error('[AI] 불러오기 실패:', e.message); this.failed = e; });
  }

  async init() {
    const have = await this.store.list('ai');
    for (const { id, data } of have) this.ais.set(id, data);
    const all = generateAIs();
    const missing = all.filter((a) => !this.ais.has(a.id));
    if (missing.length) {
      // 처음 한 번: 300명을 만들고 닉네임을 미리 차지해 사람이 같은 이름을 못 쓰게
      for (let i = 0; i < missing.length; i += 20) {
        const chunk = missing.slice(i, i + 20);
        await this.store.tx(async (t) => {
          const taken = [];
          for (const a of chunk) taken.push(await t.get(`nicknames/n_${a.nameKey}`));
          chunk.forEach((a, k) => {
            if (taken[k] && taken[k].ai !== a.id) { // 이미 사람이 쓰는 이름이면 숫자 두 자리를 붙여 바꿈
              const n = a.nickname.slice(0, 10) + String(10 + (a.breakSeed % 90));
              if (checkName(n).ok) { a.nickname = n; a.nameKey = n.toLowerCase(); }
            }
            t.set(`nicknames/n_${a.nameKey}`, { ai: a.id, name: a.nickname, at: Date.now() });
            t.set(`ai/${a.id}`, a);
          });
        });
        for (const a of chunk) this.ais.set(a.id, a);
      }
      console.log(`[AI] ${missing.length}명 새로 만듦`);
    }
    console.log(`[AI] ${this.ais.size}명 준비`);
    const every = env('CJ_VIRTUAL_MS', 5 * 60e3);
    if (every > 0) this.vTimer = setInterval(() => this.virtualTick().catch((e) => console.error('[AI 가상 대국]', e.message)), every);
  }

  get(id) { return this.ais.get(id); }
  idOf(uid) { return uid.startsWith('ai:') ? uid.slice(3) : null; }

  isOnline(a, now = Date.now()) {
    if (this.busy.has(a.id)) return true;
    if (a.offlineUntil && a.offlineUntil > now) return false;
    const [s, e] = WINDOWS[a.activity] || WINDOWS.allday;
    const h = kstHour(now), hh = h < s ? h + 24 : h;
    if (!(hh >= s && hh < e)) return false;
    // 시간마다 가끔 쉬는 시간 (같은 AI·같은 시간에는 항상 같은 결과)
    return hash(a.breakSeed, Math.floor(now / 3600e3)) > 0.13;
  }
  onlineCount(now = Date.now()) { let n = 0; for (const a of this.ais.values()) if (this.isOnline(a, now)) n++; return n; }

  // 퀵 매치에 넣을 AI 고르기: 접속 중이고 대국 중이 아닌 AI 가운데 레이팅 범위 안
  pickForMatch(mode, rating, range, { maxBusy = env('CJ_AI_MAX_GAMES', 12) } = {}) {
    if (this.busy.size >= maxBusy) return null;
    const now = Date.now();
    const c = [];
    for (const a of this.ais.values()) {
      if (this.busy.has(a.id) || !this.isOnline(a, now)) continue;
      const d = Math.abs(a.ratings[mode].rating - rating);
      if (d <= range) c.push([a, d]);
    }
    if (!c.length) return null;
    c.sort((x, y) => x[1] - y[1]);
    const top = c.slice(0, Math.min(6, c.length));       // 가까운 몇 명 중 무작위
    return top[Math.floor(Math.random() * top.length)][0];
  }

  player(id, mode) {
    const a = this.ais.get(id), r = a.ratings[mode];
    return { uid: 'ai:' + id, nick: a.nickname, rating: r.rating, games: r.games, provisional: r.games < PROVISIONAL_GAMES, country: a.country, avatar: a.avatar || null, ai: true };
  }
  profile(id) { const a = this.ais.get(id); return a ? publicProfile(a) : null; }

  // 실제 대국에서 쓸 엔진 설정 (숨은 실력 기준 + 사람 상대 승률 보정)
  brainFor(a, mode) {
    const R = a.hidden[mode] + (a.form || 0);
    let i = 0; while (i < SKILL.length - 2 && SKILL[i + 1][0] <= R) i++;
    const [r0, d0, t0, x0, h0, m0] = SKILL[i], [r1, d1, t1, x1, h1, m1] = SKILL[i + 1];
    const k = Math.max(0, Math.min(1, (R - r0) / (r1 - r0)));
    const lerp = (p, q) => p + (q - p) * k;
    const cal = (a.calib && a.calib[mode]) || 1;   // 1보다 크면 약하게(실수↑), 작으면 강하게
    return {
      style: a.style, rating: Math.round(R), depth: Math.max(1, Math.round(lerp(d0, d1))), multipv: Math.round(lerp(m0, m1)),
      temp: lerp(t0, t1) * cal, randomRate: lerp(x0, x1) * cal, hangRate: lerp(h0, h1) * cal, endgameBoost: false,
    };
  }

  // 대국 결과 반영 (사람과 둔 실제 대국). 메모리 값을 바꾸고, 저장은 부른 쪽 트랜잭션에서 함
  applyGame(id, mode, after, score, { vsHuman = false, expectedScore = null, now = Date.now() } = {}) {
    const a = this.ais.get(id);
    const r = a.ratings[mode];
    a.ratings[mode] = { rating: after, games: r.games + 1, best: Math.max(r.best, after), w: r.w + (score === 1), d: r.d + (score === 0.5), l: r.l + (score === 0) };
    a.history[mode] = (a.history[mode] || []).concat([{ t: now, r: after }]).slice(-HISTORY_MAX);
    this.updateStreak(a, score, now);
    if (vsHuman && expectedScore != null) this.calibrate(a, mode, score, expectedScore);
    return a;
  }
  updateStreak(a, score, now) {
    if (score === 1) a.streak = Math.max(0, a.streak || 0) + 1;
    else if (score === 0) a.streak = Math.min(0, a.streak || 0) - 1;
    else a.streak = 0;
    // 기복: 컨디션 값이 천천히 오르내림 (연승·연패가 생김)
    a.form = Math.max(-45, Math.min(45, (a.form || 0) * 0.85 + rnd(-12, 12) + (score - 0.5) * 6));
    // 연패한 AI는 한동안 접속을 끊음
    if (a.streak <= -4 && Math.random() < 0.6) { a.offlineUntil = now + rnd(20, 90) * 60e3; a.streak = 0; }
  }
  // 사람과 둔 실제 승률이 예상과 맞는지: 50판 이상 쌓였을 때만, 10판마다 조금씩
  calibrate(a, mode, score, exp) {
    const s = (a.humanStats[mode] = a.humanStats[mode] || { n: 0, score: 0, exp: 0 });
    s.n++; s.score += score; s.exp += exp;
    if (s.n >= 50 && s.n % 10 === 0) {
      const diff = (s.score - s.exp) / s.n;
      const c = a.calib[mode] || 1;
      if (diff > 0.04) a.calib[mode] = Math.min(1.6, c * 1.05);       // 예상보다 많이 이김 → 조금 약하게
      else if (diff < -0.04) a.calib[mode] = Math.max(0.6, c * 0.95); // 예상보다 많이 짐 → 조금 강하게
    }
  }
  saveFields(a) { return { ratings: a.ratings, history: a.history, streak: a.streak, form: a.form, offlineUntil: a.offlineUntil || 0, calib: a.calib, humanStats: a.humanStats, hidden: a.hidden }; }

  // 5분마다: 접속 중이고 한가한 AI끼리 가상 대국 (수는 두지 않고 결과만 확률로)
  async virtualTick(now = Date.now()) {
    const idle = [...this.ais.values()].filter((a) => !this.busy.has(a.id) && this.isOnline(a, now));
    if (idle.length < 2) return 0;
    const pairs = Math.max(2, Math.min(10, Math.round(idle.length / 15)));
    const used = new Set(), changed = new Set();
    let played = 0;
    for (let i = 0; i < pairs * 3 && played < pairs; i++) {
      const a = idle[Math.floor(Math.random() * idle.length)];
      if (used.has(a.id)) continue;
      const mode = Math.random() < 0.6 ? a.main : MODES[Math.floor(Math.random() * 3)];
      const ra = a.ratings[mode].rating;
      const cands = idle.filter((b) => b !== a && !used.has(b.id) && Math.abs(b.ratings[mode].rating - ra) <= 250);
      if (!cands.length) continue;
      const b = cands[Math.floor(Math.random() * cands.length)];
      used.add(a.id); used.add(b.id);
      // 승률: 숨은 실력 + 컨디션 + 성향 상성
      const sa = a.hidden[mode] + (a.form || 0) + EDGE[a.style][b.style];
      const sb = b.hidden[mode] + (b.form || 0);
      const pa = expected(sa, sb);
      const pDraw = 0.05 + 0.1 * ((sa + sb) / 2 / 2800);
      const x = Math.random();
      const score = x < pDraw ? 0.5 : x < pDraw + (1 - pDraw) * pa ? 1 : 0;
      const n = elo({ rating: ra, games: a.ratings[mode].games }, { rating: b.ratings[mode].rating, games: b.ratings[mode].games }, score);
      this.applyGame(a.id, mode, n.a, score, { now });
      this.applyGame(b.id, mode, n.b, 1 - score, { now });
      // 숨은 실력도 아주 천천히 움직임
      a.hidden[mode] += Math.round(rnd(-2, 2)); b.hidden[mode] += Math.round(rnd(-2, 2));
      changed.add(a.id); changed.add(b.id);
      played++;
    }
    if (changed.size) {
      await this.store.tx(async (t) => { for (const id of changed) t.update(`ai/${id}`, this.saveFields(this.ais.get(id))); });
      for (const fn of this.listeners) fn('ratings');
    }
    return played;
  }

  // 순위표용
  entries(mode) {
    const now = Date.now();
    return [...this.ais.values()].map((a) => ({ nick: a.nickname, country: a.country, avatar: a.avatar || null, rating: a.ratings[mode].rating, games: a.ratings[mode].games, online: this.isOnline(a, now) }));
  }
  close() { clearInterval(this.vTimer); }
}

// 생각 시간 (기획서 'AI 플레이어 · 생각 시간'). 반환: 밀리초
function aiThinkTime({ kind, ply, myMs, baseMs, incMs, speed, reason, lines, lastSwing, recapture, openingPlies, rating }) {
  const remain = myMs;
  let t = (remain / 30 + incMs * 0.5) * speed;
  let tag = 'base';
  if (ply < openingPlies || reason === 'book') { t = kind === 'bullet' ? rnd(300, 1000) : kind === 'blitz' ? rnd(1000, 2000) : rnd(1000, 4000); tag = 'opening'; }
  else if (reason === 'only' || recapture) { t = rnd(500, 2000); tag = 'easy'; }
  else if (lines && lines.length > 2 && Math.abs(lines[0].score - lines[2].score) < 40) { t *= rnd(2, 4); tag = 'complex'; }
  else if (lastSwing) { t *= rnd(1.5, 3); tag = 'swing'; }
  // 시간 압박 (남은 시간 10% 미만). 낮은 레이팅 AI는 불렛에서 가끔 그대로 생각하다 시간패
  if (remain < baseMs * 0.1 && !(kind === 'bullet' && rating < 1000 && Math.random() < 0.3)) { t = kind === 'bullet' ? rnd(200, 600) : t * 0.3; tag = 'pressure'; }
  // 가끔 오는 장고: 래피드에서 5% 확률로 30~90초
  if (kind === 'rapid' && tag !== 'pressure' && tag !== 'opening' && Math.random() < 0.05) { t = rnd(30000, 90000); tag = 'long'; }
  // 불렛: 가끔 상대가 두자마자 바로 (프리무브처럼)
  if (kind === 'bullet' && (tag === 'opening' || tag === 'easy' || tag === 'pressure') && Math.random() < 0.15) { t = rnd(60, 160); tag = 'premove'; }
  t = Math.min(t, remain * (tag === 'long' ? 0.35 : 0.25));
  return { ms: Math.max(60, t), tag };
}

module.exports = { AiHub, aiThinkTime };
