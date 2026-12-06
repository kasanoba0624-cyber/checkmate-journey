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
    depth: 18, multipv: 1, temp: 0, randomRate: 0, resign: 0.9, movetime: 1500 },
];

export const STYLE_NAMES = { attack: '공격형', defense: '수비형', position: '포지션형', trap: '함정형', balance: '밸런스형' };

import { createBrain } from './botbrain.js';
const brain = createBrain(Chess);
export const isEndgame = brain.isEndgame;
export const chooseBotMove = brain.chooseMove;
const rnd = (a, b) => a + Math.random() * (b - a);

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
  // 봇 매칭에서는 오래 생각하지 않음: 장고 없음, 한 수 최대 시간을 짧게 (불렛 1.2초, 블리츠 2.5초, 래피드·제한 없음 3초)
  const cap = kind === 'bullet' ? 1200 : kind === 'blitz' ? 2500 : 3000;
  t = Math.min(t, rnd(cap * 0.75, cap));
  if (timed) t = Math.min(t, Math.max(150, myMs * 0.25));
  return Math.max(150, t);
}

// 동등한 엔드게임이면 무승부 제안을 받아들임
export function botAcceptsDraw(game, evalForBot) {
  return isEndgame(game) && Math.abs(evalForBot) <= 60;
}
