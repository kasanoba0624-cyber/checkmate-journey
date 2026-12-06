'use strict';
// 저장소: Firebase Firestore (실제 서비스) 또는 로컬 파일 (개발·시험용)
//
// 두 저장소는 같은 모양의 작은 인터페이스를 가진다.
//   store.kind                      'firestore' | 'local'
//   store.get(path)                 → 문서 객체 | null       (path 예: 'users/abc')
//   store.tx(async (t) => { ... })  트랜잭션. t.get(path)를 모두 끝낸 뒤에
//                                   t.create / t.set / t.update / t.delete 로 쓴다.
//                                   (Firestore 규칙: 읽기를 쓰기보다 먼저)
//
// Firestore 연결 환경 변수
//   FIREBASE_SERVICE_ACCOUNT   서비스 계정 키 JSON 전체 (또는 그 JSON을 base64로 바꾼 값)
//   FIRESTORE_EMULATOR_HOST    (시험용) 에뮬레이터 주소, 이때는 FIREBASE_PROJECT_ID만 있으면 됨
// 둘 다 없으면 로컬 파일 저장소(data/local-store.json)를 쓴다. Render 무료 서버에서는
// 재시작·잠들기 때 이 파일이 사라지므로 실제 서비스는 Firestore로 연결해야 한다.
const fs = require('fs');
const path = require('path');

class Conflict extends Error { constructor(p) { super('이미 있는 문서: ' + p); this.code = 'exists'; } }

function parseServiceAccount(raw) {
  raw = String(raw || '').trim();
  if (!raw) return null;
  let txt = raw;
  if (!raw.startsWith('{')) txt = Buffer.from(raw, 'base64').toString('utf8');
  let o;
  try { o = JSON.parse(txt); } catch { throw new Error('FIREBASE_SERVICE_ACCOUNT 값이 서비스 계정 키 JSON이 아닙니다 (JSON 그대로 또는 base64로 넣어 주세요)'); }
  if (!o.private_key || !o.client_email || !o.project_id) throw new Error('서비스 계정 키에 project_id·client_email·private_key가 없습니다');
  if (o.private_key) o.private_key = o.private_key.replace(/\\n/g, '\n');
  return o;
}

// 키가 틀렸거나 네트워크가 막히면 Firestore 호출이 오래 멈추므로 10초에서 끊는다
function withTimeout(promise, ms, what) {
  let t;
  return Promise.race([promise, new Promise((_, rej) => { t = setTimeout(() => rej(new Error(`${what}: ${ms / 1000}초 안에 응답 없음`)), ms); })]).finally(() => clearTimeout(t));
}

function firestoreStore() {
  const { initializeApp, cert, getApps } = require('firebase-admin/app');
  const { getFirestore } = require('firebase-admin/firestore');
  let projectId = process.env.FIREBASE_PROJECT_ID;
  let app;
  if (process.env.FIRESTORE_EMULATOR_HOST) {
    app = getApps()[0] || initializeApp({ projectId: projectId || 'checkmate-journey-test' });
  } else {
    const sa = parseServiceAccount(process.env.FIREBASE_SERVICE_ACCOUNT);
    projectId = projectId || sa.project_id;
    app = getApps()[0] || initializeApp({ credential: cert(sa), projectId });
  }
  const db = getFirestore(app);
  const ref = (p) => db.doc(p);
  return {
    kind: 'firestore',
    projectId: app.options.projectId,
    async get(p) { const s = await withTimeout(ref(p).get(), 10000, 'Firestore 읽기'); return s.exists ? s.data() : null; },
    async tx(fn) {
      try {
        return await withTimeout(db.runTransaction(async (tr) => fn({
          async get(p) { const s = await tr.get(ref(p)); return s.exists ? s.data() : null; },
          create(p, d) { tr.create(ref(p), d); },
          set(p, d) { tr.set(ref(p), d); },
          update(p, d) { tr.set(ref(p), d, { merge: true }); },
          delete(p) { tr.delete(ref(p)); },
        })), 15000, 'Firestore 저장');
      } catch (e) {
        if (e && (e.code === 6 || /ALREADY_EXISTS/.test(e.message))) throw new Conflict(String(e.message));
        throw e;
      }
    },
    async ping() { await withTimeout(db.doc('meta/ping').get(), 10000, 'Firestore 연결 확인'); return true; },
    // 컬렉션 전체 읽기 (AI 300명, 순위표용 사용자 목록)
    async list(col) { const q = await withTimeout(db.collection(col).get(), 30000, 'Firestore 목록'); return q.docs.map((d) => ({ id: d.id, data: d.data() })); },
  };
}

function localStore(file) {
  let data = {};
  try { data = JSON.parse(fs.readFileSync(file, 'utf8')); } catch { data = {}; }
  let saveTimer = null;
  const save = () => {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      try { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file + '.tmp', JSON.stringify(data)); fs.renameSync(file + '.tmp', file); }
      catch (e) { console.error('로컬 저장 실패', e.message); }
    }, 200);
  };
  const clone = (o) => (o == null ? null : JSON.parse(JSON.stringify(o)));
  const merge = (a, b) => {
    const out = { ...(a || {}) };
    for (const [k, v] of Object.entries(b)) out[k] = v && typeof v === 'object' && !Array.isArray(v) && out[k] && typeof out[k] === 'object' && !Array.isArray(out[k]) ? merge(out[k], v) : v;
    return out;
  };
  let chain = Promise.resolve();
  return {
    kind: 'local',
    file,
    async get(p) { return clone(data[p]); },
    tx(fn) {
      const run = chain.then(async () => {
        const writes = [];
        const result = await fn({
          async get(p) { return clone(data[p]); },
          create(p, d) { writes.push(['create', p, clone(d)]); },
          set(p, d) { writes.push(['set', p, clone(d)]); },
          update(p, d) { writes.push(['update', p, clone(d)]); },
          delete(p) { writes.push(['delete', p]); },
        });
        for (const [op, p] of writes) if (op === 'create' && data[p] !== undefined) throw new Conflict(p);
        for (const [op, p, d] of writes) {
          if (op === 'delete') delete data[p];
          else if (op === 'update') data[p] = merge(data[p], d);
          else data[p] = d;
        }
        if (writes.length) save();
        return result;
      });
      chain = run.catch(() => {});
      return run;
    },
    async ping() { return true; },
    async list(col) { const pre = col + '/'; return Object.keys(data).filter((k) => k.startsWith(pre) && !k.slice(pre.length).includes('/')).map((k) => ({ id: k.slice(pre.length), data: clone(data[k]) })); },
  };
}

function createStore() {
  const useFs = process.env.FIRESTORE_EMULATOR_HOST || process.env.FIREBASE_SERVICE_ACCOUNT;
  if (useFs) {
    try { return firestoreStore(); }
    catch (e) { console.error('Firestore 연결 설정을 읽지 못했습니다:', e.message); throw e; }
  }
  const file = process.env.LOCAL_STORE_FILE || path.join(__dirname, '..', 'data', 'local-store.json');
  return localStore(file);
}

module.exports = { createStore, Conflict, parseServiceAccount };
