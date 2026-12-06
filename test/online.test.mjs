// 온라인 대전 서버 시험: 짧은 대기 시간으로 서버를 켠 뒤 실행
//   CJ_TEST=1 CJ_FIRST_MOVE_MS=2500 CJ_RECONNECT_MS=2500 CJ_COUNTDOWN_MS=400 CJ_LEAVE_GRACE_MS=800 PORT=3400 node server.js
//   node test/online.test.mjs http://localhost:3400
// 시간패 시험은 기본 시간을 줄인 서버(CJ_TEST_BASE_MS=2000)에서:  node test/online.test.mjs http://localhost:3401 flag
import { io } from 'socket.io-client';
const BASE = (process.argv[2] || 'http://localhost:3400').replace(/\/$/, '');
const ONLY = process.argv[3] || 'all';
let pass = 0, fail = 0;
const ok = (c, m, x = '') => { if (c) { pass++; console.log('  통과', m, x); } else { fail++; console.log('  실패', m, x); } };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const tag = Math.random().toString(36).slice(2, 6);

async function reg(name, level) {
  const r = await fetch(BASE + '/api/register', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ nickname: name, level }) });
  const j = await r.json(); return { key: j.deviceKey, nick: j.profile.nickname };
}
function client(acc) {
  const s = io(BASE, { auth: { key: acc.key }, transports: ['websocket'], forceNew: true, reconnection: false });
  s.log = []; s.onAny((ev, d) => s.log.push([ev, d]));
  s.on('p', (t, cb) => cb && cb());
  s.req = (ev, d = {}) => new Promise((res) => s.emit(ev, d, res));
  s.flush = () => { for (const x of s.log) x[1] && typeof x[1] === 'object' && (x[1].__used = true); };
  s.wait = (ev, pred = () => true, ms = 6000) => new Promise((res, rej) => {
    const found = s.log.find(([e, d]) => e === ev && d && !d.__used && pred(d));
    if (found) { found[1].__used = true; return res(found[1]); }
    const h = (d) => { if (pred(d)) { s.off(ev, h); clearTimeout(t); d.__used = true; res(d); } };
    const t = setTimeout(() => { s.off(ev, h); rej(new Error('기다림 초과: ' + ev)); }, ms);
    s.on(ev, h);
  });
  s.ready = new Promise((res, rej) => { s.on('connect', res); s.on('connect_error', rej); });
  return s;
}
const mv = (s, g, uci) => s.req('game:move', { id: g.id, uci, ply: g.ply++ });
const mate = ['e2e4', 'e7e5', 'f1c4', 'b8c6', 'd1h5', 'g8f6', 'h5f7'];
async function play(sw, sb, g, list) {
  for (let i = 0; i < list.length; i++) { const r = await mv(i % 2 ? sb : sw, g, list[i]); if (!r.ok) return r; }
  return { ok: true };
}
async function pair(s1, s2, tc) {
  s1.flush(); s2.flush();
  await s1.req('queue:join', { tc }); await s2.req('queue:join', { tc });
  const [g1, g2] = await Promise.all([s1.wait('game:start'), s2.wait('game:start')]);
  const [sw, sb] = g1.my === 'w' ? [s1, s2] : [s2, s1];
  return { g: { id: g1.id, ply: 0 }, g1, g2, sw, sb };
}

if (ONLY === 'flag') {
  console.log('[시간패]');
  const A = await reg('fa' + tag, 2), B = await reg('fb' + tag, 2);
  const a = client(A), b = client(B); await Promise.all([a.ready, b.ready]);
  const { g, sw, sb } = await pair(a, b, '3+0');
  await play(sw, sb, g, ['e2e4', 'e7e5']);
  const t0 = Date.now();
  const e = await sw.wait('game:end', () => true, 6000);
  console.log('    끝날 때까지', Date.now() - t0, 'ms');
  ok(e.over.code === 'timeout' && e.over.winner === 'b', '백이 시간을 다 쓰면 흑 승', e.over.reason);
  const rt = await sw.wait('game:ratings');
  ok(rt.ratings && rt.ratings.b.delta === 20, '시간승 레이팅 +20', JSON.stringify(rt.ratings));
  console.log('[시간 초과지만 상대가 메이트할 기물 없음]');
  // 이건 국면을 만들기 어려워 규칙 판정 함수만 확인하는 2D 시험(e2e2)에 맡김
  a.close(); b.close();
  console.log(`\n결과: ${pass}개 통과, ${fail}개 실패`); process.exit(fail ? 1 : 0);
}

console.log('[접속]');
const bad = client({ key: 'nope' });
try { await bad.ready; ok(false, '틀린 기기 키는 접속 거부'); } catch (e) { ok(e.message === 'no_account', '틀린 기기 키는 접속 거부', e.message); }
const A = await reg('qa' + tag, 2), B = await reg('qb' + tag, 2), C = await reg('qc' + tag, 4), D = await reg('qd' + tag, 2);
let a = client(A), b = client(B), c = client(C), d = client(D);
await Promise.all([a.ready, b.ready, c.ready, d.ready]);
ok(true, '기기 키로 접속 4명');

console.log('[퀵 매치]');
await c.req('queue:join', { tc: '1+0' });              // 2200: 1200과는 ±300 안에 안 들어 매칭 안 됨
let r1 = await a.req('queue:join', { tc: '1+0' });
ok(r1.ok, '대기열 들어감');
ok((await a.req('queue:join', { tc: '1+0' })).error === 'busy', '두 번 들어갈 수 없음');
await b.req('queue:join', { tc: '1+1' });             // 시간 설정이 다르면 안 섞임
await sleep(1200);
ok(!a.log.some(([e]) => e === 'game:start'), '다른 시간 설정·레이팅 차이 큰 상대와는 매칭 안 됨');
await b.req('queue:leave'); await b.req('queue:join', { tc: '1+0' });
let [ga, gb] = await Promise.all([a.wait('game:start'), b.wait('game:start')]);
ok(ga.id === gb.id && ga.my !== gb.my, '같은 시간·비슷한 레이팅끼리 매칭, 색 하나씩', `${ga.my}/${gb.my}`);
ok(ga.white.rating === 1200 && ga.black.rating === 1200 && ga.white.provisional, '대국 정보에 상대 닉네임·레이팅');
ok(ga.clock.w === 60000 && ga.clock.running === null && ga.clock.first.w > 0, '1+0 시계 60초, 첫 수 전에는 안 흐름');
await c.req('queue:leave');
let { g, sw, sb } = { g: { id: ga.id, ply: 0 }, sw: ga.my === 'w' ? a : b, sb: ga.my === 'w' ? b : a };
ok((await sb.req('game:move', { id: g.id, uci: 'e7e5', ply: 0 })).error === 'turn', '상대 차례에 둔 수는 거부');
ok((await sw.req('game:move', { id: g.id, uci: 'e2e5', ply: 0 })).error === 'illegal', '규칙에 어긋난 수는 거부');
await mv(sw, g, 'e2e4');
const m1 = await sb.wait('game:move');
ok(m1.uci === 'e2e4' && m1.san === 'e4' && m1.clock.running === null && m1.clock.first.b > 0, '상대에게 수 전달, 흑 첫 수 마감 시작');
await mv(sb, g, 'e7e5');
const m2 = await sw.wait('game:move', (x) => x.ply === 2);
ok(m2.clock.running === 'w', '양쪽 첫 수 뒤 백 시계 흐름');
await sleep(600);
await mv(sw, g, 'f1c4');
const m3 = await sb.wait('game:move', (x) => x.ply === 3);
ok(m3.clock.w < 60000 - 400 && m3.clock.w > 60000 - 1000 && m3.clock.running === 'b', '백이 쓴 시간만큼 줄고 흑 시계로 넘어감', m3.clock.w);
console.log('[무승부 제안]');
ok((await sw.req('game:draw', { id: g.id })).ok, '무승부 제안');
const dr = await sb.wait('game:draw');
ok(dr.by === 'w', '상대에게 제안 도착', dr.by);
await mv(sb, g, 'b8c6');
const m4 = await sw.wait('game:move', (x) => x.ply === 4);
ok(m4.draw === null, '상대가 받지 않고 수를 두면 제안은 거절된 것으로', m4.draw);
await play(sw, sb, g, ['d1h5', 'g8f6', 'h5f7']);
const end1 = await sb.wait('game:end');
ok(end1.over.code === 'checkmate' && end1.over.winner === 'w' && end1.over.result === '1-0', '체크메이트 판정', end1.over.reason);
const rt1 = await sw.wait('game:ratings');
ok(rt1.ratings.w.delta === 20 && rt1.ratings.b.delta === -20 && rt1.ratings.w.after === 1220, '레이팅 반영 (같은 레이팅, K40 → ±20)', JSON.stringify(rt1.ratings));
const pf = await sw.wait('profile');
ok(pf.profile.ratings.bullet.rating === 1220 && pf.profile.ratings.bullet.w === 1 && pf.profile.ratings.bullet.games === 1 && pf.profile.history.bullet.length === 2, '프로필에 반영 (레이팅·승·판 수·그래프 점)');
ok(pf.profile.ratings.blitz.rating === 1200, '다른 모드 레이팅은 그대로');

console.log('[재대국]');
await sw.req('game:rematch', { id: g.id });
await sb.wait('game:rematch');
await sb.req('game:rematch', { id: g.id });
const [r2w, r2b] = await Promise.all([sw.wait('game:start'), sb.wait('game:start')]);
ok(r2w.my === 'b' && r2b.my === 'w' && r2w.white.rating === 1180 && r2w.black.rating === 1220, '양쪽이 누르면 색을 바꿔 다시, 바뀐 레이팅으로');
g = { id: r2w.id, ply: 0 }; [sw, sb] = [sb, sw];
await sw.req('game:resign', { id: g.id });
const ab = await sb.wait('game:end', (x) => x.id === g.id);
ok(ab.over.aborted && ab.over.code === 'abort_left', '첫 수 전 기권은 대국 취소 (레이팅 변화 없음)');
await sleep(300);
ok(!sw.log.some(([e, x]) => e === 'game:ratings' && x.id === g.id), '취소된 대국은 레이팅 계산 없음');

console.log('[첫 수 30초 → 취소]');
await sw.req('game:rematch', { id: g.id }); await sb.req('game:rematch', { id: g.id });
const r3 = await sw.wait('game:start'); await sb.wait('game:start');
const ab2 = await sw.wait('game:end', (x) => x.id === r3.id, 6000);
ok(ab2.over.code === 'abort_first' && ab2.over.aborted, '첫 수를 제때 안 두면 취소', ab2.over.reason);

console.log('[무승부 합의 · 재접속 · 접속 끊김 패]');
await sw.req('game:leave', { id: r3.id }); await sb.req('game:leave', { id: r3.id });
({ g, sw, sb } = await pair(a, b, '3+2'));
await play(sw, sb, g, ['d2d4', 'd7d5']);
await sw.req('game:draw', { id: g.id }); await sb.wait('game:draw');
const acc = await sb.req('game:draw', { id: g.id });
const de = await sw.wait('game:end', (x) => x.id === g.id);
ok(acc.accepted && de.over.code === 'agreement' && de.over.result === '1/2-1/2', '무승부 제안 수락');
await sw.req('game:leave', { id: g.id }); await sb.req('game:leave', { id: g.id });
({ g, sw, sb } = await pair(a, b, '3+2'));
await play(sw, sb, g, ['g1f3', 'g8f6', 'c2c4']);
const blackAcc = sb === a ? A : B;
sb.close();
const dc = await sw.wait('game:opp:disc');
ok(dc.left > 2000, '상대 접속 끊김 알림 + 유예 시간', dc.left);
const sb2 = client(blackAcc); await sb2.ready;
const back = await sw.wait('game:opp:back');
const hello = await sb2.req('hello');
ok(back && hello.game && hello.game.id === g.id && hello.game.moves.join(' ') === 'g1f3 g8f6 c2c4' && hello.game.clock.running === 'b', '다시 접속하면 같은 대국으로 복귀 (수·시계 그대로)');
await mv(sb2, g, 'e7e6');
sb2.close();
const ae = await sw.wait('game:end', (x) => x.id === g.id, 7000);
ok(ae.over.code === 'abandon' && ae.over.winner === 'w', '유예 시간이 지나면 접속 끊긴 쪽(흑) 패배', ae.over.reason);
const sbAgain = client(blackAcc); await sbAgain.ready;
const h2 = await sbAgain.req('hello');
ok(h2.game && h2.game.over && h2.game.over.code === 'abandon', '돌아오면 끝난 대국 결과를 보여 줌');
await sbAgain.req('game:leave', { id: g.id }); await sw.req('game:leave', { id: g.id });
if (blackAcc === A) a = sbAgain; else b = sbAgain;   // 끊었던 쪽을 다시 붙은 소켓으로

console.log('[룸]');
for (const s of [a, b, c, d]) s.flush();
await d.req('rooms:watch');
const cr = await a.req('room:create', { name: '한판 해요', tc: '3+2', color: 'w', rated: true, password: 'pw12' });
ok(cr.room && cr.room.state === 'waiting' && cr.room.locked && cr.room.youAreHost, '방 만들기 (비밀번호)');
ok((await a.req('queue:join', { tc: '1+0' })).error === 'busy', '방에 있으면 퀵 매치 불가');
const lst = await d.wait('rooms:list', (x) => x.some((rm) => rm.id === cr.room.id));
const item = lst.find((rm) => rm.id === cr.room.id);
ok(item.name === '한판 해요' && item.host.nick === A.nick && typeof item.host.rating === 'number' && item.mode === 'blitz' && item.rated && item.locked, '방 찾기 목록에 이름·호스트·레이팅·모드·반영·자물쇠');
ok((await d.req('room:join', { id: cr.room.id, password: 'xx' })).error === 'password', '비밀번호 틀리면 못 들어감');
const jn = await d.req('room:join', { id: cr.room.id, password: 'pw12' });
ok(jn.room && jn.room.state === 'countdown' && jn.room.startsIn > 0, '들어가면 카운트다운');
const hs = await a.wait('room:state', (x) => x.state === 'countdown');
ok(hs.guest.nick === D.nick, '호스트에게 손님 도착 알림');
const [rga, rgd] = await Promise.all([a.wait('game:start'), d.wait('game:start')]);
ok(rga.my === 'w' && rgd.my === 'b' && rga.kind === 'room' && rga.rated, '카운트다운 뒤 시작, 호스트가 고른 색(백)');
let rg = { id: rga.id, ply: 0 };
const deltas = [];
for (let i = 0; i < 4; i++) {
  const [w, bk] = (i % 2 === 0) ? [a, d] : [d, a];
  await play(w, bk, rg, ['e2e4', 'e7e5']);
  await bk.req('game:resign', { id: rg.id });
  await w.wait('game:end', (x) => x.id === rg.id);
  const rr = await w.wait('game:ratings', (x) => x.id === rg.id);
  deltas.push(rr.ratings ? rr.ratings.w.delta : 'X:' + (rr.note || ''));
  if (i < 3) {
    await w.req('game:rematch', { id: rg.id }); await bk.req('game:rematch', { id: rg.id });
    const ns = await a.wait('game:start'); await d.wait('game:start');
    rg = { id: ns.id, ply: 0 };
  }
}
ok(typeof deltas[0] === 'number' && typeof deltas[2] === 'number' && String(deltas[3]).startsWith('X:'), '반영 방도 같은 상대와 하루 3판까지만 반영', JSON.stringify(deltas));
await d.req('game:leave', { id: rg.id });
const back2 = await a.wait('room:state', (x) => x.state === 'waiting' && !x.guest);
ok(back2, '손님이 나가면 방은 호스트만 남은 대기 상태');
const lst3 = await d.req('rooms:watch');
ok(lst3.rooms.some((rm) => rm.id === cr.room.id), '다시 방 찾기 목록에 보임');
await d.req('room:join', { id: cr.room.id, password: 'pw12' });
await a.req('room:leave');
const cl = await d.wait('room:closed');
ok(cl.id === cr.room.id, '호스트가 나가면 방이 닫히고 손님에게 알림');

console.log('[친선 방]');
const fr = await c.req('room:create', { name: '', tc: '10+0', color: 'b', rated: false });
ok(fr.room.name === C.nick + '의 방' && fr.room.rated === false, '이름을 비우면 "닉네임의 방", 친선');
await d.req('room:join', { id: fr.room.id });
const [fc, fd] = await Promise.all([c.wait('game:start'), d.wait('game:start')]);
ok(fc.my === 'b' && fc.rated === false, '친선 방 대국 시작, 호스트 흑');
const fg = { id: fc.id, ply: 0 };
await play(d, c, fg, mate);
const fe = await c.wait('game:end', (x) => x.id === fc.id);
await sleep(500);
ok(fe.over.winner === 'w' && !c.log.some(([e, x]) => e === 'game:ratings' && x.id === fc.id), '친선 대국은 레이팅 변화 없음');

for (const s of [a, b, c, d]) s.close();
console.log(`\n결과: ${pass}개 통과, ${fail}개 실패`);
process.exit(fail ? 1 : 0);
