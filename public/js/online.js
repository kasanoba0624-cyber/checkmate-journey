// 4단계: 온라인 — 서버 연결, 퀵 매치, 방 찾기·방 만들기·방 대기, 대국 이벤트를 대국 화면(main.js)에 넘김
import { io } from '/vendor/socket.io.esm.js';
import { me, ratingText, MODES, flagEl, userAvatar, openProfile } from './account.js';

const $ = (s) => document.querySelector(s);
const QUICK = {
  bullet: ['1+0', '1+1', '2+1'],
  blitz: ['3+0', '3+2', '5+0'],
  rapid: ['10+0', '10+5', '15+10'],
};
const DEFAULT_TC = { bullet: '1+0', blitz: '3+2', rapid: '10+0' };
export const MODE_KO = { bullet: '불렛', blitz: '블리츠', rapid: '래피드' };
export const modeOfTc = (tc) => Object.keys(QUICK).find((m) => QUICK[m].includes(tc));
const ls = { get(k, d) { try { const v = localStorage.getItem('cj.' + k); return v == null ? d : JSON.parse(v); } catch { return d; } }, set(k, v) { try { localStorage.setItem('cj.' + k, JSON.stringify(v)); } catch { /* */ } } };

let sock = null, ui = null, G = null;      // G: 대국 화면 쪽 콜백
let state = { queue: null, room: null, lobby: false, rooms: [] };
let quickTc = ls.get('quickTc', '3+2');

const ask = (ev, data = {}) => new Promise((res) => {
  if (!sock || !sock.connected) return res({ error: 'offline', message: '서버에 연결되어 있지 않아요' });
  sock.timeout(10000).emit(ev, data, (err, r) => res(err ? { error: 'timeout', message: '서버 응답이 없어요' } : (r || {})));
});

// ---------- 연결 ----------
export function initOnline(opts) {
  ui = opts.ui; G = opts.game;
  renderQuick();
}
export function connectOnline() {
  if (sock) return;
  let key = null; try { key = localStorage.getItem('cj.deviceKey'); } catch { /* */ }
  if (!key) return;
  sock = io({ auth: { key }, transports: ['websocket', 'polling'], reconnectionDelay: 800, reconnectionDelayMax: 4000 });
  sock.on('p', (t, cb) => cb && cb());
  sock.on('connect', async () => {
    setConn(true);
    const h = await ask('hello');
    if (h.game && !(h.game.left || []).includes(h.game.my)) G.sync(h.game);
    if (h.room) { state.room = h.room; if (!h.game || h.game.over) renderRoom(); }
    else state.room = null;
    if (h.queue) { state.queue = { tc: h.queue.tc, since: performance.now() - h.queue.waited }; showSearching(); }
    else if (state.queue) { // 연결이 끊긴 사이 대기열에서 빠졌으면 다시 넣음
      const tc = state.queue.tc; state.queue = null; startQuick(tc);
    }
    if (state.lobby) ask('rooms:watch').then((r) => { if (r.rooms) { state.rooms = r.rooms; renderRooms(); } });
  });
  sock.on('disconnect', () => setConn(false));
  sock.on('connect_error', (e) => {
    setConn(false);
    if (e && e.message === 'no_account') { sock.disconnect(); sock = null; }
  });
  sock.on('game:start', (s) => { state.queue = null; hideSearching(); G.start(s); });
  sock.on('game:move', (d) => G.move(d));
  sock.on('game:end', (d) => G.end(d));
  sock.on('game:ratings', (d) => G.ratings(d));
  sock.on('game:draw', (d) => G.drawOffered(d));
  sock.on('game:draw:declined', (d) => G.drawDeclined(d));
  sock.on('game:rematch', (d) => G.rematchOffered(d));
  sock.on('game:rematch:cancel', (d) => G.rematchCancelled(d));
  sock.on('game:opp:left', (d) => G.oppLeft(d));
  sock.on('game:opp:disc', (d) => G.oppDisc(d));
  sock.on('game:opp:back', (d) => G.oppBack(d));
  sock.on('profile', (d) => opts_updateProfile(d.profile));
  sock.on('rooms:list', (list) => { state.rooms = list; renderRooms(); });
  sock.on('room:state', (r) => { state.room = r; if (r.state === 'waiting' || r.state === 'countdown') renderRoom(); });
  sock.on('room:closed', (d) => {
    const wasIn = state.room && state.room.id === d.id;
    state.room = null;
    if (wasIn) { ui.toast(d.why || '방이 닫혔습니다'); if ($('#scr-room').classList.contains('active')) openLobby('rooms'); G.roomClosed && G.roomClosed(d); }
  });
}
let opts_updateProfile = () => {};
export function setProfileUpdater(fn) { opts_updateProfile = fn; }
function setConn(on) {
  for (const el of document.querySelectorAll('.conn-state')) { el.textContent = on ? '서버 연결됨' : '연결 중…'; el.classList.toggle('ok', on); }
}

// 대국 화면에서 쓰는 서버 요청
export const net = {
  move: (id, uci, ply) => ask('game:move', { id, uci, ply }),
  resign: (id) => ask('game:resign', { id }),
  draw: (id) => ask('game:draw', { id }),
  declineDraw: (id) => ask('game:draw:decline', { id }),
  rematch: (id) => ask('game:rematch', { id }),
  cancelRematch: (id) => ask('game:rematch:cancel', { id }),
  leave: (id) => ask('game:leave', { id }),
  hello: () => ask('hello'),
  get connected() { return !!(sock && sock.connected); },
};

// ---------- 온라인 로비 ----------
export function openLobby(tab = ls.get('onlineTab', 'quick')) {
  connectOnline();
  ui.show('online');
  setTab(tab);
}
function setTab(tab) {
  ls.set('onlineTab', tab);
  document.querySelectorAll('.ol-tab').forEach((b) => b.classList.toggle('sel', b.dataset.tab === tab));
  $('#ol-quick').hidden = tab !== 'quick';
  $('#ol-rooms').hidden = tab !== 'rooms';
  $('#ol-ranks').hidden = tab !== 'ranks';
  if (tab === 'rooms') watchRooms(); else unwatchRooms();
  if (tab === 'quick') renderQuick();
  if (tab === 'ranks') loadRanks();
  refreshCount();
}

// ---------- 접속자 수 ----------
let countTimer = null;
async function refreshCount() {
  clearTimeout(countTimer);
  if (!$('#scr-online').classList.contains('active')) return;
  try { const r = await (await fetch('/api/online-count')).json(); $('#online-count').textContent = `접속 중 ${r.online.toLocaleString('ko-KR')}명`; } catch { /* */ }
  countTimer = setTimeout(refreshCount, 20000);
}

// ---------- 순위표 (사람과 AI가 함께) ----------
let rankMode = ls.get('rankMode', 'blitz');
async function loadRanks() {
  const chips = $('#rank-modes'); chips.innerHTML = '';
  for (const m of MODES) {
    const b = document.createElement('button'); b.className = 'chip' + (m.id === rankMode ? ' sel' : ''); b.textContent = m.label;
    b.addEventListener('click', () => { rankMode = m.id; ls.set('rankMode', m.id); loadRanks(); });
    chips.appendChild(b);
  }
  const box = $('#rank-list');
  box.innerHTML = '<div class="room-empty">불러오는 중…</div>';
  let key = null; try { key = localStorage.getItem('cj.deviceKey'); } catch { /* */ }
  let d;
  try { d = await (await fetch('/api/leaderboard?mode=' + rankMode, { headers: key ? { authorization: 'Bearer ' + key } : {} })).json(); }
  catch { box.innerHTML = '<div class="room-empty">순위표를 불러오지 못했어요</div>'; return; }
  $('#rank-me').textContent = d.me ? `내 순위 ${d.me.rank.toLocaleString('ko-KR')}위 / ${d.total.toLocaleString('ko-KR')}명 · ${d.me.rating}` : `${MODE_KO[rankMode]} 온라인 대국을 10판 이상 두면 순위에 올라갑니다`;
  box.innerHTML = '';
  for (const e of d.entries) {
    const row = document.createElement('button');
    row.className = 'rank-row' + (e.me ? ' me' : '') + (e.rank <= 3 ? ' top' + e.rank : '');
    row.innerHTML = '<span class="rk"></span><span class="rk-av"></span><span class="rk-name"></span><span class="rk-games"></span><span class="rk-rating"></span>';
    row.querySelector('.rk').textContent = e.rank;
    row.querySelector('.rk-av').appendChild(userAvatar(e.nick, 'mini', e.avatar));
    const nm = row.querySelector('.rk-name');
    const t = document.createElement('span'); t.textContent = e.nick; nm.appendChild(t);
    if (e.country) nm.appendChild(flagEl(e.country));
    if (e.online) { const dot = document.createElement('i'); dot.className = 'on-dot'; dot.title = '접속 중'; nm.appendChild(dot); }
    row.querySelector('.rk-games').textContent = `${e.games.toLocaleString('ko-KR')}판`;
    row.querySelector('.rk-rating').textContent = e.rating;
    row.addEventListener('click', () => openProfile(e.nick, 'online'));
    box.appendChild(row);
  }
}
document.querySelectorAll('.ol-tab').forEach((b) => b.addEventListener('click', () => setTab(b.dataset.tab)));
$('#ol-back').addEventListener('click', () => { unwatchRooms(); ui.show('home'); });

function renderQuick() {
  const box = $('#ol-modes');
  if (!box) return;
  box.innerHTML = '';
  const p = me();
  for (const m of MODES) {
    const col = document.createElement('div');
    col.className = 'qm-col' + (QUICK[m.id].includes(quickTc) ? ' sel' : '');
    col.innerHTML = '<div class="qm-head"><span class="qm-mode"></span><span class="qm-rating"></span></div><div class="qm-times"></div>';
    col.querySelector('.qm-mode').textContent = m.label;
    col.querySelector('.qm-rating').textContent = p ? ratingText(p.ratings[m.id]) : '';
    for (const tc of QUICK[m.id]) {
      const b = document.createElement('button');
      b.className = 'chip qm-chip' + (tc === quickTc ? ' sel' : '');
      b.textContent = tc;
      b.addEventListener('click', () => { quickTc = tc; ls.set('quickTc', tc); renderQuick(); });
      col.querySelector('.qm-times').appendChild(b);
    }
    box.appendChild(col);
  }
  $('#qm-go').textContent = `${MODE_KO[modeOfTc(quickTc)]} ${quickTc} 상대 찾기`;
}
$('#qm-go').addEventListener('click', () => startQuick(quickTc));

export async function startQuick(tc) {
  connectOnline();
  state.queue = { tc, since: performance.now() };
  showSearching();
  const r = await ask('queue:join', { tc });
  if (r.error) { state.queue = null; hideSearching(); ui.toast(r.message || '상대 찾기를 시작하지 못했어요'); }
}
let searchTimer = null;
function showSearching() {
  if (!state.queue) return;
  const tc = state.queue.tc;
  if (!$('#scr-online').classList.contains('active') && !$('#scr-game').classList.contains('active')) ui.show('online');
  $('#search-what').textContent = `${MODE_KO[modeOfTc(tc)]} ${tc}`;
  const p = me(), m = modeOfTc(tc);
  $('#search-rating').textContent = p ? `내 ${MODE_KO[m]} 레이팅 ${ratingText(p.ratings[m])}` : '';
  $('#searching').hidden = false;
  clearInterval(searchTimer);
  const tick = () => {
    if (!state.queue) return;
    const s = Math.floor((performance.now() - state.queue.since) / 1000);
    $('#search-time').textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  };
  tick(); searchTimer = setInterval(tick, 250);
}
function hideSearching() { $('#searching').hidden = true; clearInterval(searchTimer); }
$('#search-cancel').addEventListener('click', async () => { state.queue = null; hideSearching(); await ask('queue:leave'); });

// ---------- 방 찾기 ----------
async function watchRooms() {
  state.lobby = true;
  connectOnline();
  const r = await ask('rooms:watch');
  if (r.rooms) { state.rooms = r.rooms; renderRooms(); }
  else renderRooms(r.message);
}
function unwatchRooms() { if (state.lobby) { state.lobby = false; ask('rooms:unwatch'); } }
function renderRooms(err) {
  const box = $('#room-list');
  if (!box) return;
  box.innerHTML = '';
  if (err) { box.innerHTML = '<div class="room-empty"></div>'; box.firstChild.textContent = err; return; }
  if (!state.rooms.length) { box.innerHTML = '<div class="room-empty">지금 열린 방이 없어요. 방을 만들어 상대를 기다려 보세요.</div>'; return; }
  for (const r of state.rooms) {
    const el = document.createElement('button');
    el.className = 'room-item';
    el.innerHTML = `<div class="ri-main"><div class="ri-name"><span class="ri-lock" hidden>🔒</span><span class="ri-title"></span></div>
      <div class="ri-host"><span class="ri-nick"></span> <span class="ri-r"></span></div></div>
      <div class="ri-side"><span class="ri-tc"></span><span class="ri-rated"></span></div>`;
    el.querySelector('.ri-lock').hidden = !r.locked;
    el.querySelector('.ri-title').textContent = r.name;
    el.querySelector('.ri-nick').textContent = r.host.nick;
    if (r.host.country) el.querySelector('.ri-nick').appendChild(flagEl(r.host.country));
    el.querySelector('.ri-r').textContent = ratingText(r.host);
    el.querySelector('.ri-tc').textContent = `${MODE_KO[r.mode]} ${r.tc}`;
    const rb = el.querySelector('.ri-rated'); rb.textContent = r.rated ? '반영' : '친선'; rb.classList.add(r.rated ? 'rated' : 'friendly');
    el.addEventListener('click', () => joinRoom(r));
    box.appendChild(el);
  }
}
async function joinRoom(r) {
  let password = '';
  if (r.locked) {
    password = await ui.prompt(`'${r.name}' 방의 비밀번호`);
    if (password == null) return;
  }
  const res = await ask('room:join', { id: r.id, password });
  if (res.error) { ui.toast(res.message || '들어가지 못했어요'); return; }
  unwatchRooms();
  state.room = res.room;
  renderRoom();
}

// ---------- 방 만들기 ----------
const roomForm = { tc: ls.get('roomTc', '3+2'), color: 'r', rated: true };
function renderRoomForm() {
  const tcs = $('#rc-times'); tcs.innerHTML = '';
  for (const m of MODES) {
    const g = document.createElement('div'); g.className = 'rc-group';
    g.innerHTML = '<span class="rc-mode"></span>';
    g.querySelector('.rc-mode').textContent = m.label;
    for (const tc of QUICK[m.id]) {
      const b = document.createElement('button'); b.className = 'chip' + (tc === roomForm.tc ? ' sel' : ''); b.textContent = tc;
      b.addEventListener('click', () => { roomForm.tc = tc; ls.set('roomTc', tc); renderRoomForm(); });
      g.appendChild(b);
    }
    tcs.appendChild(g);
  }
  const chips = (el, items, key) => {
    el.innerHTML = '';
    for (const [v, label] of items) {
      const b = document.createElement('button'); b.className = 'chip' + (roomForm[key] === v ? ' sel' : ''); b.textContent = label;
      b.addEventListener('click', () => { roomForm[key] = v; renderRoomForm(); });
      el.appendChild(b);
    }
  };
  chips($('#rc-color'), [['w', '백'], ['b', '흑'], ['r', '무작위']], 'color');
  chips($('#rc-rated'), [[true, '반영'], [false, '친선']], 'rated');
}
$('#btn-room-create').addEventListener('click', () => {
  const p = me();
  $('#rc-name').value = '';
  $('#rc-name').placeholder = p ? `${p.nickname}의 방` : '방 이름';
  $('#rc-pw').value = '';
  $('#rc-error').hidden = true;
  renderRoomForm();
  $('#modal-room').hidden = false;
});
$('#rc-cancel').addEventListener('click', () => { $('#modal-room').hidden = true; });
$('#rc-go').addEventListener('click', async () => {
  const btn = $('#rc-go'); btn.disabled = true;
  const r = await ask('room:create', { name: $('#rc-name').value, tc: roomForm.tc, color: roomForm.color, rated: roomForm.rated, password: $('#rc-pw').value });
  btn.disabled = false;
  if (r.error) { $('#rc-error').textContent = r.message || '방을 만들지 못했어요'; $('#rc-error').hidden = false; return; }
  $('#modal-room').hidden = true;
  unwatchRooms();
  state.room = r.room;
  renderRoom();
});

// ---------- 방 대기 화면 ----------
let cdTimer = null;
function renderRoom() {
  const r = state.room;
  if (!r) return;
  if (!$('#scr-game').classList.contains('active') || !G.isLive()) ui.show('room');
  $('#rm-name').textContent = r.name;
  $('#rm-info').textContent = `${MODE_KO[r.mode]} ${r.tc} · ${r.rated ? '레이팅 반영' : '친선'} · 호스트 색: ${{ w: '백', b: '흑', r: '무작위' }[r.color]}${r.locked ? ' · 🔒 비밀번호' : ''}`;
  const seat = (el, p, label) => {
    el.innerHTML = '';
    const l = document.createElement('div'); l.className = 'seat-label'; l.textContent = label; el.appendChild(l);
    if (p) {
      el.appendChild(userAvatar(p.nick, '', p.avatar));
      const n = document.createElement('div'); n.className = 'seat-name'; n.textContent = p.nick;
      if (p.country) n.appendChild(flagEl(p.country));
      const rr = document.createElement('div'); rr.className = 'seat-rating'; rr.textContent = `${MODE_KO[r.mode]} ${ratingText(p)}`;
      el.append(n, rr);
      el.classList.remove('empty');
    } else {
      const w = document.createElement('div'); w.className = 'seat-wait'; w.textContent = '상대를 기다리는 중…'; el.appendChild(w);
      el.classList.add('empty');
    }
  };
  seat($('#rm-host'), r.host, '호스트');
  seat($('#rm-guest'), r.guest, '상대');
  const cd = $('#rm-countdown');
  clearInterval(cdTimer);
  if (r.state === 'countdown' && r.startsIn != null) {
    const end = performance.now() + r.startsIn;
    const tick = () => { const s = Math.max(0, Math.ceil((end - performance.now()) / 1000)); cd.textContent = s > 0 ? `${s}초 뒤 시작` : '시작!'; };
    tick(); cdTimer = setInterval(tick, 100);
    cd.hidden = false;
  } else { cd.hidden = true; }
  $('#rm-hint').textContent = r.youAreHost ? (r.guest ? '' : '방 찾기 목록에 이 방이 보입니다. 누군가 들어오면 3초 뒤 대국이 시작됩니다.') : '';
}
$('#rm-leave').addEventListener('click', async () => {
  await ask('room:leave');
  state.room = null;
  clearInterval(cdTimer);
  openLobby('rooms');
});

export function inRoom() { return state.room; }
export async function leaveRoomToLobby() { await ask('room:leave'); state.room = null; openLobby('rooms'); }
export function backToRoom() { if (state.room) { renderRoom(); return true; } return false; }

// 계정 초기화 뒤: 연결과 화면 상태를 처음으로
export function disconnectOnline() {
  if (sock) { sock.removeAllListeners(); sock.disconnect(); sock = null; }
  state = { queue: null, room: null, lobby: false, rooms: [] };
  hideSearching();
}
