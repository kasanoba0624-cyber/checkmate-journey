// 봇 11명 (기획서 '봇 매칭 모드' 표 그대로) + 수 선택 로직
// 수는 매번 Stockfish가 국면을 직접 계산해 상위 후보(MultiPV)를 내고,
// 봇의 성향 가중치·실수 확률로 그중 하나를 고른다.
import { Chess } from '/vendor/chess.js';

export const BOTS = [
  { id: 'martin', name: '마틴', rating: 200, style: 'balance', feature: '기물을 자주 공짜로 내줌, 입문용', intro: '체스닷컴에서 넘어왔습니다, 못 이기는 사람은 사람이 아닌;;', color: ['#8fd3c8', '#3c8d93'],
    depth: 1, multipv: 10, temp: 260, randomRate: 0.22, hangRate: 0.22, resign: 0.0 },
  { id: 'alice', name: '앨리스', rating: 500, style: 'attack', feature: '퀸을 일찍 꺼내 무리하게 공격', intro: '퀸 먼저 냅다 꺼내면 다 되는 줄 아는 스콜라메이트 성애자입니다', color: ['#ffb3c7', '#d94f7a'],
    depth: 2, multipv: 8, temp: 170, randomRate: 0.12, hangRate: 0.06, earlyQueen: true, resign: 0.1 },
  { id: 'carlos', name: '카를로스', rating: 800, style: 'trap', feature: '초보가 걸리기 쉬운 함정을 노림', intro: '잉글런드 갬빗을 쓰는 걸 좋아하지만 딱히 잘 못 씁니다;;', color: ['#ffd27a', '#d98a1f'],
    depth: 3, multipv: 8, temp: 115, randomRate: 0.07, hangRate: 0.02, book: 'englund', resign: 0.2 },
  { id: 'harrison', name: '해리슨', rating: 1100, style: 'defense', feature: '교환을 좋아하고 잘 버팀', intro: '중세시대에 방패병으로 싸워본 경험이 있는 초고령 할배입니다', color: ['#c9b99a', '#7d6a4c'],
    depth: 4, multipv: 6, temp: 75, randomRate: 0.035, resign: 0.25 },
  { id: 'chamomile', name: '캐모마일', rating: 1400, style: 'position', feature: '폰 구조를 신경 쓰는 차분한 수', intro: '심각한 카라멜 중독자입니다', color: ['#f3e6a1', '#c4a23a'],
    depth: 6, multipv: 5, temp: 48, randomRate: 0.018, resign: 0.4 },
  { id: 'captain', name: '캡틴', rating: 1600, style: 'attack', feature: '킹 쪽 공격과 희생을 즐김', intro: '바다에서 크라켄하고 야차까다 왔습니다', color: ['#8cc2ff', '#2a5fa8'],
    depth: 7, multipv: 5, temp: 36, randomRate: 0.012, resign: 0.3 },
  { id: 'nero', name: '네로', rating: 1800, style: 'defense', feature: '엔드게임에 강함', intro: '비나 메이트만 3년째 연습한 자칭 고인물입니다', color: ['#b9a3e8', '#5b3fa0'],
    depth: 8, multipv: 4, temp: 26, randomRate: 0.008, endgameBoost: true, resign: 0.5 },
  { id: 'maestro', name: '마에스트로', rating: 2000, style: 'position', feature: '작은 이점을 꾸준히 쌓음', intro: 'GPT 뺨치는 휴머노이드 로보트입니다', color: ['#b8c4cc', '#56656f'],
    depth: 10, multipv: 4, temp: 17, randomRate: 0.004, resign: 0.6 },
  { id: 'atom', name: '아톰', rating: 2200, style: 'trap', feature: '복잡한 전술로 실수를 유도', intro: '시실리안 나이도프 오프닝과 결혼식을 치른 적 있는 미친놈입니다', color: ['#ff9d7a', '#c2402a'],
    depth: 12, multipv: 4, temp: 12, randomRate: 0.002, book: 'najdorf', resign: 0.7 },
  { id: 'luis', name: '루이스', rating: 2500, style: 'balance', feature: '실수가 거의 없음', intro: '귀족영애물에서 나온 왕자인데 나르시시즘 오지는;;', color: ['#ffe28a', '#b8860b'],
    depth: 14, multipv: 3, temp: 6, randomRate: 0, resign: 0.8 },
  { id: 'zero', name: '제로', rating: 2800, style: 'balance', feature: '최강 봇', intro: '진짜 줬나게 쎕니다', color: ['#9aa0a6', '#202124'],
    depth: 18, multipv: 1, temp: 0, randomRate: 0, resign: 0.9, movetime: 2500 },
];

export const STYLE_NAMES = { attack: '공격형', defense: '수비형', position: '포지션형', trap: '함정형', balance: '밸런스형' };

// 성향별 선호 오프닝 (기획서 'AI 플레이어 300명 · 플레이 성향 5가지' 표)
const BOOKS = {
  attack: { w: [['e4', 'e5', 'f4'], ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'g6', 'Be3', 'Bg7', 'f3']],
            b: [['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'g6'], ['e4', 'e5', 'f4', 'exf4'], ['d4', 'Nf6', 'c4', 'g6']] },
  defense: { w: [['d4', 'd5', 'c4', 'e6', 'Nc3', 'Nf6']], b: [['e4', 'c6', 'd4', 'd5'], ['e4', 'e6', 'd4', 'd5'], ['d4', 'd5', 'c4', 'e6']] },
  position: { w: [['d4', 'd5', 'c4'], ['c4', 'e5', 'Nc3'], ['c4', 'Nf6', 'Nc3'], ['c4', 'c5', 'Nf3']], b: [['d4', 'd5', 'c4', 'e6'], ['e4', 'e6', 'd4', 'd5'], ['c4', 'e5']] },
  trap: { w: [['d4', 'd5', 'Bf4', 'Nf6', 'e3', 'e6', 'Nf3'], ['d4', 'Nf6', 'Bf4', 'e6', 'e3']], b: [['e4', 'd5', 'exd5', 'Qxd5'], ['d4', 'e5']] },
  balance: { w: [['e4'], ['d4'], ['Nf3'], ['c4']], b: [['e4', 'e5'], ['e4', 'c5'], ['d4', 'd5'], ['d4', 'Nf6']] },
  englund: { w: [['d4', 'e5', 'dxe5', 'Nc6', 'Nf3', 'Qe7']], b: [['d4', 'e5', 'dxe5', 'Nc6', 'Nf3', 'Qe7', 'Bf4', 'Qb4+'], ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Nd4']] },
  najdorf: { w: [['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'a6', 'Bg5']], b: [['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'a6'], ['d4', 'Nf6', 'c4', 'c5']] },
};

const VAL = { p: 100, n: 300, b: 320, r: 500, q: 900, k: 0 };
const rnd = (a, b) => a + Math.random() * (b - a);
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

function bookMove(game, bot, color) {
  const hist = game.history();
  if (hist.length > 14) return null;
  const lines = [...(BOOKS[bot.book] ? BOOKS[bot.book][color] : []), ...(BOOKS[bot.style]?.[color] || [])];
  const cands = lines.filter((l) => l.length > hist.length && hist.every((m, i) => l[i] === m)).map((l) => l[hist.length]);
  if (!cands.length || Math.random() > 0.9) return null;
  const san = pick(cands);
  try { const g = new Chess(game.fen()); const mv = g.move(san); return mv ? mv.lan : null; } catch { return null; }
}

function material(game) {
  let n = 0;
  for (const row of game.board()) for (const sq of row) if (sq && sq.type !== 'k' && sq.type !== 'p') n += VAL[sq.type];
  return n; // 양쪽 합 (폰 제외)
}

export function isEndgame(game) { return material(game) <= 2600; }

function kingSquare(game, color) {
  for (const row of game.board()) for (const sq of row) if (sq && sq.type === 'k' && sq.color === color) return sq.square;
  return null;
}
const sqXY = (s) => [s.charCodeAt(0) - 97, Number(s[1]) - 1];
const dist = (a, b) => { const [x1, y1] = sqXY(a), [x2, y2] = sqXY(b); return Math.max(Math.abs(x1 - x2), Math.abs(y1 - y2)); };

// 후보 수 하나가 봇 성향에 얼마나 맞는지 (센티폰 단위 가산점)
function styleBonus(game, mv, bot) {
  const me = mv.color, opp = me === 'w' ? 'b' : 'w';
  const ply = game.history().length;
  const g = new Chess(game.fen());
  g.move(mv);
  const check = g.inCheck();
  const captured = mv.captured ? VAL[mv.captured] : 0;
  const attackedAfter = g.isAttacked(mv.to, opp);
  const defendedAfter = g.isAttacked(mv.to, me);
  const sacrifice = attackedAfter && VAL[mv.piece] > captured + 50 && mv.piece !== 'k';
  const oppK = kingSquare(g, opp);
  const nearKing = oppK ? dist(mv.to, oppK) <= 2 : false;
  const castle = mv.flags.includes('k') || mv.flags.includes('q');
  let b = 0;
  switch (bot.style) {
    case 'attack':
      if (check) b += 40; if (mv.captured) b += 12; if (sacrifice) b += 35; if (nearKing) b += 22;
      if (mv.piece === 'p' && oppK && Math.abs(sqXY(mv.to)[0] - sqXY(oppK)[0]) <= 1) b += 15; // 폰 스톰
      break;
    case 'defense':
      if (mv.captured && Math.abs(VAL[mv.piece] - captured) <= 30) b += 35; // 같은 값 교환
      if (castle) b += 45; if (sacrifice) b -= 40;
      if (mv.piece === 'k' && !castle && !isEndgame(game)) b -= 25;
      break;
    case 'position': {
      const [x] = sqXY(mv.to);
      if (mv.piece === 'p' && x >= 2 && x <= 5 && !mv.captured) b += 12;
      if ((mv.piece === 'n' || mv.piece === 'b') && ply < 20 && (mv.from[1] === '1' || mv.from[1] === '8')) b += 22;
      if (mv.piece === 'q' && ply < 14) b -= 35;
      if (castle) b += 30; if (sacrifice) b -= 30; if (check && !mv.captured) b -= 5;
      break;
    }
    case 'trap': {
      // 상대 기물을 새로 위협하는 수, 오프닝 갬빗
      let threats = 0;
      const after = new Chess(g.fen().replace(/ [wb] /, ` ${me} `).replace(/ [a-h][36] /, ' - '));
      try { for (const m2 of after.moves({ verbose: true, square: mv.to })) if (m2.captured && VAL[m2.captured] >= VAL[mv.piece]) threats++; } catch { /* 국면이 특이하면 무시 */ }
      b += Math.min(threats, 2) * 18;
      if (ply < 12 && mv.piece === 'p' && attackedAfter && !defendedAfter) b += 20;
      if (check) b += 10;
      break;
    }
    default: break;
  }
  if (bot.earlyQueen && mv.piece === 'q' && ply < 16) b += 90;
  if (bot.earlyQueen && mv.piece === 'q' && (mv.to === 'f7' || mv.to === 'f2' || mv.to === 'h5' || mv.to === 'h4' || mv.to === 'f3' || mv.to === 'f6')) b += 40;
  return b;
}

// 마틴용: 지켜지지 않는 칸으로 기물을 옮겨 공짜로 내주는 수
function hangingMoves(game) {
  const out = [];
  for (const mv of game.moves({ verbose: true })) {
    if (mv.piece === 'k' || mv.piece === 'p') continue;
    const g = new Chess(game.fen()); g.move(mv);
    const opp = mv.color === 'w' ? 'b' : 'w';
    if (g.isAttacked(mv.to, opp) && !g.isAttacked(mv.to, mv.color) && !g.isCheckmate()) out.push(mv);
  }
  return out;
}

// timeFrac: 남은 시간 비율(시간 제한 없으면 1)
export async function chooseBotMove(engine, game, bot, { timeFrac = 1, fast = false } = {}) {
  const color = game.turn();
  const legal = game.moves({ verbose: true });
  if (legal.length === 1) return { uci: legal[0].lan, reason: 'only' };

  const book = bookMove(game, bot, color);
  if (book) return { uci: book, reason: 'book' };

  const endgame = isEndgame(game);
  let depth = bot.depth, temp = bot.temp, randomRate = bot.randomRate, hangRate = bot.hangRate || 0;
  if (bot.endgameBoost && endgame) { depth += 4; temp *= 0.5; randomRate = 0; }
  // 시간 압박이면 실수가 늘어남 (남은 시간 10% 미만)
  const pressure = timeFrac < 0.1 ? 3 : timeFrac < 0.2 ? 1.6 : 1;
  temp *= pressure; randomRate *= pressure;
  if (pressure > 1) depth = Math.max(1, depth - 2);

  // '빠르게' 연출이면 계산을 0.9초 안에 끝냄 (기획서: 빠르게 0.3~1초)
  let movetime = bot.movetime || 0;
  if (fast && depth >= 10) movetime = movetime ? Math.min(movetime, 900) : 900;
  const lines = await engine.analyze(game.fen(), { depth, multipv: Math.min(bot.multipv, legal.length), movetime });
  if (!lines.length) return { uci: pick(legal).lan, reason: 'random' };
  const best = lines[0];

  // 낮은 레이팅 봇: 기물을 공짜로 내주거나 아무 수나 두는 실수
  if (hangRate && Math.random() < hangRate) {
    const h = hangingMoves(game); if (h.length) return { uci: pick(h).lan, reason: 'hang', lines };
  }
  // 그 외 봇은 복잡한 국면(후보 평가가 비슷함)이나 시간 압박에서만 블런더
  const complex = lines.length > 2 && Math.abs(lines[0].score - lines[Math.min(2, lines.length - 1)].score) < 40;
  if (randomRate && Math.random() < randomRate * (bot.rating < 900 || complex || pressure > 1 ? 1 : 0.35)) {
    return { uci: pick(legal).lan, reason: 'blunder', lines };
  }
  if (!temp || lines.length === 1) return { uci: best.uci, reason: 'best', lines };

  // 성향 가중치 + 온도(소프트맥스)로 후보 중 선택. 메이트 수는 놓치지 않게 제한.
  const byUci = new Map(legal.map((m) => [m.lan, m]));
  const scored = lines.map((l) => {
    const mv = byUci.get(l.uci);
    const sb = mv ? styleBonus(game, mv, bot) : 0;
    const s = Math.max(-3000, Math.min(3000, l.score));
    return { ...l, sb, val: s + sb };
  });
  if (best.mate && best.mate > 0 && best.mate <= 2 && bot.rating >= 800) return { uci: best.uci, reason: 'mate', lines };
  const top = Math.max(...scored.map((x) => x.val));
  const w = scored.map((x) => Math.exp((x.val - top) / temp));
  const sum = w.reduce((a, b) => a + b, 0);
  let r = Math.random() * sum;
  for (let i = 0; i < scored.length; i++) { r -= w[i]; if (r <= 0) return { uci: scored[i].uci, reason: 'style', lines }; }
  return { uci: scored[0].uci, reason: 'style', lines };
}

// 생각 시간 (기획서 'AI 플레이어 · 생각 시간' 모델). 반환: 밀리초
export function thinkTime({ mode, game, myMs, baseMs, incMs, reason, lines, lastSwing, speed = 1 }) {
  if (mode === 'fast') return rnd(300, 1000);
  const ply = game.history().length;
  const timed = baseMs > 0;
  const remain = timed ? myMs : 5 * 60 * 1000;
  const kind = !timed ? 'rapid' : baseMs <= 2 * 60000 ? 'bullet' : baseMs <= 5 * 60000 ? 'blitz' : 'rapid';
  let t = (remain / 30 + incMs * 0.7) * speed;
  if (ply < 18 || reason === 'book') {
    t = kind === 'bullet' ? rnd(300, 1000) : kind === 'blitz' ? rnd(1000, 2000) : rnd(1000, 4000);
  } else if (reason === 'only' || (lines && lines.length && game.history({ verbose: true }).slice(-1)[0]?.captured && Math.random() < 0.6)) {
    t = rnd(500, 2000);
  } else if (lines && lines.length > 2 && Math.abs(lines[0].score - lines[2].score) < 40) {
    t *= rnd(2, 4);
  } else if (lastSwing) {
    t *= rnd(1.5, 3);
  }
  if (timed && myMs < baseMs * 0.1) t = kind === 'bullet' ? rnd(200, 600) : t * 0.3;
  if (kind === 'rapid' && !timed && Math.random() < 0.05 && ply > 20) t = rnd(8000, 15000); // 시간 제한 없을 때는 장고를 짧게
  else if (kind === 'rapid' && timed && Math.random() < 0.05 && ply > 20) t = rnd(30000, 90000);
  if (timed) t = Math.min(t, Math.max(150, myMs * 0.25));
  return Math.max(150, t);
}

// 동등한 엔드게임이면 무승부 제안을 받아들임
export function botAcceptsDraw(game, evalForBot) {
  return isEndgame(game) && Math.abs(evalForBot) <= 60;
}
