// 체크메이트 저니 — 1단계: 체스 핵심 (규칙 판정, 2D 판, 체스 시계, 봇 11명)
import { Chess } from '/vendor/chess.js';
import { Engine } from './engine.js';
import { Board2D } from './board2d.js';
import { ChessClock, fmtClock } from './clock.js';
import { BOTS, STYLE_NAMES, chooseBotMove, thinkTime, botAcceptsDraw, isEndgame } from './bots.js';
import { sfx, unlockAudio, setSound, soundOn } from './sound.js';
import { initAccount, myName, me, modeOf, ratingText, userAvatar, renderSettingsAccount, openProfile, __account } from './account.js';

const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];
const store = {
  get(k, d) { try { const v = localStorage.getItem('cj.' + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem('cj.' + k, JSON.stringify(v)); } catch { /* 저장소 없음 */ } },
};

// 시간 설정: 제한 없음 + 퀵 매치와 같은 시간들 (분+초)
const TIMES = [
  { id: 'none', label: '제한 없음', base: 0, inc: 0 },
  { id: '1+0', base: 1, inc: 0 }, { id: '1+1', base: 1, inc: 1 }, { id: '2+1', base: 2, inc: 1 },
  { id: '3+0', base: 3, inc: 0 }, { id: '3+2', base: 3, inc: 2 }, { id: '5+0', base: 5, inc: 0 },
  { id: '10+0', base: 10, inc: 0 }, { id: '10+5', base: 10, inc: 5 }, { id: '15+10', base: 15, inc: 10 },
];
const COLORS = [{ id: 'w', label: '백' }, { id: 'b', label: '흑' }, { id: 'r', label: '무작위' }];
const THINKS = [{ id: 'fast', label: '빠르게' }, { id: 'human', label: '사람처럼' }];
const PIECE_KO = { p: '폰', n: '나이트', b: '비숍', r: '룩', q: '퀸', k: '킹' };
const VAL = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
const FIRST_MOVE_MS = 30000;

const engine = new Engine();
const touchSmall = matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 900;
const settings = {
  autoQueen: store.get('autoQueen', false),
  coords: store.get('coords', true),
  view3d: store.get('view3d', true),           // 3D가 기본, 2D는 보조 보기
  quality: store.get('quality', touchSmall ? 'mid' : 'high'),
};
const setup = {
  botId: store.get('botId', 'harrison'),
  time: store.get('time', 'none'),
  color: store.get('color', 'w'),
  think: store.get('think', 'human'),
};

// ---------------- 화면 전환 ----------------
function show(id) {
  $$('.screen').forEach((s) => s.classList.toggle('active', s.id === 'scr-' + id));
  if (id === 'game') layout();
}
$$('[data-go]').forEach((b) => b.addEventListener('click', () => show(b.dataset.go)));
$$('[data-close]').forEach((b) => b.addEventListener('click', () => { $('#' + b.dataset.close).hidden = true; }));

function avatarEl(bot, cls = '') {
  const d = document.createElement('div');
  d.className = 'avatar ' + cls;
  if (!bot) return userAvatar(myName(), cls);
  d.style.background = `linear-gradient(145deg, ${bot.color[0]}, ${bot.color[1]})`;
  d.textContent = bot.name[0];
  return d;
}

// ---------------- 봇 선택 화면 ----------------
function renderBotGrid() {
  const grid = $('#bot-grid');
  grid.innerHTML = '';
  for (const bot of BOTS) {
    const b = document.createElement('button');
    b.className = 'bot-card' + (bot.id === setup.botId ? ' sel' : '');
    b.dataset.bot = bot.id;
    b.appendChild(avatarEl(bot));
    const m = document.createElement('div');
    m.className = 'bot-meta';
    m.innerHTML = `<div class="bot-name"></div><div class="bot-style"></div><div class="bot-intro"></div>`;
    m.querySelector('.bot-name').innerHTML = `<span></span><span class="bot-rating">${bot.rating}</span>`;
    m.querySelector('.bot-name span').textContent = bot.name;
    m.querySelector('.bot-style').textContent = `${STYLE_NAMES[bot.style]} · ${bot.feature}`;
    m.querySelector('.bot-intro').textContent = bot.intro;
    b.appendChild(m);
    b.addEventListener('click', () => { setup.botId = bot.id; store.set('botId', bot.id); renderBotGrid(); renderSetup(); });
    grid.appendChild(b);
  }
}

function chipRow(el, items, key) {
  el.innerHTML = '';
  for (const it of items) {
    const c = document.createElement('button');
    c.className = 'chip' + (setup[key] === it.id ? ' sel' : '');
    c.textContent = it.label || it.id;
    c.dataset.id = it.id;
    c.addEventListener('click', () => { setup[key] = it.id; store.set(key, it.id); chipRow(el, items, key); });
    el.appendChild(c);
  }
}

function renderSetup() {
  const bot = BOTS.find((b) => b.id === setup.botId) || BOTS[0];
  const box = $('#setup-bot');
  box.innerHTML = '';
  box.appendChild(avatarEl(bot));
  const t = document.createElement('div');
  t.innerHTML = `<div class="bot-name"><span></span><span class="bot-rating">${bot.rating}</span></div><div class="feat"></div>`;
  t.querySelector('.bot-name span').textContent = bot.name;
  t.querySelector('.feat').textContent = `${STYLE_NAMES[bot.style]} · ${bot.feature}`;
  box.appendChild(t);
  chipRow($('#chips-time'), TIMES, 'time');
  chipRow($('#chips-color'), COLORS, 'color');
  chipRow($('#chips-think'), THINKS, 'think');
}

$('#btn-bots').addEventListener('click', () => {
  unlockAudio();
  renderBotGrid(); renderSetup(); show('bots');
  warmEngine();
});

function warmEngine() {
  const st = $('#engine-state');
  engine.start().then(() => { st.textContent = '엔진 준비 완료'; st.classList.add('ok'); })
    .catch(() => { st.textContent = '엔진을 불러오지 못했어요 (새로고침해 주세요)'; });
}

// ---------------- 대국 ----------------
const board = new Board2D($('#board'), {
  canSelect: (color) => G && !G.over && G.viewPly === null && color === G.my && G.game.turn() === G.my && !G.promoting,
  legalFrom: (sq) => (G ? G.game.moves({ square: sq, verbose: true }).map((m) => ({ to: m.to, ep: m.flags.includes('e') })) : []),
  onMove: (from, to, dropped) => humanMove(from, to, dropped),
  onIllegal: () => sfx.illegal(),
});

// ---------------- 3D 화면 ----------------
let v3 = null, v3Loading = null;
const use3d = () => settings.view3d && v3 && v3.ready && v3.active;
const V = {
  setPosition(b, o) { board.setPosition(b, o); if (v3) v3.setPosition(b, o); },
  select(sq) { board.select(sq); if (v3 && v3.ready) v3.select(sq); },
  setHint(a, b) { board.setHint(a, b); if (v3 && v3.ready) v3.setHint(a, b); },
  setOrientation(c) { board.setOrientation(c); if (v3) v3.setOrientation(c); },
  get orientation() { return board.orientation; },
  askPromotion(sq, c) { return use3d() ? v3.askPromotion(sq, c) : board.askPromotion(sq, c); },
};

function load3d() {
  if (v3Loading) return v3Loading;
  const ov = $('#loading3d'); ov.hidden = false;
  v3Loading = import('./view3d.js').then(async ({ View3D }) => {
    v3 = new View3D($('#view3d'), {
      canSelect: (color) => G && !G.over && G.viewPly === null && color === G.my && G.game.turn() === G.my && !G.promoting,
      legalFrom: (sq) => (G ? G.game.moves({ square: sq, verbose: true }).map((m) => ({ to: m.to, ep: m.flags.includes('e') })) : []),
      onMove: (from, to, dropped) => humanMove(from, to, dropped),
      onIllegal: () => sfx.illegal(),
      isThinking: () => !!(G && G.thinking && !G.over),
      clockInfo: () => {
        if (!G || !G.clock.timed) return null;
        const r = G.clock.running;
        return { near: fmtClock(G.clock.get(G.my)), far: fmtClock(G.clock.get(G.opp)), running: r === G.my ? 'near' : r === G.opp ? 'far' : null,
          lowNear: G.clock.get(G.my) < 10000, lowFar: G.clock.get(G.opp) < 10000 };
      },
    });
    await v3.init(settings.quality, (k) => { $('#ld-fill').style.width = Math.round(k * 100) + '%'; $('#ld-pct').textContent = Math.round(k * 100) + '%'; });
    v3.setActive(settings.view3d);
    if (G) { v3.setOrientation(G.my); v3.setOpponentColor(G.bot.color[1]); v3.setClockVisible(G.clock.timed); renderAll({ animate: null }); }
    layout();
  }).catch((e) => { console.error(e); settings.view3d = false; applyViewMode(); toast('3D 화면을 불러오지 못해 2D로 보여 줍니다'); })
    .finally(() => { ov.hidden = true; });
  return v3Loading;
}

function applyViewMode() {
  const scr = $('#scr-game');
  scr.classList.toggle('mode3d', settings.view3d);
  scr.classList.toggle('mode2d', !settings.view3d);
  $('#btn-view').textContent = settings.view3d ? '2D' : '3D';
  if (settings.view3d) { if (!v3) load3d(); else v3.setActive(true); }
  else if (v3) v3.setActive(false);
  layout();
}
function toggleView() {
  settings.view3d = !settings.view3d; store.set('view3d', settings.view3d);
  applyViewMode();
  if (G) renderAll({ animate: null }); // 보기만 바뀌고 대국 상태·시간은 그대로
}
$('#btn-view').addEventListener('click', toggleView);

let G = null; // 현재 대국 상태
let token = 0; // 봇 계산 취소용

function newGame({ swapColor = false } = {}) {
  const bot = BOTS.find((b) => b.id === setup.botId) || BOTS[0];
  const tc = TIMES.find((t) => t.id === setup.time) || TIMES[0];
  let my = setup.color === 'r' ? (Math.random() < 0.5 ? 'w' : 'b') : setup.color;
  if (swapColor && G) my = G.my === 'w' ? 'b' : 'w';
  token++;
  engine.stop();
  if (v3 && v3.ready) v3.cancelOpponent();
  G = {
    bot, tc, my, opp: my === 'w' ? 'b' : 'w',
    game: new Chess(),
    startFen: new Chess().fen(),
    clock: new ChessClock(tc.base * 60000, tc.inc * 1000),
    snaps: [], // ply별 시계 기록 (무르기용)
    over: null,
    viewPly: null, // 지난 수 보는 중이면 ply 번호
    firstMove: { w: null, b: null }, // 첫 수 마감 시각
    evals: [], lastEvalForBot: 0, lastSwing: false,
    botDrawOfferedAt: -99, startedAt: new Date(),
    hintUsed: 0, undoUsed: 0,
  };
  $('#modal-end').hidden = true;
  $('#actions-live').hidden = false; $('#actions-over').hidden = true;
  V.setHint(null);
  V.select(null);
  V.setOrientation(G.my);
  if (v3) { v3.setOpponentColor(bot.color[1]); v3.setClockVisible(G.clock.timed); }
  $('#board').classList.toggle('nocoords', !settings.coords);
  show('game');
  applyViewMode();
  renderAll({ animate: null });
  sfx.start();
  engine.newGame().catch(() => {});
  armFirstMove();
  if (G.game.turn() !== G.my) scheduleBot();
}

$('#btn-start').addEventListener('click', () => newGame());

// 첫 수 30초: 시간 제한이 있는 대국에서 아직 첫 수를 두지 않은 쪽에 적용
function armFirstMove() {
  if (!G.clock.timed) return;
  const turn = G.game.turn();
  const movedBefore = G.game.history({ verbose: true }).some((m) => m.color === turn);
  G.firstMove[turn] = movedBefore ? null : performance.now() + FIRST_MOVE_MS;
}

function humanMove(from, to, dropped) {
  if (!G || G.over || G.game.turn() !== G.my) return;
  const piece = G.game.get(from);
  const promo = piece && piece.type === 'p' && (to[1] === '8' || to[1] === '1');
  if (promo && !settings.autoQueen) {
    G.promoting = true;
    renderAll({ animate: null, pendingFrom: from, pendingTo: to });
    V.askPromotion(to, G.my).then((p) => {
      G.promoting = false;
      if (!p) { renderAll({ animate: null }); return; }
      applyMove({ from, to, promotion: p }, { dropped: true });
    });
    return;
  }
  applyMove({ from, to, promotion: promo ? 'q' : undefined }, { dropped });
}

function applyMove(mv, { dropped = false } = {}) {
  const g = G.game;
  const mover = g.turn();
  G.snaps.push(G.clock.snapshot());
  let res;
  try { res = g.move(mv); } catch { G.snaps.pop(); sfx.illegal(); renderAll({ animate: null }); return null; }
  // 시계: 양쪽 모두 첫 수를 둔 뒤부터 흐름. 수를 두면 자동으로 눌림.
  if (G.clock.timed) {
    const n = g.history().length;
    if (n === 2) G.clock.start(g.turn());      // 흑의 첫 수가 끝나면 백 시계부터 흐름
    else if (n > 2) G.clock.press(mover, true); // 그 뒤로는 수를 두는 순간 자동으로 눌림
    G.firstMove[mover] = null;
  }
  V.setHint(null);
  G.viewPly = null;
  if (mover === G.my && G.clock.timed && v3 && v3.ready) v3.myClockPress();
  const anim = dropped ? [] : [[res.from, res.to]];
  const r1 = mover === 'w' ? '1' : '8';
  if (res.flags.includes('k')) anim.push(['h' + r1, 'f' + r1]); // 캐슬링하면 룩도 같이 이동
  if (res.flags.includes('q')) anim.push(['a' + r1, 'd' + r1]);
  renderAll({ animate: anim });
  playMoveSound(res);
  if (checkGameEnd()) return res;
  armFirstMove();
  if (g.turn() !== G.my) scheduleBot();
  return res;
}

function playMoveSound(res) {
  if (G.game.inCheck()) sfx.check();
  else if (res.flags.includes('p')) sfx.promote();
  else if (res.flags.includes('k') || res.flags.includes('q')) sfx.castle();
  else if (res.captured) sfx.capture();
  else sfx.move();
}

// 상대가 체크메이트를 만들 기물이 있는지 (시간패 판정용)
function canMate(color) {
  const pcs = [];
  for (const row of G.game.board()) for (const s of row) if (s && s.color === color && s.type !== 'k') pcs.push(s.type);
  if (!pcs.length) return false;
  if (pcs.length === 1 && (pcs[0] === 'n' || pcs[0] === 'b')) return false;
  return true;
}

function checkGameEnd() {
  const g = G.game;
  const mover = g.turn() === 'w' ? 'b' : 'w';
  if (g.isCheckmate()) return endGame(mover, '체크메이트');
  if (g.isStalemate()) return endGame(null, '스테일메이트');
  if (g.isInsufficientMaterial()) return endGame(null, '기물 부족');
  if (g.isThreefoldRepetition()) return endGame(null, '같은 국면 3회 반복');
  if (g.isDrawByFiftyMoves()) return endGame(null, '50수 규칙');
  return false;
}

function endGame(winner, reason, { aborted = false } = {}) {
  if (G.over) return true;
  token++;
  engine.stop();
  if (v3 && v3.ready && G.thinking) v3.cancelOpponent();
  G.clock.pause();
  G.firstMove = { w: null, b: null };
  const result = aborted ? '*' : winner === 'w' ? '1-0' : winner === 'b' ? '0-1' : '1/2-1/2';
  G.over = { winner, reason, result, aborted };
  V.select(null);
  renderAll({ animate: null });
  $('#actions-live').hidden = true; $('#actions-over').hidden = false;
  const iWon = winner ? winner === G.my : null;
  sfx.end(aborted ? null : iWon);
  setTimeout(() => showEndModal(), 450);
  return true;
}

function showEndModal() {
  if (!G || !G.over) return;
  const o = G.over;
  const t = $('#end-title');
  t.className = 'end-title';
  if (o.aborted) t.textContent = '대국 취소';
  else if (!o.winner) t.textContent = '무승부';
  else if (o.winner === G.my) { t.textContent = '승리!'; t.classList.add('win'); }
  else { t.textContent = '패배'; t.classList.add('lose'); }
  $('#end-reason').textContent = o.reason;
  const ep = $('#end-players'); ep.innerHTML = '';
  const mk = (bot, label) => { const d = document.createElement('div'); d.className = 'ep'; d.appendChild(avatarEl(bot)); const s = document.createElement('span'); s.textContent = label; d.appendChild(s); return d; };
  const meEl = mk(null, myName()), op = mk(G.bot, `${G.bot.name} (${G.bot.rating})`);
  const vs = document.createElement('span'); vs.className = 'vs'; vs.textContent = o.result === '*' ? '—' : o.result.replace('1/2', '½').replace('1/2', '½');
  if (G.my === 'w') ep.append(meEl, vs, op); else ep.append(op, vs, meEl);
  $('#modal-end').hidden = false;
}

// ---------------- 봇 차례 ----------------
function scheduleBot() {
  const my = ++token;
  const startedAt = performance.now();
  G.thinking = true;
  renderBars();
  (async () => {
    const g = G.game;
    const botColor = g.turn();
    const timeFrac = G.clock.timed ? G.clock.get(botColor) / G.clock.base : 1;
    let pick;
    try { pick = await chooseBotMove(engine, new Chess(g.fen()), G.bot, { timeFrac, fast: setup.think === 'fast' }); }
    catch (e) { console.error(e); if (my !== token) return; pick = { uci: g.moves({ verbose: true })[0].lan, reason: 'error' }; }
    if (my !== token || !G || G.over) return;
    // 기권 판단: 평가가 크게 기운 상태가 3수 이상 이어지면 기권 성향에 따라
    if (pick.lines && pick.lines.length) {
      const ev = pick.lines[0].score;
      G.lastSwing = G.lastEvalForBot != null && ev - G.lastEvalForBot > 250;
      G.lastEvalForBot = ev;
      G.evals.push(ev);
      const last3 = G.evals.slice(-3);
      if (last3.length === 3 && last3.every((x) => x < -900) && G.bot.resign > 0 && Math.random() < G.bot.resign * 0.5) {
        const wait = thinkTime({ mode: setup.think, game: g, myMs: G.clock.get(botColor), baseMs: G.clock.base, incMs: G.clock.inc, reason: 'resign', lines: pick.lines, speed: 1 });
        await sleep(Math.min(wait, 4000));
        if (my !== token || G.over) return;
        G.thinking = false;
        endGame(G.my, `${G.bot.name} 기권`);
        return;
      }
    }
    const want = thinkTime({ mode: setup.think, game: g, myMs: G.clock.get(botColor), baseMs: G.clock.base, incMs: G.clock.inc, reason: pick.reason, lines: pick.lines, lastSwing: G.lastSwing, speed: 1 });
    const reach = use3d() ? 320 : 0; // 3D에서는 손을 뻗는 시간도 생각 시간에 포함
    const left = want - (performance.now() - startedAt) - reach;
    if (left > 0) await sleep(left);
    if (my !== token || !G || G.over) return;
    const u = pick.uci;
    if (use3d()) { await v3.opponentReach(u.slice(0, 2), u.slice(2, 4)); if (my !== token || !G || G.over) return; }
    G.thinking = false;
    applyMove({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });
    if (use3d() && !G.over) v3.opponentFinish(G.clock.timed);
    else if (v3 && v3.ready) v3.opponentFinish(false);
    maybeBotOffersDraw();
  })();
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function maybeBotOffersDraw() {
  if (!G || G.over) return;
  const ply = G.game.history().length;
  const ev = G.evals.slice(-3);
  if (ply < 60 || ply - G.botDrawOfferedAt < 20 || ev.length < 3 || !isEndgame(G.game) || !ev.every((x) => Math.abs(x) <= 30)) return;
  G.botDrawOfferedAt = ply;
  toast(`${G.bot.name}: 무승부 어떠세요?`, [
    { label: '수락', fn: () => { if (G && !G.over) endGame(null, '무승부 합의'); } },
    { label: '거절', fn: () => {} },
  ]);
}

// ---------------- 화면 그리기 ----------------
function currentView() {
  // 지난 수 보기 중이면 그 시점의 국면
  if (G.viewPly === null) return { game: G.game, last: G.game.history({ verbose: true }).slice(-1)[0] };
  const hist = G.game.history({ verbose: true });
  const g = new Chess(G.startFen);
  for (let i = 0; i < G.viewPly; i++) g.move(hist[i].san);
  return { game: g, last: hist[G.viewPly - 1] };
}

function kingSq(g, color) {
  for (const row of g.board()) for (const s of row) if (s && s.type === 'k' && s.color === color) return s.square;
  return null;
}

function renderAll({ animate = null, pendingFrom = null, pendingTo = null } = {}) {
  if (!G) return;
  const { game, last } = currentView();
  const lastMove = last ? [last.from, last.to] : null;
  let brd = game.board();
  if (pendingFrom) { // 프로모션 고르는 동안 폰을 도착 칸에 미리 보여 줌
    const tmp = new Chess(game.fen());
    const p = tmp.remove(pendingFrom); tmp.put(p, pendingTo); brd = tmp.board();
  }
  V.setPosition(brd, { lastMove: pendingFrom ? [pendingFrom, pendingTo] : lastMove, check: game.inCheck() ? kingSq(game, game.turn()) : null, animate });
  renderBars();
  renderMoves();
  renderStatus();
  renderButtons();
}

function capturedInfo(g) {
  // 판에서 사라진 기물 = 잡힌 기물
  const start = { p: 8, n: 2, b: 2, r: 2, q: 1 };
  const have = { w: { p: 0, n: 0, b: 0, r: 0, q: 0 }, b: { p: 0, n: 0, b: 0, r: 0, q: 0 } };
  for (const row of g.board()) for (const s of row) if (s && s.type !== 'k') have[s.color][s.type]++;
  const lost = { w: [], b: [] };
  let mat = { w: 0, b: 0 };
  for (const c of ['w', 'b']) for (const t of ['q', 'r', 'b', 'n', 'p']) {
    const n = Math.max(0, start[t] - have[c][t]);
    for (let i = 0; i < n; i++) lost[c].push(t);
    mat[c] += have[c][t] * VAL[t];
  }
  return { lost, mat };
}

function renderBars() {
  if (!G) return;
  const { game } = currentView();
  const ci = capturedInfo(game);
  const fill = (el, color, bot) => {
    el.innerHTML = '';
    el.appendChild(avatarEl(bot));
    const info = document.createElement('div'); info.className = 'pb-info';
    const nm = document.createElement('div'); nm.className = 'pb-name';
    nm.textContent = bot ? bot.name : myName();
    // 내 레이팅: 이 시간 설정에 해당하는 모드(불렛·블리츠·래피드)의 값 (봇 대국은 레이팅에 반영 안 됨)
    const myR = !bot && me() && modeOf(G.tc) ? ratingText(me().ratings[modeOf(G.tc)]) : '';
    if (bot || myR) { const r = document.createElement('span'); r.className = 'pb-rating'; r.textContent = `(${bot ? bot.rating : myR})`; nm.appendChild(r); }
    if (bot && G.thinking && !G.over) { const th = document.createElement('span'); th.className = 'pb-think'; th.textContent = '생각 중…'; nm.appendChild(th); }
    info.appendChild(nm);
    const cap = document.createElement('div'); cap.className = 'pb-captured';
    const oppColor = color === 'w' ? 'b' : 'w';
    for (const t of ci.lost[oppColor]) { const im = document.createElement('img'); im.src = `/pieces/${oppColor}${t.toUpperCase()}.svg`; im.alt = PIECE_KO[t]; cap.appendChild(im); }
    const adv = ci.mat[color] - ci.mat[oppColor];
    if (adv > 0) { const a = document.createElement('span'); a.className = 'adv'; a.textContent = '+' + adv; cap.appendChild(a); }
    info.appendChild(cap);
    el.appendChild(info);
    const ck = document.createElement('div'); ck.className = 'clock'; ck.dataset.color = color;
    el.appendChild(ck);
  };
  fill($('#bar-top'), G.opp, G.bot);
  fill($('#bar-bottom'), G.my, null);
  updateClocks();
}

function updateClocks() {
  if (!G) return;
  for (const el of $$('.clock')) {
    const c = el.dataset.color;
    if (!G.clock.timed) { el.classList.add('off'); continue; }
    const ms = G.clock.get(c);
    el.textContent = fmtClock(ms);
    el.classList.toggle('run', G.clock.running === c || (!!G.firstMove[c] && G.game.turn() === c && !G.over));
    el.classList.toggle('low', ms < 10000);
  }
}

function renderMoves() {
  const box = $('#moves');
  const hist = G.game.history();
  box.innerHTML = '';
  const cur = G.viewPly === null ? hist.length : G.viewPly;
  for (let i = 0; i < hist.length; i += 2) {
    const no = document.createElement('div'); no.className = 'no'; no.textContent = (i / 2 + 1) + '.';
    box.appendChild(no);
    for (const j of [i, i + 1]) {
      const d = document.createElement('div');
      if (j < hist.length) {
        d.className = 'mv' + (j + 1 === cur ? ' cur' : '');
        d.textContent = hist[j];
        d.addEventListener('click', () => viewPly(j + 1));
      }
      box.appendChild(d);
    }
  }
  const curEl = box.querySelector('.cur');
  if (curEl && G.viewPly !== null) curEl.scrollIntoView({ block: 'nearest' });
  else box.scrollTop = box.scrollHeight;
}

function renderStatus() {
  const s = $('#status');
  const g = G.game;
  if (G.over) { s.textContent = G.over.aborted ? '대국 취소' : !G.over.winner ? '무승부' : (G.over.winner === G.my ? '승리' : '패배'); return; }
  if (G.viewPly !== null) { s.textContent = `${G.viewPly}수째 보는 중`; return; }
  const who = g.turn() === G.my ? '내 차례' : `${G.bot.name} 차례`;
  s.textContent = g.inCheck() ? `체크! · ${who}` : who;
}

function renderButtons() {
  const live = G && !G.over;
  const myTurn = live && G.game.turn() === G.my && G.viewPly === null;
  $('#btn-undo').disabled = !live || G.game.history().length === 0 || !G.game.history({ verbose: true }).some((m) => m.color === G.my);
  $('#btn-hint').disabled = !myTurn;
  $('#btn-draw').disabled = !live || G.game.history().length < 2;
  $('#btn-resign').disabled = !live;
}

function viewPly(n) {
  if (!G) return;
  const total = G.game.history().length;
  n = Math.max(0, Math.min(total, n));
  G.viewPly = n === total ? null : n;
  V.select(null);
  renderAll({ animate: null });
}
$$('[data-nav]').forEach((b) => b.addEventListener('click', () => {
  if (!G) return;
  const total = G.game.history().length, cur = G.viewPly === null ? total : G.viewPly;
  const n = { first: 0, prev: cur - 1, next: cur + 1, last: total }[b.dataset.nav];
  viewPly(n);
}));
window.addEventListener('keydown', (e) => {
  if (!G || !$('#scr-game').classList.contains('active') || e.target.tagName === 'TEXTAREA') return;
  const total = G.game.history().length, cur = G.viewPly === null ? total : G.viewPly;
  if (e.key === 'ArrowLeft') viewPly(cur - 1);
  else if (e.key === 'ArrowRight') viewPly(cur + 1);
  else if (e.key === 'ArrowUp') viewPly(0);
  else if (e.key === 'ArrowDown') viewPly(total);
  else if (e.key === 'v' || e.key === 'V' || e.key === 'ㅍ') toggleView();
});

// ---------------- 시계·첫 수 루프 ----------------
let lastTickSec = null;
function loop() {
  if (G && !G.over) {
    const flag = G.clock.check();
    if (flag) {
      const other = flag === 'w' ? 'b' : 'w';
      if (canMate(other)) endGame(other, flag === G.my ? '시간 초과' : `${G.bot.name} 시간 초과`);
      else endGame(null, '시간 초과 · 상대가 메이트할 기물 없음');
    }
    // 첫 수 30초
    const turn = G.game.turn();
    const fm = G.firstMove[turn];
    const banner = $('#banner');
    if (fm && !G.over) {
      const left = fm - performance.now();
      if (turn === G.my) {
        banner.hidden = false;
        banner.textContent = `첫 수를 두세요 · ${Math.max(0, Math.ceil(left / 1000))}초`;
        if (left <= 0) endGame(null, '첫 수를 30초 안에 두지 않아 대국이 취소되었습니다', { aborted: true });
      } else banner.hidden = true;
    } else banner.hidden = true;
    // 10초 미만 초 소리 (내 시계)
    if (G.clock.timed && G.clock.running === G.my) {
      const ms = G.clock.get(G.my);
      if (ms < 10000) { const s = Math.ceil(ms / 1000); if (s !== lastTickSec) { lastTickSec = s; sfx.tick(); } }
    }
    updateClocks();
  }
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);

// ---------------- 버튼 ----------------
function confirmBox(text) {
  return new Promise((resolve) => {
    $('#confirm-text').textContent = text;
    $('#modal-confirm').hidden = false;
    const done = (v) => { $('#modal-confirm').hidden = true; $('#confirm-yes').onclick = $('#confirm-no').onclick = null; resolve(v); };
    $('#confirm-yes').onclick = () => done(true);
    $('#confirm-no').onclick = () => done(false);
  });
}

let toastTimer = null;
function toast(text, buttons = []) {
  const t = $('#toast');
  t.innerHTML = '';
  const s = document.createElement('span'); s.textContent = text; t.appendChild(s);
  for (const b of buttons) { const el = document.createElement('button'); el.textContent = b.label; el.onclick = () => { t.hidden = true; b.fn(); }; t.appendChild(el); }
  t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.hidden = true; }, buttons.length ? 9000 : 2600);
}

$('#btn-undo').addEventListener('click', () => {
  if (!G || G.over) return;
  token++; engine.stop(); G.thinking = false;
  if (v3 && v3.ready) v3.cancelOpponent();
  const hist = G.game.history({ verbose: true });
  // 내 마지막 수까지 되돌림 (봇이 이미 응수했으면 2수)
  let n = 0;
  if (hist.length && hist[hist.length - 1].color !== G.my) n = 2; else n = 1;
  n = Math.min(n, hist.length);
  let snap = null;
  for (let i = 0; i < n; i++) { G.game.undo(); snap = G.snaps.pop() || snap; }
  if (snap && G.clock.timed) { G.clock.restore(snap); if (G.game.history().length >= 2) G.clock.start(G.game.turn()); }
  G.evals = G.evals.slice(0, Math.max(0, G.evals.length - 1));
  G.undoUsed++;
  G.viewPly = null;
  V.setHint(null);
  armFirstMove();
  renderAll({ animate: null });
  if (G.game.turn() !== G.my) scheduleBot();
});

$('#btn-hint').addEventListener('click', async () => {
  if (!G || G.over || G.game.turn() !== G.my) return;
  const b = $('#btn-hint'); b.disabled = true; b.textContent = '계산 중…';
  const fen = G.game.fen(), my = token;
  try {
    const lines = await engine.analyze(fen, { depth: 12, multipv: 1 });
    if (G && G.game.fen() === fen && my === token && lines[0]) { const u = lines[0].uci; V.setHint(u.slice(0, 2), u.slice(2, 4)); G.hintUsed++; }
  } finally { b.textContent = '힌트'; renderButtons(); }
});

function flip() { V.setOrientation(V.orientation === 'w' ? 'b' : 'w'); renderAll({ animate: null }); }
$('#btn-flip').addEventListener('click', flip);
$('#btn-flip2').addEventListener('click', flip);

$('#btn-draw').addEventListener('click', async () => {
  if (!G || G.over) return;
  const ev = G.evals.length ? G.evals[G.evals.length - 1] : 0;
  if (botAcceptsDraw(G.game, ev)) { toast(`${G.bot.name}이(가) 무승부를 받아들였습니다`); endGame(null, '무승부 합의'); }
  else toast(`${G.bot.name}이(가) 무승부를 거절했습니다`);
});

$('#btn-resign').addEventListener('click', async () => {
  if (!G || G.over) return;
  if (await confirmBox('정말 기권할까요?')) endGame(G.opp, '기권');
});

$('#btn-leave').addEventListener('click', async () => {
  if (G && !G.over && G.game.history().length > 0) { if (!(await confirmBox('대국을 그만두고 나갈까요? (기권 처리)'))) return; endGame(G.opp, '기권'); $('#modal-end').hidden = true; }
  token++; engine.stop();
  renderBotGrid(); renderSetup(); show('bots');
});

const rematch = () => newGame({ swapColor: true });
const newBot = () => { $('#modal-end').hidden = true; renderBotGrid(); renderSetup(); show('bots'); };
function openPgn() {
  const g = G.game;
  const tc = G.tc.base ? `${G.tc.base * 60}+${G.tc.inc}` : '-';
  const d = G.startedAt;
  const headers = { Event: '체크메이트 저니 봇 매칭', Site: location.host, Date: `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getDate()).padStart(2, '0')}`,
    White: G.my === 'w' ? myName() : `${G.bot.name} (봇 ${G.bot.rating})`, Black: G.my === 'b' ? myName() : `${G.bot.name} (봇 ${G.bot.rating})`, Result: G.over ? G.over.result : '*', TimeControl: tc };
  if (G.over) headers.Termination = G.over.reason;
  const pgnGame = new Chess(G.startFen);
  for (const [k, v] of Object.entries(headers)) pgnGame.setHeader(k, v);
  for (const m of g.history()) pgnGame.move(m);
  let pgn = pgnGame.pgn();
  if (G.over && !/(1-0|0-1|1\/2-1\/2|\*)\s*$/.test(pgn)) pgn += ' ' + G.over.result;
  $('#pgn-text').value = pgn;
  $('#modal-pgn').hidden = false;
}
$('#btn-rematch').addEventListener('click', rematch);
$('#btn-rematch2').addEventListener('click', rematch);
$('#btn-newbot').addEventListener('click', newBot);
$('#btn-newbot2').addEventListener('click', newBot);
$('#btn-pgn').addEventListener('click', openPgn);
$('#btn-pgn2').addEventListener('click', openPgn);
$('#btn-end-close').addEventListener('click', () => { $('#modal-end').hidden = true; });
$('#btn-copy-pgn').addEventListener('click', async () => {
  const t = $('#pgn-text');
  try { await navigator.clipboard.writeText(t.value); toast('기보를 복사했습니다'); }
  catch { t.select(); document.execCommand('copy'); toast('기보를 복사했습니다'); }
});

// ---------------- 설정 ----------------
function openSettings() {
  $('#set-autoqueen').checked = settings.autoQueen;
  $('#set-sound').checked = soundOn();
  $('#set-coords').checked = settings.coords;
  $('#set-quality').value = settings.quality;
  $('#modal-settings').hidden = false;
  renderSettingsAccount();
}
$('#btn-settings').addEventListener('click', openSettings);
$('#btn-settings-home').addEventListener('click', openSettings);
$('#set-autoqueen').addEventListener('change', (e) => { settings.autoQueen = e.target.checked; store.set('autoQueen', settings.autoQueen); });
$('#set-sound').addEventListener('change', (e) => { setSound(e.target.checked); if (e.target.checked) unlockAudio(); });
$('#set-quality').addEventListener('change', (e) => { settings.quality = e.target.value; store.set('quality', settings.quality); });
$('#set-coords').addEventListener('change', (e) => { settings.coords = e.target.checked; store.set('coords', settings.coords); $('#board').classList.toggle('nocoords', !settings.coords); });

// ---------------- 크기 맞추기 ----------------
function layout() {
  const W = window.innerWidth, H = window.innerHeight;
  const portrait = H > W && W <= 760;
  const short = H <= 520;
  const bar = short ? 34 : 44, gap = 6, pad = 20;
  let bs;
  if (portrait) bs = Math.min(W - pad, H - 2 * (bar + gap) - pad - 220);
  else { const side = short ? 230 : 280; bs = Math.min(H - 2 * (bar + gap) - pad, W - side - 16 - pad); }
  bs = Math.max(240, Math.floor(bs / 8) * 8);
  document.documentElement.style.setProperty('--bs', bs + 'px');
  if (v3 && v3.ready) requestAnimationFrame(() => {
    const r = $('.board-col').getBoundingClientRect();
    // 위·아래 플레이어 줄을 뺀 가운데를 3D 판 자리로
    const bar = short ? 34 : 44;
    v3.setRegion({ left: r.left, top: r.top + bar, width: r.width, height: Math.max(100, r.height - bar * 2) });
  });
}
window.addEventListener('resize', layout);
layout();

// 시험용 손잡이 (자동 검증에서 사용)
window.__cj = {
  get G() { return G; }, get v3() { return v3; }, engine, board, setup, settings, toggleView, load3d,
  load(fen) { token++; engine.stop(); G.game.load(fen); G.startFen = fen; G.snaps = []; G.over = null; G.viewPly = null; G.firstMove = { w: null, b: null }; $('#modal-end').hidden = true; $('#actions-live').hidden = false; $('#actions-over').hidden = true; renderAll({ animate: null }); },
  move: (mv) => applyMove(mv),
  stopBot() { token++; engine.stop(); if (G) G.thinking = false; if (v3 && v3.ready) v3.cancelOpponent(); },
  renderAll, newGame, account: __account, openProfile,
};

// 계정 확인 후 홈으로 (처음이면 닉네임·실력 고르는 화면)
initAccount({ show, toast, confirm: confirmBox, onReady: () => show('home') });
