// 9. 숲속 그루터기 (낮): 큰 그루터기가 탁자, 작은 그루터기가 의자. 나뭇잎 사이 빛줄기, 새, 나비, 떨어지는 잎
// 좌표: 나는 -z 쪽에 앉아 +z를 봄, 화면 오른쪽 = -x
import { THREE, TABLE_TOP } from './kit.js';

export async function build(k, { view }) {
  const T = TABLE_TOP;

  // ---------- 땅 ----------
  const groundM = k.mat('forest_leaves_02', { color: 0xc8c0a8 });
  const hgt = (x, z) => { const d = Math.hypot(x, z); return d < 4 ? 0 : (k.fbm(x * 0.05, z * 0.05) - 0.45) * Math.min(1, (d - 4) / 10) * 4; };
  k.terrain({ x0: -120, x1: 120, z0: -120, z1: 120, seg: 140, h: hgt, mat: groundM });

  // ---------- 그루터기 탁자·의자 ----------
  // 높이는 맞추고 폭만 따로 맞춘 뒤 (x, z)에 가운데 정렬
  const fit = (o, x, z, w) => { const bb = k.box3(o); const s = w / Math.max(bb.max.x - bb.min.x, bb.max.z - bb.min.z); o.scale.x *= s; o.scale.z *= s; const b2 = k.box3(o); o.position.x += x - (b2.min.x + b2.max.x) / 2; o.position.z += z - (b2.min.z + b2.max.z) / 2; };
  const big = await k.model('tree_stump_01'); k.place(big, { x: 0, z: 0, height: T }); fit(big, 0, 0, 1.2);
  // 판이 놓일 평평한 나이테 상판 (그루터기 윗면을 판판하게 다듬은 것처럼)
  const ringT = k.canvasTex(512, 512, (c, w, h) => { c.fillStyle = '#c9a272'; c.fillRect(0, 0, w, h); for (let r = 8; r < 256; r += 6 + Math.random() * 6) { c.strokeStyle = `rgba(110,72,40,${0.25 + Math.random() * 0.3})`; c.lineWidth = 1.5 + Math.random() * 2; c.beginPath(); c.ellipse(w / 2 + (Math.random() - 0.5) * 6, h / 2 + (Math.random() - 0.5) * 6, r, r * 0.97, Math.random(), 0, Math.PI * 2); c.stroke(); } c.strokeStyle = 'rgba(60,40,20,0.5)'; c.lineWidth = 3; c.beginPath(); c.moveTo(w / 2, h / 2); c.lineTo(w * 0.9, h * 0.3); c.stroke(); });
  const topM = new THREE.MeshStandardMaterial({ map: ringT, roughness: 0.85 });
  const top = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.56, 0.04, 40), [k.mat('bark_brown_02'), topM, topM]); top.position.set(0, T - 0.02, 0); top.receiveShadow = true; top.castShadow = !!k.quality.shadows; k.add(top);
  const small = await k.model('tree_stump_02'); k.place(small, { x: 0, z: 0.72, height: 0.44 }); fit(small, 0, 0.72, 0.52);
  const seatTop = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.03, 30), [k.mat('bark_brown_02'), topM, topM]); seatTop.position.set(0, 0.44, 0.72); k.add(seatTop);
  // 그루터기 위: 도토리·작은 나무 컵
  const cupM = k.mat('oak_veneer_01', { color: 0xb88a5a });
  for (const [x, z] of [[0.42, -0.26], [0.3, 0.36]]) { const c = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.032, 0.08, 12), cupM); c.position.set(x, T + 0.04, z); c.castShadow = !!k.quality.shadows; k.add(c); const tea = new THREE.Mesh(new THREE.CircleGeometry(0.034, 12), k.color(0x6a4a1a, 0.2)); tea.rotation.x = -Math.PI / 2; tea.position.set(x, T + 0.075, z); k.add(tea); }
  for (let i = 0; i < 4; i++) { const a = new THREE.Mesh(new THREE.SphereGeometry(0.014, 8, 6), k.color(0x8a5a2a, 0.5)); a.scale.y = 1.3; a.position.set(-0.42 + i * 0.03, T + 0.015, 0.3 - i * 0.02); k.add(a); }

  // ---------- 나무 ----------
  const trees = [];
  for (let i = 0; i < 160; i++) {
    const a = Math.random() * Math.PI * 2, r = 5 + Math.random() * 70;
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    trees.push({ x, y: hgt(x, z), z, h: 13 + Math.random() * 9, r: 3.5 + Math.random() * 2 });
  }
  k.broadleafs(trees, { leaf: 0x5a8a34 });
  const cons = [];
  for (let i = 0; i < 40; i++) { const a = Math.random() * Math.PI * 2, r = 12 + Math.random() * 70; const x = Math.cos(a) * r, z = Math.sin(a) * r; cons.push({ x, y: hgt(x, z), z, h: 14 + Math.random() * 8 }); }
  k.conifers(cons, { color: 0x2c4a2a });
  // 고사리·이끼 바위·쓰러진 통나무
  const fern = await k.model('fern_02');
  for (let i = 0; i < 26; i++) { const a = Math.random() * 6.28, r = 1.8 + Math.random() * 9; const x = Math.cos(a) * r, z = Math.sin(a) * r; if (Math.abs(x) < 1 && z > -1.5 && z < 1.6) continue; k.place(i ? fern.clone(true) : fern, { x, y: hgt(x, z), z, ry: Math.random() * 6, height: 0.5 + Math.random() * 0.5 }); }
  const rocks = await k.model('rock_moss_set_01'); k.place(rocks, { x: 2.6, y: hgt(2.6, 3), z: 3, height: 0.7, ry: 0.6 });
  const boulder = await k.model('boulder_01'); k.place(boulder, { x: -4, y: hgt(-4, 5), z: 5, height: 1.4, ry: 2 });
  const fallen = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, 6, 12), k.mat('bark_brown_02', { color: 0x9a8a70 })); fallen.rotation.set(0, 0.7, Math.PI / 2); fallen.position.set(3.8, 0.28, 6.5); fallen.castShadow = !!k.quality.shadows; k.add(fallen);
  // 버섯
  for (let i = 0; i < 9; i++) { const g = new THREE.Group(); const st = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.015, 0.06, 6), k.color(0xf0e8d8, 0.7)); st.position.y = 0.03; const cap = new THREE.Mesh(new THREE.SphereGeometry(0.03, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), k.color(i % 3 ? 0xb4502a : 0xe8d8b0, 0.6)); cap.position.y = 0.055; g.add(st, cap); g.position.set(3.4 + Math.random() * 1.5, 0.3, 6 + Math.random()); g.position.y = 0; k.add(g); }

  // ---------- 하늘·햇빛 ----------
  const sky = k.sky({ elev: 52, az: 35, turbidity: 2.6, rayleigh: 1.2 });
  k.envFromSky(sky, 0.7);
  const sun = new THREE.DirectionalLight(0xfff2d6, 2.6);
  const sv = new THREE.Vector3().copy(sky.sky.material.uniforms.sunPosition.value).normalize();
  sun.position.copy(sv).multiplyScalar(30);
  k.keyLight(sun, new THREE.Vector3(0, 0, 0));
  if (sun.castShadow) { const c = sun.shadow.camera; c.left = -9; c.right = 9; c.top = 9; c.bottom = -9; c.far = 70; sun.shadow.normalBias = 0.03; }
  k.add(new THREE.HemisphereLight(0xcfe4c8, 0x4a3a22, 0.75));
  // 숲 사이로 내리는 빛줄기
  k.shafts([{ x: 1.6, y: 0, z: 3.5, w: 1.6, h: 16, tilt: 0.45 }, { x: -2.5, y: 0, z: 6, w: 2.2, h: 18, tilt: 0.45 }, { x: 4.5, y: 0, z: 9, w: 2.6, h: 18, tilt: 0.45 }, { x: -6, y: 0, z: 12, w: 3, h: 20, tilt: 0.45 }, { x: 0.5, y: 0, z: 15, w: 2.4, h: 18, tilt: 0.45 }], 0xfff0c0);
  // 숲 속 공기 중 먼지(빛에 반짝)
  k.dust(160, [-3, 3, 0.4, 4, -1, 8], 0xfff4d0, 0.012);

  // ---------- 생물 ----------
  k.flock({ n: 5, center: [0, 11, 14], radius: 10, height: 4, speed: 0.35, size: 0.8, color: 0x3a2e24, glide: 0.2 });
  k.butterflies(8, [-3, 3, 0.4, 1.8, -1.2, 5]);
  k.leaves(40, [-5, 5, 0, 9, -2, 10]);
  // 작은 새 하나가 근처 가지에 앉았다 날아가는 대신, 이따금 울음 대신 퍼덕임만 — 다람쥐
  const sq = new THREE.Group(); const sqM = k.color(0x8a4a22, 0.8);
  const sb = new THREE.Mesh(new THREE.SphereGeometry(0.07, 10, 8), sqM); sb.scale.set(0.8, 1, 1.2); sb.position.y = 0.08; sq.add(sb);
  const sh = new THREE.Mesh(new THREE.SphereGeometry(0.045, 10, 8), sqM); sh.position.set(0, 0.15, 0.08); sq.add(sh);
  const tail = new THREE.Mesh(new THREE.CapsuleGeometry(0.035, 0.16, 4, 8), sqM); tail.position.set(0, 0.16, -0.1); tail.rotation.x = -0.6; sq.add(tail);
  k.add(sq);
  k.onUpdate((dt, t) => { const c = t % 16; const run = c < 3 ? c / 3 : c < 9 ? 1 : c < 12 ? 1 - (c - 9) / 3 : 0; sq.position.set(3.0 + run * 2.5, 0.56 + Math.abs(Math.sin(t * 9)) * 0.03 * (c < 3 || (c > 9 && c < 12) ? 1 : 0), 6.3 + run * 0.6); sq.rotation.y = c < 9 ? 1.3 : -1.8; });

  return { exposure: 0.95, background: null, fog: new THREE.Fog(0xb8c8b0, 25, 110), far: 2400 };
}
