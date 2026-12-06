// AI 대국 시험: CJ_TEST=1 CJ_AI_AFTER_MS=800 CJ_VIRTUAL_MS=4000 PORT=3700 node server.js 로 켠 뒤
//   node test/ai.test.mjs http://localhost:3700 [bullet|blitz]
import { io } from 'socket.io-client';
import { Chess } from 'chess.js';
const BASE = (process.argv[2] || 'http://localhost:3700').replace(/\/$/, '');
const TC = process.argv[3] === 'blitz' ? '3+0' : '1+0';
let pass = 0, fail = 0;
const ok = (c, m, x = '') => { if (c) { pass++; console.log('  통과', m, x); } else { fail++; console.log('  실패', m, x); } };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const j = async (p, o) => (await fetch(BASE + p, o)).json();
const tag = Math.random().toString(36).slice(2, 6);
const reg = await j('/api/register', { method: 'POST', headers: { 'content-type': 'application/json', 'accept-language': 'ko-KR,ko;q=0.9' }, body: JSON.stringify({ nickname: 'ai' + tag, level: 2 }) });
ok(reg.profile.country === 'KR', '가입 때 브라우저 언어로 국기(KR)');
const s = io(BASE, { auth: { key: reg.deviceKey }, transports: ['websocket'] });
s.on('p', (t, cb) => cb && cb());
await new Promise((r) => s.on('connect', r));
const ask = (ev, d = {}) => new Promise((r) => s.emit(ev, d, r));
const lb0 = await j('/api/leaderboard?mode=' + (TC === '1+0' ? 'bullet' : 'blitz'));
ok(lb0.entries.length === 100 && lb0.online > 0 && lb0.entries.every((e) => e.games >= 10), '순위표 100명 + 접속자 수', `접속 ${lb0.online}명`);

console.log(`[퀵 매치 ${TC} → AI 투입]`);
const t0 = Date.now();
await ask('queue:join', { tc: TC });
const st = await new Promise((r) => s.once('game:start', r));
const waited = Date.now() - t0;
const my = st.my, opp = my === 'w' ? st.black : st.white;
ok(waited < 4000, '사람이 없으면 AI가 들어옴', `${waited}ms 기다림, 상대 ${opp.nick} (${opp.rating}, ${opp.country})`);
ok(Math.abs(opp.rating - 1200) <= 100, '±100 이내 AI', opp.rating);
ok(!('ai' in opp) && Object.keys(opp).sort().join() === 'avatar,country,nick,provisional,rating', '대국 정보에 AI라는 표시 없음 (사람과 같은 모양)');
const prof = await j('/api/players/' + encodeURIComponent(opp.nick));
ok(prof.profile && prof.profile.nickname === opp.nick && prof.profile.joinedAt && !('level' in prof.profile), 'AI 프로필 보기 (가입일·레이팅·그래프)', `판 수 ${Object.values(prof.profile.ratings).map((r) => r.games).join('/')}`);

const g = new Chess();
let ply = 0, over = null, ratings = null;
const aiTimes = [];
let lastSent = 0;
s.on('game:move', (d) => {
  if (d.id !== st.id || d.ply <= ply) return;
  g.move({ from: d.uci.slice(0, 2), to: d.uci.slice(2, 4), promotion: d.uci[4] }); ply = d.ply;
  aiTimes.push(Date.now() - lastSent);
});
s.on('game:end', (d) => { if (d.id === st.id) over = d.over; });
s.on('game:ratings', (d) => { if (d.id === st.id) ratings = d.ratings; });
const drawOffers = [];
s.on('game:draw', (d) => drawOffers.push(d));
let declined = null; s.on('game:draw:declined', (d) => { declined = d; });
// 나는 아무 합법 수나 빠르게 (사람 흉내는 필요 없음)
let offered = false;
while (!over && ply < 300) {
  if (g.turn() === my) {
    const ms = g.moves({ verbose: true });
    if (!ms.length) { await sleep(100); continue; }   // 끝난 판: 종료 알림 기다림
    const mv = ms[Math.floor(Math.random() * ms.length)];
    g.move(mv); ply++; lastSent = Date.now();
    const r = await ask('game:move', { id: st.id, uci: mv.lan, ply: ply - 1 });
    if (!r.ok) { console.log('   수 거부', r.error); break; }
    if (!offered && ply >= 4) { offered = true; await ask('game:draw', { id: st.id }); }
  }
  await sleep(20);
}
await sleep(600);
ok(declined && declined.by !== my, '불리하지 않은 AI는 초반 무승부 제안을 거절', declined ? '거절함' : '응답 없음');
ok(!!over, 'AI와 대국이 끝까지 진행', over && `${over.result} ${over.reason} · ${ply}수`);
const ts = aiTimes.filter((x) => x < 1e6).slice(1);
const med = ts.slice().sort((a, b) => a - b)[Math.floor(ts.length / 2)];
console.log('   AI 생각 시간(ms) 처음 12수:', aiTimes.slice(0, 12).join(' '), '/ 중간값', med, '/ 최대', Math.max(...ts));
ok(ts.length > 3 && Math.max(...ts) < (TC === '1+0' ? 15000 : 40000), 'AI 생각 시간이 시간 설정에 맞음');
await sleep(1500);
ok(ratings && Math.abs(ratings.w.delta) > 0 && Math.sign(ratings.w.delta) === -Math.sign(ratings.b.delta), 'AI와의 대국도 레이팅 반영', JSON.stringify(ratings));
const lb1 = await j('/api/leaderboard?mode=' + (TC === '1+0' ? 'bullet' : 'blitz'));
const meRow = await j('/api/players/' + encodeURIComponent(opp.nick));
const aiAfter = meRow.profile.ratings[TC === '1+0' ? 'bullet' : 'blitz'].rating;
ok(ratings && aiAfter === ratings[my === 'w' ? 'b' : 'w'].after || aiAfter !== opp.rating, 'AI 레이팅이 바뀌어 프로필에 반영', `${opp.rating} → ${aiAfter}`);
// AI는 재대국을 받거나 나감
const res = await Promise.race([
  new Promise((r) => s.once('game:opp:left', () => r('나감'))),
  new Promise((r) => s.once('game:rematch', () => r('재대국 요청'))),
  sleep(9000).then(() => '대기 중'),
]);
ok(['나감', '재대국 요청', '대기 중'].includes(res), '대국 뒤 AI 행동', res + ' / ' + over.code);
if (res !== '나감') {
  const started = new Promise((r) => s.once('game:start', () => r('재대국 시작')));
  const leftP = new Promise((r) => s.once('game:opp:left', () => r('AI가 나감')));
  const rr = await ask('game:rematch', { id: st.id });
  const nx = await Promise.race([started, leftP, sleep(30000).then(() => '응답 없음')]);
  ok(nx !== '응답 없음', '재대국 요청에 AI가 응답 (개인 확률)', nx);
}
console.log('[가상 대국]');
const before = Object.fromEntries((await j('/api/leaderboard?mode=blitz')).entries.map((e) => [e.nick, e.rating]));
await sleep(9000);
const after = (await j('/api/leaderboard?mode=blitz')).entries;
const moved = after.filter((e) => before[e.nick] != null && before[e.nick] !== e.rating).length;
ok(moved > 0, 'AI끼리 가상 대국으로 레이팅이 움직임 (순위 100위 안 기준)', `${moved}명 바뀜`);
s.close();
console.log(`\n결과: ${pass}개 통과, ${fail}개 실패`);
process.exit(fail ? 1 : 0);
