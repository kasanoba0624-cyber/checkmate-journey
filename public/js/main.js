// 체크메이트 저니 — 1단계: 체스 핵심 (규칙 판정, 2D 판, 체스 시계, 봇 11명)
import { Chess } from '/vendor/chess.js';
import { Engine } from './engine.js';
import { Board2D } from './board2d.js';
import { ChessClock, fmtClock } from './clock.js';
import { BOTS, STYLE_NAMES, chooseBotMove, thinkTime, botAcceptsDraw, isEndgame } from './bots.js';
import { sfx, unlockAudio, setSound, soundOn } from './sound.js';
import { initAccount, myName, me, modeOf, ratingText, userAvatar, flagEl, renderSettingsAccount, openProfile, updateProfile, __account } from './account.js';
import { SCENES } from './scenes/index.js';
import { analyzeGame, CLS, CLS_ORDER, winP, evalText } from './review.js';
import { initOnline, connectOnline, openLobby, startQuick, net, setProfileUpdater, MODE_KO, inRoom, backToRoom, leaveRoomToLobby, disconnectOnline } from './online.js';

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
  scene: store.get('scene', 'coffee'),
};
settings.onlineScene = store.get('onlineScene', 'coffee');

// ---------------- 배경 고르기 (봇 대국은 설정 화면에서, 온라인은 각자 자기 배경) ----------------
const sceneDef = (id) => SCENES.find((s) => s.id === id) || SCENES[0];
function curScene() { return G && G.online ? settings.onlineScene : setup.scene; }
function renderScenePick(box, get, set) {
  if (!box) return;
  box.innerHTML = '';
  for (const sc of SCENES) {
    const b = document.createElement('button');
    b.className = 'scene-card' + (get() === sc.id ? ' sel' : '');
    b.style.backgroundImage = `url(/assets/bg2d/${sc.id}.webp)`;
    b.innerHTML = `<span class="sc-name"></span><span class="sc-sub"></span>${sc.clock ? '<i class="sc-tag">시계</i>' : ''}${sc.view3d ? '' : '<i class="sc-tag">2D</i>'}`;
    b.querySelector('.sc-name').textContent = sc.name; b.querySelector('.sc-sub').textContent = sc.sub || '';
    b.addEventListener('click', () => { set(sc.id); renderScenePick(box, get, set); });
    box.appendChild(b);
  }
}
function renderOnlineScenePick() { renderScenePick($('#pick-scene-online'), () => settings.onlineScene, (id) => { settings.onlineScene = id; store.set('onlineScene', id); }); }
let trainView = null;
// 대국 화면에 지금 배경을 입힘: 2D 흐린 배경 그림, 기차(2D 전용), 3D 배경 바꾸기
function applyScene() {
  const id = curScene(), def = sceneDef(id), scr = $('#scr-game');
  scr.style.setProperty('--bg2d', `url(/assets/bg2d/${id}.webp)`);
  scr.classList.toggle('train', id === 'train');
  $('#btn-view').hidden = !def.view3d;
  $('.ld-title').textContent = `${def.name}${/[가-힣]$/.test(def.name) && ((def.name.charCodeAt(def.name.length - 1) - 0xac00) % 28) ? '을' : '를'} 준비하는 중…`;
  if (def.view3d && v3 && v3.ready && (!v3.sceneDef || v3.sceneDef.id !== id)) {
    const ov = $('#loading3d'); ov.hidden = false; $('#ld-fill').style.width = '0%'; $('#ld-pct').textContent = '0%';
    v3.setScene(id, (k) => { $('#ld-fill').style.width = Math.round(k * 100) + '%'; $('#ld-pct').textContent = Math.round(k * 100) + '%'; })
      .then(() => { if (G) v3.setClockVisible(G.online ? true : G.clock.timed); layout(); })
      .catch((e) => { console.error(e); toast('배경을 불러오지 못했어요'); })
      .finally(() => { ov.hidden = true; });
  }
}
const want3d = () => settings.view3d && sceneDef(curScene()).view3d;

// ---------------- 화면 전환 ----------------
function show(id) {
  $$('.screen').forEach((s) => s.classList.toggle('active', s.id === 'scr-' + id));
  if (id !== 'game') { $('#modal-end').hidden = true; $('#net-banner').hidden = true; }
  if (id === 'game') layout();
}
$$('[data-go]').forEach((b) => b.addEventListener('click', () => show(b.dataset.go)));
$$('[data-close]').forEach((b) => b.addEventListener('click', () => { $('#' + b.dataset.close).hidden = true; }));

function avatarEl(bot, cls = '') {
  const d = document.createElement('div');
  d.className = 'avatar ' + cls;
  if (!bot) return userAvatar(myName(), cls, me() && me().avatar);
  if (bot.online) return userAvatar(bot.name, cls, bot.avatar);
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
  renderScenePick($('#pick-scene-bot'), () => setup.scene, (id) => { setup.scene = id; store.set('scene', id); });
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
// 온라인 불렛·블리츠는 상대 차례에 한 수를 미리 예약(프리무브)할 수 있음
const premoveOK = () => !!(G && G.online && !G.over && (G.online.mode === 'bullet' || G.online.mode === 'blitz'));
function canSelectSq(color) {
  if (!G || G.over || G.viewPly !== null || G.promoting || color !== G.my) return false;
  return G.game.turn() === G.my || premoveOK();
}
function premoveBoard() {
  const f = G.game.fen().split(' ');
  f[1] = G.my; f[3] = '-';
  try { return new Chess(f.join(' ')); } catch { return null; }
}
function legalFromSq(sq) {
  if (!G) return [];
  let g = G.game;
  if (g.turn() !== G.my) { if (!premoveOK()) return []; g = premoveBoard(); if (!g) return []; }
  return g.moves({ square: sq, verbose: true }).map((m) => ({ to: m.to, ep: m.flags.includes('e') }));
}
const board = new Board2D($('#board'), {
  canSelect: canSelectSq,
  legalFrom: legalFromSq,
  onMove: (from, to, dropped) => humanMove(from, to, dropped),
  onIllegal: () => sfx.illegal(),
});

// ---------------- 3D 화면 ----------------
let v3 = null, v3Loading = null;
const use3d = () => settings.view3d && v3 && v3.ready && v3.active && !v3.phoneMode;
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
      canSelect: canSelectSq,
      legalFrom: legalFromSq,
      onMove: (from, to, dropped) => humanMove(from, to, dropped),
      onIllegal: () => sfx.illegal(),
      isThinking: () => !!(G && G.thinking && !G.over),
      // 기차 비즈니스석: 내려놓은 폰 화면에 그릴 내용 (지금 보이는 플레이어 줄·기보를 그대로)
      phoneInfo: () => {
        const bar = (el) => ({ name: (el.querySelector('.pb-name') || el).textContent.replace('생각 중…', '').trim(), clock: (el.querySelector('.clock') || {}).textContent || '', active: !!el.querySelector('.clock.run') });
        return { top: bar($('#bar-top')), bottom: bar($('#bar-bottom')), moves: $('#phone-moves').textContent.replace(/(\d+\.)/g, ' $1 ').replace(/\s+/g, ' ').trim() };
      },
      lastMoverIsOpponent: () => !!(G && G.game.history().length && G.game.turn() === G.my),
      onPhoneState: (down) => {
        $('#scr-game').classList.toggle('phone-down', down);
        $('#btn-phone').textContent = down ? '폰 들기' : '폰 놓기';
        $('#phone-pickup').hidden = !down;
      },
      clockInfo: () => {
        if (!G || !G.clock.timed) return null;
        const r = G.clock.running;
        return { near: fmtClock(G.clock.get(G.my)), far: fmtClock(G.clock.get(G.opp)), running: r === G.my ? 'near' : r === G.opp ? 'far' : null,
          lowNear: G.clock.get(G.my) < 10000, lowFar: G.clock.get(G.opp) < 10000 };
      },
    });
    const first = sceneDef(curScene()).view3d ? curScene() : 'coffee';
    await v3.init(settings.quality, (k) => { $('#ld-fill').style.width = Math.round(k * 100) + '%'; $('#ld-pct').textContent = Math.round(k * 100) + '%'; }, first);
    v3.setActive(want3d());
    v3.setPhoneRectGetter(() => $('.board-col').getBoundingClientRect());
    if (G) { v3.setOrientation(G.my); v3.setOpponentColor(G.bot.color[1]); v3.setClockVisible(G.clock.timed); renderAll({ animate: null }); }
    layout();
    if (sceneDef(curScene()).view3d && curScene() !== first) applyScene();
  }).catch((e) => { console.error(e); settings.view3d = false; applyViewMode(); toast('3D 화면을 불러오지 못해 2D로 보여 줍니다'); })
    .finally(() => { ov.hidden = true; });
  return v3Loading;
}

function applyViewMode() {
  const scr = $('#scr-game');
  const on3 = want3d();
  scr.classList.toggle('mode3d', on3);
  scr.classList.toggle('mode2d', !on3);
  // 기차: 3D면 객실 속 손에 든 폰, 2D면 창가 그림 배경
  const isTrain = curScene() === 'train';
  scr.classList.toggle('phone3d', on3 && isTrain);
  if (!(on3 && isTrain)) { scr.classList.remove('phone-down'); $('#phone-pickup').hidden = true; }
  if (isTrain && !on3) import('./train2d.js').then(({ TrainView }) => { if (!trainView) trainView = new TrainView($('#train-bg')); if (curScene() === 'train' && !want3d()) trainView.start(); });
  else if (trainView) trainView.stop();
  $('#btn-view').textContent = on3 ? '2D' : '3D';
  if (on3) { if (!v3) load3d(); else v3.setActive(true); }
  else if (v3) v3.setActive(false);
  layout();
}
function toggleView() {
  if (!sceneDef(curScene()).view3d) return;
  settings.view3d = !settings.view3d; store.set('view3d', settings.view3d);
  applyViewMode();
  if (G) renderAll({ animate: null }); // 보기만 바뀌고 대국 상태·시간은 그대로
}
$('#btn-view').addEventListener('click', toggleView);
// 기차: 폰 내려놓기 / 다시 들기
$('#btn-phone').addEventListener('click', () => { if (!v3 || !v3.phoneMode) return; if (v3.phoneDown) v3.pickPhoneUp(); else v3.putPhoneDown(); });
$('#phone-pickup').addEventListener('click', () => { if (v3 && v3.phoneMode) v3.pickPhoneUp(); });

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
  applyScene();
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
  if (!G || G.over) return;
  if (G.online && G.game.turn() !== G.my) { setPremove(from, to); return; }
  if (G.game.turn() !== G.my) return;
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

function applyMove(mv, { dropped = false, remote = false } = {}) {
  const g = G.game;
  const mover = g.turn();
  G.snaps.push(G.clock.snapshot());
  let res;
  try { res = g.move(mv); } catch { G.snaps.pop(); sfx.illegal(); renderAll({ animate: null }); return null; }
  // 시계: 양쪽 모두 첫 수를 둔 뒤부터 흐름. 수를 두면 자동으로 눌림.
  if (G.online) {
    // 온라인은 서버 시계가 기준: 화면은 바로 눌린 것처럼 보이고, 곧 서버 값으로 맞춤
    if (G.clock.running === mover) G.clock.press(mover, true);
    G.firstMove[mover] = null;
  } else if (G.clock.timed) {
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
  if (G.online) {
    if (mover === G.my && !remote) sendOnlineMove(res);
    return res;   // 대국 끝 판정은 서버가 함
  }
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
  const meEl = mk(null, G.online ? `${myName()} (${ratingText(G.online.myInfo)})` : myName()), op = mk(G.bot, `${G.bot.name} (${G.bot.rating})`);
  if (G.online) { op.classList.add('link'); op.title = '프로필 보기'; op.onclick = () => openProfile(G.bot.name, 'game'); }
  renderEndRating();
  renderEndButtons();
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
  renderReview();
}

// ---------------- 복기 (끝난 대국을 엔진으로 되짚어 보기) ----------------
function startReview() {
  if (!G || !G.over) return;
  $('#modal-end').hidden = true;
  if (G.review) { G.review.open = true; renderAll({ animate: null }); return; }
  const g0 = G, rv = G.review = { open: true, res: null };
  if (G.viewPly === null && G.game.history().length) G.viewPly = 0;   // 처음 국면부터 한 수씩
  renderAll({ animate: null });
  engine.stop();
  analyzeGame(engine, G.startFen, G.game.history(), {
    depth: 12,
    alive: () => G === g0 && g0.review === rv,
    onStep: (r) => { if (G === g0 && g0.review === rv) { rv.res = r; renderMoves(); renderReview(); } },
  }).catch((e) => { console.error(e); toast('복기 분석 중 오류가 났어요'); });
}
function closeReview() { if (G && G.review) { G.review.open = false; V.setHint(null); renderAll({ animate: null }); } }
$('#btn-review').addEventListener('click', startReview);
$('#btn-review2').addEventListener('click', startReview);
$('#rv-close').addEventListener('click', closeReview);
$('#rv-graph').addEventListener('click', (e) => {
  if (!G || !G.review) return;
  const r = e.currentTarget.getBoundingClientRect(), n = G.game.history().length;
  viewPly(Math.round((e.clientX - r.left) / r.width * n));
});

function renderReview() {
  const box = $('#review'), bar = $('#evalbar');
  const rv = G && G.review;
  if (!rv || !rv.open) { box.hidden = true; bar.hidden = true; $('#btn-review2').textContent = '복기'; return; }
  box.hidden = false; bar.hidden = false;
  const res = rv.res, n = G.game.history().length, cur = G.viewPly === null ? n : G.viewPly;
  const hist = G.game.history({ verbose: true });
  $('#rv-prog').textContent = !res ? '엔진 준비 중…' : res.finished ? '' : `분석 중 ${Math.round(res.done / (n + 1) * 100)}%`;
  // 정확도
  const wName = G.my === 'w' ? myName() : G.bot.name, bName = G.my === 'b' ? myName() : G.bot.name;
  const acc = $('#rv-acc'); acc.innerHTML = '';
  for (const [c, nm] of [['w', wName], ['b', bName]]) {
    const d = document.createElement('div'); d.className = 'rv-side ' + c;
    const a = res && res.finished && res.acc[c] !== null ? res.acc[c].toFixed(1) : '…';
    d.innerHTML = '<span class="rv-dot"></span><span class="rv-name"></span><b class="rv-pct"></b>';
    d.querySelector('.rv-name').textContent = nm; d.querySelector('.rv-pct').textContent = a === '…' ? a : a + '%';
    d.title = '정확도'; acc.appendChild(d);
  }
  // 평가 그래프 (백이 유리할수록 흰 영역이 위로)
  const cv = $('#rv-graph'), c = cv.getContext('2d'), W = cv.width, H = cv.height;
  c.fillStyle = '#2b2622'; c.fillRect(0, 0, W, H);
  if (res) {
    const xs = (i) => (n ? i / n : 0) * W, ys = (i) => H - winP(res.evals[i] ?? 0) / 100 * H;
    c.beginPath(); c.moveTo(0, H);
    for (let i = 0; i <= n; i++) { if (res.evals[i] === null) break; c.lineTo(xs(i), ys(i)); }
    const last = Math.min(n, res.done - 1); c.lineTo(xs(Math.max(0, last)), H); c.closePath();
    c.fillStyle = '#ece8e2'; c.fill();
    c.strokeStyle = 'rgba(255,255,255,0.18)'; c.beginPath(); c.moveTo(0, H / 2); c.lineTo(W, H / 2); c.stroke();
    res.cls.forEach((k, j) => { if (k === 'mistake' || k === 'blunder' || k === 'inacc') { c.fillStyle = CLS[k].color; c.beginPath(); c.arc(xs(j + 1), ys(j + 1), 4.5, 0, 7); c.fill(); } });
  }
  c.strokeStyle = '#e2b15b'; c.lineWidth = 2; const cx = n ? cur / n * W : 0; c.beginPath(); c.moveTo(cx, 0); c.lineTo(cx, H); c.stroke();
  // 지금 수에 대한 한 줄 평
  const cm = $('#rv-comment'); cm.innerHTML = '';
  const ev = res && res.evals[cur] !== null && res.evals[cur] !== undefined ? res.evals[cur] : null;
  const line = (html) => { const d = document.createElement('div'); d.innerHTML = html; cm.appendChild(d); };
  const esc = (t) => String(t).replace(/[&<>]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[ch]));
  if (cur === 0) line(`<span class="rv-tag">시작 국면</span> 평가 <b>${evalText(ev)}</b>`);
  else {
    const m = hist[cur - 1], k = res && res.cls[cur - 1];
    const no = Math.floor((cur - 1) / 2) + 1 + (m.color === 'w' ? '.' : '…');
    line(`<b>${no} ${esc(m.san)}</b> ${k ? `<span class="rv-tag" style="background:${CLS[k].color}">${CLS[k].sym ? CLS[k].sym + ' ' : ''}${CLS[k].ko}</span>` : '<span class="rv-tag">분석 중</span>'} 평가 <b>${evalText(ev)}</b>`);
    if (k && k !== 'best' && k !== 'book' && res.bestSan[cur - 1]) line(`<span class="rv-muted">최선은</span> <b>${esc(res.bestSan[cur - 1])}</b>`);
  }
  if (res && res.bestSan[cur] && cur < n + 1 && !(cur === n && G.over)) line(`<span class="rv-muted">여기서 최선 수 (초록 화살표)</span> <b>${esc(res.bestSan[cur])}</b>`);
  if (res && res.best[cur] && cur < n) V.setHint(res.best[cur].slice(0, 2), res.best[cur].slice(2, 4)); else V.setHint(null);
  // 등급 개수
  const ct = $('#rv-counts'); ct.innerHTML = '';
  if (res && res.finished) {
    for (const k of CLS_ORDER) {
      if (!res.counts.w[k] && !res.counts.b[k]) continue;
      const r = document.createElement('div'); r.className = 'rv-crow';
      r.innerHTML = `<span>${res.counts.w[k]}</span><span class="rv-cname" style="color:${CLS[k].color}">${CLS[k].sym ? CLS[k].sym + ' ' : ''}${CLS[k].ko}</span><span>${res.counts.b[k]}</span>`;
      ct.appendChild(r);
    }
  }
  // 평가 막대 (판 왼쪽): 아래쪽 색 기준으로 채움
  const p = winP(ev ?? 0), bottomWhite = board.orientation !== 'b';
  bar.querySelector('.eb-fill').style.height = (bottomWhite ? p : 100 - p) + '%';
  bar.classList.toggle('flip', !bottomWhite);
  bar.querySelector('.eb-txt').textContent = evalText(ev);
  $('#btn-review2').textContent = '복기 ✓';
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
    const cc = bot ? bot.country : G.online ? G.online.myInfo.country : null;
    if (cc) nm.appendChild(flagEl(cc));
    // 내 레이팅: 이 시간 설정에 해당하는 모드(불렛·블리츠·래피드)의 값 (봇 대국은 레이팅에 반영 안 됨)
    const myR = bot ? '' : G.online ? ratingText(G.online.myInfo) : me() && modeOf(G.tc) ? ratingText(me().ratings[modeOf(G.tc)]) : '';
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
        const k = G.review && G.review.open && G.review.res && G.review.res.cls[j];
        if (k && k !== 'good' && k !== 'great' && k !== 'book') { const t = document.createElement('i'); t.className = 'mv-cls'; t.style.color = CLS[k].color; t.textContent = CLS[k].sym || '•'; t.title = CLS[k].ko; d.appendChild(t); }
        d.addEventListener('click', () => viewPly(j + 1));
      }
      box.appendChild(d);
    }
  }
  const curEl = box.querySelector('.cur');
  if (curEl && G.viewPly !== null) curEl.scrollIntoView({ block: 'nearest' });
  else box.scrollTop = box.scrollHeight;
  // 기차(휴대폰 앱 화면)의 가로 기보 줄
  const pm = $('#phone-moves');
  if (pm) {
    pm.innerHTML = '';
    for (let i = 0; i < hist.length; i++) {
      if (i % 2 === 0) { const n = document.createElement('span'); n.className = 'pm-no'; n.textContent = (i / 2 + 1) + '.'; pm.appendChild(n); }
      const m = document.createElement('span'); m.className = 'pm-mv' + (i + 1 === cur ? ' cur' : ''); m.textContent = hist[i]; m.addEventListener('click', () => viewPly(i + 1)); pm.appendChild(m);
    }
    pm.scrollLeft = pm.scrollWidth;
  }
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
  const on = !!(G && G.online);
  $('#btn-undo').hidden = on; $('#btn-hint').hidden = on;   // 무르기·힌트는 봇 모드 전용
  const dr = $('#btn-draw');
  dr.textContent = on && G.online.draw === G.opp ? '무승부 수락' : on && G.online.draw === G.my ? '무승부 제안함' : '무승부 제안';
  dr.classList.toggle('hot', on && G.online.draw === G.opp);
  $('#btn-undo').disabled = !live || G.game.history().length === 0 || !G.game.history({ verbose: true }).some((m) => m.color === G.my);
  $('#btn-hint').disabled = !myTurn;
  $('#btn-draw').disabled = !live || G.game.history().length < 2 || (on && G.online.draw === G.my);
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
    const flag = G.online ? null : G.clock.check();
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
        if (left <= 0 && !G.online) endGame(null, '첫 수를 30초 안에 두지 않아 대국이 취소되었습니다', { aborted: true });
      } else banner.hidden = true;
    } else banner.hidden = true;
    // 10초 미만 초 소리 (내 시계)
    if (G.clock.timed && G.clock.running === G.my) {
      const ms = G.clock.get(G.my);
      if (ms < 10000) { const s = Math.ceil(ms / 1000); if (s !== lastTickSec) { lastTickSec = s; sfx.tick(); } }
    }
    updateClocks();
  }
  if (G && G.online) renderNetBanner();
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
  // 대국 중에는 아래쪽 내 시계를 가리지 않게 판 위쪽에 띄움
  t.classList.toggle('in-game', $('#scr-game').classList.contains('active'));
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
  if (G.online) {
    const r = await net.draw(G.online.id);
    if (r.error) toast(r.message || '무승부를 제안하지 못했어요');
    else if (!r.accepted) { toast('무승부를 제안했습니다'); G.online.draw = G.my; renderButtons(); }
    return;
  }
  const ev = G.evals.length ? G.evals[G.evals.length - 1] : 0;
  if (botAcceptsDraw(G.game, ev)) { toast(`${G.bot.name}이(가) 무승부를 받아들였습니다`); endGame(null, '무승부 합의'); }
  else toast(`${G.bot.name}이(가) 무승부를 거절했습니다`);
});

$('#btn-resign').addEventListener('click', async () => {
  if (!G || G.over) return;
  if (!(await confirmBox('정말 기권할까요?'))) return;
  if (G.online) { if (!G.over) net.resign(G.online.id); return; }
  endGame(G.opp, '기권');
});

$('#btn-leave').addEventListener('click', async () => {
  if (G && G.online) return leaveOnline();
  if (G && !G.over && G.game.history().length > 0) { if (!(await confirmBox('대국을 그만두고 나갈까요? (기권 처리)'))) return; endGame(G.opp, '기권'); $('#modal-end').hidden = true; }
  token++; engine.stop();
  renderBotGrid(); renderSetup(); show('bots');
});

const rematch = () => (G && G.online ? onlineRematch() : newGame({ swapColor: true }));
const newBot = () => {
  if (G && G.online) return onlineNewOpponent();
  $('#modal-end').hidden = true; renderBotGrid(); renderSetup(); show('bots');
};
function openPgn() {
  const g = G.game;
  const tc = G.tc.base ? `${G.tc.base * 60}+${G.tc.inc}` : '-';
  const d = G.startedAt;
  const oppName = G.online ? G.bot.name : `${G.bot.name} (봇 ${G.bot.rating})`;
  const event = G.online ? `체크메이트 저니 온라인 (${G.online.kind === 'quick' ? '퀵 매치' : '룸'} · ${MODE_KO[G.online.mode]}${G.online.rated ? '' : ' · 친선'})` : '체크메이트 저니 봇 매칭';
  const headers = { Event: event, Site: location.host, Date: `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getDate()).padStart(2, '0')}`,
    White: G.my === 'w' ? myName() : oppName, Black: G.my === 'b' ? myName() : oppName, Result: G.over ? G.over.result : '*', TimeControl: tc };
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
// 대국이 끝난 뒤 '나가기': 봇은 봇 선택, 퀵 매치는 온라인 로비, 방 대국은 방에서 나가 방 찾기로
async function exitGame() {
  $('#modal-end').hidden = true;
  if (G && G.online) {
    const on = G.online;
    if (!G.over) { if (!(await confirmBox('대국을 그만두고 나갈까요? (기권 처리)'))) return; await net.resign(on.id); }
    if (on.kind === 'room' && inRoom()) { G = null; await leaveRoomToLobby(); return; }
    await net.leave(on.id);
    G = null;
    openLobby(on.kind === 'room' ? 'rooms' : 'quick');
    return;
  }
  token++; engine.stop();
  renderBotGrid(); renderSetup(); show('bots');
}
$('#btn-exit').addEventListener('click', exitGame);
$('#btn-exit2').addEventListener('click', exitGame);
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
  if ($('#scr-game').classList.contains('train')) bs -= 96;   // 휴대폰 테두리·상태줄·기보 줄 자리
  if ($('#scr-game').classList.contains('phone3d')) bs = Math.floor(bs * 0.78);   // 손에 든 폰: 주위 객실이 보이게 조금 작게
  bs = Math.max(240, Math.floor(bs / 8) * 8);
  document.documentElement.style.setProperty('--bs', bs + 'px');
  if (v3 && v3.ready && !v3.phoneMode) requestAnimationFrame(() => {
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
  renderAll, newGame, account: __account, openProfile, net,
};


// ================= 온라인 대국 =================
// 서버가 수·시계·끝 판정을 맡고, 화면은 서버가 보내는 값을 따른다.
function hex(h, s, l) {
  s /= 100; l /= 100;
  const k = (n) => (n + h / 30) % 12, a = s * Math.min(l, 1 - l);
  const f = (n) => Math.round(255 * (l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1))))).toString(16).padStart(2, '0');
  return '#' + f(0) + f(8) + f(4);
}
function nickColors(name) { let h = 0; for (const c of name) h = (h * 31 + c.codePointAt(0)) >>> 0; h %= 360; return [hex(h, 55, 68), hex((h + 25) % 360, 45, 36)]; }

function overText(o) {
  const opp = G.bot.name, mine = o.by === G.my;
  const t = {
    timeout: mine ? '시간 초과' : `${opp} 시간 초과`, resign: mine ? '기권' : `${opp} 기권`,
    abandon: mine ? '접속이 끊겨 60초 안에 돌아오지 못함' : `${opp} 접속 끊김 (60초 안에 돌아오지 않음)`,
    abort_left: mine ? '첫 수 전에 나가 대국이 취소되었습니다' : `${opp}이(가) 첫 수 전에 나가 대국이 취소되었습니다`,
    abort_disc: mine ? '첫 수 전에 접속이 끊겨 대국이 취소되었습니다' : `${opp}의 접속이 첫 수 전에 끊겨 대국이 취소되었습니다`,
    abort_first: mine ? '첫 수를 30초 안에 두지 않아 대국이 취소되었습니다' : `${opp}이(가) 첫 수를 30초 안에 두지 않아 대국이 취소되었습니다`,
  }[o.code];
  return t || o.reason;
}
function setOnlineClock(c) {
  const k = G.clock;
  k.ms.w = c.w; k.ms.b = c.b; k.flagged = null;
  k.running = c.running || null; k.stamp = performance.now();
  const now = performance.now();
  for (const col of ['w', 'b']) G.firstMove[col] = c.first && c.first[col] != null ? now + c.first[col] : null;
}

function buildOnline(s, { fresh = false } = {}) {
  token++; engine.stop();
  if (v3 && v3.ready) v3.cancelOpponent();
  const my = s.my, opp = my === 'w' ? 'b' : 'w';
  const op = my === 'w' ? s.black : s.white, mine = my === 'w' ? s.white : s.black;
  const keepView = G && G.online && G.online.id === s.id ? V.orientation : my;
  G = {
    online: { id: s.id, kind: s.kind, mode: s.mode, tc: s.tc, rated: s.rated, roomId: s.roomId, draw: s.draw, rematch: s.rematch || [],
      oppLeft: (s.left || []).includes(opp), oppDisc: s.oppDisc != null ? performance.now() + s.oppDisc : null, myInfo: mine, ratings: null, note: null },
    bot: { name: op.nick, rating: ratingText(op), color: nickColors(op.nick), online: true, country: op.country, avatar: op.avatar },
    tc: { id: s.tc, base: s.base / 60000, inc: s.inc / 1000 }, my, opp,
    game: new Chess(), startFen: new Chess().fen(), clock: new ChessClock(s.base, s.inc),
    snaps: [], over: null, viewPly: null, firstMove: { w: null, b: null }, evals: [], startedAt: new Date(), premove: null,
    hintUsed: 0, undoUsed: 0,
  };
  for (const u of s.moves) G.game.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });
  setOnlineClock(s.clock);
  $('#modal-end').hidden = true;
  V.setHint(null); V.select(null);
  V.setOrientation(keepView);
  if (v3) { v3.setOpponentColor(G.bot.color[1]); v3.setClockVisible(true); }
  $('#board').classList.toggle('nocoords', !settings.coords);
  show('game');
  applyScene();
  applyViewMode();
  if (s.over) setOnlineOver(s.over, { quiet: true });
  else { $('#actions-live').hidden = false; $('#actions-over').hidden = true; }
  renderAll({ animate: null });
  if (fresh) sfx.start();
}

function setOnlineOver(o, { quiet = false } = {}) {
  G.clock.pause();
  G.firstMove = { w: null, b: null };
  G.premove = null; V.setHint(null);
  G.over = { winner: o.winner, reason: overText(o), result: o.result, aborted: o.aborted, code: o.code };
  G.online.rated = o.rated;
  if (o.ratings) G.online.ratings = o.ratings;
  if (o.note) G.online.note = o.note;
  G.online.draw = null; G.online.oppDisc = null;
  V.select(null);
  renderAll({ animate: null });
  $('#actions-live').hidden = true; $('#actions-over').hidden = false;
  if (!quiet) sfx.end(o.aborted ? null : o.winner ? o.winner === G.my : null);
  setTimeout(() => showEndModal(), quiet ? 0 : 450);
}

function renderEndRating() {
  const el = $('#end-rating'), note = $('#end-note');
  note.hidden = true;
  if (!G.online) { el.textContent = '레이팅 변화 없음 · 봇 매칭'; el.className = 'end-rating'; return; }
  const o = G.over, on = G.online;
  el.className = 'end-rating';
  if (o.aborted) el.textContent = '대국 취소 · 레이팅 변화 없음';
  else if (!on.rated) el.textContent = on.note ? '레이팅 변화 없음' : '친선 대국 · 레이팅 변화 없음';
  else if (!on.ratings) el.textContent = '레이팅 계산 중…';
  else {
    const r = on.ratings[G.my];
    el.textContent = `${MODE_KO[on.mode]} 레이팅 ${r.before} → ${r.after}${r.provisional ? '?' : ''} (${r.delta >= 0 ? '+' : ''}${r.delta})`;
    el.classList.add(r.delta > 0 ? 'up' : r.delta < 0 ? 'down' : 'same');
  }
  if (on.note) { note.textContent = on.note; note.hidden = false; }
}
function renderEndButtons() {
  const on = G && G.online;
  const rm = [$('#btn-rematch'), $('#btn-rematch2')], nb = [$('#btn-newbot'), $('#btn-newbot2')];
  if (!on) { rm.forEach((b) => { b.textContent = '재대국'; b.disabled = false; b.classList.remove('hot'); }); nb.forEach((b) => { b.textContent = '새 상대'; }); return; }
  const mine = on.rematch.includes(G.my), theirs = on.rematch.includes(G.opp);
  rm.forEach((b) => {
    b.disabled = on.oppLeft;
    b.textContent = on.oppLeft ? '상대가 나감' : mine ? '재대국 요청함 (취소)' : theirs ? '재대국 수락' : '재대국';
    b.classList.toggle('hot', theirs && !mine && !on.oppLeft);
  });
  const room = on.kind === 'room', host = room && inRoom() && inRoom().youAreHost;
  nb.forEach((b) => { b.textContent = !room ? '새 상대' : host ? '방으로' : '방 나가기'; });
}

async function sendOnlineMove(res) {
  const id = G.online.id, ply = G.game.history().length - 1;
  const r = await net.move(id, res.lan, ply);
  if (!r.error || !G || !G.online || G.online.id !== id) return;
  if (r.error === 'flag') return;   // 시간패는 곧 game:end로 옴
  const st = r.state || (await net.hello()).game;
  if (st && st.id === id) buildOnline(st);
  toast('수를 서버에 보내지 못해 대국 상태를 서버와 다시 맞췄습니다');
}

// 프리무브
function setPremove(from, to) {
  if (!premoveOK()) return;
  G.premove = { from, to };
  V.select(null);
  V.setHint(from, to);
  sfx.move();
}
function cancelPremove() { if (G && G.premove) { G.premove = null; V.setHint(null); renderAll({ animate: null }); } }
function tryPremove() {
  if (!G || !G.premove || G.over || G.game.turn() !== G.my) return;
  const p = G.premove; G.premove = null; V.setHint(null);
  const ok = G.game.moves({ square: p.from, verbose: true }).find((m) => m.to === p.to);
  if (!ok) { renderAll({ animate: null }); return; }
  const piece = G.game.get(p.from);
  const promo = piece && piece.type === 'p' && (p.to[1] === '8' || p.to[1] === '1');
  applyMove({ from: p.from, to: p.to, promotion: promo ? 'q' : undefined });
}
$('#board').addEventListener('contextmenu', (e) => { if (G && G.premove) { e.preventDefault(); cancelPremove(); } });
$('#view3d').addEventListener('contextmenu', (e) => { if (G && G.premove) { e.preventDefault(); cancelPremove(); } });
window.addEventListener('keydown', (e) => { if (e.key === 'Escape') cancelPremove(); });

// 상대 접속 끊김·내 연결 끊김 안내
function renderNetBanner() {
  const b = $('#net-banner');
  if (!$('#scr-game').classList.contains('active') || G.over) { b.hidden = true; return; }
  let t = '';
  if (!net.connected) t = '서버 연결이 끊겼어요 · 다시 연결하는 중… (60초 안에 돌아오면 대국이 이어집니다)';
  else if (G.online.oppDisc) t = `${G.bot.name} 접속 끊김 · ${Math.max(0, Math.ceil((G.online.oppDisc - performance.now()) / 1000))}초 안에 돌아오지 않으면 승리`;
  b.hidden = !t;
  if (t && b.textContent !== t) b.textContent = t;
}

const onlineHandlers = {
  isLive: () => !!(G && G.online && !G.over),
  start(s) { buildOnline(s, { fresh: true }); },
  sync(s) {
    // 다시 연결됐을 때: 진행 중이면 대국 화면으로, 이미 보고 있는 대국이면 서버 상태로 맞춤
    if (G && G.online && G.online.id === s.id && !s.over && G.game.history().length === s.moves.length) { setOnlineClock(s.clock); G.online.oppDisc = s.oppDisc != null ? performance.now() + s.oppDisc : null; return; }
    if (s.over && !(G && G.online && G.online.id === s.id)) return;   // 끝난 대국은 보던 중이 아니면 다시 열지 않음
    buildOnline(s);
  },
  move(d) {
    if (!G || !G.online || d.id !== G.online.id) return;
    const n = G.game.history().length;
    G.online.draw = d.draw;
    if (d.ply <= n) { setOnlineClock(d.clock); renderButtons(); return; }   // 내가 둔 수가 서버에서 확인됨
    if (d.ply !== n + 1) { net.hello().then((h) => h.game && buildOnline(h.game)); return; }
    const u = d.uci;
    const res = applyMove({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }, { remote: true });
    if (!res) { net.hello().then((h) => h.game && buildOnline(h.game)); return; }
    setOnlineClock(d.clock);
    // 3D: 상대 손이 놓인 자리로 갔다가 시계를 누르는 모양만 (시간에는 영향 없음)
    if (use3d()) v3.opponentReach(u.slice(2, 4), u.slice(2, 4)).then(() => v3.opponentFinish(true)).catch(() => {});
    tryPremove();
  },
  end(d) {
    if (!G || !G.online || d.id !== G.online.id) return;
    if (d.clock) setOnlineClock(d.clock);
    setOnlineOver(d.over);
  },
  ratings(d) {
    if (!G || !G.online || d.id !== G.online.id) return;
    if (d.ratings) G.online.ratings = d.ratings;
    else { G.online.rated = false; G.online.note = d.note || null; }
    if (G.over) renderEndRating();
  },
  drawOffered(d) {
    if (!G || !G.online || d.id !== G.online.id || G.over) return;
    G.online.draw = d.by;
    renderButtons();
    if (d.by === G.opp) toast(`${G.bot.name}이(가) 무승부를 제안했습니다`, [
      { label: '수락', fn: () => { if (G && G.online && !G.over) net.draw(G.online.id); } },
      { label: '거절', fn: () => { if (G && G.online && !G.over) { net.declineDraw(G.online.id); G.online.draw = null; renderButtons(); } } },
    ]);
  },
  drawDeclined(d) {
    if (!G || !G.online || d.id !== G.online.id) return;
    G.online.draw = null; renderButtons();
    if (d.by === G.opp) toast(`${G.bot.name}이(가) 무승부를 거절했습니다`);
  },
  rematchOffered(d) {
    if (!G || !G.online || d.id !== G.online.id) return;
    if (!G.online.rematch.includes(d.by)) G.online.rematch.push(d.by);
    renderEndButtons();
    if (d.by === G.opp) toast(`${G.bot.name}이(가) 재대국을 원합니다`);
  },
  rematchCancelled(d) {
    if (!G || !G.online || d.id !== G.online.id) return;
    G.online.rematch = G.online.rematch.filter((c) => c !== d.by);
    renderEndButtons();
  },
  oppLeft(d) {
    if (!G || !G.online || d.id !== G.online.id) return;
    G.online.oppLeft = true; G.online.rematch = [];
    renderEndButtons();
    if ($('#scr-game').classList.contains('active')) toast(`${G.bot.name}이(가) 나갔습니다`);
  },
  oppDisc(d) { if (G && G.online && d.id === G.online.id && !G.over) G.online.oppDisc = performance.now() + d.left; },
  oppBack(d) { if (G && G.online && d.id === G.online.id) { G.online.oppDisc = null; toast(`${G.bot.name}이(가) 다시 접속했습니다`); } },
  roomClosed() { if (G && G.online && G.online.kind === 'room') { G.online.oppLeft = true; renderEndButtons(); } },
};

async function onlineRematch() {
  const on = G.online;
  if (!G.over || on.oppLeft) return;
  if (on.rematch.includes(G.my)) { await net.cancelRematch(on.id); on.rematch = on.rematch.filter((c) => c !== G.my); }
  else {
    const r = await net.rematch(on.id);
    if (r.error) { toast(r.message || '재대국을 요청하지 못했어요'); return; }
    if (r.waiting) { on.rematch.push(G.my); toast('재대국을 요청했습니다. 상대가 수락하면 색을 바꿔 시작합니다'); }
  }
  renderEndButtons();
}
async function onlineNewOpponent() {
  const on = G.online;
  $('#modal-end').hidden = true;
  if (on.kind === 'room') {
    if (inRoom() && inRoom().youAreHost && !on.oppLeft) { backToRoom(); return; }   // 호스트는 방 화면으로
    if (inRoom() && inRoom().youAreHost) { await net.leave(on.id); backToRoom() || openLobby('rooms'); return; }
    await net.leave(on.id); G = null; openLobby('rooms'); return;
  }
  await net.leave(on.id);
  const tc = on.tc; G = null;
  openLobby('quick');
  startQuick(tc);
}
async function leaveOnline() {
  const on = G.online;
  if (!G.over) {
    if (!(await confirmBox(G.game.history().length >= 2 ? '대국을 그만두고 나갈까요? (기권 처리)' : '대국을 그만두고 나갈까요? (첫 수 전이라 대국 취소)'))) return;
    await net.resign(on.id);
  }
  $('#modal-end').hidden = true;
  if (on.kind === 'room' && inRoom() && inRoom().youAreHost) { backToRoom() || openLobby('rooms'); return; }
  await net.leave(on.id);
  G = null;
  openLobby(on.kind === 'room' ? 'rooms' : 'quick');
}

function promptBox(text) {
  return new Promise((resolve) => {
    $('#prompt-text').textContent = text;
    $('#prompt-input').value = '';
    $('#modal-prompt').hidden = false;
    setTimeout(() => $('#prompt-input').focus(), 30);
    const done = (v) => { $('#modal-prompt').hidden = true; $('#prompt-yes').onclick = $('#prompt-no').onclick = $('#prompt-input').onkeydown = null; resolve(v); };
    $('#prompt-yes').onclick = () => done($('#prompt-input').value);
    $('#prompt-no').onclick = () => done(null);
    $('#prompt-input').onkeydown = (e) => { if (e.key === 'Enter') done($('#prompt-input').value); };
  });
}

initOnline({ ui: { show, toast, prompt: promptBox, avatar: (n) => userAvatar(n) }, game: onlineHandlers });
setProfileUpdater(updateProfile);
$('#btn-online').addEventListener('click', () => { unlockAudio(); openLobby(); });

// 계정 확인 후 홈으로 (처음이면 닉네임·실력 고르는 화면). 서버에 붙어 진행 중인 온라인 대국이 있으면 이어서
initAccount({
  show, toast, confirm: confirmBox, prompt: promptBox,
  onReady: () => { show('home'); connectOnline(); },
  onReset: () => { token++; engine.stop(); if (v3 && v3.ready) v3.cancelOpponent(); G = null; disconnectOnline(); $('#modal-settings').hidden = true; $('#modal-end').hidden = true; },
});

// 온라인 로비의 '내 배경' 고르기
renderOnlineScenePick();
