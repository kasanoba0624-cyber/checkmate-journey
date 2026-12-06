// 계정 API 시험: 서버를 켠 뒤  node test/accounts.test.mjs http://localhost:3000
const BASE = (process.argv[2] || 'http://localhost:3000').replace(/\/$/, '');
let pass = 0, fail = 0;
const ok = (cond, msg) => { if (cond) { pass++; console.log('  통과', msg); } else { fail++; console.log('  실패', msg); } };
async function call(method, path, body, key) {
  const r = await fetch(BASE + path, { method, headers: { 'content-type': 'application/json', ...(key ? { authorization: 'Bearer ' + key } : {}) }, body: body ? JSON.stringify(body) : undefined });
  let j = null; try { j = await r.json(); } catch {}
  return { s: r.status, j };
}
const uniq = 't' + Math.random().toString(36).slice(2, 8);

const st = await call('GET', '/api/status');
console.log('저장소:', st.j);

console.log('[닉네임 확인]');
for (const [n, exp] of [['a', false], ['abcdefghijklm', false], ['공백 있음', false], ['이름!', false], ['___', false], ['마틴', false], ['ADMIN', false], [uniq, true], ['새벽체스' + uniq.slice(1, 4), true]]) {
  const r = await call('GET', '/api/nickname/check?name=' + encodeURIComponent(n));
  ok(r.j.available === exp, `"${n}" → ${r.j.available ? '사용 가능' : '불가: ' + r.j.reason}`);
}

console.log('[가입]');
const a = await call('POST', '/api/register', { nickname: uniq, level: 2 });
ok(a.s === 201 && a.j.deviceKey, '가입 201 + 기기 키');
ok(['bullet', 'blitz', 'rapid'].every((m) => a.j.profile.ratings[m].rating === 1200 && a.j.profile.ratings[m].provisional), '중수 → 세 모드 1200, 배치 중(?)');
ok(/^[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}$/.test(a.j.resumeCode), '이어하기 코드 형식 ' + a.j.resumeCode);
ok(['bullet', 'blitz', 'rapid'].every((m) => a.j.profile.history[m].length === 1), '레이팅 기록 시작점 1개씩');
const dup = await call('POST', '/api/register', { nickname: uniq.toUpperCase(), level: 0 });
ok(dup.s === 409, '대소문자만 다른 같은 닉네임 → 409');
const chk = await call('GET', '/api/nickname/check?name=' + uniq);
ok(chk.j.available === false && /이미/.test(chk.j.reason), '가입한 닉네임은 확인에서도 사용 중');
ok((await call('POST', '/api/register', { nickname: uniq + 'x', level: 7 })).s === 400, '없는 실력 단계 → 400');
ok((await call('POST', '/api/register', { nickname: uniq + 'y', level: '1.5' })).s === 400, '실력 단계 소수 → 400');

const levels = [400, 800, 1200, 1600, 2200];
for (let i = 0; i < 5; i++) {
  const r = await call('POST', '/api/register', { nickname: `L${i}${uniq}`.slice(0, 12), level: i });
  ok(r.s === 201 && r.j.profile.ratings.blitz.rating === levels[i], `실력 ${i} → ${levels[i]}`);
}

console.log('[동시에 같은 닉네임 가입]');
const name2 = 'c' + uniq;
const rs = await Promise.all(Array.from({ length: 6 }, () => call('POST', '/api/register', { nickname: name2, level: 1 })));
ok(rs.filter((r) => r.s === 201).length === 1 && rs.filter((r) => r.s === 409).length === 5, '6번 동시 시도 중 1번만 성공');

console.log('[내 정보]');
const me = await call('GET', '/api/me', null, a.j.deviceKey);
ok(me.s === 200 && me.j.profile.nickname === uniq, '기기 키로 내 정보');
ok(me.j.profile.resumeCode === undefined, '프로필에 이어하기 코드 없음');
ok((await call('GET', '/api/me', null, 'nope')).s === 401, '틀린 기기 키 → 401');
ok((await call('GET', '/api/me')).s === 401, '기기 키 없음 → 401');

console.log('[이어하기 코드]');
const rc = await call('GET', '/api/me/resume-code', null, a.j.deviceKey);
ok(rc.j.resumeCode === a.j.resumeCode, '설정에서 보는 코드 = 가입 때 코드');
const lower = a.j.resumeCode.toLowerCase().replace(/-/g, ' ');
const b = await call('POST', '/api/resume', { code: lower });
ok(b.s === 200 && b.j.deviceKey && b.j.deviceKey !== a.j.deviceKey && b.j.profile.nickname === uniq, '소문자·띄어쓰기로 넣어도 이어하기 → 새 기기 키');
ok((await call('GET', '/api/me', null, b.j.deviceKey)).j.profile.nickname === uniq, '새 기기 키로 같은 계정');
ok((await call('GET', '/api/me', null, a.j.deviceKey)).s === 200, '원래 기기도 계속 사용 가능');
const nc = await call('POST', '/api/me/resume-code', null, b.j.deviceKey);
ok(nc.s === 200 && nc.j.resumeCode !== a.j.resumeCode, '새 코드 만들기');
ok((await call('POST', '/api/resume', { code: a.j.resumeCode })).s === 404, '예전 코드는 못 씀');
ok((await call('POST', '/api/resume', { code: nc.j.resumeCode })).s === 200, '새 코드로 이어하기');
ok((await call('POST', '/api/resume', { code: '1234' })).s === 400, '짧은 코드 → 400');

console.log('[프로필]');
const pp = await call('GET', '/api/players/' + encodeURIComponent(uniq.toUpperCase()));
ok(pp.s === 200 && pp.j.profile.nickname === uniq && !('resumeCode' in pp.j.profile), '닉네임으로 프로필 (대소문자 무관, 비공개 값 없음)');
ok((await call('GET', '/api/players/없는사람' + uniq.slice(0, 3))).s === 404, '없는 플레이어 → 404');

console.log(`\n결과: ${pass}개 통과, ${fail}개 실패`);
process.exit(fail ? 1 : 0);
