// 복기: 끝난 대국의 국면마다 엔진으로 평가해서 수마다 등급(최선·훌륭함·좋음·부정확·실수·블런더)을 매기고,
// 정확도(%)·평가 그래프·최선 수를 보여 줌
import { Chess } from '/vendor/chess.js';

export const CLS = {
  book:    { ko: '정석',   sym: '',   color: '#a88865' },
  best:    { ko: '최선',   sym: '★',  color: '#81b64c' },
  great:   { ko: '훌륭함', sym: '!',  color: '#5c9ced' },
  good:    { ko: '좋음',   sym: '',   color: '#95b776' },
  inacc:   { ko: '부정확', sym: '?!', color: '#f7c045' },
  mistake: { ko: '실수',   sym: '?',  color: '#ff9b3f' },
  blunder: { ko: '블런더', sym: '??', color: '#fa412d' },
};
export const CLS_ORDER = ['best', 'great', 'good', 'book', 'inacc', 'mistake', 'blunder'];

const MATE = 100000;
// 센티폰 → 이길 확률(%)
export const winP = (cp) => { if (cp >= MATE / 2) return 100; if (cp <= -MATE / 2) return 0; const c = Math.max(-1200, Math.min(1200, cp)); return 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * c)) - 1); };
const moveAcc = (loss) => Math.max(0, Math.min(100, 103.1668 * Math.exp(-0.04354 * loss) - 3.1669));

// 평가 점수를 사람이 읽는 글로 (백 기준)
export function evalText(w) {
  if (w === null || w === undefined) return '…';
  if (Math.abs(w) >= MATE / 2) { const n = Math.max(1, Math.round((MATE - Math.abs(w)) / 100)); return (w > 0 ? '' : '-') + 'M' + n; }
  const v = w / 100; return (v > 0 ? '+' : '') + v.toFixed(1);
}

// startFen에서 시작한 수 목록(SAN)을 복기. onStep(result)로 진행 상황을 계속 알림, alive()가 false면 멈춤
export async function analyzeGame(engine, startFen, sans, { depth = 12, onStep = () => {}, alive = () => true } = {}) {
  const g = new Chess(startFen);
  const fens = [g.fen()], moves = [];
  for (const s of sans) { const m = g.move(s); moves.push(m); fens.push(g.fen()); }
  const n = moves.length;
  const res = { n, evals: new Array(n + 1).fill(null), best: new Array(n + 1).fill(null), bestSan: new Array(n + 1).fill(null), cls: new Array(n).fill(null), loss: new Array(n).fill(null), acc: { w: null, b: null }, counts: { w: {}, b: {} }, done: 0, finished: false };
  const isStd = startFen === new Chess().fen();
  for (let i = 0; i <= n; i++) {
    if (!alive()) return res;
    const pos = new Chess(fens[i]);
    const stm = pos.turn();
    let white;
    if (pos.isCheckmate()) white = stm === 'w' ? -MATE : MATE;
    else if (pos.isDraw() || pos.isStalemate()) white = 0;
    else {
      const lines = await engine.analyze(fens[i], { depth });
      if (!alive()) return res;
      const L = lines && lines[0];
      const s = L ? L.score : 0;
      white = stm === 'w' ? s : -s;
      if (L && L.uci) {
        res.best[i] = L.uci;
        try { const t = new Chess(fens[i]); const mv = t.move({ from: L.uci.slice(0, 2), to: L.uci.slice(2, 4), promotion: L.uci[4] || 'q' }); res.bestSan[i] = mv.san; } catch { /* 무시 */ }
      }
    }
    res.evals[i] = white;
    if (i > 0) classify(res, i - 1, moves[i - 1], isStd);
    res.done = i + 1;
    onStep(res);
  }
  // 정확도·등급 개수
  for (const c of ['w', 'b']) {
    const ls = res.loss.filter((_, j) => moves[j].color === c);
    res.acc[c] = ls.length ? ls.reduce((a, l) => a + moveAcc(l), 0) / ls.length : null;
    for (const k of CLS_ORDER) res.counts[c][k] = 0;
    res.cls.forEach((k, j) => { if (k && moves[j].color === c) res.counts[c][k]++; });
  }
  res.finished = true;
  onStep(res);
  return res;
}

function classify(res, j, mv, isStd) {
  const c = mv.color, sgn = c === 'w' ? 1 : -1;
  const before = winP(sgn * res.evals[j]), after = winP(sgn * res.evals[j + 1]);
  const loss = Math.max(0, before - after);
  res.loss[j] = loss;
  const uci = mv.from + mv.to + (mv.promotion || '');
  let k;
  if (res.best[j] && (uci === res.best[j] || (res.best[j].length === 4 && uci.slice(0, 4) === res.best[j] && !mv.promotion))) k = 'best';
  else if (isStd && j < 10 && loss < 3) k = 'book';
  else if (loss < 2) k = 'great';
  else if (loss < 5) k = 'good';
  else if (loss < 10) k = 'inacc';
  else if (loss < 20) k = 'mistake';
  else k = 'blunder';
  res.cls[j] = k;
}
