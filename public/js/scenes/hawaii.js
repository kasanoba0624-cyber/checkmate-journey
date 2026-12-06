// 1. 하와이 고층 카페 창가 (오후 → 노을, 체스 시계 있음)
// 통유리 너머 아래로 해변·야자수·파도, 바다엔 서퍼와 요트. 천장 선풍기가 돌고 커피 김이 오름
// 좌표: 나는 -z 쪽에 앉아 +z(바다)를 봄, 화면 오른쪽 = -x. 카페 바닥 = 0, 땅 = GY
import { THREE, TABLE_TOP } from './kit.js';

export async function build(k, { view }) {
  const T = TABLE_TOP;
  const X0 = -4.2, X1 = 4.2, Z0 = -3.4, Z1 = 3.0, H = 3.2;
  const GY = -26;                      // 아래 땅 높이 (카페는 8층쯤)
  const SHORE = 128;                   // 바다가 시작하는 z

  // ---------- 재질 ----------
  const floorM = k.mat('wood_floor', { color: 0xe8d6bf }); floorM.roughnessMap = null; floorM.roughness = 0.55;
  const wallM = k.mat('white_stucco', { color: 0xf4efe6 }); wallM.side = THREE.DoubleSide;
  const ceilM = k.color(0xf7f4ee, 0.9); ceilM.side = THREE.DoubleSide;
  const oak = k.mat('oak_veneer_01', { size: 1.2 });
  const frameM = k.color(0x2c2f33, 0.4, 0.7);
  const glass = k.glass({ tint: 0xd8ecf2, opacity: 0.08 });

  // ---------- 방: 앞(+z)과 왼쪽(+x)이 통유리 ----------
  k.floor(X0, X1, Z0, Z1 + 1.6, 0, floorM);           // 창밖 1.6m 테라스까지 이어진 바닥
  k.floor(X0, X1, Z0, Z1, H, ceilM, { down: true });
  k.wall(X0, Z1, X0, Z0, 0, H, wallM);                 // 오른쪽 벽
  k.wall(X0, Z0, X1, Z0, 0, H, wallM);                 // 뒤(내 뒤쪽) 벽
  k.box(0.05, 0.12, Z1 - Z0, oak, { x: X0 + 0.03, y: 0, z: (Z0 + Z1) / 2, shadow: false });   // 걸레받이
  // 통유리 + 가는 창살
  const pane = (ax, az, bx, bz) => {
    const L = Math.hypot(bx - ax, bz - az);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(L, H), glass);
    m.position.set((ax + bx) / 2, H / 2, (az + bz) / 2); m.rotation.y = Math.atan2(bx - ax, bz - az) - Math.PI / 2; m.renderOrder = 2;
    k.add(m);
    const n = Math.round(L / 1.6);
    for (let i = 0; i <= n; i++) { const t = i / n; k.box(0.07, H, 0.07, frameM, { x: ax + (bx - ax) * t, y: 0, z: az + (bz - az) * t, shadow: false }); }
    for (const y of [0, H - 0.07]) { const mm = k.box(L, 0.07, 0.07, frameM, { x: (ax + bx) / 2, y, z: (az + bz) / 2, shadow: false }); mm.rotation.y = Math.atan2(bx - ax, bz - az) - Math.PI / 2; }
  };
  pane(X0, Z1, X1, Z1);
  pane(X1, Z1, X1, Z0);
  // 테라스 난간 (유리 + 손잡이)
  const rg = new THREE.Mesh(new THREE.PlaneGeometry(X1 - X0, 1.0), k.glass({ tint: 0xcfe6ee, opacity: 0.1 })); rg.position.set(0, 0.52, Z1 + 1.55); k.add(rg);
  k.box(X1 - X0, 0.25, 1.62, k.color(0xe9e4db, 0.8), { x: 0, y: -0.25, z: Z1 + 0.8, shadow: false });   // 테라스 바닥판 두께
  // 건물 바깥면 (아래로 내려다볼 때)
  k.box(X1 - X0 + 6, -GY, 0.4, k.mat('white_stucco', { color: 0xe8e2d8 }), { x: 0, y: GY, z: Z1 + 1.4, shadow: false });

  // ---------- 조명 ----------
  const over = new THREE.Vector3(0, 2.35, 0.1);
  const key = new THREE.SpotLight(0xfff0dc, 9, 5, 0.9, 0.7, 1.6); key.position.copy(over);
  k.keyLight(key, new THREE.Vector3(0, T, 0));
  const sunL = new THREE.DirectionalLight(0xffffff, 2.2);
  sunL.castShadow = !!k.quality.shadows;
  if (sunL.castShadow) { const s = k.quality.shadowSize || 1024; sunL.shadow.mapSize.set(s, s); sunL.shadow.bias = -0.0004; sunL.shadow.normalBias = 0.02; const c = sunL.shadow.camera; c.left = -5; c.right = 5; c.top = 5; c.bottom = -5; c.near = 1; c.far = 60; }
  sunL.target.position.set(0, 0.5, 0); k.add(sunL, sunL.target);
  const hemi = new THREE.HemisphereLight(0xcfe4f5, 0xd8c3a0, 0.9); k.add(hemi);

  // ---------- 하늘·바다 (해가 내려가며 노을) ----------
  const sky = k.sky({ elev: 32, az: -18, turbidity: 3.2, rayleigh: 1.4 });
  const ocean = k.ocean({ y: GY - 0.4, cz: 900, size: 5200, shoreZ: SHORE, deep: 0x0d4a6e, shallow: 0x2fb8b5, sky: 0x9ccbe8 });
  const ou = ocean.material.uniforms;
  // 모래사장
  const sandT = k.canvasTex(512, 512, (c, w, h) => { c.fillStyle = '#e6d2a6'; c.fillRect(0, 0, w, h); for (let i = 0; i < 9000; i++) { const v = 200 + Math.random() * 40 | 0; c.fillStyle = `rgba(${v},${v - 20},${v - 60},0.35)`; c.fillRect(Math.random() * w, Math.random() * h, 2, 2); } });
  sandT.wrapS = sandT.wrapT = THREE.RepeatWrapping; sandT.repeat.set(60, 12);
  const sandM = new THREE.MeshStandardMaterial({ map: sandT, roughness: 0.95 });
  const sand = new THREE.Mesh(new THREE.PlaneGeometry(1600, SHORE - 52 + 14), sandM); sand.rotation.x = -Math.PI / 2; sand.position.set(0, GY, (52 + SHORE + 14) / 2); k.add(sand);
  // 젖은 모래 띠
  const wet = new THREE.Mesh(new THREE.PlaneGeometry(1600, 14), new THREE.MeshStandardMaterial({ color: 0xa98f66, roughness: 0.35, metalness: 0.1 })); wet.rotation.x = -Math.PI / 2; wet.position.set(0, GY + 0.02, SHORE - 3); k.add(wet);
  // 해변 도로·인도·잔디
  k.floor(-800, 800, 6, 22, GY, k.mat('concrete_pavement'));
  k.floor(-800, 800, 22, 36, GY + 0.01, k.mat('asphalt_02', { color: 0x8c8c8c }));
  for (let x = -200; x < 200; x += 9) k.box(4.5, 0.02, 0.18, k.color(0xf2f2ea, 0.7), { x, y: GY + 0.02, z: 29, shadow: false });
  k.floor(-800, 800, 36, 52, GY + 0.01, k.color(0x5f8a3a, 0.9));
  // 야자수 줄
  for (let i = 0; i < 26; i++) {
    const x = -130 + i * 10.5 + (Math.random() - 0.5) * 3;
    k.palm({ x, y: GY, z: 42 + (i % 3) * 3.2, h: 9 + Math.random() * 5, lean: 0.08 + Math.random() * 0.12 });
  }
  for (let i = 0; i < 9; i++) k.palm({ x: -70 + i * 17 + Math.random() * 6, y: GY, z: 70 + Math.random() * 20, h: 8 + Math.random() * 4, lean: 0.2 + Math.random() * 0.15 });
  // 해변 파라솔
  const paraCols = [0xe2574c, 0xf3c13a, 0x2f8fd0, 0xf4f1e8, 0x47a86b];
  for (let i = 0; i < 28; i++) {
    const g = new THREE.Group();
    const top = new THREE.Mesh(new THREE.ConeGeometry(1.4, 0.55, 10), k.color(paraCols[i % paraCols.length], 0.8)); top.position.y = 2.2; g.add(top);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 2.2, 5), k.color(0xeeeeee, 0.5)); pole.position.y = 1.1; g.add(pole);
    const towel = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.02, 1.8), k.color(paraCols[(i + 2) % paraCols.length], 0.9)); towel.position.set(0.9, 0.02, 0); g.add(towel);
    g.position.set(-110 + i * 8 + Math.random() * 4, GY, 92 + Math.random() * 24); k.add(g);
  }
  // 해안을 따라 선 호텔들 (양옆)
  const hotelWalls = [k.mat('white_stucco', { color: 0xf2ece2 }), k.mat('beige_wall_001'), k.mat('white_stucco', { color: 0xe9d8c4 })];
  for (const [x, z, w, f] of [[-58, 30, 22, 9], [-90, 24, 18, 12], [-125, 34, 26, 7], [62, 26, 20, 10], [96, 34, 24, 13], [132, 22, 18, 8], [-40, -10, 18, 14], [44, -8, 20, 11]]) {
    k.building({ x, y: GY, z, front: 0, w, d: 16, floors: f, floorH: 3.1, wall: hotelWalls[(x + z) % 3 < 0 ? 0 : Math.abs(x) % 3], win: { pitch: 2.4, glass: 0x456a80, frame: 0xffffff, w: 1.5, h: 1.8 }, roof: 0xd8d3c8, lit: 0.05 });
  }
  // 멀리 바다 위 섬(곶): 울퉁불퉁한 능선, 멀수록 푸른 안개빛
  const ridge = (cx, cz, len, hgt, depth, col) => {
    const g = new THREE.PlaneGeometry(len, depth, 64, 8); g.rotateX(-Math.PI / 2);
    const pa = g.attributes.position;
    for (let i = 0; i < pa.count; i++) {
      const x = pa.getX(i) / len, z = pa.getZ(i) / depth;
      const edge = Math.max(0, 1 - Math.abs(x * 2) ** 2.2) * Math.max(0, 1 - Math.abs(z * 2) ** 2);
      const bumps = 0.6 + 0.25 * Math.sin(x * 23 + cx) + 0.15 * Math.sin(x * 57 + cz) + 0.1 * Math.sin(z * 9 + x * 31);
      pa.setY(i, hgt * edge * bumps);
    }
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, k.color(col, 0.95)); m.position.set(cx, GY - 1, cz); k.add(m);
  };
  ridge(-700, 1350, 900, 110, 260, 0x5f7f6a);
  ridge(-180, 1900, 700, 70, 200, 0x7b96a0);
  ridge(820, 1650, 600, 85, 220, 0x6c8a78);
  // ---------- 바다 위: 서퍼·요트·보트 ----------
  for (let i = 0; i < 5; i++) {
    const s = k.boat('surfer', 1);
    const z = SHORE + 14 + Math.random() * 30;
    k.mover(s, { from: [-120 + i * 30, GY - 0.3, z], to: [-40 + i * 30, GY - 0.3, z - 10], speed: 2 + Math.random() * 2, bob: 0.18, bobSpeed: 1.6 });
  }
  for (let i = 0; i < 4; i++) {
    const y = k.boat('yacht', 1 + Math.random() * 0.4);
    const z = 320 + i * 160 + Math.random() * 60;
    const dir = i % 2 ? 1 : -1;
    k.mover(y, { from: [-dir * 700, GY - 0.2, z], to: [dir * 700, GY - 0.2, z + 40], speed: 3 + Math.random() * 2, bob: 0.25, bobSpeed: 0.7 });
  }
  for (let i = 0; i < 2; i++) { const b = k.boat('motor', 1.1); k.mover(b, { from: [500, GY - 0.2, 220 + i * 140], to: [-500, GY - 0.2, 250 + i * 160], speed: 9 + i * 3, bob: 0.2, bobSpeed: 1.2 }); }
  // 도로의 차
  const carCols = [0xc2362f, 0xe8e8e8, 0x2c4c7a, 0x222222, 0xd9b44a, 0x6d8a9a];
  for (let i = 0; i < 6; i++) {
    const c = k.car(carCols[i]); const lane = i % 2 ? 26 : 32;
    k.mover(c, i % 2 ? { from: [-260, GY, lane], to: [260, GY, lane], speed: 10 + i, phase: i / 6 } : { from: [260, GY, lane], to: [-260, GY, lane], speed: 11 + i, phase: i / 6 });
  }
  // 해변 산책하는 사람들 (멀리)
  const pc = ['#c97b63', '#3f6c8a', '#e5d3b3', '#7a5a7c', '#5d7a4f', '#d6a04a'];
  for (let i = 0; i < 6; i++) {
    const zz = i < 3 ? 14 + i * 2 : SHORE - 8 + (i - 3) * 2.5;
    await k.walker({ path: [[-70 + i * 9, zz], [70 - i * 7, zz]], loop: false, speed: 1.1 + i * 0.08, color: pc[i], phase: i / 6, y: GY });
  }

  // ---------- 카페 안 ----------
  const table = await k.model('round_wooden_table_02');
  k.place(table, { x: 0, z: 0, height: T });
  k.place(await k.model('dining_chair_02'), { x: 0, z: 0.72, ry: Math.PI });
  const tea = await k.model('tea_set_01');
  const putTea = (name, x, z, ry = 0) => {
    const o = tea.getObjectByName(name); if (!o) return;
    tea.updateMatrixWorld(true);
    const c = o.clone(true); c.position.set(x, T, z); c.rotation.set(0, ry, 0); c.scale.copy(o.getWorldScale(new THREE.Vector3()));
    c.traverse((m) => { if (m.isMesh) { m.castShadow = !!k.quality.shadows; m.receiveShadow = true; } }); k.add(c);
  };
  putTea('tea_set_01_saucer_circular_03', 0.31, -0.3); putTea('tea_set_01_cup_small_01', 0.31, -0.3, 0.6);
  putTea('tea_set_01_saucer_circular_04', 0.16, 0.42); putTea('tea_set_01_cup_small_02', 0.16, 0.42, 2.4);
  // 다른 손님 자리 (창가 쪽)
  const others = [[2.9, 1.7, 'A'], [-2.8, 1.8, 'B'], [3.1, -1.6, 'C']];
  for (const [x, z] of others) {
    k.place(await k.model('gallinera_table'), { x, z, height: 0.74 });
    k.place(await k.model('gallinera_chair'), { x: x - 0.62, z, ry: Math.PI / 2 });
    k.place(await k.model('gallinera_chair'), { x: x + 0.62, z, ry: -Math.PI / 2 });
  }
  await k.sitter({ x: 2.9 - 0.6, z: 1.7, face: Math.PI / 2, color: '#e0b48c', seatY: 0.46 });
  await k.sitter({ x: -2.8 + 0.6, z: 1.8, face: -Math.PI / 2, color: '#6f8fa8', seatY: 0.46, read: false });
  // 화분·액자·사이드 테이블
  k.place(await k.model('potted_plant_02'), { x: X1 - 0.45, z: Z1 - 0.45, height: 1.6 });
  k.place(await k.model('potted_plant_04'), { x: X0 + 0.45, z: Z1 - 0.4, height: 1.3 });
  k.place(await k.model('potted_plant_02'), { x: X0 + 0.45, z: Z0 + 0.6, height: 1.4 });
  const fr = await k.model('hanging_picture_frame_01'); k.place(fr, { x: X0 + 0.04, y: 1.35, z: -0.4, ry: Math.PI / 2, height: 0.7 });
  // 천장 선풍기 둘 (천천히 돌아감)
  const fans = [];
  for (const [x, z] of [[0, 0.9], [2.6, -1.0], [-2.6, -1.0]]) {
    const f = await k.model('ceiling_fan', { shadow: false });
    k.place(f, { x, z, width: 1.25 });
    f.position.y += H - k.box3(f).max.y;
    fans.push(f);
  }
  k.onUpdate((dt) => { for (const f of fans) f.rotation.y += dt * 2.6; });

  // ---------- 김 ----------
  k.steam([{ x: 0.31, y: T + 0.05, z: -0.3 }, { x: 0.16, y: T + 0.05, z: 0.42 }], 30);
  k.dust(90, [-0.8, 0.8, 0.8, 1.9, -0.6, 1.2], 0xfff2d8);

  // ---------- 시간 흐름: 오후 → 노을 (약 12분에 걸쳐, 노을에서 머묾) ----------
  const fog = new THREE.Fog(0xcfe0ea, 400, 2400);
  const C = (h) => new THREE.Color(h);
  const keys = [   // [해 높이(도), 햇빛 색, 세기, 하늘빛(바다 반사), 안개, 반구광 위]
    [32, C(0xfff4e2), 2.2, C(0x9ccbe8), C(0xcfe0ea), C(0xcfe4f5)],
    [14, C(0xffdcaa), 1.9, C(0xb6c9d8), C(0xe2d8c8), C(0xe4d9c8)],
    [5, C(0xffa75e), 1.4, C(0xe0a57c), C(0xe9b893), C(0xf0c9a0)],
    [1.2, C(0xff7a3a), 0.9, C(0xd98a6a), C(0xd99a7c), C(0xd7a58e)],
  ];
  const DUR = 720;
  let envTimer = 0;
  const sunV = new THREE.Vector3();
  const tmp = [new THREE.Color(), new THREE.Color(), new THREE.Color(), new THREE.Color()];
  const apply = (t) => {
    const p = Math.min(1, t / DUR) * (keys.length - 1);
    const i = Math.min(keys.length - 2, Math.floor(p)), f = p - i;
    const a = keys[i], b = keys[i + 1];
    const elev = a[0] + (b[0] - a[0]) * f;
    sky.set(elev, -18);
    sunV.copy(sky.sky.material.uniforms.sunPosition.value).normalize();
    sunL.position.copy(sunV).multiplyScalar(30).add(sunL.target.position);
    sunL.color.copy(tmp[0].copy(a[1]).lerp(b[1], f)); sunL.intensity = a[2] + (b[2] - a[2]) * f;
    ou.sunDir.value.copy(sunV); ou.sunColor.value.copy(sunL.color);
    ou.skyC.value.copy(tmp[1].copy(a[3]).lerp(b[3], f));
    fog.color.copy(tmp[2].copy(a[4]).lerp(b[4], f));
    hemi.color.copy(tmp[3].copy(a[5]).lerp(b[5], f)); hemi.intensity = 0.9 - p * 0.12;
    sky.sky.material.uniforms.turbidity.value = 3.2 + p * 1.6;
    key.intensity = 9 + p * 4;
  };
  const sp = new URLSearchParams(location.search).get('t');
  let clockT = sp ? +sp : 0;
  apply(clockT);
  k.envFromSky(sky, 0.85);
  k.onUpdate((dt) => {
    clockT += dt; apply(clockT);
    envTimer += dt;
    if (envTimer > 20 && clockT < DUR + 30) { envTimer = 0; view.scene.environment = k.envFromSky(sky, 0.85); }
  });

  return { exposure: 0.95, background: null, fog, far: 2600 };
}
