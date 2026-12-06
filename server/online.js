'use strict';
// 4단계: 온라인 대전 (기획서 '게임 모드 구조', '퀵 매치 시간 규칙', '룸 생성 흐름', '대국 중 공통 기능', '레이팅 시스템')
//   퀵 매치 대기열: 같은 시간 설정끼리, 대기 0~5초 ±100 · 5~15초 ±200 · 15초 이후 ±300
//                  (사람이 없을 때 AI로 채우는 것은 5단계)
//   룸: 방 이름·시간·자기 색·반영/친선·비밀번호(선택), 방 찾기 목록, 입장 후 3초 카운트다운, 재대국은 색을 바꿔서
//   서버 기준 시계: 양쪽 첫 수 뒤부터 흐름, 수가 도착하기까지의 통신 지연을 한 수당 최대 0.5초 빼 줌
//   첫 수 30초 안에 안 두면 대국 취소, 접속이 끊기면 60초 재접속 유예 후 패배
//   레이팅: Elo, 같은 상대와의 '반영' 방 대국은 하루 3판까지만 반영
const crypto = require('crypto');
const { Server } = require('socket.io');
const { Chess } = require('chess.js');
const { findByDeviceKey, publicProfile, PROVISIONAL_GAMES, HISTORY_MAX } = require('./accounts');
const { elo } = require('./rating');

const TIMES = {
  '1+0': [1, 0, 'bullet'], '1+1': [1, 1, 'bullet'], '2+1': [2, 1, 'bullet'],
  '3+0': [3, 0, 'blitz'], '3+2': [3, 2, 'blitz'], '5+0': [5, 0, 'blitz'],
  '10+0': [10, 0, 'rapid'], '10+5': [10, 5, 'rapid'], '15+10': [15, 10, 'rapid'],
};
const env = (k, d) => (process.env[k] ? Number(process.env[k]) : d);
const FIRST_MOVE_MS = env('CJ_FIRST_MOVE_MS', 30000);
const RECONNECT_MS = env('CJ_RECONNECT_MS', 60000);
const COUNTDOWN_MS = env('CJ_COUNTDOWN_MS', 3000);
const LEAVE_GRACE_MS = env('CJ_LEAVE_GRACE_MS', 15000);   // 새로고침 동안 방을 지켜 주는 시간
const TEST_BASE_MS = env('CJ_TEST_BASE_MS', 0);             // 자동 시험(시간패)용: 기본 시간을 짧게
const MAX_LAG_COMP = 500;
const ROOM_DAILY_RATED = 3;
const other = (c) => (c === 'w' ? 'b' : 'w');
const newId = () => crypto.randomBytes(8).toString('hex');
const sha = (s) => crypto.createHash('sha256').update(String(s)).digest('hex');
const kstDay = (t = Date.now()) => new Date(t + 9 * 3600e3).toISOString().slice(0, 10);
const range = (waitMs) => (waitMs < 5000 ? 100 : waitMs < 15000 ? 200 : 300);

const REASONS = {
  checkmate: '체크메이트', stalemate: '스테일메이트', insufficient: '기물 부족', threefold: '같은 국면 3회 반복', fifty: '50수 규칙',
  resign: '기권', agreement: '무승부 합의', timeout: '시간 초과', timeout_draw: '시간 초과 · 상대가 메이트할 기물 없음',
  abandon: '접속 끊김 (60초 안에 돌아오지 않음)', abort_first: '첫 수를 30초 안에 두지 않아 대국이 취소되었습니다',
  abort_left: '첫 수 전에 나가 대국이 취소되었습니다', abort_disc: '첫 수 전에 접속이 끊겨 대국이 취소되었습니다',
};

function attachOnline(httpServer, store) {
  const io = new Server(httpServer, { cors: { origin: false }, pingInterval: 10000, pingTimeout: 8000, maxHttpBufferSize: 16e3 });
  const users = new Map();   // uid → { uid, nick, sockets:Set, game, room, leaveTimer, lag }
  const queue = new Map();   // uid → { uid, nick, tc, mode, rating, provisional, games, since }
  const rooms = new Map();   // id → room
  const games = new Map();   // id → game
  const toU = (uid, ev, data) => io.to('u:' + uid).emit(ev, data);
  const userOf = (uid) => users.get(uid);

  // ---------- 접속 확인: 브라우저에 저장된 기기 키 ----------
  io.use(async (socket, next) => {
    try {
      const a = await findByDeviceKey(store, socket.handshake.auth && socket.handshake.auth.key);
      if (!a) return next(new Error('no_account'));
      socket.data.uid = a.uid; socket.data.nick = a.user.nickname; socket.data.rtt = 100;
      next();
    } catch (e) { next(new Error('storage')); }
  });

  async function loadPlayer(uid, mode) {
    const u = await store.get(`users/${uid}`);
    if (!u) throw new Error('no user');
    const r = u.ratings[mode];
    return { uid, nick: u.nickname, rating: r.rating, games: r.games, provisional: r.games < PROVISIONAL_GAMES };
  }
  const pub = (p) => ({ nick: p.nick, rating: p.rating, provisional: p.provisional });
  const busy = (u) => {
    if (u.game) { const g = games.get(u.game); if (g && !g.over) return '진행 중인 대국이 있어요'; }
    if (queue.has(u.uid)) return '이미 상대를 찾는 중이에요';
    if (u.room && rooms.has(u.room)) return '이미 방에 들어가 있어요';
    return null;
  };

  // ---------- 대국 ----------
  const colorOf = (g, uid) => (g.p.w.uid === uid ? 'w' : g.p.b.uid === uid ? 'b' : null);
  const remaining = (g, c) => (g.running === c ? Math.max(0, g.ms[c] - (Date.now() - g.stamp)) : g.ms[c]);
  const lagOf = (uid) => { const u = userOf(uid); return Math.min(MAX_LAG_COMP, u ? u.lag / 2 : 0); };
  function clockState(g) {
    const now = Date.now();
    return {
      w: Math.round(remaining(g, 'w')), b: Math.round(remaining(g, 'b')), running: g.running,
      first: { w: g.first.w ? Math.max(0, g.first.w - now) : null, b: g.first.b ? Math.max(0, g.first.b - now) : null },
    };
  }
  function snapshot(g, uid) {
    const now = Date.now();
    const my = colorOf(g, uid);
    return {
      id: g.id, kind: g.kind, tc: g.tc, mode: g.mode, base: g.base, inc: g.inc, rated: g.rated, roomId: g.roomId || null,
      white: pub(g.p.w), black: pub(g.p.b), my, moves: g.uci.slice(), clock: clockState(g), draw: g.draw,
      over: g.over, rematch: [...g.rematch], left: [...g.left],
      oppDisc: my && g.disc[other(my)] ? Math.max(0, g.disc[other(my)] - now) : null,
    };
  }
  const toGame = (g, ev, data) => { for (const c of ['w', 'b']) if (!g.left.has(c)) toU(g.p[c].uid, ev, { id: g.id, ...data }); };

  function startGame({ kind, tc, rated, white, black, roomId = null }) {
    const [baseMin, inc, mode] = TIMES[tc];
    const base = TEST_BASE_MS || baseMin * 60000;
    const now = Date.now();
    const g = {
      id: newId(), kind, tc, mode, base, inc: inc * 1000, rated, roomId,
      p: { w: white, b: black }, chess: new Chess(), uci: [],
      ms: { w: base, b: base }, running: null, stamp: now,
      first: { w: now + FIRST_MOVE_MS, b: null }, draw: null, over: null,
      disc: { w: null, b: null }, timer: null, rematch: new Set(), left: new Set(), startedAt: now,
    };
    games.set(g.id, g);
    for (const c of ['w', 'b']) {
      const u = userOf(g.p[c].uid);
      if (u) { u.game = g.id; if (u.sockets.size === 0) g.disc[c] = now + RECONNECT_MS; }
      toU(g.p[c].uid, 'game:start', snapshot(g, g.p[c].uid));
    }
    schedule(g);
    return g;
  }

  // 다음에 일어날 일(시간패·첫 수 마감·재접속 마감)에 맞춰 타이머 하나
  function schedule(g) {
    clearTimeout(g.timer);
    if (g.over) return;
    let at = Infinity;
    const t = g.chess.turn();
    if (g.first[t]) at = g.first[t];
    if (g.running) at = Math.min(at, g.stamp + g.ms[g.running] + lagOf(g.p[g.running].uid));
    for (const c of ['w', 'b']) if (g.disc[c]) at = Math.min(at, g.disc[c]);
    if (at < Infinity) g.timer = setTimeout(() => tick(g), Math.max(0, at - Date.now()) + 5);
  }
  function tick(g) {
    if (g.over) return;
    const now = Date.now();
    for (const c of ['w', 'b']) {
      if (g.disc[c] && now >= g.disc[c]) {
        const firstsDone = g.uci.length >= 2;
        return firstsDone ? finish(g, other(c), 'abandon', c) : finish(g, null, 'abort_disc', c);
      }
    }
    // 시간패: 흐른 시간이 남은 시간 + 통신 지연 보정(최대 0.5초)을 넘었을 때 (0에서 자르지 않은 값으로 비교)
    if (g.running && g.ms[g.running] - (now - g.stamp) + lagOf(g.p[g.running].uid) <= 0) return flag(g, g.running);
    const t = g.chess.turn();
    if (g.first[t] && now >= g.first[t]) return finish(g, null, 'abort_first', t);
    schedule(g);
  }
  function canMate(g, color) {
    const pcs = [];
    for (const row of g.chess.board()) for (const s of row) if (s && s.color === color && s.type !== 'k') pcs.push(s.type);
    return !(pcs.length === 0 || (pcs.length === 1 && (pcs[0] === 'n' || pcs[0] === 'b')));
  }
  function flag(g, c) {
    g.ms[c] = 0; g.running = null;
    return canMate(g, other(c)) ? finish(g, other(c), 'timeout', c) : finish(g, null, 'timeout_draw', c);
  }

  function finish(g, winner, code, by = null) {
    if (g.over) return;
    clearTimeout(g.timer);
    if (g.running) { g.ms[g.running] = Math.max(0, g.ms[g.running] - (Date.now() - g.stamp)); g.running = null; }
    const aborted = code.startsWith('abort');
    const result = aborted ? '*' : winner === 'w' ? '1-0' : winner === 'b' ? '0-1' : '1/2-1/2';
    g.over = { winner, code, by, reason: REASONS[code] || code, result, aborted, rated: g.rated && !aborted, ratings: null, note: null, at: Date.now() };
    g.draw = null;
    toGame(g, 'game:end', { over: g.over, clock: clockState(g) });
    if (g.roomId) { const r = rooms.get(g.roomId); if (r) { r.state = 'over'; sendRoom(r); } }
    if (!aborted) record(g).catch((e) => console.error('[대국 기록 실패]', g.id, e.message));
  }

  // 대국 기록 저장 + 레이팅 반영 (한 트랜잭션)
  async function record(g) {
    const score = g.over.winner === 'w' ? 1 : g.over.winner === 'b' ? 0 : 0.5;
    const pgn = (() => {
      const c = new Chess();
      const d = new Date(g.startedAt + 9 * 3600e3);
      const hdr = { Event: `체크메이트 저니 온라인 (${g.kind === 'quick' ? '퀵 매치' : '룸'}${g.rated ? '' : ', 친선'})`, Site: 'checkmate-journey',
        Date: d.toISOString().slice(0, 10).replace(/-/g, '.'), White: g.p.w.nick, Black: g.p.b.nick,
        WhiteElo: String(g.p.w.rating), BlackElo: String(g.p.b.rating), TimeControl: `${g.base / 1000}+${g.inc / 1000}`, Result: g.over.result, Termination: g.over.reason };
      for (const [k, v] of Object.entries(hdr)) c.setHeader(k, v);
      for (const m of g.uci) c.move({ from: m.slice(0, 2), to: m.slice(2, 4), promotion: m[4] });
      return c.pgn();
    })();
    const now = Date.now();
    const out = await store.tx(async (t) => {
      const uw = await t.get(`users/${g.p.w.uid}`), ub = await t.get(`users/${g.p.b.uid}`);
      let rated = g.over.rated, note = null, pairPath = null, pair = null;
      if (rated && g.kind === 'room') {
        const [a, b] = [g.p.w.uid, g.p.b.uid].sort();
        pairPath = `pairs/${kstDay(now)}_${a}_${b}`;
        pair = await t.get(pairPath);
        if (pair && pair.n >= ROOM_DAILY_RATED) { rated = false; note = `오늘 같은 상대와 ${ROOM_DAILY_RATED}판을 넘어 레이팅에 반영되지 않았습니다`; }
      }
      const ratings = {};
      if (rated && uw && ub) {
        const rw = uw.ratings[g.mode], rb = ub.ratings[g.mode];
        const n = elo({ rating: rw.rating, games: rw.games }, { rating: rb.rating, games: rb.games }, score);
        const upd = (u, r, after, s, uid, color) => {
          const hist = ((u.history && u.history[g.mode]) || []).concat([{ t: now, r: after }]).slice(-HISTORY_MAX);
          const nr = { rating: after, games: r.games + 1, best: Math.max(r.best, after), w: r.w + (s === 1 ? 1 : 0), d: r.d + (s === 0.5 ? 1 : 0), l: r.l + (s === 0 ? 1 : 0) };
          t.update(`users/${uid}`, { ratings: { [g.mode]: nr }, history: { [g.mode]: hist } });
          ratings[color] = { before: r.rating, after, delta: after - r.rating, provisional: nr.games < PROVISIONAL_GAMES };
          return { ...u, ratings: { ...u.ratings, [g.mode]: nr }, history: { ...(u.history || {}), [g.mode]: hist } };
        };
        const nw = upd(uw, rw, n.a, score, g.p.w.uid, 'w');
        const nb = upd(ub, rb, n.b, 1 - score, g.p.b.uid, 'b');
        ratings.profiles = { w: publicProfile(nw, now), b: publicProfile(nb, now) };
        if (pairPath) t.set(pairPath, { n: (pair ? pair.n : 0) + 1, day: kstDay(now) });
      }
      t.set(`games/${g.id}`, {
        white: { uid: g.p.w.uid, nick: g.p.w.nick, rating: g.p.w.rating }, black: { uid: g.p.b.uid, nick: g.p.b.nick, rating: g.p.b.rating },
        kind: g.kind, mode: g.mode, tc: g.tc, rated: g.rated, ratedApplied: rated, result: g.over.result, reason: g.over.reason,
        pgn, moves: g.uci.length, ratingChange: rated ? { w: ratings.w.delta, b: ratings.b.delta } : null, startedAt: g.startedAt, endedAt: g.over.at,
      });
      return { ratings, note, rated };
    });
    g.over.note = out.note;
    if (out.rated) {
      const { profiles, ...rs } = out.ratings;
      g.over.ratings = rs;
      toGame(g, 'game:ratings', { ratings: rs });
      for (const c of ['w', 'b']) toU(g.p[c].uid, 'profile', { profile: profiles[c] });
    } else if (g.over.rated) {
      g.over.rated = false;
      toGame(g, 'game:ratings', { ratings: null, note: out.note });
    }
  }

  async function rematch(g) {
    const [w, b] = await Promise.all([loadPlayer(g.p.b.uid, g.mode), loadPlayer(g.p.w.uid, g.mode)]); // 색을 바꿔서
    games.delete(g.id);
    const ng = startGame({ kind: g.kind, tc: g.tc, rated: g.rated, white: w, black: b, roomId: g.roomId });
    if (g.roomId) { const r = rooms.get(g.roomId); if (r) { r.state = 'playing'; r.gameId = ng.id; sendRoom(r); } }
  }

  // 대국에서 나감 (끝난 뒤 '새 상대'·'방 나가기', 또는 진행 중이면 기권 처리)
  function leaveGame(uid) {
    const u = userOf(uid);
    if (!u || !u.game) return;
    const g = games.get(u.game);
    u.game = null;
    if (!g) return;
    const c = colorOf(g, uid);
    if (!g.over) finish(g, g.uci.length >= 2 ? other(c) : null, g.uci.length >= 2 ? 'resign' : 'abort_left', c);
    g.left.add(c);
    g.rematch.clear();
    if (!g.left.has(other(c))) toU(g.p[other(c)].uid, 'game:opp:left', { id: g.id });
    if (g.left.size === 2) games.delete(g.id);
  }

  // ---------- 퀵 매치 ----------
  function matchTick() {
    if (queue.size < 2) return;
    const now = Date.now();
    const q = [...queue.values()].sort((a, b) => a.since - b.since);
    const used = new Set();
    for (const a of q) {
      if (used.has(a.uid)) continue;
      let best = null;
      for (const b of q) {
        if (b === a || used.has(b.uid) || b.tc !== a.tc) continue;   // 같은 시간 설정끼리만
        const d = Math.abs(a.rating - b.rating);
        if (d <= Math.min(range(now - a.since), range(now - b.since)) && (!best || d < best.d)) best = { b, d };
      }
      if (!best) continue;
      used.add(a.uid); used.add(best.b.uid);
      queue.delete(a.uid); queue.delete(best.b.uid);
      const [white, black] = Math.random() < 0.5 ? [a, best.b] : [best.b, a];
      startGame({ kind: 'quick', tc: a.tc, rated: true, white, black });
    }
  }
  const matchTimer = setInterval(matchTick, 400);

  // ---------- 룸 ----------
  function roomInfo(r, uid = null) {
    return {
      id: r.id, name: r.name, tc: r.tc, mode: r.mode, rated: r.rated, color: r.color, locked: !!r.pw, state: r.state,
      host: { nick: r.host.nick, rating: r.host.rating, provisional: r.host.provisional },
      guest: r.guest ? { nick: r.guest.nick, rating: r.guest.rating, provisional: r.guest.provisional } : null,
      startsIn: r.startsAt ? Math.max(0, r.startsAt - Date.now()) : null,
      youAreHost: uid ? r.host.uid === uid : undefined, gameId: r.gameId || null,
    };
  }
  let lobbyTimer = null;
  function lobbyChanged() {
    if (lobbyTimer) return;
    lobbyTimer = setTimeout(() => { lobbyTimer = null; io.to('lobby').emit('rooms:list', listRooms()); }, 150);
  }
  const listRooms = () => [...rooms.values()].filter((r) => r.state === 'waiting').sort((a, b) => b.createdAt - a.createdAt).slice(0, 100).map((r) => roomInfo(r));
  function sendRoom(r) {
    toU(r.host.uid, 'room:state', roomInfo(r, r.host.uid));
    if (r.guest) toU(r.guest.uid, 'room:state', roomInfo(r, r.guest.uid));
    lobbyChanged();
  }
  function closeRoom(r, why) {
    clearTimeout(r.countdown);
    rooms.delete(r.id);
    for (const p of [r.host, r.guest]) if (p) { const u = userOf(p.uid); if (u && u.room === r.id) u.room = null; toU(p.uid, 'room:closed', { id: r.id, why }); }
    lobbyChanged();
  }
  async function startRoomGame(r) {
    r.countdown = null; r.startsAt = null;
    if (!rooms.has(r.id) || !r.guest) return;
    try {
      const [h, gst] = await Promise.all([loadPlayer(r.host.uid, r.mode), loadPlayer(r.guest.uid, r.mode)]);
      if (!rooms.has(r.id) || !r.guest) return;
      const hostWhite = r.color === 'w' ? true : r.color === 'b' ? false : Math.random() < 0.5;
      r.state = 'playing';
      const g = startGame({ kind: 'room', tc: r.tc, rated: r.rated, white: hostWhite ? h : gst, black: hostWhite ? gst : h, roomId: r.id });
      r.gameId = g.id;
      sendRoom(r);
    } catch (e) { console.error('[룸 대국 시작 실패]', e.message); r.state = 'waiting'; r.guest = null; sendRoom(r); }
  }
  function leaveRoom(uid) {
    const u = userOf(uid);
    if (!u || !u.room) return;
    const r = rooms.get(u.room);
    u.room = null;
    if (!r) return;
    if (u.game && r.gameId === u.game) leaveGame(uid);
    if (r.host.uid === uid) return closeRoom(r, '호스트가 방을 나갔습니다');
    if (r.guest && r.guest.uid === uid) {
      clearTimeout(r.countdown); r.countdown = null; r.startsAt = null;
      r.guest = null; r.state = 'waiting'; r.gameId = null;   // 호스트만 남은 대기 상태로
      const hu = userOf(r.host.uid);
      if (hu && hu.game) { const g = games.get(hu.game); if (g && g.over) { hu.game = null; g.left.add(colorOf(g, r.host.uid)); if (g.left.size === 2) games.delete(g.id); } }
      sendRoom(r);
    }
  }

  // ---------- 소켓 ----------
  io.on('connection', (socket) => {
    const uid = socket.data.uid;
    let u = users.get(uid);
    if (!u) { u = { uid, nick: socket.data.nick, sockets: new Set(), game: null, room: null, leaveTimer: null, lag: 100 }; users.set(uid, u); }
    u.sockets.add(socket.id);
    clearTimeout(u.leaveTimer); u.leaveTimer = null;
    socket.join('u:' + uid);
    // 재접속: 대국 중이었으면 유예 타이머를 풀고 상대에게 알림
    if (u.game) {
      const g = games.get(u.game);
      const c = g && colorOf(g, uid);
      if (g && !g.over && g.disc[c]) { g.disc[c] = null; toU(g.p[other(c)].uid, 'game:opp:back', { id: g.id }); schedule(g); }
    }
    // 통신 지연 재기 (수의 시간 보정용)
    const pingTimer = setInterval(() => {
      const t0 = Date.now();
      socket.timeout(4000).emit('p', t0, (err) => { if (!err) { const rtt = Date.now() - t0; u.lag = u.lag * 0.6 + rtt * 0.4; } });
    }, 3000);

    const ack = (cb, v) => { if (typeof cb === 'function') cb(v); };
    const on = (ev, fn) => socket.on(ev, (data, cb) => {
      if (typeof data === 'function') { cb = data; data = {}; }
      Promise.resolve().then(() => fn(data || {}, cb)).catch((e) => { console.error('[온라인]', ev, e.message); ack(cb, { error: 'server', message: '서버 오류가 났어요. 잠시 뒤에 다시 시도해 주세요' }); });
    });

    on('hello', (d, cb) => {
      const g = u.game && games.get(u.game);
      const r = u.room && rooms.get(u.room);
      const q = queue.get(uid);
      ack(cb, { game: g ? snapshot(g, uid) : null, room: r ? roomInfo(r, uid) : null, queue: q ? { tc: q.tc, waited: Date.now() - q.since } : null });
    });

    // 퀵 매치
    on('queue:join', async ({ tc }, cb) => {
      if (!TIMES[tc]) return ack(cb, { error: 'bad_tc', message: '시간 설정을 골라 주세요' });
      if (u.game) { const g = games.get(u.game); if (g && g.over) leaveGame(uid); }
      const b = busy(u);
      if (b) return ack(cb, { error: 'busy', message: b });
      const p = await loadPlayer(uid, TIMES[tc][2]);
      if (busy(u)) return ack(cb, { error: 'busy', message: busy(u) });
      queue.set(uid, { ...p, tc, mode: TIMES[tc][2], since: Date.now() });
      socket.leave('lobby');
      ack(cb, { ok: true, tc });
      matchTick();
    });
    on('queue:leave', (d, cb) => { queue.delete(uid); ack(cb, { ok: true }); });

    // 룸
    on('rooms:watch', (d, cb) => { socket.join('lobby'); ack(cb, { rooms: listRooms() }); });
    on('rooms:unwatch', (d, cb) => { socket.leave('lobby'); ack(cb, { ok: true }); });
    on('room:create', async (d, cb) => {
      const tc = String(d.tc || '');
      if (!TIMES[tc]) return ack(cb, { error: 'bad_tc', message: '시간 설정을 골라 주세요' });
      const color = ['w', 'b', 'r'].includes(d.color) ? d.color : 'r';
      const name = String(d.name || '').normalize('NFC').trim().slice(0, 20) || `${u.nick}의 방`;
      const pw = String(d.password || '').slice(0, 20);
      if (u.game) { const g = games.get(u.game); if (g && g.over) leaveGame(uid); }
      const b = busy(u);
      if (b) return ack(cb, { error: 'busy', message: b });
      const host = await loadPlayer(uid, TIMES[tc][2]);
      if (busy(u)) return ack(cb, { error: 'busy', message: busy(u) });
      const r = { id: newId().slice(0, 10), name, tc, mode: TIMES[tc][2], rated: d.rated !== false, color, pw: pw ? sha(pw) : null, host, guest: null, state: 'waiting', gameId: null, createdAt: Date.now(), countdown: null, startsAt: null };
      rooms.set(r.id, r);
      u.room = r.id;
      ack(cb, { room: roomInfo(r, uid) });
      lobbyChanged();
    });
    on('room:join', async ({ id, password }, cb) => {
      const r = rooms.get(String(id || ''));
      if (!r || r.state !== 'waiting' || r.guest) return ack(cb, { error: 'gone', message: '이미 시작했거나 없어진 방이에요' });
      if (r.host.uid === uid) return ack(cb, { error: 'own', message: '내가 만든 방이에요' });
      if (r.pw && sha(password || '') !== r.pw) return ack(cb, { error: 'password', message: '비밀번호가 맞지 않아요' });
      if (u.game) { const g = games.get(u.game); if (g && g.over) leaveGame(uid); }
      const b = busy(u);
      if (b) return ack(cb, { error: 'busy', message: b });
      const p = await loadPlayer(uid, r.mode);
      if (!rooms.has(r.id) || r.state !== 'waiting' || r.guest) return ack(cb, { error: 'gone', message: '이미 시작했거나 없어진 방이에요' });
      if (busy(u)) return ack(cb, { error: 'busy', message: busy(u) });
      r.guest = p; r.state = 'countdown'; r.startsAt = Date.now() + COUNTDOWN_MS;
      u.room = r.id;
      r.countdown = setTimeout(() => startRoomGame(r), COUNTDOWN_MS);
      socket.leave('lobby');
      ack(cb, { room: roomInfo(r, uid) });
      sendRoom(r);
    });
    on('room:leave', (d, cb) => { leaveRoom(uid); ack(cb, { ok: true }); });

    // 대국
    const myGame = (id) => { const g = games.get(String(id || '')); const c = g && colorOf(g, uid); return g && c && u.game === g.id ? { g, c } : null; };
    on('game:move', ({ id, uci, ply }, cb) => {
      const x = myGame(id);
      if (!x) return ack(cb, { error: 'no_game' });
      const { g, c } = x;
      if (g.over) return ack(cb, { error: 'over', state: snapshot(g, uid) });
      if (g.chess.turn() !== c || ply !== g.uci.length) return ack(cb, { error: 'turn', state: snapshot(g, uid) });
      uci = String(uci || '');
      const now = Date.now();
      let elapsed = 0;
      if (g.running === c) {
        elapsed = Math.max(0, now - g.stamp - lagOf(uid));   // 통신 지연은 최대 0.5초까지 빼 줌
        if (g.ms[c] - elapsed <= 0) { flag(g, c); return ack(cb, { error: 'flag' }); }
      }
      let mv;
      try { mv = g.chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] || undefined }); }
      catch { return ack(cb, { error: 'illegal', state: snapshot(g, uid) }); }
      if (g.running === c) g.ms[c] -= elapsed;
      g.uci.push(mv.lan);
      const n = g.uci.length;
      g.first[c] = null;
      if (n === 1) g.first.b = now + FIRST_MOVE_MS;
      if (n === 2) { g.running = 'w'; g.stamp = now; }                    // 흑의 첫 수 뒤 백 시계부터
      else if (n > 2) { g.ms[c] += g.inc; g.running = other(c); g.stamp = now; }
      if (g.draw === other(c)) g.draw = null;                              // 수를 두면 상대의 무승부 제안은 거절
      toGame(g, 'game:move', { uci: mv.lan, san: mv.san, ply: n, clock: clockState(g), draw: g.draw });
      ack(cb, { ok: true });
      const ch = g.chess;
      if (ch.isCheckmate()) return finish(g, c, 'checkmate');
      if (ch.isStalemate()) return finish(g, null, 'stalemate');
      if (ch.isInsufficientMaterial()) return finish(g, null, 'insufficient');
      if (ch.isThreefoldRepetition()) return finish(g, null, 'threefold');
      if (ch.isDrawByFiftyMoves()) return finish(g, null, 'fifty');
      schedule(g);
    });
    on('game:resign', ({ id }, cb) => {
      const x = myGame(id);
      if (!x || x.g.over) return ack(cb, { error: 'no_game' });
      if (x.g.uci.length < 2) finish(x.g, null, 'abort_left', x.c); else finish(x.g, other(x.c), 'resign', x.c);
      ack(cb, { ok: true });
    });
    on('game:draw', ({ id }, cb) => {
      const x = myGame(id);
      if (!x || x.g.over) return ack(cb, { error: 'no_game' });
      const { g, c } = x;
      if (g.uci.length < 2) return ack(cb, { error: 'early', message: '양쪽이 첫 수를 둔 뒤에 제안할 수 있어요' });
      if (g.draw === other(c)) { finish(g, null, 'agreement'); return ack(cb, { ok: true, accepted: true }); }
      if (g.draw === c) return ack(cb, { ok: true, pending: true });
      g.draw = c;
      toGame(g, 'game:draw', { by: c });
      ack(cb, { ok: true });
    });
    on('game:draw:decline', ({ id }, cb) => {
      const x = myGame(id);
      if (!x || x.g.over || x.g.draw !== other(x.c)) return ack(cb, { error: 'no_offer' });
      x.g.draw = null;
      toGame(x.g, 'game:draw:declined', { by: x.c });
      ack(cb, { ok: true });
    });
    on('game:rematch', async ({ id }, cb) => {
      const x = myGame(id);
      if (!x || !x.g.over) return ack(cb, { error: 'no_game' });
      const { g, c } = x;
      if (g.left.has(other(c))) return ack(cb, { error: 'left', message: '상대가 이미 나갔어요' });
      g.rematch.add(c);
      if (g.rematch.size < 2) { toGame(g, 'game:rematch', { by: c }); return ack(cb, { ok: true, waiting: true }); }
      ack(cb, { ok: true });
      await rematch(g);
    });
    on('game:rematch:cancel', ({ id }, cb) => {
      const x = myGame(id);
      if (!x || !x.g.over) return ack(cb, { error: 'no_game' });
      x.g.rematch.delete(x.c);
      toGame(x.g, 'game:rematch:cancel', { by: x.c });
      ack(cb, { ok: true });
    });
    on('game:leave', ({ id }, cb) => {
      const x = myGame(id);
      if (x) {
        // 방 대국: 손님이 나가면 방은 호스트만 남은 대기 상태, 호스트가 나가면 방이 닫힘
        if (x.g.roomId && rooms.has(x.g.roomId) && u.room === x.g.roomId) leaveRoom(uid);
        else leaveGame(uid);
      }
      ack(cb, { ok: true });
    });

    socket.on('disconnect', () => {
      clearInterval(pingTimer);
      u.sockets.delete(socket.id);
      if (u.sockets.size) return;
      queue.delete(uid);
      if (u.game) {
        const g = games.get(u.game);
        const c = g && colorOf(g, uid);
        if (g && !g.over) { g.disc[c] = Date.now() + RECONNECT_MS; toU(g.p[other(c)].uid, 'game:opp:disc', { id: g.id, left: RECONNECT_MS }); schedule(g); }
      }
      u.leaveTimer = setTimeout(() => {
        if (u.sockets.size) return;
        const g = u.game && games.get(u.game);
        if (g && !g.over) return;                      // 대국 중이면 재접속 유예 타이머가 처리
        if (u.room) { const r = rooms.get(u.room); if (r && r.state !== 'playing') leaveRoom(uid); }
        if (g && g.over) leaveGame(uid);
        if (!u.game && !u.room) users.delete(uid);
      }, LEAVE_GRACE_MS);
    });
  });

  // 끝나고 오래된 대국 정리
  const sweep = setInterval(() => {
    const now = Date.now();
    for (const g of games.values()) if (g.over && now - g.over.at > 30 * 60e3) {
      games.delete(g.id);
      for (const c of ['w', 'b']) { const u = userOf(g.p[c].uid); if (u && u.game === g.id) u.game = null; }
    }
  }, 60e3);

  return {
    io,
    stats: () => ({ online: [...users.values()].filter((u) => u.sockets.size).length, queue: queue.size, rooms: rooms.size, games: [...games.values()].filter((g) => !g.over).length }),
    close() { clearInterval(matchTimer); clearInterval(sweep); io.close(); },
  };
}

module.exports = { attachOnline, TIMES };
