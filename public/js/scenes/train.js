// 11. 달리는 기차 비즈니스석 (비 오는 낮)
// 체스는 손에 든 휴대폰(2D 앱 화면)으로 두고, 객실과 창밖은 3D. 폰을 탁자에 내려놓고 주위를 자유롭게 둘러볼 수 있음
// 좌표: 내 좌석 = 원점, 진행 방향 +z, 창가(왼쪽) 벽 x = +0.55, 통로 x -0.35 ~ -0.95, 2인석 x -1.25 / -1.85, 오른쪽 벽 x = -2.35
// 창밖 세상은 길이 L 조각들을 -z 로 흘려보내고, 지나간 조각은 맨 뒤로 다시 붙임 (들판·터널·강 철교·도시)
import { THREE } from './kit.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

export async function build(k) {
  const XL = 0.55, XR = -2.35, Z0 = -8.6, Z1 = 10.4, ROW = 1.15;
  const GY = -1.35;                         // 바깥 땅 높이 (객실 바닥보다 아래)
  const V = 38;                             // 기차 속도 (m/s)

  // ---------- 재질 ----------
  const panelM = k.color(0xe4e0d8, 0.55, 0.05, { side: THREE.DoubleSide });
  const lowerM = k.color(0x5c5a58, 0.6, 0.1, { side: THREE.DoubleSide });
  const leather = k.color(0x5b2b24, 0.42, 0.05);
  const leatherDk = k.color(0x3a1d19, 0.5, 0.05);
  const plastic = k.color(0x2c2e31, 0.45, 0.2);
  const metal = k.color(0xb8bec4, 0.28, 0.85);
  const coverM = k.color(0xf2efe8, 0.85);
  const carpetT = k.canvasTex(256, 256, (c, w, h) => { c.fillStyle = '#2c3446'; c.fillRect(0, 0, w, h); for (let i = 0; i < 2600; i++) { c.fillStyle = `rgba(${90 + Math.random() * 40},${100 + Math.random() * 40},${140 + Math.random() * 40},0.25)`; c.fillRect(Math.random() * w, Math.random() * h, 2, 2); } c.strokeStyle = 'rgba(180,150,90,0.35)'; c.lineWidth = 3; for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { c.beginPath(); c.arc(i * 64 + 32, j * 64 + 32, 9, 0, 7); c.stroke(); } });
  carpetT.wrapS = carpetT.wrapT = THREE.RepeatWrapping; carpetT.repeat.set(4, 26);
  const carpet = new THREE.MeshStandardMaterial({ map: carpetT, roughness: 0.95 });
  const aisleT = k.canvasTex(64, 256, (c, w, h) => { c.fillStyle = '#5a3a32'; c.fillRect(0, 0, w, h); c.fillStyle = 'rgba(200,170,110,0.5)'; c.fillRect(4, 0, 3, h); c.fillRect(w - 7, 0, 3, h); });
  aisleT.wrapS = aisleT.wrapT = THREE.RepeatWrapping; aisleT.repeat.set(1, 30);

  // ---------- 객실 바닥·벽·천장 ----------
  const fl = new THREE.Mesh(new THREE.PlaneGeometry(XL - XR, Z1 - Z0), carpet); fl.rotation.x = -Math.PI / 2; fl.position.set((XL + XR) / 2, 0, (Z0 + Z1) / 2); fl.receiveShadow = true; k.add(fl);
  const ai = new THREE.Mesh(new THREE.PlaneGeometry(0.6, Z1 - Z0), new THREE.MeshStandardMaterial({ map: aisleT, roughness: 0.95 })); ai.rotation.x = -Math.PI / 2; ai.position.set(-0.65, 0.003, (Z0 + Z1) / 2); k.add(ai);
  const rows = []; for (let z = -6.9; z < Z1 - 0.8; z += ROW) rows.push(+z.toFixed(2));
  const WY0 = 0.82, WY1 = 1.62;
  const holesL = rows.map((z) => ({ u0: z - Z0 - 0.46, u1: z - Z0 + 0.46, v0: WY0, v1: WY1 }));
  const holesR = rows.map((z) => ({ u0: Z1 - z - 0.46, u1: Z1 - z + 0.46, v0: WY0, v1: WY1 }));
  k.wall(XL, Z0, XL, Z1, 0.42, 1.95, panelM, holesL);
  k.wall(XR, Z1, XR, Z0, 0.42, 1.95, panelM, holesR);
  k.wall(XL, Z0, XL, Z1, 0, 0.42, lowerM); k.wall(XR, Z1, XR, Z0, 0, 0.42, lowerM);
  // 창틀 (둥근 모서리 테두리) + 유리 + 빗방울 + 블라인드
  const frameShape = (w, h, r, t) => { const s = new THREE.Shape(); const rr = (sh, x, y, W, H, R) => { sh.moveTo(x + R, y); sh.lineTo(x + W - R, y); sh.quadraticCurveTo(x + W, y, x + W, y + R); sh.lineTo(x + W, y + H - R); sh.quadraticCurveTo(x + W, y + H, x + W - R, y + H); sh.lineTo(x + R, y + H); sh.quadraticCurveTo(x, y + H, x, y + H - R); sh.lineTo(x, y + R); sh.quadraticCurveTo(x, y, x + R, y); }; rr(s, -w / 2 - t, -h / 2 - t, w + 2 * t, h + 2 * t, r + t); const p = new THREE.Path(); rr(p, -w / 2, -h / 2, w, h, r); s.holes.push(p); return new THREE.ExtrudeGeometry(s, { depth: 0.06, bevelEnabled: false, curveSegments: 6 }); };
  const winFrameG = frameShape(0.9, 0.78, 0.12, 0.05);
  const frameM = k.color(0xcfd2d4, 0.4, 0.3);
  const dropM = rainGlassMat();
  const glassM = k.glass({ tint: 0xbfcad2, opacity: 0.1 });
  const winPlaneG = new THREE.PlaneGeometry(0.92, 0.8);
  for (const [x, ry] of [[XL, -Math.PI / 2], [XR, Math.PI / 2]]) for (const z of rows) {
    const fr = new THREE.Mesh(winFrameG, frameM); fr.position.set(x - Math.sign(x + 0.9) * 0.0, (WY0 + WY1) / 2, z); fr.rotation.y = ry; fr.position.x += ry < 0 ? -0.06 : 0.06; fr.position.x += ry < 0 ? 0.06 : -0.06; k.add(fr);
    const g = new THREE.Mesh(winPlaneG, glassM); g.position.set(x, (WY0 + WY1) / 2, z); g.rotation.y = ry; k.add(g);
    const d = new THREE.Mesh(winPlaneG, dropM); d.position.set(x + (ry < 0 ? -0.01 : 0.01), (WY0 + WY1) / 2, z); d.rotation.y = ry; d.renderOrder = 3; k.add(d);
  }
  // 반쯤 내린 블라인드 몇 개
  const blindT = k.canvasTex(64, 256, (c, w, h) => { for (let y = 0; y < h; y += 8) { c.fillStyle = y % 16 ? '#d8d2c4' : '#cbc4b4'; c.fillRect(0, y, w, 8); } });
  const blindM = new THREE.MeshStandardMaterial({ map: blindT, roughness: 0.8, side: THREE.DoubleSide });
  for (const [x, z, f] of [[XL - 0.03, rows[3], 0.45], [XR + 0.03, rows[5], 0.7], [XR + 0.03, rows[9], 0.3], [XL - 0.03, rows[10], 0.6]]) { const b = new THREE.Mesh(new THREE.PlaneGeometry(0.92, 0.8 * f), blindM); b.position.set(x, WY1 - 0.4 * f, z); b.rotation.y = x > 0 ? -Math.PI / 2 : Math.PI / 2; k.add(b); }
  // 천장 (둥근 아치) + 조명 띠 + 짐칸
  const ceil = new THREE.Mesh(new THREE.CylinderGeometry(1.62, 1.62, Z1 - Z0, 24, 1, true, Math.PI * 0.5, Math.PI), k.color(0xf0ede6, 0.7, 0, { side: THREE.BackSide }));
  ceil.rotation.x = Math.PI / 2; ceil.rotation.y = 0; ceil.position.set((XL + XR) / 2, 1.95, (Z0 + Z1) / 2); ceil.scale.set(1, 1, 0.42); k.add(ceil);
  const ledM = new THREE.MeshBasicMaterial({ color: 0xfff4e2 });
  for (const x of [-0.25, -1.05]) { const led = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.01, Z1 - Z0 - 0.4), ledM); led.position.set(x, 2.55, (Z0 + Z1) / 2); k.add(led); }
  for (const [x, dir] of [[XL - 0.2, 1], [XR + 0.2, -1]]) {
    k.box(0.42, 0.02, Z1 - Z0, k.glass({ tint: 0xd8e0e6, opacity: 0.35 }), { x, y: 1.98, z: (Z0 + Z1) / 2, shadow: false });
    for (const y of [1.99, 2.12]) { const r = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, Z1 - Z0, 6), metal); r.rotation.x = Math.PI / 2; r.position.set(x - dir * 0.2, y, (Z0 + Z1) / 2); k.add(r); }
    for (let z = Z0 + 0.6; z < Z1; z += 1.6) { const br = k.box(0.42, 0.18, 0.03, metal, { x, y: 1.98, z, shadow: false }); }
  }
  // 짐칸의 가방들
  const bagC = [0x2a3a52, 0x6a2a2a, 0x3a3a3a, 0xa08060, 0x2a4a3a, 0x5a4a6a];
  for (let i = 0; i < 14; i++) { const side = i % 2 ? XL - 0.2 : XR + 0.2, z = Z0 + 0.8 + i * 1.3 + Math.random() * 0.4; const w = 0.3 + Math.random() * 0.25; const bag = new THREE.Mesh(new RoundedBoxGeometry(0.34, 0.2 + Math.random() * 0.12, w, 3, 0.04), k.color(bagC[i % bagC.length], 0.7)); bag.position.set(side, 2.0 + bag.geometry.parameters.height / 2, z); k.add(bag); }
  // 앞뒤 칸막이 (자동문 + 행선 안내 전광판)
  for (const [z, face] of [[Z1, -1], [Z0, 1]]) {
    k.wall(face > 0 ? XR : XL, z, face > 0 ? XL : XR, z, 0, 2.6, panelM, [{ u0: (XL - XR) / 2 - 0.45 + (face > 0 ? 0 : 0), u1: (XL - XR) / 2 + 0.45, v0: 0, v1: 2.0 }]);
    const door = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 2.0), k.glass({ tint: 0x9fb0bc, opacity: 0.35 })); door.position.set((XL + XR) / 2, 1.0, z); k.add(door);
  }
  const signC = document.createElement('canvas'); signC.width = 1024; signC.height = 96;
  const signT = new THREE.CanvasTexture(signC); signT.colorSpace = THREE.SRGBColorSpace;
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 0.13), new THREE.MeshBasicMaterial({ map: signT, toneMapped: false })); sign.position.set((XL + XR) / 2, 2.2, Z1 - 0.02); sign.rotation.y = Math.PI; k.add(sign);
  const signTxt = '  이번 역은 대전 · 다음 역은 동대구  ·  객실 안에서는 휴대폰을 진동으로 해 주세요  ·  즐거운 여행 되세요  ';
  k.onUpdate((dt, t) => { const c = signC.getContext('2d'); c.fillStyle = '#080604'; c.fillRect(0, 0, 1024, 96); c.fillStyle = '#ff9a2a'; c.font = '700 62px "Noto Sans KR", sans-serif'; c.textBaseline = 'middle'; const w = c.measureText(signTxt).width; const x = 1024 - ((t * 140) % (w + 1024)); c.fillText(signTxt, x, 50); c.fillText(signTxt, x + w + 40, 50); signT.needsUpdate = true; });

  // ---------- 좌석 (비즈니스: 넓은 가죽 의자, 머리 받침, 팔걸이) ----------
  const cushG = new RoundedBoxGeometry(0.52, 0.14, 0.52, 3, 0.05), backG = new RoundedBoxGeometry(0.54, 0.8, 0.14, 3, 0.05), headG = new RoundedBoxGeometry(0.44, 0.24, 0.13, 3, 0.05), armG = new RoundedBoxGeometry(0.08, 0.07, 0.52, 2, 0.025);
  const seat = (x, z) => {
    const g = new THREE.Group();
    const base = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.3, 0.42), plastic); base.position.set(0, 0.15, -0.02); g.add(base);
    const cu = new THREE.Mesh(cushG, leather); cu.position.set(0, 0.39, 0.02); g.add(cu);
    const bk = new THREE.Group(); bk.position.set(0, 0.46, -0.24); bk.rotation.x = -0.2; g.add(bk);
    const b = new THREE.Mesh(backG, leather); b.position.y = 0.4; bk.add(b);
    const h = new THREE.Mesh(headG, leatherDk); h.position.set(0, 0.88, 0.01); bk.add(h);
    const cov = new THREE.Mesh(new THREE.PlaneGeometry(0.36, 0.2), coverM); cov.position.set(0, 0.88, 0.075); bk.add(cov);
    // 등판 뒤: 접이식 탁자(접힘)·그물 주머니·작은 화면
    const shell = new THREE.Mesh(new RoundedBoxGeometry(0.55, 0.82, 0.04, 2, 0.02), plastic); shell.position.set(0, 0.4, -0.09); bk.add(shell);
    for (const sx of [-0.3, 0.3]) { const a = new THREE.Mesh(armG, leatherDk); a.position.set(sx, 0.63, 0.0); g.add(a); const s = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.22, 0.3), plastic); s.position.set(sx, 0.5, -0.05); g.add(s); }
    g.position.set(x, 0, z); g.userData.back = bk;
    g.traverse((m) => { if (m.isMesh) { m.castShadow = !!k.quality.shadows; m.receiveShadow = true; } });
    k.add(g); return g;
  };
  const seats = new Map();
  for (const z of rows) for (const x of [0, -1.25, -1.85]) seats.set(x + ',' + z, seat(x, z));
  // 바로 앞 좌석 등받이: 펼친 탁자(폰을 내려놓는 곳)·화면
  const zA = rows.find((z) => z > 0.5);
  const tray = new THREE.Mesh(new RoundedBoxGeometry(0.46, 0.022, 0.32, 2, 0.008), k.color(0x3a3c40, 0.5, 0.1)); tray.position.set(0, 0.725, zA - 0.62); tray.castShadow = tray.receiveShadow = true; k.add(tray);
  for (const sx of [-0.21, 0.21]) { const arm = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.02, 0.36), metal); arm.position.set(sx, 0.73, zA - 0.46); arm.rotation.x = 0.1; k.add(arm); }
  const scrC = document.createElement('canvas'); scrC.width = 320; scrC.height = 200;
  { const c = scrC.getContext('2d'); c.fillStyle = '#0d1a24'; c.fillRect(0, 0, 320, 200); c.strokeStyle = '#3a6a8a'; c.lineWidth = 2; c.beginPath(); c.moveTo(40, 170); c.bezierCurveTo(110, 120, 170, 150, 280, 30); c.stroke(); for (const [x, y, n] of [[40, 170, '부산'], [150, 135, '동대구'], [215, 95, '대전'], [280, 30, '서울']]) { c.fillStyle = n === '대전' ? '#ffb040' : '#9ac'; c.beginPath(); c.arc(x, y, 6, 0, 7); c.fill(); c.font = '600 18px sans-serif'; c.fillText(n, x + 10, y + 6); } c.fillStyle = '#fff'; c.font = '700 20px sans-serif'; c.fillText('시속 284 km', 16, 30); }
  const scrT = new THREE.CanvasTexture(scrC); scrT.colorSpace = THREE.SRGBColorSpace;
  const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.22, 0.14), new THREE.MeshBasicMaterial({ map: scrT, toneMapped: false }));
  { const bk = seats.get('0,' + zA).userData.back; scr.position.set(0, 0.62, -0.116); scr.rotation.y = Math.PI; bk.add(scr); }
  // 탁자 위 종이컵 커피 (김)
  const cupG = new THREE.Group(); const cupB = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.03, 0.11, 18), k.color(0xf2ece0, 0.6)); cupB.position.y = 0.055; cupG.add(cupB);
  const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.039, 0.034, 0.04, 18), k.color(0x8a5a32, 0.8)); sleeve.position.y = 0.05; cupG.add(sleeve);
  const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.043, 0.042, 0.015, 18), k.color(0x222222, 0.5)); lid.position.y = 0.115; cupG.add(lid);
  cupG.position.set(-0.15, 0.737, zA - 0.58); k.add(cupG);
  k.steam([{ x: -0.15, y: 0.86, z: zA - 0.58, alpha: 0.15 }], 14);

  // ---------- 승객들 (몇 자리) + 통로를 오가는 승무원 ----------
  const pc = ['#5a6f86', '#a07a5a', '#3a3a44', '#8a5a6a', '#6a7a5a', '#c8a888', '#4a5a7a'];
  let pi = 0;
  for (const [x, z] of [[0, zA], [-1.25, 0], [-1.85, rows[5]], [-1.25, rows[7]], [0, rows[9]], [-1.85, rows[2]], [-1.25, rows[10]], [0, rows[1]]]) { if (z === undefined) continue; await k.sitter({ x, z: z + 0.02, face: 0, color: pc[pi++ % pc.length], seatY: 0.46, read: pi % 2 === 0 }); }
  await k.walker({ path: [[-0.65, Z0 + 1], [-0.65, Z1 - 1]], loop: false, speed: 0.55, color: '#22304a', phase: 0.35 });

  // ---------- 조명 ----------
  for (let z = Z0 + 2; z < Z1; z += 4) { const p = new THREE.PointLight(0xfff2e0, 3.2, 6, 1.8); p.position.set(-0.65, 2.35, z); k.add(p); }
  const read = new THREE.SpotLight(0xfff0d8, 4, 3, 0.6, 0.7, 1.5); read.position.set(0.15, 2.05, 0.35); read.target.position.set(0, 0.73, zA - 0.6); read.castShadow = !!k.quality.shadows; k.add(read, read.target);
  const day = new THREE.DirectionalLight(0xdfe6ee, 1.3); day.position.set(12, 8, 3); k.add(day);
  const hemi = new THREE.HemisphereLight(0xd2dbe4, 0x4a4440, 0.8); k.add(hemi);
  k.envRoom(0.3);

  // ---------- 창밖 세상 ----------
  k.skyDome({ top: 0x7d8894, horizon: 0xb4bcc2, bottom: 0x8a9096, radius: 900, exponent: 0.5 });
  // 멀리 산 (움직이지 않음: 아주 멀어서 거의 안 움직여 보임)
  const hillM = new THREE.MeshStandardMaterial({ color: 0x6f7c78, roughness: 1, flatShading: true });
  k.terrain({ x0: -1400, x1: 1400, z0: -1400, z1: 1400, seg: 90, mat: hillM, y: GY - 2, h: (x, z) => { const d = Math.hypot(x, z); return d < 420 ? -4 : (k.fbm(x * 0.003, z * 0.003) * 170) * Math.min(1, (d - 420) / 300); } });
  const L = 260;
  const chunkTypes = ['field', 'field', 'tunnel', 'river', 'field', 'city', 'city', 'field', 'tunnel', 'field'];
  const chunks = [];
  const grassT = k.canvasTex(256, 256, (c, w, h) => { c.fillStyle = '#5e7a3e'; c.fillRect(0, 0, w, h); for (let i = 0; i < 16; i++) { c.fillStyle = i % 2 ? 'rgba(80,110,50,0.6)' : 'rgba(120,140,70,0.5)'; c.fillRect(0, i * 16, w, 9); } });
  grassT.wrapS = grassT.wrapT = THREE.RepeatWrapping; grassT.repeat.set(30, 8);
  const grassM = new THREE.MeshStandardMaterial({ map: grassT, roughness: 0.95 });
  const gravelM = k.color(0x5a5652, 0.95), railM = k.color(0x8a8a8c, 0.3, 0.9), sleeperM = k.color(0x4a4038, 0.9);
  const concrete = k.mat('concrete_pavement', { color: 0x9a9894 });
  const poleM = k.color(0x8c9094, 0.5, 0.6);
  const save = k.root;
  for (let i = 0; i < chunkTypes.length; i++) {
    const g = new THREE.Group(); k.root = g; const type = chunkTypes[i];
    // 선로 (우리 열차 아래 + 옆 선로)
    k.box(9, 0.25, L, gravelM, { x: -1.2, y: GY, z: L / 2, shadow: false });
    for (const tx of [-5.2]) { for (const rx of [-0.72, 0.72]) k.box(0.08, 0.16, L, railM, { x: tx + rx, y: GY + 0.25, z: L / 2, shadow: false }); const sl = new THREE.InstancedMesh(new THREE.BoxGeometry(2.4, 0.1, 0.24), sleeperM, Math.floor(L / 0.65)); for (let j = 0; j < sl.count; j++) sl.setMatrixAt(j, new THREE.Matrix4().makeTranslation(tx, GY + 0.27, j * 0.65)); g.add(sl); }
    if (type !== 'tunnel') {
      // 전차선 기둥 (창 바로 밖을 휙휙 지나감) + 전선
      for (let z = 10; z < L; z += 52) {
        for (const px of [3.2, -9.0]) { k.box(0.28, 8.4, 0.28, poleM, { x: px, y: GY, z, shadow: false }); const arm = k.box(4.4, 0.12, 0.12, poleM, { x: px + (px > 0 ? -2.2 : 2.2), y: GY + 7.6, z, shadow: false }); }
      }
      for (const [wx, wy] of [[-1.2, GY + 6.4], [-5.2, GY + 6.4], [-1.2, GY + 7.4]]) { const w = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, L, 3), k.color(0x222222, 0.5)); w.rotation.x = Math.PI / 2; w.position.set(wx, wy, L / 2); g.add(w); }
    }
    if (type === 'field' || type === 'city') {
      const gm = new THREE.Mesh(new THREE.PlaneGeometry(900, L), type === 'city' ? k.color(0x6a6866, 0.9) : grassM); gm.rotation.x = -Math.PI / 2; gm.position.set(0, GY - 0.02, L / 2); g.add(gm);
    }
    if (type === 'field') {
      const tr = []; for (let j = 0; j < 46; j++) { const side = Math.random() < 0.5 ? -1 : 1; const x = side * (14 + Math.random() * 220) - 1.2; tr.push({ x, y: GY, z: Math.random() * L, h: 7 + Math.random() * 7, r: 2.5 + Math.random() * 2 }); }
      k.broadleafs(tr, { leaf: 0x4f6e34 });
      // 농가·비닐하우스
      for (let j = 0; j < 5; j++) {
        const side = j % 2 ? 1 : -1, x = side * (30 + Math.random() * 120), z = Math.random() * L;
        if (Math.random() < 0.5) { const h = new THREE.Mesh(new THREE.BoxGeometry(8, 3.5, 6), k.color(0xd8d0c0, 0.8)); h.position.set(x, GY + 1.75, z); g.add(h); const rf = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 5.2, 2.4, 4, 1), k.color([0x3a5a8a, 0x8a3a2a, 0x4a6a4a][j % 3], 0.7)); rf.rotation.y = Math.PI / 4; rf.scale.set(1.15, 1, 0.85); rf.position.set(x, GY + 4.7, z); g.add(rf); }
        else { const gh = new THREE.Mesh(new THREE.CylinderGeometry(3, 3, 30, 12, 1, false, 0, Math.PI), k.color(0xe8eef0, 0.3, 0, { transparent: true, opacity: 0.7, side: THREE.DoubleSide })); gh.rotation.set(0, 0, Math.PI / 2); gh.rotation.order = 'ZYX'; gh.rotation.y = Math.PI / 2; gh.position.set(x, GY, z); g.add(gh); }
      }
      // 시골길 건널목 표지
      const fence = new THREE.InstancedMesh(new THREE.BoxGeometry(0.08, 1.1, 0.08), k.color(0x6a5a48, 0.9), 26);
      for (let j = 0; j < 26; j++) fence.setMatrixAt(j, new THREE.Matrix4().makeTranslation(9, GY + 0.55, j * 10)); g.add(fence);
    } else if (type === 'tunnel') {
      const tun = new THREE.Mesh(new THREE.CylinderGeometry(6.2, 6.2, L, 24, 1, true, -Math.PI / 2, Math.PI), k.mat('concrete_pavement', { color: 0x5a5856 }));
      tun.material.side = THREE.BackSide; tun.rotation.x = Math.PI / 2; tun.rotation.y = Math.PI; tun.position.set(-1.2, GY, L / 2); g.add(tun);
      tun.geometry.rotateY(0);
      const lampM = new THREE.MeshBasicMaterial({ color: 0xffb04a });
      const lamps = new THREE.InstancedMesh(new THREE.BoxGeometry(0.15, 0.1, 1.2), lampM, Math.floor(L / 18) * 2);
      let n = 0; for (let z = 4; z < L; z += 18) for (const sx of [1, -1]) lamps.setMatrixAt(n++, new THREE.Matrix4().makeTranslation(-1.2 + sx * 5.4, GY + 3.4, z)); g.add(lamps);
      // 입구 (산을 뚫은 콘크리트 문)
      const portal = new THREE.Mesh(new THREE.RingGeometry(6.2, 9, 24, 1, 0, Math.PI), k.color(0x8a8680, 0.9, 0, { side: THREE.DoubleSide })); portal.position.set(-1.2, GY, 0); g.add(portal);
      const hill = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), k.color(0x4f6a3e, 0.95)); hill.scale.set(140, 34, L * 0.48); hill.position.set(-1.2, GY - 6, L / 2); g.add(hill);
    } else if (type === 'river') {
      const wm = new THREE.Mesh(new THREE.PlaneGeometry(900, L * 0.8), new THREE.MeshStandardMaterial({ color: 0x4e5c66, roughness: 0.12, metalness: 0.3 })); wm.rotation.x = -Math.PI / 2; wm.position.set(0, GY - 9, L / 2); g.add(wm);
      for (const bz of [0, L]) { const bank = new THREE.Mesh(new THREE.PlaneGeometry(900, L * 0.2), grassM); bank.rotation.x = -Math.PI / 2; bank.position.set(0, GY - 0.02, bz === 0 ? L * 0.05 : L * 0.95); g.add(bank); }
      // 철교 트러스 (창 바로 밖)
      const trussM = k.color(0x4a5a6a, 0.5, 0.6);
      for (const tx of [2.6, -7.8]) {
        k.box(0.35, 0.35, L * 0.8, trussM, { x: tx, y: GY + 5.6, z: L / 2, shadow: false });
        k.box(0.35, 0.35, L * 0.8, trussM, { x: tx, y: GY - 0.3, z: L / 2, shadow: false });
        for (let z = L * 0.1; z < L * 0.9; z += 9) {
          k.box(0.25, 5.9, 0.25, trussM, { x: tx, y: GY - 0.3, z, shadow: false });
          const dg = new THREE.Mesh(new THREE.BoxGeometry(0.18, Math.hypot(9, 5.9), 0.18), trussM); dg.position.set(tx, GY + 2.65, z + 4.5); dg.rotation.x = Math.atan2(9, 5.9) * (Math.floor(z / 9) % 2 ? 1 : -1); g.add(dg);
        }
      }
      for (const z of [L * 0.3, L * 0.6]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 2, 9, 10), concrete); p.position.set(-2.6, GY - 5, z); g.add(p); }
      const tr = []; for (let j = 0; j < 30; j++) { const side = Math.random() < 0.5 ? -1 : 1; tr.push({ x: side * (60 + Math.random() * 220), y: GY - 1, z: Math.random() * L, h: 8 + Math.random() * 6 }); } k.conifers(tr, { color: 0x34503a });
    } else if (type === 'city') {
      const walls = [k.mat('beige_wall_001'), k.mat('white_stucco', { color: 0xd8d4ce }), k.mat('brick_wall_02'), k.mat('concrete_pavement', { color: 0xb0aca6 })];
      let bi = 0;
      for (const side of [1, -1]) for (let z = 4; z < L - 10; ) {
        const w = 14 + Math.random() * 16, d = 12 + Math.random() * 8, x = side > 0 ? 24 + Math.random() * 30 : -34 - Math.random() * 30;
        k.building({ x, y: GY, z: z + w / 2, front: side > 0 ? -Math.PI / 2 : Math.PI / 2, w, d, floors: 4 + Math.floor(Math.random() * 9), wall: walls[bi++ % walls.length], win: { pitch: 2.4, glass: 0x3a4652 }, lit: 0.08, roof: 0x5a5c60 });
        z += w + 4 + Math.random() * 10;
      }
      // 방음벽
      for (const x of [6.5, -11]) k.box(0.15, 2.6, L, k.color(0x9aa8a4, 0.6, 0.2, { transparent: true, opacity: 0.55 }), { x, y: GY, z: L / 2, shadow: false });
    }
    g.position.z = (i - 2) * L; save.add(g); chunks.push({ g, type });
  }
  k.root = save;

  // ---------- 비 (바깥: 달리는 기차라 빗줄기가 뒤로 비스듬히) ----------
  const RN = Math.round(1400 * k.quality.particles);
  const rg = new THREE.BufferGeometry(); const rp = new Float32Array(RN * 6); const rs = [];
  for (let i = 0; i < RN; i++) { let x; do { x = -40 + Math.random() * 80; } while (x > XR - 0.4 && x < XL + 0.4); rs.push([x, GY + Math.random() * 18, -30 + Math.random() * 70]); }
  rg.setAttribute('position', new THREE.BufferAttribute(rp, 3));
  const rain = new THREE.LineSegments(rg, new THREE.LineBasicMaterial({ color: 0xc0ccd6, transparent: true, opacity: 0.32, depthWrite: false })); rain.frustumCulled = false; k.add(rain);

  // ---------- 매 프레임: 세상 흘려보내기, 터널 속 어둠, 비, 흔들림 ----------
  let inTunnel = 0;
  k.onUpdate((dt, t, cam) => {
    for (const c of chunks) { c.g.position.z -= V * dt; if (c.g.position.z < -2 * L) c.g.position.z += chunks.length * L; }
    const cur = chunks.find((c) => c.g.position.z <= 0 && c.g.position.z + L > 0);
    const tgt = cur && cur.type === 'tunnel' && cur.g.position.z < -2 && cur.g.position.z + L > 2 ? 1 : 0;
    inTunnel += (tgt - inTunnel) * Math.min(1, dt * 6);
    day.intensity = 1.3 * (1 - inTunnel * 0.9); hemi.intensity = 0.8 - inTunnel * 0.45;
    rain.visible = inTunnel < 0.5; dropM.uniforms.time.value = t;
    for (let i = 0; i < RN; i++) { const r = rs[i]; r[1] -= 9 * dt; r[2] -= V * 0.55 * dt; if (r[1] < GY || r[2] < -30) { r[1] = GY + 2 + Math.random() * 16; r[2] = 40 + Math.random() * 10 - Math.random() * 60; } const j = i * 6; rp[j] = r[0]; rp[j + 1] = r[1]; rp[j + 2] = r[2]; rp[j + 3] = r[0]; rp[j + 4] = r[1] + 0.4; rp[j + 5] = r[2] + 1.6; }
    rg.attributes.position.needsUpdate = true;
    // 차체 흔들림 (아주 살짝, 이음매마다 툭)
    if (cam) { const jolt = Math.max(0, Math.sin(t * 2.3)) ** 40 * 0.0012; cam.position.y += Math.sin(t * 13) * 0.0004 + jolt; cam.position.x += Math.sin(t * 7.7) * 0.0004; }
  });

  return {
    exposure: 1.0, background: new THREE.Color(0x9aa2a8), fog: new THREE.Fog(0xa4acb2, 60, 900), far: 1600,
    eye: new THREE.Vector3(0.02, 1.2, 0.02),
    phoneRest: { pos: new THREE.Vector3(0.07, 0.744, zA - 0.64), rotY: Math.PI + 0.12 },
  };
}

// 창유리의 빗방울: 맺힌 방울 + 바람에 뒤로 비스듬히 흐르는 줄기
function rainGlassMat() {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    uniforms: { time: { value: 0 } },
    vertexShader: 'varying vec2 vU; void main(){ vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `uniform float time; varying vec2 vU;
      float h1(float n){ return fract(sin(n*91.3)*47453.5453); }
      float h2(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
      void main(){
        vec2 g = vU * vec2(16.0, 14.0); vec2 id = floor(g); vec2 f = fract(g) - 0.5;
        float r = h2(id); vec2 o = vec2(h2(id+3.1), h2(id+7.7)) - 0.5;
        float rad = 0.07 + 0.1*h2(id+1.3); float life = fract(time*0.12 + r);
        float a = smoothstep(rad, rad*0.7, length(f - o*0.6)) * step(0.45, r) * smoothstep(1.0, 0.8, life);
        // 흐르는 줄기: 진행 반대쪽(가로)으로 비스듬히
        float rows = 9.0; float c = floor(vU.y * rows); float rx = h1(c + 2.0);
        float x = fract(-time * (0.25 + rx*0.3) + rx * 5.0);
        float y = (c + 0.5 + (rx-0.5)*0.5) / rows - (vU.x - x) * 0.25;
        float head = smoothstep(0.012, 0.004, length(vec2((vU.x - x) * 0.4, vU.y - y)));
        float trail = smoothstep(0.006, 0.0, abs(vU.y - y)) * step(x, vU.x) * (1.0 - smoothstep(x, x + 0.3, vU.x)) * 0.5;
        float m = max(a, max(head, trail));
        gl_FragColor = vec4(vec3(0.85, 0.9, 0.95), m * 0.3);
      }`,
  });
}
