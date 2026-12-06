'use strict';
// 계정: 비밀번호 없이 닉네임 + 기기 키, 이어하기 코드, 프로필 (기획서 '처음 접속', '저장 데이터')
//
// Firestore 문서 구조
//   users/{uid}           닉네임, 고른 실력 단계, 모드별 레이팅·판 수·최고·승무패, 레이팅 기록, 이어하기 코드
//   nicknames/n_{key}     { uid }   닉네임 중복 금지용 (key = 소문자로 바꾼 닉네임)
//   deviceKeys/{sha256}   { uid }   브라우저에 저장된 기기 키의 해시 (키 원문은 저장하지 않음)
//   resumeCodes/{code}    { uid }   다른 기기에서 이어 하기 위한 코드
const crypto = require('crypto');
const express = require('express');

const MODES = ['bullet', 'blitz', 'rapid'];
const LEVELS = [
  { id: 0, label: '체스 초짜입니다', rating: 400 },
  { id: 1, label: '기초를 알고 있습니다', rating: 800 },
  { id: 2, label: '중수쯤 됩니다', rating: 1200 },
  { id: 3, label: '꽤 잘하는 편입니다', rating: 1600 },
  { id: 4, label: '그랜드마스터급입니다', rating: 2200 },
];
const PROVISIONAL_GAMES = 10;            // 첫 10판은 레이팅 옆에 '?'
const HISTORY_DAYS = 30;
const HISTORY_MAX = 400;                 // 모드별로 남기는 기록 점 수
const NAME_RE = /^[0-9A-Za-z가-힣_.\-]{2,12}$/;
// 봇 11명 이름과 운영자처럼 보이는 이름은 사람이 쓰지 못하게 막는다.
// (AI 300명의 닉네임은 5단계에서 nicknames 컬렉션에 미리 등록해 막는다)
const RESERVED = new Set(['마틴', '앨리스', '카를로스', '해리슨', '캐모마일', '캡틴', '네로', '마에스트로', '아톰', '루이스', '제로',
  '관리자', '운영자', '운영진', '시스템', '체크메이트저니', 'admin', 'administrator', 'system', 'root', 'moderator', 'mod', 'guest', 'null', 'undefined', 'anonymous', 'stockfish']);
const CODE_ALPHA = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';   // 헷갈리는 0·O·1·I 제외

const sha = (s) => crypto.createHash('sha256').update(s).digest('hex');
const newUid = () => crypto.randomBytes(12).toString('hex');
const newDeviceKey = () => crypto.randomBytes(24).toString('base64url');
function newResumeCode() {
  const b = crypto.randomBytes(12);
  let s = '';
  for (let i = 0; i < 12; i++) s += CODE_ALPHA[b[i] & 31];
  return `${s.slice(0, 4)}-${s.slice(4, 8)}-${s.slice(8)}`;
}
function cleanCode(raw) {
  const s = String(raw || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (s.length !== 12 || [...s].some((c) => !CODE_ALPHA.includes(c))) return null;
  return `${s.slice(0, 4)}-${s.slice(4, 8)}-${s.slice(8)}`;
}

function checkName(raw) {
  const name = String(raw ?? '').normalize('NFC').trim();
  if (name.length < 2) return { ok: false, name, reason: '2자 이상 입력해 주세요' };
  if (name.length > 12) return { ok: false, name, reason: '12자까지 쓸 수 있어요' };
  if (/\s/.test(name)) return { ok: false, name, reason: '띄어쓰기는 쓸 수 없어요' };
  if (!NAME_RE.test(name)) return { ok: false, name, reason: '한글·영문·숫자와 _ . - 만 쓸 수 있어요' };
  if (/^[_.\-]+$/.test(name)) return { ok: false, name, reason: '글자나 숫자를 넣어 주세요' };
  const key = name.toLowerCase();
  if (RESERVED.has(key)) return { ok: false, name, key, reason: '쓸 수 없는 닉네임이에요' };
  return { ok: true, name, key };
}
const namePath = (key) => `nicknames/n_${key}`;
// 국기: 브라우저 언어(예: ko-KR)에서 나라를 읽음. 없으면 Accept-Language, 그래도 없으면 KR
const LANG_COUNTRY = { ko: 'KR', ja: 'JP', zh: 'CN', de: 'DE', fr: 'FR', es: 'ES', it: 'IT', pl: 'PL', pt: 'BR', nl: 'NL', sv: 'SE', tr: 'TR', uk: 'UA', vi: 'VN', ru: 'RU', en: 'US' };
function countryFrom(body, req) {
  const c = String((body && body.country) || '').toUpperCase();
  if (/^[A-Z]{2}$/.test(c)) return c;
  const al = String(req.get('accept-language') || '').split(',')[0].trim();
  const m = al.match(/^([a-z]{2})(?:-([A-Z]{2}))?/i);
  if (m && m[2]) return m[2].toUpperCase();
  if (m && LANG_COUNTRY[m[1].toLowerCase()]) return LANG_COUNTRY[m[1].toLowerCase()];
  return 'KR';
}

function newRatings(r, now) {
  const o = {};
  for (const m of MODES) o[m] = { rating: r, games: 0, best: r, w: 0, d: 0, l: 0 };
  const history = {};
  for (const m of MODES) history[m] = [{ t: now, r }];   // Firestore는 배열 안의 배열을 못 담아 객체로
  return { ratings: o, history };
}

// 남에게 보여 주는 프로필 (기기 키·이어하기 코드 같은 비공개 값은 빼고)
function publicProfile(u, now = Date.now()) {
  const since = now - HISTORY_DAYS * 864e5;
  const ratings = {}, history = {};
  for (const m of MODES) {
    const r = u.ratings[m];
    ratings[m] = { rating: r.rating, games: r.games, best: r.best, w: r.w, d: r.d, l: r.l, provisional: r.games < PROVISIONAL_GAMES };
    const h = (u.history && u.history[m]) || [];
    // 30일 안의 점들 + 그 직전 값 하나 (그래프가 30일 전 레이팅에서 시작하도록)
    const inside = h.filter((p) => p.t >= since);
    const before = h.filter((p) => p.t < since).pop();
    history[m] = before ? [{ t: since, r: before.r }, ...inside] : inside;
  }
  return { nickname: u.nickname, joinedAt: u.createdAt, level: u.level, country: u.country || null, avatar: u.avatar || null, ratings, history, badges: u.badges || [] };
}

// 아주 단순한 IP별 횟수 제한 (닉네임 확인·가입·코드 입력을 마구 시도하지 못하게)
function limiter(max, windowMs) {
  const hits = new Map();
  setInterval(() => { const now = Date.now(); for (const [k, v] of hits) if (now - v.t > windowMs) hits.delete(k); }, windowMs).unref();
  return (req, res, next) => {
    if (process.env.CJ_TEST === '1') return next();   // 자동 시험 때만 끔
    const k = req.ip || 'x';
    const now = Date.now();
    let v = hits.get(k);
    if (!v || now - v.t > windowMs) { v = { t: now, n: 0 }; hits.set(k, v); }
    if (++v.n > max) return res.status(429).json({ error: 'too_many', message: '잠시 뒤에 다시 시도해 주세요' });
    next();
  };
}

// 기기 키 → { uid, user } (온라인 소켓 접속 확인에도 씀)
async function findByDeviceKey(store, key) {
  key = String(key || '').trim();
  if (!key || key.length > 100) return null;
  const dk = await store.get(`deviceKeys/${sha(key)}`);
  if (!dk) return null;
  const u = await store.get(`users/${dk.uid}`);
  return u ? { uid: dk.uid, user: u } : null;
}

function accountsRouter(store, { hub = null } = {}) {
  const r = express.Router();
  r.hooks = {};   // 온라인 서버가 채움: beforeReset(uid) → 막을 이유 | null, afterReset(uid)
  r.use(express.json({ limit: '8kb' }));

  const bad = (res, code, error, message) => res.status(code).json({ error, message });
  const wrap = (fn) => (req, res) => fn(req, res).catch((e) => {
    console.error('[계정 API]', req.method, req.path, e && e.message);
    bad(res, 503, 'storage', '저장소에 연결하지 못했어요. 잠시 뒤에 다시 시도해 주세요');
  });

  // 기기 키로 내 계정 찾기
  async function auth(req) {
    const h = req.get('authorization') || '';
    return findByDeviceKey(store, h.startsWith('Bearer ') ? h.slice(7) : '');
  }

  r.get('/levels', (req, res) => res.json({ levels: LEVELS }));

  r.get('/nickname/check', limiter(90, 60e3), wrap(async (req, res) => {
    const c = checkName(req.query.name);
    if (!c.ok) return res.json({ available: false, reason: c.reason });
    const taken = await store.get(namePath(c.key));
    res.json(taken ? { available: false, reason: '이미 누가 쓰고 있어요' } : { available: true, name: c.name });
  }));

  // 처음 접속: 닉네임 + 실력 단계 → 계정 만들기
  r.post('/register', limiter(20, 10 * 60e3), wrap(async (req, res) => {
    const c = checkName(req.body && req.body.nickname);
    if (!c.ok) return bad(res, 400, 'bad_name', c.reason);
    const level = LEVELS[Number(req.body.level)];
    if (!level || !Number.isInteger(Number(req.body.level))) return bad(res, 400, 'bad_level', '실력 단계를 골라 주세요');
    const uid = newUid(), key = newDeviceKey(), code = newResumeCode(), now = Date.now();
    const { ratings, history } = newRatings(level.rating, now);
    const user = { nickname: c.name, nameKey: c.key, level: level.id, startRating: level.rating, createdAt: now, lastSeen: now, ratings, history, resumeCode: code, badges: [], devices: 1, country: countryFrom(req.body, req), avatar: null };
    try {
      await store.tx(async (t) => {
        if (await t.get(namePath(c.key))) { const e = new Error('taken'); e.code = 'taken'; throw e; }
        if (await t.get(`resumeCodes/${code}`)) throw new Error('code collision');
        t.create(namePath(c.key), { uid, name: c.name, at: now });
        t.create(`users/${uid}`, user);
        t.create(`deviceKeys/${sha(key)}`, { uid, at: now });
        t.create(`resumeCodes/${code}`, { uid, at: now });
      });
    } catch (e) {
      if (e.code === 'taken' || e.code === 'exists') return bad(res, 409, 'taken', '방금 다른 사람이 이 닉네임을 가져갔어요');
      throw e;
    }
    res.status(201).json({ deviceKey: key, profile: publicProfile(user), resumeCode: code });
  }));

  // 내 정보
  r.get('/me', wrap(async (req, res) => {
    const a = await auth(req);
    if (!a) return bad(res, 401, 'no_account', '이 기기에 저장된 계정을 찾지 못했어요');
    const now = Date.now();
    if (!a.user.country) a.user.country = countryFrom(null, req);   // 3단계에 가입한 계정에 국기 채우기
    if (now - (a.user.lastSeen || 0) > 3600e3 || !a.user.lastCountry) store.tx(async (t) => { t.update(`users/${a.uid}`, { lastSeen: now, country: a.user.country, lastCountry: true }); }).catch(() => {});
    res.json({ profile: publicProfile(a.user, now) });
  }));

  // 이어하기 코드 보기 / 새로 만들기 (새로 만들면 예전 코드는 못 씀)
  r.get('/me/resume-code', wrap(async (req, res) => {
    const a = await auth(req);
    if (!a) return bad(res, 401, 'no_account', '이 기기에 저장된 계정을 찾지 못했어요');
    res.json({ resumeCode: a.user.resumeCode });
  }));
  r.post('/me/resume-code', limiter(10, 10 * 60e3), wrap(async (req, res) => {
    const a = await auth(req);
    if (!a) return bad(res, 401, 'no_account', '이 기기에 저장된 계정을 찾지 못했어요');
    const code = newResumeCode();
    await store.tx(async (t) => {
      const u = await t.get(`users/${a.uid}`);
      if (await t.get(`resumeCodes/${code}`)) throw new Error('code collision');
      if (u.resumeCode) t.delete(`resumeCodes/${u.resumeCode}`);
      t.create(`resumeCodes/${code}`, { uid: a.uid, at: Date.now() });
      t.update(`users/${a.uid}`, { resumeCode: code });
    });
    res.json({ resumeCode: code });
  }));

  // 다른 기기에서 이어하기: 코드 → 이 기기용 새 기기 키
  r.post('/resume', limiter(10, 10 * 60e3), wrap(async (req, res) => {
    const code = cleanCode(req.body && req.body.code);
    if (!code) return bad(res, 400, 'bad_code', '코드는 12자리예요 (예: ABCD-EFGH-2345)');
    const rc = await store.get(`resumeCodes/${code}`);
    if (!rc) return bad(res, 404, 'no_code', '맞는 이어하기 코드가 없어요');
    const key = newDeviceKey(), now = Date.now();
    const user = await store.tx(async (t) => {
      const u = await t.get(`users/${rc.uid}`);
      if (!u) return null;
      t.create(`deviceKeys/${sha(key)}`, { uid: rc.uid, at: now });
      t.update(`users/${rc.uid}`, { devices: (u.devices || 1) + 1, lastSeen: now });
      return u;
    });
    if (!user) return bad(res, 404, 'no_code', '맞는 이어하기 코드가 없어요');
    res.json({ deviceKey: key, profile: publicProfile(user) });
  }));

  // 계정 초기화: 닉네임·레이팅·기록·이어하기 코드를 지우고 처음 화면부터 다시 (되돌릴 수 없음)
  r.post('/me/reset', limiter(10, 10 * 60e3), wrap(async (req, res) => {
    const h = req.get('authorization') || '';
    const key = h.startsWith('Bearer ') ? h.slice(7).trim() : '';
    const a = await findByDeviceKey(store, key);
    if (!a) return bad(res, 401, 'no_account', '이 기기에 저장된 계정을 찾지 못했어요');
    if (String((req.body && req.body.nickname) || '').normalize('NFC').trim().toLowerCase() !== a.user.nameKey) return bad(res, 400, 'confirm', '닉네임이 맞지 않아요');
    const busy = r.hooks.beforeReset ? r.hooks.beforeReset(a.uid) : null;
    if (busy) return bad(res, 409, 'busy', busy);
    await store.tx(async (t) => {
      const u = await t.get(`users/${a.uid}`);
      const nk = u && (await t.get(namePath(u.nameKey)));
      if (!u) return;
      t.delete(`users/${a.uid}`);
      if (nk && nk.uid === a.uid) t.delete(namePath(u.nameKey));   // 닉네임을 다시 쓸 수 있게
      if (u.resumeCode) t.delete(`resumeCodes/${u.resumeCode}`);
      t.delete(`deviceKeys/${sha(key)}`);   // 다른 기기의 키는 계정이 없어져 자동으로 쓸 수 없게 됨
    });
    if (r.hooks.afterReset) r.hooks.afterReset(a.uid);
    res.json({ ok: true });
  }));

  // 다른 사람 프로필
  r.get('/players/:name', limiter(120, 60e3), wrap(async (req, res) => {
    const c = checkName(req.params.name);
    if (!c.key) return bad(res, 404, 'no_player', '그런 플레이어가 없어요');
    const n = await store.get(namePath(c.key));
    let p = null;
    if (n && n.ai && hub) p = hub.profile(n.ai);
    else if (n && n.uid) { const u = await store.get(`users/${n.uid}`); if (u) p = publicProfile(u); }
    if (!p) return bad(res, 404, 'no_player', '그런 플레이어가 없어요');
    delete p.level;   // 시작 실력은 본인 프로필에서만
    res.json({ profile: p });
  }));

  r.use((req, res) => bad(res, 404, 'not_found', '찾을 수 없어요'));
  return r;
}

module.exports = { accountsRouter, findByDeviceKey, checkName, cleanCode, publicProfile, LEVELS, MODES, PROVISIONAL_GAMES, HISTORY_MAX };
