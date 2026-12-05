'use strict';
// 체크메이트 저니 - 웹 서버 (1단계: 정적 파일 + 체스 엔진 파일 제공)
//   GET /            게임 페이지
//   GET /healthz     상태 확인
//   GET /vendor/...  chess.js (규칙 판정)
//   GET /engine/...  Stockfish 19 경량 단일 스레드판 (브라우저 Web Worker)
const path = require('path');
const express = require('express');

const PORT = Number(process.env.PORT) || 3000;
const app = express();
app.disable('x-powered-by');

const nm = (...p) => path.join(__dirname, 'node_modules', ...p);
const ENGINE_FILES = new Set(['stockfish-19-lite-single.js', 'stockfish-19-lite-single.wasm']);

app.get('/healthz', (req, res) => res.type('text/plain').send('ok'));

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

app.listen(PORT, () => console.log(`체크메이트 저니 서버 :${PORT}`));
