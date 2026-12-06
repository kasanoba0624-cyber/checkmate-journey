# 상대 캐릭터 자세 검사: 쉬는 자세·64칸 집기·시계 누르기에서 탁자·판·기물 침범, 손 닿음, 목 꺾임 측정
# 실행: 서버를 켠 뒤 python3 test/rig_check.py http://localhost:3000/
import asyncio, sys, json
from playwright.async_api import async_playwright
URL=sys.argv[1] if len(sys.argv)>1 else 'http://localhost:3123/'
JS = r"""async () => {
  const THREE = await import('three');
  const v = __cj.v3, rig = v.rig, mesh = rig.mesh, top = v.tableTop, R = 0.53;
  const pos = mesh.geometry.attributes.position, si = mesh.geometry.attributes.skinIndex, sw = mesh.geometry.attributes.skinWeight;
  const boneNames = mesh.skeleton.bones.map(b => b.name.replace(/^mixamorig:?/, ''));
  const part = (i) => { let best = 0, w = -1; for (let k = 0; k < 4; k++) { const ww = sw.getComponent(i, k); if (ww > w) { w = ww; best = si.getComponent(i, k); } }
    const n = boneNames[best]; return /Hand/.test(n) ? 'hand' : /Arm/.test(n) ? 'arm' : /Spine|Neck|Head|Shoulder/.test(n) ? 'body' : 'leg'; };
  const parts = []; for (let i = 0; i < pos.count; i++) parts.push(part(i));
  const settle = (n = 90) => { for (let i = 0; i < n; i++) rig.update(1 / 60, {}); mesh.updateMatrixWorld(true); mesh.skeleton.update(); };
  const ang = () => {
    const P = (n) => rig.bones[n].getWorldPosition(new THREE.Vector3());
    const d1 = P('Neck').sub(P('Spine2')).normalize(), d2 = P('Head').sub(P('Neck')).normalize(), d3 = P('HeadTop_End').sub(P('Head')).normalize();
    return [Math.round(THREE.MathUtils.radToDeg(d1.angleTo(d2))), Math.round(THREE.MathUtils.radToDeg(d2.angleTo(d3)))];
  };
  let neckMax = [0, 0, ''];
  let tgt = null;
  const measure = () => {
    const out = { tableHits: 0, boardHits: 0, under: 0, maxDepth: 0, by: {} };
    const p = new THREE.Vector3();
    for (let i = 0; i < pos.count; i++) {
      p.fromBufferAttribute(pos, i); mesh.applyBoneTransform(i, p); p.applyMatrix4(mesh.matrixWorld);
      const r = Math.hypot(p.x, p.z);
      if (parts[i] === 'leg') { // 다리는 탁자 아래가 정상, 상판 두께 구간·상판 위 판 영역만 검사
        if (r < R && p.y < top + 0.02 && p.y > top - 0.05) { out.legHits = (out.legHits||0)+1; out.maxDepth = Math.max(out.maxDepth, Math.min(top + 0.02 - p.y, 0.07)); }
        if (r < R && p.y >= top + 0.02 && p.y < top + 0.2) { out.legAbove = (out.legAbove||0)+1; }
        continue;
      }
      if (r < R && p.y < top && p.y > top - 0.05) { out.tableHits++; out.maxDepth = Math.max(out.maxDepth, top - p.y); out.by[parts[i]] = (out.by[parts[i]]||0)+1; if (!out.ex || out.ex.y > p.y) out.ex = {x:+p.x.toFixed(3), y:+p.y.toFixed(3), z:+p.z.toFixed(3), part: parts[i], bone: boneNames[si.getComponent(i,0)]}; }
      if (r < R && p.y <= top - 0.05 && p.y > 0.2) out.under++;
      if (Math.abs(p.x) < 0.27 && Math.abs(p.z) < 0.27 && p.y < top + 0.017 && p.y > top - 0.05) out.boardHits++;
      if (tgt) { // 다른 64칸 모두에 킹(높이 9.5cm, 반지름 2cm)이 서 있다고 보고 손·팔이 그 원기둥에 들어가는지
        const lp = v.boardGroup.worldToLocal(p.clone()), lt = v.boardGroup.worldToLocal(tgt.clone());
        const f = Math.round(3.5 - lp.x / 0.058), r = Math.round(lp.z / 0.058 + 3.5);
        if (f >= 0 && f < 8 && r >= 0 && r < 8) {
          const cx = (3.5 - f) * 0.058, cz = (r - 3.5) * 0.058;
          const isTarget = Math.abs(cx - lt.x) < 0.01 && Math.abs(cz - lt.z) < 0.01;
          if (!isTarget && Math.hypot(lp.x - cx, lp.z - cz) < 0.02 && p.y < top + 0.017 + 0.095) { out.handNeighbor = (out.handNeighbor||0)+1; out.hnPart = parts[i]; (out.hnPts = out.hnPts || []).push([boneNames[si.getComponent(i,0)], +(lp.x - lt.x).toFixed(3), +(lp.z - lt.z).toFixed(3), +(p.y - top - 0.017).toFixed(3)]); }
        }
      }
      if (parts[i] !== 'hand' && Math.abs(p.x) < 0.235 && Math.abs(p.z) < 0.235 && p.y < top + 0.127 && p.y >= top + 0.017) { out.pieceZone = (out.pieceZone||0)+1; out.pzBones = out.pzBones || {}; const bn = boneNames[si.getComponent(i,0)]; out.pzBones[bn] = (out.pzBones[bn]||0)+1; (out.pzPts = out.pzPts || []).push([+p.x.toFixed(3), +(p.y-top).toFixed(3), +p.z.toFixed(3)]); out.pzMin = Math.min(out.pzMin ?? 9, +(p.y-top).toFixed(3)); }
    }
    out.maxDepth = +out.maxDepth.toFixed(3);
    const a = ang(); out.neck = a; if (a[0] + a[1] > neckMax[0] + neckMax[1]) neckMax = [a[0], a[1], curSq];
    return out;
  };
  const res = {}; let curSq = 'rest';
  rig.reset(); settle(); res.rest = measure();
  const W = (n) => rig.bones[n].getWorldPosition(new THREE.Vector3()).toArray().map(x=>+x.toFixed(3));
  res.restJoints = { RArm: W('RightArm'), RFore: W('RightForeArm'), RHand: W('RightHand'), RIdx: W('RightHandIndex4'), top, half: v.boardHalf, armLen: rig.armLen };
  let worst = { tableHits: 0, boardHits: 0, under: 0, maxDepth: 0, sq: '' }, unreached = [];
  for (const f of 'abcdefgh') for (const r of '12345678') {
    const sq = f + r; curSq = sq; const t = v.boardGroup.localToWorld(v.sqLocal(sq, 0.068));
    const side = v.handSide(sq);
    rig.hands.L.target.copy(rig.hands.L.rest); rig.hands.R.target.copy(rig.hands.R.rest);
    tgt = t; rig.hands[side].target.copy(t); rig.hands[side].grip = true; rig.hands[side === 'L' ? 'R' : 'L'].grip = false; rig.anims = []; settle();
    const m = measure();
    const hp = rig.bones[(side === 'L' ? 'Left' : 'Right') + 'HandIndex4'].getWorldPosition(new THREE.Vector3());
    if (hp.distanceTo(t) > 0.03) unreached.push(sq + ':' + hp.distanceTo(t).toFixed(2) + ' lean ' + rig.lean.toFixed(2));
    const sc = (o) => o.tableHits + o.boardHits + o.under + (o.pieceZone||0) + (o.legHits||0) + (o.legAbove||0) + (o.handNeighbor||0); if (sc(m) > sc(worst)) worst = { ...m, sq };
  }
  tgt = null; res.reachWorst = worst; res.unreached = unreached;
  const btn = v.clock.buttons.far.g.getWorldPosition(new THREE.Vector3()); btn.y += 0.012;
  curSq = 'clock'; rig.hands.L.target.copy(btn); rig.hands.L.grip = true; rig.hands.R.grip = false; rig.hands.R.target.copy(rig.hands.R.rest); settle(); res.clock = measure();
  rig.reset(); settle();
  res.neckMax = neckMax;
  { const t = v.boardGroup.localToWorld(v.sqLocal('g1', 0.068)); rig.hands.L.target.copy(rig.hands.L.rest); rig.hands.R.target.copy(rig.hands.R.rest); rig.hands[v.handSide('g1')].target.copy(t); rig.hands[v.handSide('g1')].grip = true; settle();
    const P = (n) => rig.bones[n].getWorldPosition(new THREE.Vector3()).toArray().map(x => +x.toFixed(3));
    { const t2 = v.boardGroup.localToWorld(v.sqLocal('e1', 0.068)); const sd = v.handSide('e1'); rig.hands[sd].target.copy(t2); rig.hands[sd].grip = true; settle();
      const S = sd === 'L' ? 'Left' : 'Right'; const wf = rig.wristFor(sd);
      const hnd = P(S+'Hand'), i1 = P(S+'HandIndex1'), i4 = P(S+'HandIndex4');
      const V3 = (a) => new THREE.Vector3(...a);
      const act = V3(i4).sub(V3(hnd)).normalize(), act1 = V3(i1).sub(V3(hnd)).normalize();
      res.g2 = { side: sd, want: wf.fingerDir.toArray().map(x=>+x.toFixed(2)), wantDeg: Math.round(THREE.MathUtils.radToDeg(wf.fingerDir.angleTo(new THREE.Vector3(0,-1,0)))),
        actualTipDeg: Math.round(THREE.MathUtils.radToDeg(act.angleTo(new THREE.Vector3(0,-1,0)))), actualKnuckleDeg: Math.round(THREE.MathUtils.radToDeg(act1.angleTo(new THREE.Vector3(0,-1,0)))),
        wristWant: wf.wrist.toArray().map(x=>+x.toFixed(3)), wrist: hnd, tip: i4, target: t2.toArray().map(x=>+x.toFixed(3)),
        widthLocal: rig.handWidth[sd].toArray().map(x=>+x.toFixed(3)), width: rig.handWidth[sd].clone().applyQuaternion(rig.bones[S+'Hand'].getWorldQuaternion(new THREE.Quaternion())).toArray().map(x=>+x.toFixed(2)), lean: +rig.lean.toFixed(2) }; }
    res.g1 = { neck: P('Neck'), head: P('Head'), spine2: P('Spine2'), hips: P('Hips'), lean: +rig.lean.toFixed(2), m: measure() }; rig.reset(); settle(); }
  return res;
}"""
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(channel='chrome', args=['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'])
        pg=await b.new_page(viewport={'width':1366,'height':768}); errs=[]
        pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto(URL); await pg.evaluate("localStorage.clear()")
        # 3단계부터 첫 화면이 닉네임 화면이라 시험용 계정을 하나 만든다
        await pg.evaluate("""async () => {
          const nick = 'rig' + Math.random().toString(36).slice(2, 9);
          const j = await (await fetch('/api/register', {method:'POST', headers:{'content-type':'application/json'}, body: JSON.stringify({nickname: nick, level: 2})})).json();
          localStorage.setItem('cj.deviceKey', j.deviceKey); localStorage.setItem('cj.profile', JSON.stringify(j.profile));
        }""")
        await pg.reload(); await pg.wait_for_selector('#scr-home.active', timeout=15000)
        await pg.click('#btn-bots'); await pg.wait_for_function("document.querySelector('#engine-state').classList.contains('ok')", timeout=30000)
        await pg.evaluate("Object.assign(__cj.setup,{botId:'captain',time:'5+0',color:'w',think:'fast'}); __cj.newGame()")
        await pg.wait_for_function("__cj.v3 && __cj.v3.ready", timeout=90000); await pg.wait_for_timeout(500)
        r=await pg.evaluate(JS); print(json.dumps(r, ensure_ascii=False, indent=1)); print(errs)
        if len(sys.argv)>2:
            await pg.wait_for_timeout(800); await pg.screenshot(path=sys.argv[2])
        await b.close()
asyncio.run(main())
