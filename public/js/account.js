// 3단계: 계정 — 처음 접속(닉네임·시작 실력), 이어하기 코드, 프로필, 홈의 내 정보
// 비밀번호가 없으므로 처음 닉네임을 정할 때 받은 '기기 키'를 브라우저에 저장해 두고
// 이 키로 클라우드(Firestore)의 내 데이터를 찾는다.
const $ = (s) => document.querySelector(s);
const KEY = 'cj.deviceKey', CACHE = 'cj.profile';
export const MODES = [
  { id: 'bullet', label: '불렛' },
  { id: 'blitz', label: '블리츠' },
  { id: 'rapid', label: '래피드' },
];
// 그래프 색: 3개 계열, 어두운 배경에서 색약 구분·대비 검사 통과 (dataviz validate_palette)
const SERIES = { bullet: '#338ced', blitz: '#e76624', rapid: '#00a888' };
const LEVELS = [
  { id: 0, label: '체스 초짜입니다', rating: 400, desc: '규칙을 막 배웠어요' },
  { id: 1, label: '기초를 알고 있습니다', rating: 800, desc: '기물 움직임과 체크메이트는 알아요' },
  { id: 2, label: '중수쯤 됩니다', rating: 1200, desc: '오프닝 몇 개와 기본 전술을 써요' },
  { id: 3, label: '꽤 잘하는 편입니다', rating: 1600, desc: '전술·엔드게임에 자신 있어요' },
  { id: 4, label: '그랜드마스터급입니다', rating: 2200, desc: '대회에서 두어 봤어요' },
];

const ls = {
  get(k) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch { /* 저장소 없음 */ } },
  del(k) { try { localStorage.removeItem(k); } catch { /* */ } },
};

let profile = null;        // 내 프로필 (서버 기준, 끊겼을 때는 마지막 저장본)
let online = false;        // 서버와 연결됐는지
let storage = null;        // { storage: 'firestore'|'local', persistent }
let ui = null;             // { show, toast, onReady }

export const me = () => profile;
export const myName = () => (profile ? profile.nickname : '나');
export function modeOf(tc) {
  if (!tc || !tc.base) return null;
  return tc.base <= 2 ? 'bullet' : tc.base <= 5 ? 'blitz' : 'rapid';
}
export function ratingText(r) { return r ? `${r.rating}${r.provisional ? '?' : ''}` : ''; }

// ---------- 서버 호출 ----------
async function api(method, path, body) {
  const key = ls.get(KEY);
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 15000);
  try {
    const r = await fetch('/api' + path, {
      method, signal: ctl.signal,
      headers: { 'content-type': 'application/json', ...(key ? { authorization: 'Bearer ' + key } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
    let j = {}; try { j = await r.json(); } catch { /* */ }
    return { status: r.status, ...j };
  } catch (e) {
    return { status: 0, error: 'network', message: '서버에 연결하지 못했어요' };
  } finally { clearTimeout(timer); }
}
function setProfile(p) { profile = p; ls.set(CACHE, JSON.stringify(p)); renderHomeUser(); }
export function updateProfile(p) { if (p) setProfile(p); }

// ---------- 아바타 ----------
function hueOf(name) { let h = 0; for (const c of name) h = (h * 31 + c.codePointAt(0)) >>> 0; return h % 360; }
// 아바타: 그림(이모지) 아바타가 있으면 그것, 없으면 닉네임 첫 글자 기본 아바타
export function userAvatar(name, cls = '', avatar = null) {
  const d = document.createElement('div');
  d.className = 'avatar user ' + cls;
  if (avatar && avatar.e) {
    d.classList.add('pic');
    d.style.background = `radial-gradient(circle at 35% 30%, hsl(${avatar.h} 70% 82%), hsl(${(avatar.h + 30) % 360} 50% 52%))`;
    d.textContent = avatar.e;
    return d;
  }
  const h = hueOf(name || '?');
  d.style.background = `linear-gradient(145deg, hsl(${h} 55% 68%), hsl(${(h + 25) % 360} 45% 36%))`;
  d.textContent = [...(name || '?')][0].toUpperCase();
  return d;
}
// 국기: 나라 코드(KR) → 국기 이모지 (윈도우에서도 보이게 국기 글꼴을 씀)
export function flagText(cc) {
  if (!cc || !/^[A-Z]{2}$/.test(cc)) return '';
  return String.fromCodePoint(...[...cc].map((ch) => 0x1F1E6 + ch.charCodeAt(0) - 65));
}
export function flagEl(cc) {
  const s = document.createElement('span');
  s.className = 'flag';
  s.textContent = flagText(cc);
  s.title = cc || '';
  return s;
}

// ---------- 시작 ----------
export async function initAccount(opts) {
  ui = opts;
  const key = ls.get(KEY);
  const cached = ls.get(CACHE);
  if (key && cached) {
    // 저장해 둔 내 정보로 바로 홈을 보여 주고, 서버 값으로 곧바로 갱신
    try { profile = JSON.parse(cached); } catch { profile = null; }
    if (profile) { renderHomeUser(); ui.onReady(); }
  }
  const status = await api('GET', '/status');
  if (status.status === 200) storage = status;
  if (!key) return openWelcome();
  const r = await api('GET', '/me');
  if (r.status === 200) { online = true; setProfile(r.profile); if (!cached) ui.onReady(); return; }
  if (r.status === 401) {
    ls.del(KEY); ls.del(CACHE); profile = null; renderHomeUser();
    return openWelcome('이 기기에 저장된 계정을 찾지 못했어요. 닉네임을 새로 정하거나 이어하기 코드를 넣어 주세요.');
  }
  // 서버에 닿지 않음: 마지막으로 저장한 내 정보로 봇 대국은 계속할 수 있게
  if (profile) { ui.toast('서버에 연결하지 못해 저장된 정보로 시작합니다 (봇 대국은 그대로 가능)'); if (!cached) ui.onReady(); return; }
  openWelcome('서버에 연결하지 못했어요. 잠시 뒤에 다시 시도해 주세요.');
}

// ---------- 처음 접속 화면 ----------
let checkSeq = 0, nameOk = false, pickedLevel = null;
function openWelcome(msg = '') {
  $('#wel-error').textContent = msg;
  $('#wel-error').hidden = !msg;
  renderLevels();
  ui.show('welcome');
  setTimeout(() => $('#wel-name').focus(), 50);
}
function renderLevels() {
  const box = $('#wel-levels');
  box.innerHTML = '';
  for (const lv of LEVELS) {
    const b = document.createElement('button');
    b.className = 'level-btn';
    b.dataset.level = lv.id;
    b.disabled = !nameOk;
    b.innerHTML = '<span class="lv-label"></span><span class="lv-desc"></span>';
    b.querySelector('.lv-label').textContent = lv.label;
    b.querySelector('.lv-desc').textContent = lv.desc;
    b.addEventListener('click', () => askLevel(lv));
    box.appendChild(b);
  }
}
function setNameMsg(text, kind) {
  const m = $('#wel-name-msg');
  m.textContent = text; m.className = 'field-msg ' + (kind || '');
}
function setNameOk(v) {
  nameOk = v;
  document.querySelectorAll('.level-btn').forEach((b) => { b.disabled = !v; });
  $('#wel-levels').classList.toggle('waiting', !v);
}
let checkTimer = null;
$('#wel-name').addEventListener('input', () => {
  const name = $('#wel-name').value.trim();
  setNameOk(false);
  clearTimeout(checkTimer);
  if (!name) return setNameMsg('2~12자, 한글·영문·숫자와 _ . - 를 쓸 수 있어요');
  setNameMsg('확인하는 중…');
  const my = ++checkSeq;
  checkTimer = setTimeout(async () => {
    const r = await api('GET', '/nickname/check?name=' + encodeURIComponent(name));
    if (my !== checkSeq) return;
    if (r.status === 0) return setNameMsg(r.message, 'bad');
    if (r.available) { setNameMsg('쓸 수 있는 닉네임이에요', 'good'); setNameOk(true); }
    else setNameMsg(r.reason || r.message || '쓸 수 없는 닉네임이에요', 'bad');
  }, 280);
});
$('#wel-name').addEventListener('keydown', (e) => { if (e.key === 'Enter') e.preventDefault(); });

function askLevel(lv) {
  if (!nameOk) return;
  pickedLevel = lv;
  $('#lv-name').textContent = $('#wel-name').value.trim();
  $('#lv-pick').textContent = lv.label;
  $('#lv-rating').textContent = lv.rating;
  $('#lv-error').hidden = true;
  $('#lv-go').disabled = false;
  $('#modal-level').hidden = false;
}
$('#lv-back').addEventListener('click', () => { $('#modal-level').hidden = true; });
$('#lv-go').addEventListener('click', async () => {
  const btn = $('#lv-go');
  btn.disabled = true; btn.textContent = '만드는 중…';
  const r = await api('POST', '/register', { nickname: $('#wel-name').value.trim(), level: pickedLevel.id });
  btn.textContent = '이걸로 시작';
  if (r.status === 201) {
    ls.set(KEY, r.deviceKey);
    online = true;
    setProfile(r.profile);
    $('#modal-level').hidden = true;
    ui.onReady();
    ui.toast(`환영합니다, ${r.profile.nickname}님! 시작 레이팅은 ${pickedLevel.rating}입니다`);
    return;
  }
  btn.disabled = false;
  if (r.status === 409 || r.error === 'bad_name') {
    $('#modal-level').hidden = true;
    setNameOk(false); setNameMsg(r.message, 'bad'); $('#wel-name').focus();
    return;
  }
  $('#lv-error').textContent = r.message || '잠시 뒤에 다시 시도해 주세요';
  $('#lv-error').hidden = false;
});

// 이어하기 코드 입력 (다른 기기에서 하던 계정)
$('#wel-resume-toggle').addEventListener('click', () => {
  const p = $('#wel-resume');
  p.hidden = !p.hidden;
  if (!p.hidden) $('#wel-code').focus();
});
$('#wel-code').addEventListener('input', (e) => {
  // 입력하는 대로 대문자 + 4자리마다 하이픈
  const raw = e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 12);
  e.target.value = raw.match(/.{1,4}/g)?.join('-') || '';
  $('#wel-code-msg').textContent = '';
});
async function doResume() {
  const code = $('#wel-code').value;
  const btn = $('#wel-code-go');
  if (code.replace(/-/g, '').length !== 12) { $('#wel-code-msg').textContent = '코드는 12자리예요'; return; }
  btn.disabled = true;
  const r = await api('POST', '/resume', { code });
  btn.disabled = false;
  if (r.status === 200) {
    ls.set(KEY, r.deviceKey);
    online = true;
    setProfile(r.profile);
    ui.onReady();
    ui.toast(`${r.profile.nickname}님, 이어서 시작합니다`);
  } else $('#wel-code-msg').textContent = r.message || '맞는 이어하기 코드가 없어요';
}
$('#wel-code-go').addEventListener('click', doResume);
$('#wel-code').addEventListener('keydown', (e) => { if (e.key === 'Enter') doResume(); });

// ---------- 홈의 내 정보 ----------
function renderHomeUser() {
  const box = $('#home-user');
  if (!profile) { box.hidden = true; return; }
  box.hidden = false;
  box.innerHTML = '';
  box.appendChild(userAvatar(profile.nickname, '', profile.avatar));
  const t = document.createElement('div');
  t.className = 'hu-text';
  const n = document.createElement('div'); n.className = 'hu-name'; n.textContent = profile.nickname;
  if (profile.country) n.appendChild(flagEl(profile.country));
  const rr = document.createElement('div'); rr.className = 'hu-ratings';
  for (const m of MODES) {
    const s = document.createElement('span');
    s.innerHTML = '<i></i><b></b>';
    s.querySelector('i').textContent = m.label;
    s.querySelector('b').textContent = ratingText(profile.ratings[m.id]);
    rr.appendChild(s);
  }
  t.append(n, rr);
  box.appendChild(t);
}
$('#home-user').addEventListener('click', () => openProfile());

// ---------- 프로필 ----------
const fmtDate = (t) => { const d = new Date(t); return `${d.getFullYear()}년 ${d.getMonth() + 1}월 ${d.getDate()}일`; };
let profileBack = 'home';
export async function openProfile(name = null, back = 'home') {
  profileBack = back;
  let p = profile;
  if (name && (!profile || name.toLowerCase() !== profile.nickname.toLowerCase())) {
    const r = await api('GET', '/players/' + encodeURIComponent(name));
    if (r.status !== 200) { ui.toast(r.message || '프로필을 불러오지 못했어요'); return; }
    p = r.profile;
  } else if (online) {
    const r = await api('GET', '/me');
    if (r.status === 200) { setProfile(r.profile); p = r.profile; }
  }
  if (!p) return;
  renderProfile(p);
  ui.show('profile');
}

let shown = null;
function renderProfile(p) {
  shown = p;
  const head = $('#pf-head');
  head.innerHTML = '';
  head.appendChild(userAvatar(p.nickname, 'big', p.avatar));
  const t = document.createElement('div');
  t.innerHTML = '<div class="pf-name"></div><div class="pf-sub"></div>';
  t.querySelector('.pf-name').textContent = p.nickname;
  if (p.country) t.querySelector('.pf-name').appendChild(flagEl(p.country));
  const lv = LEVELS[p.level];
  t.querySelector('.pf-sub').textContent = `가입 ${fmtDate(p.joinedAt)}${lv ? ' · 시작 실력: ' + lv.label : ''}`;
  head.appendChild(t);

  const cards = $('#pf-modes');
  cards.innerHTML = '';
  for (const m of MODES) {
    const r = p.ratings[m.id];
    const c = document.createElement('div');
    c.className = 'pf-card';
    c.innerHTML = `<div class="pf-mode"><i class="sw"></i><span></span></div>
      <div class="pf-rating"><b></b><sup title="첫 10판은 배치 중이라 '?'가 붙습니다"></sup></div>
      <div class="pf-stats"><div><span>최고</span><b class="best"></b></div><div><span>판 수</span><b class="games"></b></div></div>
      <div class="pf-wdl"><span class="w"></span><span class="d"></span><span class="l"></span></div>
      <div class="pf-bar"><i class="bw"></i><i class="bd"></i><i class="bl"></i></div>`;
    c.querySelector('.sw').style.background = SERIES[m.id];
    c.querySelector('.pf-mode span').textContent = m.label;
    c.querySelector('.pf-rating b').textContent = r.rating;
    c.querySelector('.pf-rating sup').textContent = r.provisional ? '?' : '';
    c.querySelector('.best').textContent = r.best;
    c.querySelector('.games').textContent = r.games.toLocaleString('ko-KR');
    c.querySelector('.w').textContent = `${r.w}승`;
    c.querySelector('.d').textContent = `${r.d}무`;
    c.querySelector('.l').textContent = `${r.l}패`;
    const tot = r.w + r.d + r.l;
    const bar = c.querySelector('.pf-bar');
    if (!tot) bar.classList.add('empty');
    else for (const [k, v] of [['bw', r.w], ['bd', r.d], ['bl', r.l]]) bar.querySelector('.' + k).style.flexGrow = v;
    cards.appendChild(c);
  }
  const note = $('#pf-note');
  const anyGames = MODES.some((m) => p.ratings[m.id].games > 0);
  const mine = profile && p.nickname === profile.nickname;
  note.textContent = anyGames || !mine ? '' : '온라인 대국을 두면 레이팅과 승·무·패가 여기에 쌓입니다. 봇 매칭은 레이팅에 반영되지 않습니다.';
  note.hidden = anyGames || !mine;
  drawGraph(p);
}

// 최근 30일 레이팅 그래프 (SVG, 세 모드 한 축, 마우스·터치를 대면 그 날의 값 표시)
function drawGraph(p) {
  const box = $('#pf-graph');
  const W = Math.max(280, box.clientWidth || 640), H = 220;
  const pad = { l: 44, r: 96, t: 12, b: 26 };
  const now = Date.now(), t0 = now - 30 * 864e5;
  const series = MODES.map((m) => {
    let pts = (p.history[m.id] || []).map((q) => ({ t: Math.max(t0, q.t), r: q.r }));
    if (!pts.length) pts = [{ t: t0, r: p.ratings[m.id].rating }];
    pts.push({ t: now, r: pts[pts.length - 1].r });    // 마지막 값이 오늘까지 이어지게
    return { ...m, pts };
  });
  let lo = Infinity, hi = -Infinity;
  for (const s of series) for (const q of s.pts) { lo = Math.min(lo, q.r); hi = Math.max(hi, q.r); }
  const span = Math.max(100, hi - lo);
  const step = span <= 200 ? 50 : span <= 500 ? 100 : 200;
  lo = Math.floor((lo - span * 0.15) / step) * step; hi = Math.ceil((hi + span * 0.15) / step) * step;
  lo = Math.max(0, lo);
  const firstT = Math.min(...series.map((s) => s.pts[0].t));
  const x = (t) => pad.l + ((t - firstT) / Math.max(1, now - firstT)) * (W - pad.l - pad.r);
  const y = (r) => pad.t + (1 - (r - lo) / (hi - lo)) * (H - pad.t - pad.b);
  const ns = 'http://www.w3.org/2000/svg';
  const el = (tag, at, parent) => { const e = document.createElementNS(ns, tag); for (const [k, v] of Object.entries(at)) e.setAttribute(k, v); if (parent) parent.appendChild(e); return e; };
  const svg = el('svg', { viewBox: `0 0 ${W} ${H}`, width: W, height: H, role: 'img', 'aria-label': '최근 30일 모드별 레이팅' });
  for (let v = lo; v <= hi; v += step) {
    el('line', { x1: pad.l, x2: W - pad.r, y1: y(v), y2: y(v), class: 'g-grid' }, svg);
    el('text', { x: pad.l - 8, y: y(v) + 4, class: 'g-axis', 'text-anchor': 'end' }, svg).textContent = v;
  }
  const dayLabel = (t) => { const d = new Date(t); return `${d.getMonth() + 1}/${d.getDate()}`; };
  el('text', { x: pad.l, y: H - 6, class: 'g-axis' }, svg).textContent = dayLabel(firstT);
  el('text', { x: W - pad.r, y: H - 6, class: 'g-axis', 'text-anchor': 'end' }, svg).textContent = '오늘';
  // 겹치는 끝 라벨은 위아래로 벌림
  const ends = series.map((s) => ({ s, y: y(s.pts[s.pts.length - 1].r) })).sort((a, b) => a.y - b.y);
  for (let i = 1; i < ends.length; i++) if (ends[i].y - ends[i - 1].y < 14) ends[i].y = ends[i - 1].y + 14;
  for (const s of series) {
    const d = s.pts.map((q, i) => `${i ? 'L' : 'M'}${x(q.t).toFixed(1)},${y(q.r).toFixed(1)}`).join(' ');
    el('path', { d, class: 'g-line', stroke: SERIES[s.id] }, svg);
    for (const q of s.pts.slice(0, -1)) el('circle', { cx: x(q.t), cy: y(q.r), r: 4, fill: SERIES[s.id], class: 'g-dot' }, svg);
  }
  for (const e of ends) el('text', { x: W - pad.r + 8, y: e.y + 4, class: 'g-end' }, svg).textContent = `${e.s.label} ${e.s.pts[e.s.pts.length - 1].r}`;
  const cross = el('line', { y1: pad.t, y2: H - pad.b, class: 'g-cross', visibility: 'hidden' }, svg);
  box.innerHTML = '';
  box.appendChild(svg);
  const tip = document.createElement('div'); tip.className = 'g-tip'; tip.hidden = true; box.appendChild(tip);
  const valueAt = (s, t) => { let v = s.pts[0].r; for (const q of s.pts) if (q.t <= t) v = q.r; return v; };
  const move = (ev) => {
    const rect = svg.getBoundingClientRect();
    const px = ((ev.clientX - rect.left) / rect.width) * W;
    if (px < pad.l || px > W - pad.r) { cross.setAttribute('visibility', 'hidden'); tip.hidden = true; return; }
    const t = firstT + ((px - pad.l) / (W - pad.l - pad.r)) * (now - firstT);
    cross.setAttribute('x1', px); cross.setAttribute('x2', px); cross.setAttribute('visibility', 'visible');
    tip.innerHTML = `<div class="tt-day">${dayLabel(t)}</div>` + series.map((s) => `<div><i style="background:${SERIES[s.id]}"></i>${s.label} <b>${valueAt(s, t)}</b></div>`).join('');
    tip.hidden = false;
    const left = (px / W) * rect.width;
    tip.style.left = Math.min(rect.width - 130, Math.max(0, left + 12)) + 'px';
  };
  svg.addEventListener('pointermove', move);
  svg.addEventListener('pointerdown', move);
  svg.addEventListener('pointerleave', () => { cross.setAttribute('visibility', 'hidden'); tip.hidden = true; });
}
window.addEventListener('resize', () => { if (shown && $('#scr-profile').classList.contains('active')) drawGraph(shown); });

// ---------- 설정의 계정 칸 ----------
let codeShown = false, codeCache = null;
export async function renderSettingsAccount() {
  const box = $('#set-account');
  if (!profile) { box.hidden = true; return; }
  box.hidden = false;
  $('#sa-name').textContent = profile.nickname;
  const st = $('#sa-storage');
  if (!online) st.textContent = '서버 연결 안 됨 (봇 대국만 가능)';
  else if (storage && storage.persistent) st.textContent = '클라우드(Firestore)에 저장됨';
  else if (storage && storage.storage === 'firestore') st.textContent = '클라우드 연결 문제 — 서버 설정 확인 필요';
  else st.textContent = '임시 저장 — 서버가 재시작하면 사라질 수 있음';
  st.className = 'sa-storage ' + (online && storage && storage.persistent ? 'good' : 'warn');
  codeShown = false;
  renderCode();
  if (online && !codeCache) {
    const r = await api('GET', '/me/resume-code');
    if (r.status === 200) codeCache = r.resumeCode;
    renderCode();
  }
}
function renderCode() {
  const c = $('#sa-code');
  if (!codeCache) { c.textContent = online ? '불러오는 중…' : '서버에 연결되면 보여 드립니다'; c.classList.add('muted'); }
  else { c.textContent = codeShown ? codeCache : '••••-••••-••••'; c.classList.remove('muted'); }
  $('#sa-show').textContent = codeShown ? '가리기' : '보기';
  $('#sa-show').disabled = $('#sa-copy').disabled = $('#sa-new').disabled = !codeCache;
}
$('#sa-show').addEventListener('click', () => { codeShown = !codeShown; renderCode(); });
$('#sa-copy').addEventListener('click', async () => {
  try { await navigator.clipboard.writeText(codeCache); } catch { /* 복사 권한 없음 */ }
  codeShown = true; renderCode();
  ui.toast('이어하기 코드를 복사했습니다');
});
$('#sa-new').addEventListener('click', async () => {
  if (!(await ui.confirm('새 코드를 만들면 지금 코드는 더 이상 쓸 수 없습니다. 만들까요?'))) return;
  const r = await api('POST', '/me/resume-code');
  if (r.status === 200) { codeCache = r.resumeCode; codeShown = true; renderCode(); ui.toast('새 이어하기 코드를 만들었습니다'); }
  else ui.toast(r.message || '코드를 만들지 못했어요');
});

// 시험용
export const __account = { api, get profile() { return profile; }, get online() { return online; } };

$('#pf-back').addEventListener('click', () => ui.show(profileBack));

// ---------- 계정 초기화 ----------
$('#sa-reset').addEventListener('click', async () => {
  if (!profile) return;
  if (!(await ui.confirm('계정을 초기화하면 닉네임, 세 모드 레이팅과 기록, 이어하기 코드가 모두 지워지고 처음 화면부터 다시 시작합니다. 되돌릴 수 없습니다. 계속할까요?'))) return;
  const typed = await ui.prompt(`확인을 위해 닉네임 '${profile.nickname}'을(를) 입력해 주세요`);
  if (typed == null) return;
  if (typed.trim().toLowerCase() !== profile.nickname.toLowerCase()) { ui.toast('닉네임이 맞지 않아 초기화하지 않았습니다'); return; }
  const r = await api('POST', '/me/reset', { nickname: typed.trim() });
  if (r.status !== 200) { ui.toast(r.message || '초기화하지 못했어요'); return; }
  ls.del(KEY); ls.del(CACHE);
  profile = null; online = false; codeCache = null;
  renderHomeUser();
  ui.onReset && ui.onReset();
  $('#wel-name').value = ''; setNameOk(false); setNameMsg('2~12자, 한글·영문·숫자와 _ . - 를 쓸 수 있어요');
  openWelcome('계정을 초기화했습니다. 닉네임과 실력을 다시 골라 주세요.');
});
