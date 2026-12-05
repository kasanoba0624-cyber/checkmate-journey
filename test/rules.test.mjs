// 규칙 판정 자동 검사: node test/rules.test.mjs
import { Chess } from 'chess.js';
import assert from 'node:assert/strict';

let pass = 0;
const t = (name, fn) => { fn(); pass++; console.log('  ✓', name); };

console.log('규칙 판정');
t('API 존재', () => {
  const g = new Chess();
  for (const f of ['isCheckmate', 'isStalemate', 'isInsufficientMaterial', 'isThreefoldRepetition', 'isDrawByFiftyMoves', 'isAttacked', 'get', 'put', 'remove', 'setHeader', 'pgn', 'undo'])
    assert.equal(typeof g[f], 'function', f);
  assert.equal(g.move('e4').lan, 'e2e4');
});
t('킹사이드·퀸사이드 캐슬링', () => {
  const g = new Chess('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1');
  const k = g.move({ from: 'e1', to: 'g1' }); assert.ok(k.flags.includes('k')); assert.equal(g.get('f1').type, 'r');
  const q = g.move({ from: 'e8', to: 'c8' }); assert.ok(q.flags.includes('q')); assert.equal(g.get('d8').type, 'r');
});
t('체크 중·공격받는 칸 통과 캐슬링 금지', () => {
  const g = new Chess('4k3/8/8/8/8/8/5r2/R3K2R w KQ - 0 1'); // f1 공격받음
  assert.ok(!g.moves({ square: 'e1', verbose: true }).some((m) => m.to === 'g1'));
  assert.ok(g.moves({ square: 'e1', verbose: true }).some((m) => m.to === 'c1'));
});
t('앙파상', () => {
  const g = new Chess('4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 1');
  const m = g.move({ from: 'e5', to: 'd6' }); assert.ok(m.flags.includes('e')); assert.equal(g.get('d5'), undefined);
});
t('앙파상은 바로 다음 수에만', () => {
  const g = new Chess('4k3/2p5/8/3P4/8/8/8/4K3 b - - 0 1');
  g.move('c5'); g.move('Ke2'); g.move('Ke7');
  assert.ok(!g.moves({ square: 'd5', verbose: true }).some((m) => m.to === 'c6' && m.flags.includes('e')));
});
t('프로모션 4종', () => {
  for (const p of ['q', 'r', 'b', 'n']) {
    const g = new Chess('8/4P3/8/8/8/8/k7/4K3 w - - 0 1');
    g.move({ from: 'e7', to: 'e8', promotion: p }); assert.equal(g.get('e8').type, p);
  }
});
t('체크메이트', () => {
  const g = new Chess(); for (const m of ['f3', 'e5', 'g4', 'Qh4#']) g.move(m); assert.ok(g.isCheckmate());
});
t('스테일메이트', () => { const g = new Chess('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1'); assert.ok(g.isStalemate()); });
t('기물 부족 (킹+나이트 vs 킹)', () => { assert.ok(new Chess('8/8/8/4k3/8/8/8/4KN2 w - - 0 1').isInsufficientMaterial()); });
t('50수 규칙 (100반수)', () => {
  const g = new Chess('4k3/8/8/8/8/8/8/4K2R w - - 99 80');
  assert.ok(!g.isDrawByFiftyMoves()); g.move('Rh2'); assert.ok(g.isDrawByFiftyMoves());
});
t('같은 국면 3회 반복', () => {
  const g = new Chess();
  for (const m of ['Nf3', 'Nf6', 'Ng1', 'Ng8', 'Nf3', 'Nf6', 'Ng1', 'Ng8']) g.move(m);
  assert.ok(g.isThreefoldRepetition());
});
console.log(`\n${pass}개 통과`);
