// 7. 숲속 캠핑장 (밤): 텐트 앞 접이식 탁자, 랜턴 불빛, 모닥불 불티, 쏟아지는 별과 은하수, 별똥별, 반딧불이
// 좌표: 나는 -z 쪽에 앉아 +z를 봄, 화면 오른쪽 = -x
import { THREE, TABLE_TOP } from './kit.js';

export async function build(k) {
  const T = TABLE_TOP;

  // ---------- 땅 ----------
  const groundM = k.mat('forest_ground_04', { color: 0x9a8c78 });
  const hgt = (x, z) => { const d = Math.hypot(x, z); return d < 14 ? 0 : (k.fbm(x * 0.03, z * 0.03) - 0.45) * Math.min(1, (d - 14) / 20) * 7; };
  k.terrain({ x0: -160, x1: 160, z0: -160, z1: 160, seg: 120, h: hgt, mat: groundM });
  // 멀리 산 능선 실루엣
  const ridgeM = new THREE.MeshStandardMaterial({ color: 0x0b1016, roughness: 1 });
  k.terrain({ x0: -1500, x1: 1500, z0: 500, z1: 900, seg: 100, mat: ridgeM, h: (x, z) => Math.max(0, (k.fbm(x * 0.003, z * 0.004) - 0.3)) * 260 * Math.min(1, (z - 500) / 120) });

  // ---------- 숲 (둘레) ----------
  const trees = [];
  for (let i = 0; i < 260; i++) {
    const a = Math.random() * Math.PI * 2, r = 16 + Math.random() * 120;
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (z > 0 && Math.abs(x) < r * 0.35 && r < 60) continue;    // 앞쪽은 하늘이 보이게 트임
    trees.push({ x, y: hgt(x, z), z, h: 9 + Math.random() * 12 });
  }
  k.conifers(trees, { color: 0x1d2e22 });

  // ---------- 텐트 (A형, 천 + 지퍼 문 + 줄) ----------
  const tentM = new THREE.MeshStandardMaterial({ color: 0xd8823a, roughness: 0.85, side: THREE.DoubleSide });
  const tent = new THREE.Group();
  const TW = 2.2, TL = 2.6, TH = 1.5;
  const tg = new THREE.BufferGeometry();
  const v = [-TW / 2, 0, -TL / 2, 0, TH, -TL / 2, TW / 2, 0, -TL / 2, -TW / 2, 0, TL / 2, 0, TH, TL / 2, TW / 2, 0, TL / 2];
  tg.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
  tg.setIndex([0, 1, 4, 0, 4, 3, 1, 2, 5, 1, 5, 4, 0, 2, 1, 3, 4, 5]); tg.computeVertexNormals();
  tent.add(new THREE.Mesh(tg, tentM));
  const door = new THREE.Mesh(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(-0.55, 0.01, TL / 2 + 0.01), new THREE.Vector3(0, TH * 0.82, TL / 2 + 0.01), new THREE.Vector3(0.55, 0.01, TL / 2 + 0.01)]), new THREE.MeshStandardMaterial({ color: 0x2a1a10, emissive: new THREE.Color(0xffa050), emissiveIntensity: 0.35, side: THREE.DoubleSide }));
  door.geometry.computeVertexNormals(); tent.add(door);
  const ridge = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, TL + 0.4, 5), k.color(0x333333, 0.4, 0.8)); ridge.rotation.x = Math.PI / 2; ridge.position.y = TH; tent.add(ridge);
  tent.position.set(-3.6, 0, 2.6); tent.rotation.y = -0.55; k.add(tent);
  // 텐트 안 불빛
  const tl = new THREE.PointLight(0xffa860, 1.4, 4, 2); tl.position.set(-3.6, 0.7, 2.6); k.add(tl);

  // ---------- 우리 접이식 탁자 (나무 판 + X자 알루미늄 다리) ----------
  const alu = k.color(0xb8bcc2, 0.35, 0.85);
  const slatM = k.mat('oak_wood_planks', { color: 0xd8b48a });
  for (let i = 0; i < 7; i++) k.box(0.13, 0.025, 0.82, slatM, { x: -0.48 + i * 0.16, y: T - 0.025, z: 0 });
  k.box(1.1, 0.03, 0.03, alu, { x: 0, y: T - 0.055, z: -0.38, shadow: false }); k.box(1.1, 0.03, 0.03, alu, { x: 0, y: T - 0.055, z: 0.38, shadow: false });
  for (const sx of [-0.45, 0.45]) for (const s of [-1, 1]) {
    const L = Math.hypot(T - 0.05, 0.7);
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, L, 6), alu); leg.position.set(sx, (T - 0.05) / 2, 0); leg.rotation.x = s * Math.atan2(0.7, T - 0.05); leg.castShadow = !!k.quality.shadows; k.add(leg);
  }
  // 상대의 캠핑 의자 (천 등받이)
  const fabric = new THREE.MeshStandardMaterial({ color: 0x2f4a5c, roughness: 0.9, side: THREE.DoubleSide });
  const chair = new THREE.Group();
  const seat = new THREE.Mesh(new THREE.PlaneGeometry(0.52, 0.46, 4, 4), fabric); seat.rotation.x = -Math.PI / 2; seat.position.y = 0.44;
  { const pa = seat.geometry.attributes.position; for (let i = 0; i < pa.count; i++) { const x = pa.getX(i) / 0.26, y = pa.getY(i) / 0.23; pa.setZ(i, -(1 - x * x) * (1 - y * y) * 0.04); } seat.geometry.computeVertexNormals(); }
  chair.add(seat);
  const back = new THREE.Mesh(new THREE.PlaneGeometry(0.52, 0.5), fabric); back.position.set(0, 0.72, -0.25); back.rotation.x = 0.18; chair.add(back);
  for (const sx of [-0.27, 0.27]) for (const sz of [-0.23, 0.23]) { const l = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.5, 5), alu); l.position.set(sx, 0.22, sz); l.rotation.x = sz > 0 ? 0.25 : -0.25; chair.add(l); }
  for (const sx of [-0.27, 0.27]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.52, 5), alu); p.position.set(sx, 0.7, -0.24); p.rotation.x = 0.18; chair.add(p); const arm = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.02, 0.4), k.color(0x1c1c1c, 0.8)); arm.position.set(sx, 0.62, 0); chair.add(arm); }
  chair.position.set(0, 0, 0.72); chair.rotation.y = Math.PI; k.add(chair);
  chair.traverse((m) => { if (m.isMesh) m.castShadow = !!k.quality.shadows; });
  // 내 쪽 의자는 화면 밖 — 탁자 위 소품: 랜턴·머그
  const lan = await k.model('Lantern_01'); k.place(lan, { x: -0.42, y: T, z: 0.22, height: 0.3 });
  const lanL = new THREE.PointLight(0xffc070, 3.2, 6, 2); lanL.position.set(-0.42, T + 0.17, 0.22); k.add(lanL);
  k.onUpdate((dt, t) => { lanL.intensity = 3.2 * (0.95 + 0.05 * Math.sin(t * 7) * Math.sin(t * 3.1)); });
  const mugM = k.color(0x3a5f8a, 0.4, 0.1);
  for (const [x, z] of [[0.42, -0.3], [0.3, 0.36]]) { const mug = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.038, 0.09, 14, 1, true), mugM); mug.position.set(x, T + 0.045, z); k.add(mug); const coffee = new THREE.Mesh(new THREE.CircleGeometry(0.038, 14), k.color(0x2a1608, 0.2)); coffee.rotation.x = -Math.PI / 2; coffee.position.set(x, T + 0.075, z); k.add(coffee); const hd = new THREE.Mesh(new THREE.TorusGeometry(0.025, 0.007, 6, 10, Math.PI), mugM); hd.position.set(x + 0.042, T + 0.045, z); hd.rotation.z = -Math.PI / 2; k.add(hd); }
  k.steam([{ x: 0.42, y: T + 0.08, z: -0.3 }, { x: 0.3, y: T + 0.08, z: 0.36 }], 22);
  // 주 조명: 랜턴 쪽 위에서 따뜻하게 (그림자)
  const key = new THREE.SpotLight(0xffc888, 8, 5, 0.95, 0.75, 1.6); key.position.set(-0.25, 2.2, 0.1);
  k.keyLight(key, new THREE.Vector3(0, T, 0));

  // ---------- 모닥불 ----------
  const pit = await k.model('stone_fire_pit'); k.place(pit, { x: 2.4, z: 2.6, width: 1.1 });
  for (const r of [0.3, 1.9, 3.5]) { const lg = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.6, 7), k.mat('bark_brown_02')); lg.rotation.set(Math.PI / 2 - 0.4, r, 0); lg.position.set(2.4, 0.18, 2.6); k.add(lg); }
  k.fire({ x: 2.4, y: 0.15, z: 2.6, scale: 1.1, light: 14, range: 14, embers: 60 });
  // 모닥불 둘레 통나무 의자·장작 상자
  for (const [x, z, r] of [[3.9, 2.2, 1.3], [2.6, 4.2, 0.2], [1.0, 3.6, -0.6]]) { const lg = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.22, 1.3, 12), k.mat('bark_brown_02')); lg.rotation.set(0, r, Math.PI / 2); lg.position.set(x, 0.2, z); lg.castShadow = !!k.quality.shadows; k.add(lg); }
  k.place(await k.model('wooden_crate_01'), { x: -1.9, z: 0.4, ry: 0.4, height: 0.45 });
  k.place(await k.model('folding_wooden_stool'), { x: 1.6, z: -1.2, ry: 0.8, height: 0.45 });
  k.place(await k.model('wooden_axe'), { x: 3.3, z: 3.6, height: 0.7 });

  // ---------- 하늘 ----------
  k.nightSky({ top: 0x01030a, horizon: 0x0c1424, milky: 1.15, glow: 0x0a0e18 });
  k.shootingStars({ every: [4, 11] });
  k.fireflies(60, [-12, 12, 0.3, 2.2, -4, 14]);
  k.add(new THREE.HemisphereLight(0x22304a, 0x080604, 0.28));
  k.envRoom(0.06);

  return { exposure: 1.15, background: new THREE.Color(0x01030a), fog: new THREE.FogExp2(0x070a10, 0.006), far: 2000 };
}
