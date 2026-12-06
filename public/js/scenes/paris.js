// 11. 파리 오스만 양식 발코니 (노을 → 밤): 무쇠 난간, 지붕들 너머 에펠탑, 해가 지면 창과 거리에 불이 켜짐, 아래 거리의 차, 비둘기
// 좌표: 나는 -z 쪽(아파트 창 앞)에 앉아 +z(거리·도시)를 봄, 화면 오른쪽 = -x. 발코니 바닥 = 0, 거리 = SY
import { THREE, TABLE_TOP, radialTex } from './kit.js';

export async function build(k, { view }) {
  const T = TABLE_TOP;
  const SY = -17.5;
  const BX0 = -3.4, BX1 = 3.4, BZ0 = -1.5, BZ1 = 1.75;

  // ---------- 재질 ----------
  const stoneM = k.mat('white_stucco', { color: 0xe6dac4 });
  const stoneM2 = k.mat('beige_wall_001', { color: 0xe4d6bc });
  const zincM = k.mat('roof_slates_02', { color: 0x8c96a4 });
  const ironM = k.color(0x1a1c1e, 0.45, 0.7);
  const floorM = k.mat('cobblestone_floor_01', { color: 0xcfc4b0 }); floorM.roughnessMap = null; floorM.roughness = 0.75;

  // ---------- 발코니 (돌 바닥판 + 무쇠 난간) ----------
  k.box(BX1 - BX0, 0.16, BZ1 - BZ0, stoneM, { x: 0, y: -0.16, z: (BZ0 + BZ1) / 2 });
  const tileT = k.canvasTex(256, 256, (c, w, h) => { c.fillStyle = '#d8cdb8'; c.fillRect(0, 0, w, h); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { c.fillStyle = (i + j) % 2 ? '#c8bca6' : '#e2d8c4'; c.fillRect(i * 64 + 2, j * 64 + 2, 60, 60); } });
  tileT.wrapS = tileT.wrapT = THREE.RepeatWrapping; tileT.repeat.set((BX1 - BX0) / 1.2, (BZ1 - BZ0) / 1.2);
  const tiles = new THREE.Mesh(new THREE.PlaneGeometry(BX1 - BX0, BZ1 - BZ0), new THREE.MeshStandardMaterial({ map: tileT, roughness: 0.7 })); tiles.rotation.x = -Math.PI / 2; tiles.position.set(0, 0.002, (BZ0 + BZ1) / 2); tiles.receiveShadow = true; k.add(tiles);
  // 바닥판 아래 까치발(돌 받침)
  for (const x of [-2.6, 0, 2.6]) { const c = k.box(0.3, 0.5, 1.0, stoneM, { x, y: -0.66, z: BZ1 - 0.6, shadow: false }); c.scale.z = 1; }
  // 무쇠 난간: 위 손잡이 + 세로살 + 둥근 장식 고리
  const railFront = (ax, az, bx, bz) => {
    const L = Math.hypot(bx - ax, bz - az), ry = Math.atan2(bx - ax, bz - az) - Math.PI / 2;
    const g = new THREE.Group(); g.position.set((ax + bx) / 2, 0, (az + bz) / 2); g.rotation.y = ry; k.add(g);
    const bar = (w, h, d, x, y) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), ironM); m.position.set(x, y, 0); m.castShadow = !!k.quality.shadows; g.add(m); };
    bar(L, 0.05, 0.06, 0, 1.0); bar(L, 0.03, 0.03, 0, 0.12); bar(L, 0.03, 0.03, 0, 0.82);
    const n = Math.floor(L / 0.11);
    for (let i = 0; i <= n; i++) bar(0.016, 0.7, 0.016, -L / 2 + i * (L / n), 0.47);
    const ringG = new THREE.TorusGeometry(0.075, 0.009, 6, 18);
    for (let x = -L / 2 + 0.2; x < L / 2 - 0.1; x += 0.22) { const r = new THREE.Mesh(ringG, ironM); r.position.set(x, 0.91, 0); g.add(r); const r2 = new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.008, 6, 14, Math.PI), ironM); r2.position.set(x + 0.11, 0.2, 0); r2.rotation.z = Math.PI; g.add(r2); }
  };
  railFront(BX0, BZ1, BX1, BZ1); railFront(BX1, BZ1, BX1, BZ0); railFront(BX0, BZ0, BX0, BZ1);
  // 화분 (난간 위 걸이 화분 + 바닥 화분)
  const flowerC = [0xd8344a, 0xf2a7c0, 0xffffff, 0xe85d2a];
  for (const x of [-2.4, -0.9, 0.9, 2.4]) {
    const box = k.box(0.6, 0.18, 0.2, k.color(0x6a3a26, 0.8), { x, y: 0.88, z: BZ1 + 0.12, shadow: false });
    for (let i = 0; i < 9; i++) { const f = new THREE.Mesh(new THREE.SphereGeometry(0.035, 6, 5), k.color(flowerC[(i + Math.round(x)) % 4], 0.7)); f.position.set(x - 0.26 + i * 0.065, 1.1 + Math.random() * 0.06, BZ1 + 0.12 + (Math.random() - 0.5) * 0.1); k.add(f); const l = new THREE.Mesh(new THREE.SphereGeometry(0.05, 6, 5), k.color(0x3f6a2a, 0.9)); l.position.set(x - 0.26 + i * 0.065, 1.07, BZ1 + 0.12); l.scale.y = 0.6; k.add(l); }
  }
  k.place(await k.model('potted_plant_02'), { x: BX0 + 0.45, z: BZ0 + 0.5, height: 1.3 });

  // ---------- 내 뒤: 아파트 외벽 + 프렌치 창 ----------
  k.box(16, 22, 0.5, stoneM2, { x: 0, y: SY, z: BZ0 - 0.25, shadow: false });
  const doorM = new THREE.MeshStandardMaterial({ color: 0x2a2620, emissive: new THREE.Color(0xffc890), emissiveIntensity: 0, roughness: 0.2, metalness: 0.2 });
  for (const x of [-1.7, 1.7]) { k.box(1.2, 2.5, 0.06, doorM, { x, y: 0, z: BZ0 + 0.01, shadow: false }); k.box(1.3, 0.08, 0.1, k.color(0xf2efe8, 0.6), { x, y: 2.5, z: BZ0 + 0.03, shadow: false }); k.box(0.06, 2.5, 0.1, k.color(0xf2efe8, 0.6), { x, y: 0, z: BZ0 + 0.03, shadow: false }); }

  // ---------- 탁자 (작은 비스트로 탁자) + 의자 ----------
  const marble = k.mat('marble_01', { roughness: 0.3 });
  const top = new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.58, 0.03, 40), marble); top.position.set(0, T - 0.015, 0); top.castShadow = top.receiveShadow = true; k.add(top);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.58, 0.012, 6, 48), ironM); rim.rotation.x = Math.PI / 2; rim.position.set(0, T - 0.02, 0); k.add(rim);
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.035, T - 0.05, 10), ironM); stem.position.set(0, (T - 0.05) / 2 + 0.02, 0); k.add(stem);
  for (let i = 0; i < 3; i++) { const a = i / 3 * Math.PI * 2; const f = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.03, 0.36), ironM); f.position.set(Math.sin(a) * 0.17, 0.02, Math.cos(a) * 0.17); f.rotation.y = a; k.add(f); }
  k.place(await k.model('painted_wooden_chair_01'), { x: 0, z: 0.72, ry: Math.PI });
  // 탁자 위: 와인 잔·크루아상 접시
  const glassM = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.05, transmission: 0.0, transparent: true, opacity: 0.35 });
  for (const [x, z] of [[0.42, -0.28], [0.3, 0.38]]) {
    const st = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.1, 6), glassM); st.position.set(x, T + 0.05, z); k.add(st);
    const bowl = new THREE.Mesh(new THREE.SphereGeometry(0.032, 14, 10, 0, Math.PI * 2, Math.PI * 0.35, Math.PI * 0.65), glassM); bowl.position.set(x, T + 0.13, z); bowl.rotation.x = Math.PI; k.add(bowl);
    const wine = new THREE.Mesh(new THREE.SphereGeometry(0.029, 14, 8, 0, Math.PI * 2, Math.PI * 0.6, Math.PI * 0.4), k.color(0x5a0c18, 0.15)); wine.position.set(x, T + 0.135, z); wine.rotation.x = Math.PI; k.add(wine);
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.005, 14), glassM); base.position.set(x, T + 0.003, z); k.add(base);
  }
  const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.09, 0.012, 24), k.color(0xf4f2ee, 0.3)); plate.position.set(-0.42, T + 0.006, 0.26); k.add(plate);
  k.place(await k.model('croissant'), { x: -0.42, y: T + 0.012, z: 0.26, width: 0.13 });

  // ---------- 도시: 오스만 건물 블록 (망사르드 지붕·굴뚝·지붕창) ----------
  const windowsLit = [];
  const litM = new THREE.MeshStandardMaterial({ color: 0x15120e, emissive: new THREE.Color(0xffc27a), emissiveIntensity: 0 });
  const darkWinM = new THREE.MeshStandardMaterial({ color: 0x2a3038, roughness: 0.15, metalness: 0.4 });
  const block = (x, z, w, d, floors, ry) => {
    const g = new THREE.Group();
    const H = floors * 3.3;
    const b = new THREE.Mesh(new THREE.BoxGeometry(w, H, d), (x + z) % 2 > 0.5 ? stoneM : stoneM2); b.position.y = H / 2; g.add(b);
    // 망사르드 지붕
    const roofG = new THREE.CylinderGeometry(Math.min(w, d) * 0.36, Math.min(w, d) * 0.5, 4, 4, 1); roofG.rotateY(Math.PI / 4);
    const roof = new THREE.Mesh(roofG, zincM); roof.scale.set(w / Math.min(w, d), 1, d / Math.min(w, d)); roof.position.y = H + 2; g.add(roof);
    for (let i = 0; i < Math.max(2, Math.floor(w / 4)); i++) { const ch = new THREE.Mesh(new THREE.BoxGeometry(0.6, 1.4, 0.4), k.color(0xb8705a, 0.9)); ch.position.set(-w / 2 + 2 + i * 4, H + 4.5, (i % 2 ? 1 : -1) * d * 0.15); g.add(ch); }
    // 창 (앞면 = -z 쪽, 우리를 봄) — 저녁이 되면 일부에 불이 들어옴
    const cols = Math.floor(w / 2.4);
    const paneG = new THREE.PlaneGeometry(1.0, 1.9);
    const dk = [], lt = [];
    for (let f = 1; f < floors; f++) for (let c = 0; c < cols; c++) { const px = -w / 2 + (c + 0.5) * (w / cols), py = f * 3.3 + 1.5; (Math.random() < 0.45 ? lt : dk).push([px, py]); }
    for (const [list, mat] of [[dk, darkWinM], [lt, litM]]) { if (!list.length) continue; const im = new THREE.InstancedMesh(paneG, mat, list.length); list.forEach(([px, py], i) => im.setMatrixAt(i, new THREE.Matrix4().makeRotationY(Math.PI).setPosition(px, py, -d / 2 - 0.02))); g.add(im); }
    // 층마다 가는 발코니 띠
    for (const f of [2, floors - 1]) { const bal = new THREE.Mesh(new THREE.BoxGeometry(w, 0.9, 0.08), ironM); bal.position.set(0, f * 3.3 + 0.45, -d / 2 - 0.5); g.add(bal); const slab = new THREE.Mesh(new THREE.BoxGeometry(w, 0.15, 0.6), stoneM); slab.position.set(0, f * 3.3, -d / 2 - 0.3); g.add(slab); }
    // 1층 가게 (차양)
    const aw = new THREE.Mesh(new THREE.BoxGeometry(w - 1, 0.08, 1.4), k.color([0x8a1c22, 0x1f3a5a, 0x2f5a3a][Math.abs(Math.round(x)) % 3], 0.8)); aw.position.set(0, 3.0, -d / 2 - 0.7); aw.rotation.x = -0.25; g.add(aw);
    const shop = new THREE.Mesh(new THREE.PlaneGeometry(w - 1.4, 2.4), litM); shop.position.set(0, 1.3, -d / 2 - 0.02); shop.rotation.y = Math.PI; g.add(shop);
    g.position.set(x, SY, z); g.rotation.y = ry || 0; k.add(g);
  };
  // 길 건너 바로 앞 블록 (낮게 내려다보이는) + 멀리 지붕들
  const STREET = 12;         // 길 폭의 절반 위치
  for (let x = -60; x < 60; x += 15) block(x + 7.5 + (Math.random() - 0.5), BZ1 + STREET * 2 + 13, 14.6, 12, 4, 0);
  for (let i = 0; i < 90; i++) { const x = (Math.random() - 0.5) * 700, z = 60 + Math.random() * 600; if (Math.abs(x - 120) < 40 && z > 300) continue; block(x, z, 12 + Math.random() * 14, 14 + Math.random() * 8, 4 + Math.floor(Math.random() * 3), (Math.random() - 0.5) * 0.3); }
  // 길·보도·가로수·가로등
  const asph = k.mat('asphalt_02', { color: 0x6a6a6a });
  k.floor(-200, 200, BZ0 - 4, BZ1 + 40, SY - 0.01, k.mat('concrete_pavement', { color: 0xb8b0a0 }));
  k.floor(-200, 200, BZ1 + 4, BZ1 + 4 + STREET * 2 - 2, SY, asph);
  const streetTrees = []; for (let x = -60; x < 60; x += 8) streetTrees.push({ x, y: SY, z: BZ1 + 3, h: 9, r: 2.6 });
  k.broadleafs(streetTrees, { leaf: 0x5a7a34 });
  const lampOn = [];
  for (let x = -56; x < 60; x += 16) {
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.09, 4.2, 8), ironM); p.position.set(x + 4, SY + 2.1, BZ1 + 3.6); k.add(p);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8), new THREE.MeshStandardMaterial({ color: 0x222222, emissive: new THREE.Color(0xffc878), emissiveIntensity: 0 })); head.position.set(x + 4, SY + 4.3, BZ1 + 3.6); k.add(head);
    const gs = new THREE.Sprite(new THREE.SpriteMaterial({ map: radialTex('rgba(255,190,110,0.6)'), depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 })); gs.position.copy(head.position); gs.scale.setScalar(2.4); k.add(gs);
    lampOn.push(head.material, gs.material);
  }
  // 차들
  const carCols = [0x1c1c1e, 0xd8d8d0, 0x8a1c1c, 0x2a4a6a, 0x5a5a5a, 0xc8a038];
  const carLamps = [];
  for (let i = 0; i < 7; i++) { const c = k.car(carCols[i % carCols.length]); carLamps.push(...c.userData.lamps); const dir = i % 2 ? 1 : -1; const lane = BZ1 + 4 + (dir > 0 ? 4 : 11); k.mover(c, { from: [-dir * 110, SY, lane], to: [dir * 110, SY, lane], speed: 7 + i * 1.3, phase: i / 7 }); }
  for (const m of carLamps) m.userData.base = m.color.clone();
  // 보도의 사람들
  for (let i = 0; i < 4; i++) { const z = i < 2 ? BZ1 + 1.6 + i * 0.8 : BZ1 + STREET * 2 + 4.5 + (i - 2) * 0.8; await k.walker({ path: [[-40, z], [40, z]], loop: false, speed: 1.0 + i * 0.12, color: ['#2a2a30', '#8a5a48', '#4a5a7a', '#c8b498'][i], phase: i / 4, y: SY }); }

  // ---------- 에펠탑 ----------
  const eiffel = new THREE.Group();
  const eM = k.color(0x6a4a34, 0.75, 0.4);
  const legPts = (sx, sz) => { const pts = []; for (let i = 0; i <= 12; i++) { const t = i / 12; const spread = (1 - t) ** 2.2 * 62 + 4; pts.push(new THREE.Vector3(sx * spread, t * 180, sz * spread)); } return new THREE.CatmullRomCurve3(pts); };
  for (const [sx, sz] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) eiffel.add(new THREE.Mesh(new THREE.TubeGeometry(legPts(sx, sz), 24, 3.2, 6), eM));
  // 격자 (가로 띠)
  for (const [y, s] of [[57, 30], [116, 14], [180, 6]]) { const pl = new THREE.Mesh(new THREE.BoxGeometry(s * 2 + 8, 3, s * 2 + 8), eM); pl.position.y = y; eiffel.add(pl); }
  const arch = new THREE.Mesh(new THREE.TorusGeometry(34, 2, 6, 24, Math.PI), eM); arch.position.set(0, 20, 52); eiffel.add(arch); const arch2 = arch.clone(); arch2.position.z = -52; eiffel.add(arch2);
  const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 5, 120, 8), eM); spire.position.y = 240; eiffel.add(spire);
  const crossM = new THREE.LineBasicMaterial({ color: 0x5a3e2c });
  const lat = []; for (let i = 0; i < 40; i++) { const t0 = i / 40, t1 = (i + 1) / 40; for (const [sx, sz] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) { const a = legPts(sx, sz).getPoint(t0), b = legPts(sx, -sz).getPoint(t1), c = legPts(-sx, sz).getPoint(t1); lat.push(a, b, a, c); } }
  eiffel.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(lat), crossM));
  // 반짝이는 조명 (밤에 정각마다 반짝)
  const spN = 260; const spG = new THREE.BufferGeometry(); const spP = new Float32Array(spN * 3); const spC = new Float32Array(spN * 3);
  for (let i = 0; i < spN; i++) { const t = Math.random(); const leg = legPts(Math.random() < 0.5 ? 1 : -1, Math.random() < 0.5 ? 1 : -1).getPoint(t * 0.98); spP.set([leg.x, leg.y, leg.z], i * 3); }
  spG.setAttribute('position', new THREE.BufferAttribute(spP, 3)); spG.setAttribute('color', new THREE.BufferAttribute(spC, 3));
  const sparkle = new THREE.Points(spG, new THREE.PointsMaterial({ size: 2.6, vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, map: radialTex('rgba(255,255,255,1)') }));
  eiffel.add(sparkle);
  const glowM = new THREE.MeshBasicMaterial({ color: 0xffa040, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
  for (const [sx, sz] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) eiffel.add(new THREE.Mesh(new THREE.TubeGeometry(legPts(sx, sz), 24, 4.2, 6), glowM));
  const beacon = new THREE.Mesh(new THREE.ConeGeometry(14, 600, 12, 1, true).translate(0, -300, 0).rotateZ(Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xfff2c0, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
  const bg = new THREE.Group(); bg.position.y = 300; bg.add(beacon); eiffel.add(bg);
  eiffel.position.set(120, SY, 720); eiffel.scale.setScalar(0.95); k.add(eiffel);

  // ---------- 하늘·빛: 노을 → 밤 ----------
  const sky = k.sky({ elev: 7, az: 38, turbidity: 4.5, rayleigh: 2.0, mie: 0.006, mieG: 0.85, scale: 1800 });
  const stars = k.nightSky({ top: 0x050814, horizon: 0x101830, milky: 0, radius: 1700 });
  stars.material.transparent = true; stars.material.uniforms.starA.value = 0; stars.renderOrder = -11;
  const sunL = new THREE.DirectionalLight(0xffa860, 2.0);
  sunL.castShadow = !!k.quality.shadows;
  if (sunL.castShadow) { const s = k.quality.shadowSize || 1024; sunL.shadow.mapSize.set(s, s); sunL.shadow.bias = -0.0004; sunL.shadow.normalBias = 0.02; const c = sunL.shadow.camera; c.left = -5; c.right = 5; c.top = 5; c.bottom = -5; c.near = 1; c.far = 80; }
  sunL.target.position.set(0, 0.5, 0); k.add(sunL, sunL.target);
  const hemi = new THREE.HemisphereLight(0xe8c8b0, 0x5a4a40, 0.8); k.add(hemi);
  // 발코니 벽등 (밤에 켜짐) — 판을 밝히는 주 조명
  const wl = new THREE.SpotLight(0xffd0a0, 0, 6, 0.9, 0.7, 1.6); wl.position.set(0, 2.6, BZ0 + 0.2); k.keyLight(wl, new THREE.Vector3(0, T, 0.1));
  const sconce = new THREE.Mesh(new THREE.SphereGeometry(0.1, 12, 8), new THREE.MeshStandardMaterial({ color: 0x222222, emissive: new THREE.Color(0xffd8a0), emissiveIntensity: 0 })); sconce.position.set(0, 2.62, BZ0 + 0.12); k.add(sconce);
  // 비둘기 (하늘을 돌고, 둘은 난간 위에서 고개를 까딱)
  k.flock({ n: 6, center: [-10, 6, 30], radius: 16, height: 4, speed: 0.3, size: 0.9, color: 0x7a7e86, glide: 0.4 });
  const pigeon = () => { const g = new THREE.Group(); const m = k.color(0x8a8e96, 0.8); const b = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 8), m); b.scale.set(0.8, 0.8, 1.3); g.add(b); const h = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 6), k.color(0x5a6470, 0.6)); h.position.set(0, 0.09, 0.09); g.add(h); const beak = new THREE.Mesh(new THREE.ConeGeometry(0.01, 0.03, 4), k.color(0x333333)); beak.rotation.x = Math.PI / 2; beak.position.set(0, 0.085, 0.14); h.add(beak); beak.position.set(0, -0.005, 0.05); const tail = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.12, 4), m); tail.rotation.x = -Math.PI / 2 - 0.3; tail.position.set(0, 0.0, -0.14); g.add(tail); g.userData.head = h; k.add(g); return g; };
  const pg = [pigeon(), pigeon()]; pg[0].position.set(-2.9, 1.1, BZ1); pg[0].rotation.y = 1.2; pg[1].position.set(3.1, 1.1, BZ1 - 0.9); pg[1].rotation.y = -2.4;
  k.onUpdate((dt, t) => { pg.forEach((p, i) => { const s = Math.sin(t * 5 + i * 2); p.userData.head.position.z = 0.09 + Math.max(0, s) * 0.03; p.rotation.y += Math.sin(t * 0.3 + i) * dt * 0.3; }); });

  const C = (h) => new THREE.Color(h);
  //          해높이, 햇빛색,        세기, 안개색,        반구광,       하늘 별
  const keys = [[7, C(0xffb070), 2.0, C(0xe8b090), C(0xe8c8b0), 0], [1.5, C(0xff7a40), 1.2, C(0xc88070), C(0xb89090), 0], [-3, C(0xd06040), 0.25, C(0x4a3a50), C(0x5a5070), 0.4], [-8, C(0x405080), 0.0, C(0x141a2c), C(0x2a3248), 1]];
  const DUR = 840; const fog = new THREE.Fog(0xe8b090, 250, 1700);
  const tc = [new THREE.Color(), new THREE.Color(), new THREE.Color()]; const sv = new THREE.Vector3();
  let night = 0;
  const apply = (t) => {
    const p = Math.min(1, t / DUR) * (keys.length - 1); const i = Math.min(keys.length - 2, Math.floor(p)), f = p - i; const a = keys[i], b = keys[i + 1];
    const elev = a[0] + (b[0] - a[0]) * f; sky.set(elev, 38);
    sv.copy(sky.sky.material.uniforms.sunPosition.value).normalize();
    sunL.position.copy(sv).multiplyScalar(40).add(sunL.target.position); sunL.color.copy(tc[0].copy(a[1]).lerp(b[1], f)); sunL.intensity = Math.max(0, a[2] + (b[2] - a[2]) * f);
    fog.color.copy(tc[1].copy(a[3]).lerp(b[3], f)); hemi.color.copy(tc[2].copy(a[4]).lerp(b[4], f)); hemi.intensity = 0.8 - p * 0.15;
    night = a[5] + (b[5] - a[5]) * f;
    sky.sky.visible = night < 0.98; stars.material.uniforms.starA.value = night; stars.visible = night > 0.02;
    const lit = THREE.MathUtils.smoothstep(p, 0.9, 2.0);   // 해가 지면서 불이 하나둘
    litM.emissiveIntensity = lit * 1.1; doorM.emissiveIntensity = lit * 0.5; sconce.material.emissiveIntensity = lit * 2; wl.intensity = 3 + lit * 9;
    for (const m of lampOn) { if (m.isSpriteMaterial) m.opacity = lit; else m.emissiveIntensity = lit * 2.2; }
    for (const m of carLamps) m.color.copy(m.userData.base).multiplyScalar(0.25 + lit * 0.75);
    glowM.opacity = THREE.MathUtils.smoothstep(p, 1.6, 2.4) * 0.35;
    beacon.material.opacity = THREE.MathUtils.smoothstep(p, 2.2, 2.8) * 0.08;
  };
  const sq = new URLSearchParams(location.search).get('t');
  let clockT = sq ? +sq : 0, envTimer = 0;
  apply(clockT); k.envFromSky(sky, 0.7);
  k.onUpdate((dt, t) => {
    clockT += dt; apply(clockT);
    // 에펠탑 반짝임: 밤에 몇 분마다 1분씩
    const on = night > 0.6 && (t % 120) < 40;
    for (let i = 0; i < spN; i++) { const b = on && Math.random() < 0.3 ? 1 : 0; spC[i * 3] = b; spC[i * 3 + 1] = b * 0.95; spC[i * 3 + 2] = b * 0.85; }
    spG.attributes.color.needsUpdate = true;
    bg.rotation.y = t * 0.5;
    envTimer += dt; if (envTimer > 20 && clockT < DUR + 30) { envTimer = 0; view.scene.environment = k.envFromSky(sky, 0.7 * (1 - night * 0.8)); }
  });

  return { exposure: 1.0, background: new THREE.Color(0x050814), fog, far: 2000 };
}
