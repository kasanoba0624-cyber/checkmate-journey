// 10. 산 정상 전망대 (아침): 나무 데크 위 탁자, 발아래 구름 바다, 흐르는 안개, 떠오르는 아침 해, 구름 위로 솟은 봉우리들
// 좌표: 나는 -z 쪽에 앉아 +z(해 뜨는 쪽)를 봄, 화면 오른쪽 = -x
import { THREE, TABLE_TOP, radialTex } from './kit.js';

export async function build(k, { view }) {
  const T = TABLE_TOP;
  const CY = -70;          // 구름 바다 높이

  // ---------- 나무 데크 + 난간 ----------
  const plank = k.mat('brown_planks_05', { color: 0xc9a882 });
  const DX0 = -3.6, DX1 = 3.6, DZ0 = -3.4, DZ1 = 3.2;
  k.box(DX1 - DX0, 0.08, DZ1 - DZ0, plank, { x: 0, y: -0.08, z: (DZ0 + DZ1) / 2 });
  const postM = k.mat('oak_veneer_01', { color: 0x8a6a48 });
  for (const [ax, az, bx, bz] of [[DX0, DZ1, DX1, DZ1], [DX1, DZ1, DX1, DZ0], [DX0, DZ0, DX0, DZ1]]) {
    const L = Math.hypot(bx - ax, bz - az), n = Math.ceil(L / 1.2);
    for (let i = 0; i <= n; i++) { const t = i / n; k.box(0.1, 1.08, 0.1, postM, { x: ax + (bx - ax) * t, y: 0, z: az + (bz - az) * t }); }
    for (const y of [1.02, 0.55]) { const r = k.box(L, y > 1 ? 0.08 : 0.05, y > 1 ? 0.14 : 0.05, postM, { x: (ax + bx) / 2, y, z: (az + bz) / 2 }); r.rotation.y = Math.atan2(bx - ax, bz - az) - Math.PI / 2; }
  }
  // 데크 아래 기둥·바위 (내려다볼 때)
  for (const [x, z] of [[DX0 + 0.3, DZ1 - 0.3], [DX1 - 0.3, DZ1 - 0.3], [DX0 + 0.3, DZ0 + 0.3], [DX1 - 0.3, DZ0 + 0.3]]) k.box(0.18, 5, 0.18, postM, { x, y: -5.08, z, shadow: false });
  const rockM = k.mat('rock_ground', { color: 0x8a8580 });
  k.terrain({ x0: -40, x1: 40, z0: -60, z1: 20, seg: 80, mat: rockM, h: (x, z) => { const d = Math.max(Math.abs(x) - 3, z - 2, 0); return -0.4 - d * d * 0.09 - Math.max(0, z - 2) * 1.6 + (k.fbm(x * 0.15, z * 0.15) - 0.5) * 2.5 * Math.min(1, d / 3); } });
  // 망원경 (난간 앞)
  const scopeM = k.color(0x2f5a3a, 0.45, 0.6);
  const sp = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 1.1, 10), k.color(0x333333, 0.4, 0.8)); sp.position.set(2.7, 0.55, DZ1 - 0.5); k.add(sp);
  const sc = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.12, 0.55, 14), scopeM); sc.rotation.x = Math.PI / 2 - 0.15; sc.position.set(2.7, 1.2, DZ1 - 0.45); k.add(sc);
  // 안내판
  const signT = k.canvasTex(512, 256, (c, w, h) => { c.fillStyle = '#3a2a1c'; c.fillRect(0, 0, w, h); c.fillStyle = '#f2e6cc'; c.font = '700 54px "Noto Sans KR", sans-serif'; c.textAlign = 'center'; c.fillText('해돋이 전망대', w / 2, 100); c.font = '400 36px "Noto Sans KR", sans-serif'; c.fillText('해발 1,915 m', w / 2, 170); });
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.45), new THREE.MeshStandardMaterial({ map: signT, roughness: 0.8 })); sign.position.set(-2.9, 1.25, DZ1 - 0.1); sign.rotation.y = Math.PI; k.add(sign);
  k.box(0.08, 1.1, 0.06, postM, { x: -2.9, y: 0, z: DZ1 - 0.05 });

  // ---------- 탁자·벤치 ----------
  const tbl = await k.model('WoodenTable_01'); k.place(tbl, { x: 0, z: 0, height: T });
  { const bb = k.box3(tbl); const sx = 1.25 / (bb.max.x - bb.min.x), sz = 0.9 / (bb.max.z - bb.min.z); tbl.scale.x *= sx; tbl.scale.z *= sz; const b2 = k.box3(tbl); tbl.position.x -= (b2.min.x + b2.max.x) / 2; tbl.position.z -= (b2.min.z + b2.max.z) / 2; }
  const bench = await k.model('painted_wooden_bench'); k.place(bench, { x: 0, z: 0.78, ry: Math.PI, height: 0.85 });
  { const bb = k.box3(bench); if (bb.max.z - bb.min.z > bb.max.x - bb.min.x) k.place(bench, { x: 0, z: 0.78, ry: Math.PI / 2, height: 0.85 }); }
  // 보온병·컵
  const thermos = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.26, 16), k.color(0xb03a2e, 0.35, 0.4)); thermos.position.set(-0.48, T + 0.13, 0.25); k.add(thermos);
  const tcap = new THREE.Mesh(new THREE.CylinderGeometry(0.047, 0.047, 0.06, 16), k.color(0x222222, 0.4, 0.6)); tcap.position.set(-0.48, T + 0.29, 0.25); k.add(tcap);
  const cupM = k.color(0xe8e4dc, 0.35, 0.2);
  for (const [x, z] of [[0.44, -0.28], [0.32, 0.32]]) { const c = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.034, 0.08, 14, 1, true), cupM); c.position.set(x, T + 0.04, z); k.add(c); const t = new THREE.Mesh(new THREE.CircleGeometry(0.036, 14), k.color(0x3a2210, 0.2)); t.rotation.x = -Math.PI / 2; t.position.set(x, T + 0.07, z); k.add(t); }
  k.steam([{ x: 0.44, y: T + 0.08, z: -0.28, alpha: 0.22 }, { x: 0.32, y: T + 0.08, z: 0.32, alpha: 0.22 }], 26);

  // ---------- 봉우리들 (구름 위로) ----------
  const peakM = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, flatShading: true });
  const peak = (cx, cz, r, hgt, seed) => {
    k.terrain({ x0: cx - r, x1: cx + r, z0: cz - r, z1: cz + r, seg: 70, mat: peakM, y: CY - 40,
      h: (x, z) => { const d = Math.hypot(x - cx, z - cz) / r; const ridge = 1 - Math.abs(k.fbm((x + seed) * 0.006, z * 0.006) * 2 - 1); return Math.max(0, 1 - d) ** 1.5 * hgt * (0.7 + ridge * 0.5) + k.fbm(x * 0.02 + seed, z * 0.02) * 30; },
      colorFn: (x, z, h, c) => { const snow = h > hgt * 0.62; c.setHex(snow ? 0xf2f4f8 : 0x5a564e); if (!snow && h > hgt * 0.5) c.lerp(new THREE.Color(0xf2f4f8), (h - hgt * 0.5) / (hgt * 0.12)); } });
  };
  peak(-600, 900, 520, 330, 11); peak(350, 1300, 650, 420, 47); peak(-1400, 1700, 700, 380, 93); peak(1300, 900, 500, 260, 7); peak(-300, 2200, 800, 480, 61); peak(1900, 2000, 700, 340, 23);

  // ---------- 하늘·해 (아침: 해가 천천히 떠오름) ----------
  const sky = k.sky({ elev: 3, az: -12, turbidity: 2.4, rayleigh: 2.2, mie: 0.006, mieG: 0.86, scale: 3200 });
  const sunL = new THREE.DirectionalLight(0xffc890, 2.0);
  sunL.castShadow = !!k.quality.shadows;
  if (sunL.castShadow) { const s = k.quality.shadowSize || 1024; sunL.shadow.mapSize.set(s, s); sunL.shadow.bias = -0.0004; sunL.shadow.normalBias = 0.02; const c = sunL.shadow.camera; c.left = -5; c.right = 5; c.top = 5; c.bottom = -5; c.near = 1; c.far = 80; }
  sunL.target.position.set(0, 0.5, 0); k.add(sunL, sunL.target);
  const hemi = new THREE.HemisphereLight(0xbcd0ec, 0x6a5a4a, 0.8); k.add(hemi);
  const clouds = k.cloudSea({ y: CY, size: 6000, sunColor: 0xffc890, shade: 0x8a96b4 });
  // 난간 가까이 흘러가는 안개 (부드러운 덩어리)
  const mistT = radialTex('rgba(255,255,255,0.5)');
  const mists = [];
  const mN = Math.round(26 * Math.max(0.5, k.quality.particles));
  for (let i = 0; i < mN; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: mistT, transparent: true, depthWrite: false, opacity: 0 })); s.scale.setScalar(14 + Math.random() * 18); k.add(s); mists.push({ s, x: (Math.random() - 0.5) * 120, y: -12 - Math.random() * 30, z: 15 + Math.random() * 80, sp: 1.5 + Math.random() * 2, ph: Math.random() * 6 }); }
  k.onUpdate((dt, t) => { for (const m of mists) { m.x += m.sp * dt; if (m.x > 70) m.x = -70; m.s.position.set(m.x, m.y + Math.sin(t * 0.2 + m.ph) * 2, m.z); m.s.material.opacity = 0.32 * Math.min(1, (70 - Math.abs(m.x)) / 20); } });
  // 독수리
  k.flock({ n: 2, center: [10, -8, 60], radius: 35, height: 6, speed: 0.09, size: 3.2, color: 0x2a2018, glide: 0.92 });

  const keys = [[3, 0xff9a5a, 1.6, 0xe8b8a0, 0xffb880], [9, 0xffc890, 2.1, 0xd8dcec, 0xffd8a8], [17, 0xfff0dc, 2.4, 0xd4e2f2, 0xfff0e0]];
  const C = (h) => new THREE.Color(h); keys.forEach((kk) => { kk[1] = C(kk[1]); kk[3] = C(kk[3]); kk[4] = C(kk[4]); });
  const DUR = 720; const fog = new THREE.Fog(0xe8b8a0, 400, 3200);
  const tc = [new THREE.Color(), new THREE.Color(), new THREE.Color()]; const sv = new THREE.Vector3();
  const cu = [clouds[0].material.uniforms, clouds[1].material.uniforms];
  const apply = (t) => {
    const p = Math.min(1, t / DUR) * (keys.length - 1); const i = Math.min(keys.length - 2, Math.floor(p)), f = p - i; const a = keys[i], b = keys[i + 1];
    sky.set(a[0] + (b[0] - a[0]) * f, -12);
    sv.copy(sky.sky.material.uniforms.sunPosition.value).normalize();
    sunL.position.copy(sv).multiplyScalar(40).add(sunL.target.position);
    sunL.color.copy(tc[0].copy(a[1]).lerp(b[1], f)); sunL.intensity = a[2] + (b[2] - a[2]) * f;
    fog.color.copy(tc[1].copy(a[3]).lerp(b[3], f));
    for (const u of cu) { u.sunDir.value.copy(sv); u.sunC.value.copy(tc[2].copy(a[4]).lerp(b[4], f)); }
  };
  const sq = new URLSearchParams(location.search).get('t');
  let clockT = sq ? +sq : 0, envTimer = 0;
  apply(clockT); k.envFromSky(sky, 0.8);
  k.onUpdate((dt) => { clockT += dt; apply(clockT); envTimer += dt; if (envTimer > 20 && clockT < DUR + 30) { envTimer = 0; view.scene.environment = k.envFromSky(sky, 0.8); } });

  return { exposure: 0.9, background: null, fog, far: 3400 };
}
