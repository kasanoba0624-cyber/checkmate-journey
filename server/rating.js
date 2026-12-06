'use strict';
// 레이팅 (기획서 '레이팅 시스템'): Elo, S = 승 1 · 무 0.5 · 패 0
//   K: 레이팅 2400 이상 10, 그 아래에서 해당 모드 첫 20판 40, 21판째부터 20
//   최저 레이팅 100
const FLOOR = 100;

function kFactor(rating, gamesBefore) {
  if (rating >= 2400) return 10;
  return gamesBefore < 20 ? 40 : 20;
}
const expected = (r, opp) => 1 / (1 + Math.pow(10, (opp - r) / 400));

// a, b: { rating, games } (대국 전), score: a 기준 1 | 0.5 | 0
function elo(a, b, score) {
  const ea = expected(a.rating, b.rating), eb = 1 - ea;
  const na = Math.max(FLOOR, Math.round(a.rating + kFactor(a.rating, a.games) * (score - ea)));
  const nb = Math.max(FLOOR, Math.round(b.rating + kFactor(b.rating, b.games) * ((1 - score) - eb)));
  return { a: na, b: nb };
}

module.exports = { elo, kFactor, expected, FLOOR };
