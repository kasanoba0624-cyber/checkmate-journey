'use strict';
// 체크메이트 저니 - 웹 서버
//   GET /            게임 페이지
//   GET /healthz     상태 확인 (저장소 종류 포함)
//   /api/...         계정: 닉네임 등록, 내 정보, 이어하기 코드, 프로필 (server/accounts.js)
//   /socket.io       온라인 대전: 퀵 매치, 룸, 대국 중계, 서버 기준 시계 (server/online.js)
//   GET /vendor/...  chess.js (규칙 판정)
//   GET /engine/...  Stockfish 19 경량 단일 스레드판 (브라우저 Web Worker)
const path = require('path');
const express = require('express');
const { createStore } = require('./server/store');
const { accountsRouter, findByDeviceKey } = require('./server/accounts');
const { attachOnline } = require('./server/online');
const { AiHub } = require('./server/ai/hub');

const PORT = Number(process.env.PORT) || 3000;
const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);   // Render 앞단 프록시 뒤의 실제 접속 IP

// 저장소: FIREBASE_SERVICE_ACCOUNT가 있으면 Firestore, 없거나 잘못되면 로컬 파일(임시)
let store, storeNote = '';
try { store = createStore(); }
catch (e) {
  storeNote = 'Firestore 설정 오류: ' + e.message;
  delete process.env.FIREBASE_SERVICE_ACCOUNT; delete process.env.FIRESTORE_EMULATOR_HOST;
  store = createStore();
}
let fsCheck = store.kind === 'firestore' ? '확인 중' : '';
if (store.kind === 'firestore') {
  store.ping().then(() => { fsCheck = '연결됨'; console.log('Firestore 연결 확인됨'); })
    .catch((e) => { fsCheck = '연결 실패: ' + e.message; console.error('Firestore 연결 실패 (키·프로젝트·Firestore 데이터베이스 생성 여부를 확인):', e.message); });
}
console.log(`저장소: ${store.kind === 'firestore' ? 'Firestore (' + store.projectId + ')' : '로컬 파일 (임시, 서버 재시작 시 사라짐)'}${storeNote ? ' / ' + storeNote : ''}`);

const nm = (...p) => path.join(__dirname, 'node_modules', ...p);
const ENGINE_FILES = new Set(['stockfish-19-lite-single.js', 'stockfish-19-lite-single.wasm']);

app.get('/healthz', (req, res) => res.type('text/plain').send(`ok ${store.kind}${fsCheck ? ' ' + fsCheck : ''}${storeNote ? ' (' + storeNote + ')' : ''}`));
app.get('/api/status', (req, res) => res.json({ storage: store.kind, persistent: store.kind === 'firestore' && fsCheck !== '' && !fsCheck.startsWith('연결 실패'), check: fsCheck || undefined, note: storeNote || undefined }));
const hub = process.env.CJ_NO_AI === '1' ? null : new AiHub(store);   // AI 300명
let online = null;
// 순위표·접속자 수 (온라인 서버가 켜진 뒤 사용)
app.get('/api/leaderboard', async (req, res) => {
  const mode = ['bullet', 'blitz', 'rapid'].includes(req.query.mode) ? req.query.mode : 'blitz';
  if (hub) await hub.ready;
  let uid = null;
  const h = req.get('authorization') || '';
  if (h.startsWith('Bearer ')) { try { const a = await findByDeviceKey(store, h.slice(7)); uid = a && a.uid; } catch { /* */ } }
  res.json(online ? online.leaderboard(mode, uid) : { mode, entries: [], me: null, online: 0 });
});
app.get('/api/online-count', (req, res) => res.json({ online: online ? online.onlineCount() : 0 }));
const accounts = accountsRouter(store, { hub });
accounts.hooks.beforeReset = (uid) => (online ? online.beforeReset(uid) : null);
accounts.hooks.afterReset = (uid) => { if (online) online.afterReset(uid); };
app.use('/api', accounts);

app.get('/vendor/flags.woff2', (req, res) => {   // 윈도우에서도 국기가 그림으로 보이게 (Twemoji 국기 글꼴)
  res.set('Cache-Control', 'public, max-age=604800');
  res.type('font/woff2').sendFile(nm('country-flag-emoji-polyfill', 'dist', 'TwemojiCountryFlags.woff2'));
});

app.get('/vendor/socket.io.esm.js', (req, res) => {
  res.set('Cache-Control', 'public, max-age=86400');
  res.type('application/javascript').sendFile(nm('socket.io-client', 'dist', 'socket.io.esm.min.js'));
});

app.get('/vendor/chess.js', (req, res) => {
  res.set('Cache-Control', 'public, max-age=86400');
  res.sendFile(nm('chess.js', 'dist', 'esm', 'chess.js'));
});

app.get('/engine/:file', (req, res) => {
  const f = req.params.file;
  if (!ENGINE_FILES.has(f)) return res.status(404).end();
  res.set('Cache-Control', 'public, max-age=604800');
  if (f.endsWith('.wasm')) res.type('application/wasm');
  res.sendFile(nm('stockfish', 'bin', f));
});

// Three.js (3D 화면): 본체와 필요한 확장 모듈만
const threeOpts = { maxAge: '1d', fallthrough: false };
app.use('/vendor/three/build', express.static(nm('three', 'build'), threeOpts));
app.use('/vendor/three/examples/jsm', express.static(nm('three', 'examples', 'jsm'), threeOpts));

app.use(express.static(path.join(__dirname, 'public'), {
  etag: true,
  setHeaders(res, file) {
    // 코드·화면 파일은 항상 새로 확인 (업데이트가 바로 보이게)
    if (/\.(html|js|css)$/.test(file)) res.set('Cache-Control', 'no-cache');
  },
}));

app.use((req, res) => res.status(404).type('text/plain; charset=utf-8').send('찾을 수 없어요'));

const server = app.listen(PORT, () => console.log(`체크메이트 저니 서버 :${PORT}`));
online = attachOnline(server, store, hub);   // 온라인 대전 (Socket.IO) + AI
app.locals.online = online;
