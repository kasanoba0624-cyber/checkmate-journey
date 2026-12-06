// 6. 아이슬란드 통나무집 (밤): 벽난로 불빛이 일렁이고, 창밖엔 눈 덮인 숲과 산, 하늘에 오로라
// 좌표: 나는 -z 쪽에 앉아 +z(창)를 봄, 화면 오른쪽 = -x
import { THREE, TABLE_TOP, radialTex } from './kit.js';

export async function build(k) {
  const T = TABLE_TOP;
  const X0 = -3.4, X1 = 3.4, Z0 = -3.2, Z1 = 2.6, H = 2.75;

  // ---------- 재질 ----------
  const logM = k.mat('oak_veneer_01', { color: 0xc8a27c, size: 0.9 });
  const floorM = k.mat('oak_wood_planks', { color: 0xc49a70 }); floorM.roughnessMap = null; floorM.roughness = 0.7;
  const ceilM = k.mat('brown_planks_05', { color: 0xb08860 }); ceilM.side = THREE.DoubleSide;
  const stone = k.mat('rustic_stone_wall', { color: 0xbab2a8 });
  const beamM = k.mat('oak_veneer_01', { color: 0x8a6440, size: 1.2 });

  // ---------- 통나무 벽 (둥근 통나무를 쌓고, 창·문 자리는 비움) ----------
  const R = 0.135;
  const logWall = (ax, az, bx, bz, holes = []) => {
    const L = Math.hypot(bx - ax, bz - az), ry = Math.atan2(bx - ax, bz - az);
    const ux = (bx - ax) / L, uz = (bz - az) / L;
    for (let y = R, row = 0; y < H + R; y += R * 1.9, row++) {
      const cuts = holes.filter((h) => y + R > h.v0 && y - R < h.v1).sort((a, b) => a.u0 - b.u0);
      let u = -0.12;
      const spans = [];
      for (const h of cuts) { if (h.u0 > u) spans.push([u, h.u0]); u = Math.max(u, h.u1); }
      if (u < L + 0.12) spans.push([u, L + 0.12]);
      for (const [u0, u1] of spans) {
        const len = u1 - u0; if (len < 0.05) continue;
        const g = new THREE.CylinderGeometry(R, R, len, 12, 1); g.rotateZ(Math.PI / 2);
        const m = new THREE.Mesh(g, logM); const c = (u0 + u1) / 2;
        m.position.set(ax + ux * c, y, az + uz * c); m.rotation.y = ry - Math.PI / 2;
        m.castShadow = !!k.quality.shadows; m.receiveShadow = true; k.add(m);
      }
    }
  };
  const WIN = { u0: 1.5, u1: 5.3, v0: 0.85, v1: 2.25 };
  logWall(X1, Z1, X0, Z1, [WIN]);               // 앞(창)
  logWall(X0, Z1, X0, Z0, [{ u0: 1.5, u1: 3.3, v0: -1, v1: 2.4 }]);   // 오른쪽 (벽난로 자리)
  logWall(X1, Z0, X1, Z1, [{ u0: 2.2, u1: 3.6, v0: 0.95, v1: 2.0 }]); // 왼쪽 (작은 창)
  logWall(X0, Z0, X1, Z0);                      // 뒤
  k.floor(X0, X1, Z0, Z1, 0, floorM);
  k.floor(X0 - 0.2, X1 + 0.2, Z0 - 0.2, Z1 + 0.2, H, ceilM, { down: true });
  for (let x = X0 + 0.9; x < X1; x += 1.7) k.box(0.2, 0.22, Z1 - Z0, beamM, { x, y: H - 0.22, z: (Z0 + Z1) / 2 });
  // 창틀·창살 (앞 큰 창, 왼쪽 작은 창)
  const frameM = k.color(0x5a3e28, 0.7);
  const winC = (X1 - WIN.u0 + X1 - WIN.u1) / 2, ww = WIN.u1 - WIN.u0, wh = WIN.v1 - WIN.v0;
  for (const dx of [-ww / 2, -ww / 6, ww / 6, ww / 2]) k.box(0.07, wh, 0.12, frameM, { x: winC + dx, y: WIN.v0, z: Z1 - 0.02, shadow: false });
  for (const y of [WIN.v0 - 0.04, (WIN.v0 + WIN.v1) / 2, WIN.v1 - 0.03]) k.box(ww, 0.07, 0.12, frameM, { x: winC, y, z: Z1 - 0.02, shadow: false });
  k.box(ww + 0.2, 0.06, 0.34, frameM, { x: winC, y: WIN.v0 - 0.06, z: Z1 - 0.15, shadow: false });
  const glassM = k.glass({ tint: 0xbcd0e0, opacity: 0.06 });
  const gp = new THREE.Mesh(new THREE.PlaneGeometry(ww, wh), glassM); gp.position.set(winC, (WIN.v0 + WIN.v1) / 2, Z1); k.add(gp);
  // 창턱에 쌓인 눈 (바깥)
  k.box(ww + 0.2, 0.08, 0.3, k.color(0xf4f8fc, 0.9), { x: winC, y: WIN.v0 - 0.1, z: Z1 + 0.2, shadow: false });
  const sideWin = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 1.05), glassM); sideWin.position.set(X1, 1.47, Z0 + 2.9); sideWin.rotation.y = -Math.PI / 2; k.add(sideWin);
  for (const dz of [-0.7, 0, 0.7]) k.box(0.12, 1.05, 0.06, frameM, { x: X1 - 0.02, y: 0.95, z: Z0 + 2.9 + dz, shadow: false });

  // ---------- 벽난로 (돌) ----------
  const FZ = Z1 - 2.4, FX = X0 + 0.05;    // 오른쪽 벽 가운데쯤
  k.box(0.7, 0.12, 2.0, stone, { x: FX + 0.35, y: 0, z: FZ });                 // 화로 바닥
  k.box(0.6, 1.0, 0.45, stone, { x: FX + 0.3, y: 0.12, z: FZ - 0.72 });        // 옆 기둥
  k.box(0.6, 1.0, 0.45, stone, { x: FX + 0.3, y: 0.12, z: FZ + 0.72 });
  k.box(0.62, 0.32, 1.9, stone, { x: FX + 0.31, y: 1.12, z: FZ });             // 위 돌보
  k.box(0.18, 0.1, 2.1, beamM, { x: FX + 0.62, y: 1.44, z: FZ });              // 선반 (나무)
  k.box(0.55, H - 1.54, 1.5, stone, { x: FX + 0.28, y: 1.54, z: FZ });         // 굴뚝
  k.box(0.06, 1.0, 1.0, k.color(0x14100c, 0.95), { x: FX + 0.03, y: 0.12, z: FZ, shadow: false });   // 안쪽 그을음
  for (const [y, z, r] of [[0.2, -0.15, 0.3], [0.2, 0.15, -0.25], [0.31, 0, 0.1]]) { const lg = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 0.7, 8), k.mat('bark_brown_02')); lg.rotation.set(Math.PI / 2, 0, 0); lg.rotation.y = r; lg.position.set(FX + 0.32, y, FZ + z); k.add(lg); }
  const fire = k.fire({ x: FX + 0.32, y: 0.2, z: FZ, scale: 0.85, light: 9, range: 9, embers: 30 });
  // 선반 위 소품
  k.place(await k.model('brass_candleholders'), { x: FX + 0.6, y: 1.49, z: FZ - 0.6, height: 0.28 });
  k.place(await k.model('vintage_oil_lamp'), { x: FX + 0.6, y: 1.49, z: FZ + 0.55, height: 0.3 });
  k.place(await k.model('wicker_basket_01'), { x: FX + 0.4, z: FZ + 1.35, height: 0.38 });
  const axe = await k.model('wooden_axe'); k.place(axe, { x: FX + 0.25, z: FZ - 1.3, height: 0.8 }); axe.rotation.z = 0.25;

  // ---------- 가구 ----------
  // 러그
  const rugT = k.canvasTex(512, 320, (c, w, h) => { c.fillStyle = '#7a2e24'; c.fillRect(0, 0, w, h); c.strokeStyle = '#e6d2b0'; c.lineWidth = 10; c.strokeRect(22, 22, w - 44, h - 44); c.strokeStyle = '#2d3a4a'; c.lineWidth = 6; c.strokeRect(44, 44, w - 88, h - 88); for (let i = 0; i < 9; i++) { c.fillStyle = i % 2 ? '#e6d2b0' : '#2d3a4a'; c.save(); c.translate(80 + i * 44, h / 2); c.rotate(Math.PI / 4); c.fillRect(-12, -12, 24, 24); c.restore(); } });
  const rug = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 1.7), new THREE.MeshStandardMaterial({ map: rugT, roughness: 1 })); rug.rotation.x = -Math.PI / 2; rug.rotation.z = Math.PI / 2; rug.position.set(-1.7, 0.006, FZ); rug.receiveShadow = true; k.add(rug);
  k.place(await k.model('Rockingchair_01'), { x: -1.7, z: FZ - 1.0, ry: -Math.PI / 2 - 0.5, height: 1.0 });
  k.place(await k.model('Sofa_01'), { x: X1 - 0.55, z: -1.4, ry: -Math.PI / 2, height: 0.85 });
  k.place(await k.model('coffee_table_round_01'), { x: X1 - 1.6, z: -1.4, height: 0.42 });
  k.place(await k.model('hanging_picture_frame_01'), { x: 0.4, y: 1.3, z: Z0 + 0.15, height: 0.6 });
  // 우리 탁자
  const tbl = await k.model('WoodenTable_01'); k.place(tbl, { x: 0, z: 0, height: T });
  { const bb = k.box3(tbl); const sx = 1.25 / (bb.max.x - bb.min.x), sz = 0.95 / (bb.max.z - bb.min.z); tbl.scale.x *= sx; tbl.scale.z *= sz; tbl.position.x *= sx; tbl.position.z *= sz; }
  k.place(await k.model('painted_wooden_chair_02'), { x: 0, z: 0.72, ry: Math.PI });
  const tea = await k.model('tea_set_01');
  const putTea = (name, x, z, ry = 0) => {
    const o = tea.getObjectByName(name); if (!o) return; tea.updateMatrixWorld(true);
    const c = o.clone(true); c.position.set(x, T, z); c.rotation.set(0, ry, 0); c.scale.copy(o.getWorldScale(new THREE.Vector3()));
    c.traverse((m) => { if (m.isMesh) { m.castShadow = !!k.quality.shadows; m.receiveShadow = true; } }); k.add(c);
  };
  putTea('tea_set_01_saucer_circular_03', 0.36, -0.28); putTea('tea_set_01_cup_small_01', 0.36, -0.28, 0.6);
  putTea('tea_set_01_saucer_circular_04', 0.2, 0.4); putTea('tea_set_01_cup_small_02', 0.2, 0.4, 2.4);
  k.steam([{ x: 0.36, y: T + 0.05, z: -0.28 }, { x: 0.2, y: T + 0.05, z: 0.4 }], 24);

  // ---------- 실내 조명 ----------
  const key = new THREE.SpotLight(0xffc98a, 11, 5, 0.9, 0.7, 1.6); key.position.set(0.1, 2.5, -0.2);
  k.keyLight(key, new THREE.Vector3(0, T, 0));
  // 천장 등 (쇠 링 등잔)
  const ringM = k.color(0x222222, 0.5, 0.8);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.35, 0.02, 6, 24), ringM); ring.rotation.x = Math.PI / 2; ring.position.set(0.1, 2.15, -0.2); k.add(ring);
  for (let i = 0; i < 5; i++) { const a = i / 5 * 6.28; const b = new THREE.Mesh(new THREE.SphereGeometry(0.035, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffd9a0 })); b.position.set(0.1 + Math.cos(a) * 0.35, 2.2, -0.2 + Math.sin(a) * 0.35); k.add(b); }
  for (const dx of [-0.3, 0.3]) { const ch = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, H - 2.15, 3), ringM); ch.position.set(0.1 + dx, (H + 2.15) / 2, -0.2); k.add(ch); }
  k.add(new THREE.HemisphereLight(0x3a4a6a, 0x2a1a10, 0.3));
  k.envRoom(0.15);

  // ---------- 바깥: 눈 덮인 땅·숲·산 (밤) ----------
  const snowM = k.mat('snow_02', { color: 0xdfe7f2, roughness: 0.85 });
  k.terrain({ x0: -300, x1: 300, z0: Z1, z1: 400, seg: 120, mat: snowM, h: (x, z) => { const d = z - Z1; return -0.3 + Math.max(0, d - 6) * 0.02 + (k.fbm(x * 0.02, z * 0.02) - 0.5) * Math.min(1, d / 20) * 6; } });
  // 멀리 눈 산맥
  const mtnM = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, flatShading: true });
  k.terrain({ x0: -2200, x1: 2200, z0: 1000, z1: 2200, seg: 160, mat: mtnM,
    h: (x, z) => { const ridge = 1 - Math.abs(k.fbm(x * 0.002, z * 0.003) * 2 - 1); return Math.pow(ridge, 2.4) * 170 * Math.min(1, (z - 1000) / 300) + k.fbm(x * 0.01, z * 0.01) * 15 - 10; },
    colorFn: (x, z, h, c) => { c.setHex(h > 70 ? 0xc8d2de : 0x1c2430); if (h > 35 && h <= 70) c.lerpColors(new THREE.Color(0x1c2430), new THREE.Color(0xc8d2de), (h - 35) / 35); } });
  // 눈 덮인 침엽수
  const trees = [];
  for (let i = 0; i < 140; i++) {
    const x = (Math.random() - 0.5) * 300, z = Z1 + 12 + Math.random() * 280;
    if (Math.abs(x) < 22 + (z - Z1) * 0.2 && z < Z1 + 90) continue;
    trees.push({ x, y: -0.3 + Math.max(0, z - Z1 - 6) * 0.02 + (k.fbm(x * 0.02, z * 0.02) - 0.5) * Math.min(1, (z - Z1) / 20) * 6, z, h: 7 + Math.random() * 9 });
  }
  k.conifers(trees, { color: 0x203a2c, snow: 0.55 });
  // 바깥 장작 더미·펜스
  for (let i = 0; i < 6; i++) k.box(0.1, 1.0, 0.1, frameM, { x: -4 + i * 1.8, y: -0.3, z: Z1 + 6.5 });
  k.box(9, 0.08, 0.06, frameM, { x: 0.5, y: 0.55, z: Z1 + 6.5 }); k.box(9, 0.08, 0.06, frameM, { x: 0.5, y: 0.2, z: Z1 + 6.5 });
  // 하늘·오로라·별·달빛
  k.nightSky({ top: 0x020612, horizon: 0x0e2230, milky: 0.6, glow: 0x0a2a22 });
  k.aurora({ center: [60, 0, 900], width: 2200, height: 480, base: 70, sheets: 3 });
  const moonL = new THREE.DirectionalLight(0x9fc4ff, 0.6); moonL.position.set(-20, 30, 40); k.add(moonL);
  // 바깥을 비추는 오로라빛 (초록 기운이 눈에 비침)
  const aurL = new THREE.HemisphereLight(0x3aff9a, 0x10202a, 0.25); aurL.position.set(0, 50, 100); k.add(aurL);
  k.onUpdate((dt, t) => { aurL.intensity = 0.2 + 0.08 * Math.sin(t * 0.4); });
  k.snowfall(1400, [-30, 30, -0.3, 18, Z1 + 0.4, Z1 + 40], 0.08);
  k.shootingStars({ every: [12, 30] });
  // 창밖 바로 앞 나무 몇 그루 (실루엣)
  k.conifers([{ x: 9, y: -0.3, z: Z1 + 12, h: 9 }, { x: -12, y: -0.3, z: Z1 + 15, h: 11 }], { color: 0x1e3328, snow: 0.6 });

  return { exposure: 1.1, background: new THREE.Color(0x020612), fog: new THREE.FogExp2(0x0c1622, 0.0007), far: 2400 };
}
