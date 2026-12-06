// 8. 해변의 캠핑카 (늦은 오후 → 해 질 녘): 캠핑카 차양 아래 탁자, 아이스박스·서핑보드, 파도, 갈매기, 바람에 펄럭이는 차양
// 좌표: 나는 -z 쪽에 앉아 +z(바다)를 봄, 화면 오른쪽 = -x
import { THREE, TABLE_TOP } from './kit.js';

export async function build(k, { view }) {
  const T = TABLE_TOP;
  const SHORE = 14;

  // ---------- 모래·바다·하늘 ----------
  const sandM = k.mat('coast_sand_01', { color: 0xf0dcb4 });
  k.terrain({ x0: -300, x1: 300, z0: -200, z1: SHORE + 30, seg: 140, mat: sandM,
    h: (x, z) => { const dune = z < -8 ? (k.fbm(x * 0.04, z * 0.04) * 3.5 + (-8 - z) * 0.06) : 0; const slope = z > SHORE - 10 ? -(z - (SHORE - 10)) * 0.045 : 0; return dune + slope + (k.fbm(x * 0.3, z * 0.3) - 0.5) * 0.06; } });
  const sky = k.sky({ elev: 22, az: 28, turbidity: 3.5, rayleigh: 1.5 });
  const ocean = k.ocean({ y: -0.35, cz: 900, size: 5000, shoreZ: SHORE + 2, deep: 0x0e4a66, shallow: 0x3aa8a4, sky: 0xa8cce4 });
  const ou = ocean.material.uniforms;
  // 젖은 모래
  const wet = new THREE.Mesh(new THREE.PlaneGeometry(600, 10), new THREE.MeshStandardMaterial({ color: 0xb59a72, roughness: 0.3, metalness: 0.05 })); wet.rotation.x = -Math.PI / 2; wet.position.set(0, -0.33, SHORE + 1.5); k.add(wet);
  // 모래 언덕 풀
  const grassM = new THREE.MeshStandardMaterial({ color: 0x8a9a52, roughness: 0.9, side: THREE.DoubleSide });
  const bladeG = new THREE.ConeGeometry(0.02, 0.6, 3); bladeG.translate(0, 0.3, 0);
  const gN = 1400; const gi = new THREE.InstancedMesh(bladeG, grassM, gN); const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), S = new THREE.Vector3(), P = new THREE.Vector3();
  for (let i = 0; i < gN; i++) { const cx = (Math.random() - 0.5) * 80, cz = -9 - Math.random() * 30; const x = cx + (Math.random() - 0.5) * 2, z = cz; const y = k.fbm(x * 0.04, z * 0.04) * 3.5 + (-8 - z) * 0.06; E.set((Math.random() - 0.5) * 0.6, Math.random() * 6, (Math.random() - 0.5) * 0.6); Q.setFromEuler(E); M.compose(P.set(x, y, z), Q, S.setScalar(0.7 + Math.random() * 0.8)); gi.setMatrixAt(i, M); }
  k.add(gi);

  // ---------- 캠핑카 ----------
  const van = new THREE.Group();
  const cream = k.color(0xf1e9d6, 0.45, 0.2), teal = k.color(0x3d8f8c, 0.4, 0.3), darkG = new THREE.MeshStandardMaterial({ color: 0x1a2228, roughness: 0.08, metalness: 0.5 }), chrome = k.color(0xd0d4d8, 0.2, 0.95), tire = k.color(0x151515, 0.9);
  const body = (w, h, d, m, x, y, z) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.position.set(x, y, z); b.castShadow = !!k.quality.shadows; b.receiveShadow = true; van.add(b); return b; };
  body(2.1, 1.0, 5.6, teal, 0, 0.95, 0);          // 아래 (청록)
  body(2.1, 1.15, 5.6, cream, 0, 2.02, 0);        // 위 (크림)
  body(2.0, 0.16, 5.4, cream, 0, 2.66, -0.05);    // 지붕
  body(2.12, 0.08, 5.62, chrome, 0, 1.47, 0);     // 허리 띠
  body(2.0, 0.8, 0.12, darkG, 0, 2.05, 2.78);     // 앞유리
  for (const z of [-1.8, -0.5]) body(0.04, 0.6, 0.9, darkG, 1.06, 2.1, z);   // 옆 창 (탁자 쪽)
  body(0.04, 0.6, 0.8, darkG, 1.06, 2.1, 1.9);
  body(0.04, 1.9, 0.9, k.color(0x2f7774, 0.45, 0.3), 1.07, 0.5 + 0.95, 0.75);   // 옆문
  body(0.06, 0.06, 0.4, chrome, 1.1, 1.5, 1.05);                                    // 손잡이
  for (const [x, z] of [[-1.0, 1.9], [1.0, 1.9], [-1.0, -1.9], [1.0, -1.9]]) { const w = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 0.26, 20), tire); w.rotation.z = Math.PI / 2; w.position.set(x, 0.4, z); van.add(w); const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.28, 14), chrome); hub.rotation.z = Math.PI / 2; hub.position.copy(w.position); van.add(hub); }
  for (const x of [-0.7, 0.7]) { const hl = new THREE.Mesh(new THREE.CircleGeometry(0.14, 16), new THREE.MeshStandardMaterial({ color: 0xfff6e0, emissive: 0xfff0d0, emissiveIntensity: 0.2 })); hl.position.set(x, 1.1, 2.81); van.add(hl); }
  body(1.9, 0.2, 0.15, chrome, 0, 0.55, 2.82); body(1.9, 0.2, 0.15, chrome, 0, 0.55, -2.82);
  van.position.set(-3.3, 0, -0.8); k.add(van);
  // 서핑보드 (캠핑카에 기대어)
  const boardT = k.canvasTex(64, 256, (c, w, h) => { c.fillStyle = '#f4f1e8'; c.fillRect(0, 0, w, h); c.fillStyle = '#e8563c'; c.fillRect(w / 2 - 5, 0, 10, h); c.fillStyle = '#2f8fd0'; c.fillRect(w / 2 - 12, 0, 3, h); c.fillRect(w / 2 + 9, 0, 3, h); });
  const board = new THREE.Mesh(new THREE.CapsuleGeometry(0.27, 1.7, 6, 14), new THREE.MeshStandardMaterial({ map: boardT, roughness: 0.35 })); board.scale.set(1, 1, 0.12);
  board.position.set(-2.05, 1.12, -3.6); board.rotation.set(0, Math.PI / 2, -0.2); board.castShadow = !!k.quality.shadows; k.add(board);
  // 아이스박스
  const cooler = new THREE.Group();
  const cb = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.38, 0.4), k.color(0x2a63a8, 0.45)); cb.position.y = 0.19; cooler.add(cb);
  const cl = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.08, 0.42), k.color(0xf2f2f2, 0.4)); cl.position.y = 0.42; cooler.add(cl);
  const ch = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.015, 6, 12, Math.PI), k.color(0xf2f2f2, 0.4)); ch.position.y = 0.46; cooler.add(ch);
  cooler.position.set(1.3, 0, -0.9); cooler.rotation.y = 0.5; cooler.traverse((m) => { if (m.isMesh) m.castShadow = !!k.quality.shadows; }); k.add(cooler);
  // 비치 타월·슬리퍼
  const towelT = k.canvasTex(128, 256, (c, w, h) => { for (let i = 0; i < 8; i++) { c.fillStyle = i % 2 ? '#f2c14e' : '#e85d4a'; c.fillRect(0, i * h / 8, w, h / 8); } });
  const towel = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 1.7), new THREE.MeshStandardMaterial({ map: towelT, roughness: 1 })); towel.rotation.x = -Math.PI / 2; towel.rotation.z = 0.3; towel.position.set(2.6, 0.01, 2.4); towel.receiveShadow = true; k.add(towel);

  // ---------- 차양 (줄무늬 천, 바람에 펄럭임) ----------
  const awT = k.canvasTex(512, 64, (c, w, h) => { for (let i = 0; i < 12; i++) { c.fillStyle = i % 2 ? '#f6efe2' : '#2f8f8a'; c.fillRect(i * w / 12, 0, w / 12, h); } });
  const AW = 3.9, AL = 5.0;   // x 방향으로 뻗음, z 방향 폭
  const awG = new THREE.PlaneGeometry(AL, AW, 20, 10);
  const awM = new THREE.MeshStandardMaterial({ map: awT, roughness: 0.85, side: THREE.DoubleSide });
  const aw = new THREE.Mesh(awG, awM); aw.castShadow = !!k.quality.shadows; aw.receiveShadow = true;
  const ax0 = -2.22, ay0 = 2.55, ax1 = ax0 + AW, ay1 = 2.15;
  aw.rotation.set(-Math.PI / 2, 0, Math.PI / 2); aw.position.set((ax0 + ax1) / 2, (ay0 + ay1) / 2, -0.8); k.add(aw);
  const base = Float32Array.from(awG.attributes.position.array);
  for (const z of [-0.8 - AL / 2 + 0.05, -0.8 + AL / 2 - 0.05]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, ay1, 6), chrome); p.position.set(ax1, ay1 / 2, z); k.add(p); const rope = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(ax1, ay1, z), new THREE.Vector3(ax1 + 1.1, 0, z + (z > -0.8 ? 0.6 : -0.6))]), new THREE.LineBasicMaterial({ color: 0xdddddd })); k.add(rope); }
  k.onUpdate((dt, t) => {
    const pa = awG.attributes.position;
    for (let i = 0; i < pa.count; i++) {
      const lx = base[i * 3], ly = base[i * 3 + 1];   // lx: z 방향(길이), ly: x 방향(van→기둥)
      const u = (AW / 2 - ly) / AW;                    // 0 = 캠핑카 쪽, 1 = 기둥 쪽 (로컬 y+ 가 캠핑카 쪽)
      const sag = Math.sin(Math.PI * u) * 0.07;
      const flap = Math.sin(t * 3.1 + lx * 1.3 + u * 2) * 0.05 * u + Math.sin(t * 7.3 + lx * 3) * 0.015 * u;
      // 평면 위 높이: 캠핑카 쪽 ay0 → 기둥 쪽 ay1 로 기울어짐
      pa.setZ(i, ((ay0 - ay1) * (0.5 - u)) - sag + flap);
    }
    pa.needsUpdate = true; awG.computeVertexNormals();
  });
  aw.position.y = (ay0 + ay1) / 2;

  // ---------- 우리 탁자 (흰 접이식) + 상대 의자 (줄무늬 캠핑 의자) ----------
  const white = k.color(0xf3f1ec, 0.5), alu = k.color(0xbfc3c8, 0.35, 0.85);
  k.box(1.1, 0.035, 0.8, white, { x: 0, y: T - 0.035, z: 0 });
  for (const sx of [-0.5, 0.5]) for (const sz of [-0.34, 0.34]) { const l = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, T - 0.035, 6), alu); l.position.set(sx, (T - 0.035) / 2, sz); l.castShadow = !!k.quality.shadows; k.add(l); }
  const stripeT = k.canvasTex(128, 128, (c, w, h) => { for (let i = 0; i < 6; i++) { c.fillStyle = ['#e85d4a', '#f6efe2', '#2f8fd0'][i % 3]; c.fillRect(i * w / 6, 0, w / 6, h); } });
  const fabric = new THREE.MeshStandardMaterial({ map: stripeT, roughness: 0.9, side: THREE.DoubleSide });
  const chair = new THREE.Group();
  const seat = new THREE.Mesh(new THREE.PlaneGeometry(0.52, 0.46), fabric); seat.rotation.x = -Math.PI / 2; seat.position.y = 0.44; chair.add(seat);
  const back = new THREE.Mesh(new THREE.PlaneGeometry(0.52, 0.52), fabric); back.position.set(0, 0.72, -0.25); back.rotation.x = 0.22; chair.add(back);
  for (const sx of [-0.27, 0.27]) { for (const sz of [-0.23, 0.23]) { const l = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.5, 5), alu); l.position.set(sx, 0.22, sz); l.rotation.x = sz > 0 ? 0.25 : -0.25; chair.add(l); } const p = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.56, 5), alu); p.position.set(sx, 0.72, -0.25); p.rotation.x = 0.22; chair.add(p); }
  chair.position.set(0, 0, 0.72); chair.rotation.y = Math.PI; k.add(chair);
  chair.traverse((m) => { if (m.isMesh) m.castShadow = !!k.quality.shadows; });
  // 탁자 위: 레모네이드 병·컵
  const glassM = new THREE.MeshStandardMaterial({ color: 0xf6e7a0, roughness: 0.1, transparent: true, opacity: 0.75 });
  for (const [x, z] of [[0.42, -0.3], [0.32, 0.34]]) { const c = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.026, 0.09, 14), glassM); c.position.set(x, T + 0.045, z); k.add(c); }
  const bottle = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.036, 0.2, 14), new THREE.MeshStandardMaterial({ color: 0x8fc8a0, roughness: 0.1, transparent: true, opacity: 0.7 })); bottle.position.set(-0.45, T + 0.1, 0.28); k.add(bottle);

  // ---------- 바다 위 갈매기·배 ----------
  k.flock({ n: 7, center: [4, 9, 30], radius: 18, height: 5, speed: 0.22, size: 1.4, color: 0xeef0f2, glide: 0.55 });
  k.flock({ n: 4, center: [-20, 14, 60], radius: 25, height: 6, speed: 0.16, size: 1.4, color: 0xeef0f2, glide: 0.6 });
  for (let i = 0; i < 2; i++) { const y = k.boat('yacht', 1.2); k.mover(y, { from: [-500, -0.35, 260 + i * 180], to: [500, -0.35, 300 + i * 200], speed: 2.5, bob: 0.2, bobSpeed: 0.7 }); }
  for (let i = 0; i < 3; i++) { const s = k.boat('surfer', 1); const z = SHORE + 22 + i * 7; k.mover(s, { from: [-40 + i * 25, -0.6, z], to: [10 + i * 25, -0.6, z - 6], speed: 2 + i * 0.5, bob: 0.16, bobSpeed: 1.5 }); }
  // 멀리 다른 캠핑카·사람
  const van2 = van.clone(); van2.position.set(-26, 0, -4); van2.rotation.y = 0.4; k.add(van2);
  await k.walker({ path: [[-40, SHORE - 4], [40, SHORE - 3]], loop: false, speed: 0.9, color: '#c98a6a', phase: 0.3 });
  await k.walker({ path: [[30, SHORE - 6], [-30, SHORE - 5]], loop: false, speed: 1.0, color: '#4a6a8a', phase: 0.7 });

  // ---------- 해: 늦은 오후 → 해 질 녘 ----------
  const sunL = new THREE.DirectionalLight(0xfff0d8, 2.4);
  sunL.castShadow = !!k.quality.shadows;
  if (sunL.castShadow) { const s = k.quality.shadowSize || 1024; sunL.shadow.mapSize.set(s, s); sunL.shadow.bias = -0.0004; sunL.shadow.normalBias = 0.02; const c = sunL.shadow.camera; c.left = -7; c.right = 7; c.top = 7; c.bottom = -7; c.near = 1; c.far = 80; }
  sunL.target.position.set(0, 0, 0.5); k.add(sunL, sunL.target);
  const hemi = new THREE.HemisphereLight(0xcfe2f2, 0xe2c8a0, 0.85); k.add(hemi);
  const fill = new THREE.PointLight(0xfff0dc, 1.2, 4, 2); fill.position.set(0.3, 2.0, -0.5); k.add(fill);   // 차양 그늘 속 판이 어둡지 않게
  const C = (h) => new THREE.Color(h);
  const keys = [[22, C(0xfff0d8), 2.4, C(0xa8cce4), C(0xd8e4ec), C(0xcfe2f2)], [9, C(0xffd29a), 2.0, C(0xc4c4cc), C(0xe8d8c4), C(0xe8dcc8)], [3, C(0xff9a50), 1.4, C(0xe0a07a), C(0xeab48c), C(0xf0c49a)], [0.8, C(0xff7038), 0.9, C(0xc87a64), C(0xc88a74), C(0xd09a88)]];
  const DUR = 720; const fog = new THREE.Fog(0xd8e4ec, 300, 2400);
  const tmp = [new THREE.Color(), new THREE.Color(), new THREE.Color(), new THREE.Color()]; const sunV = new THREE.Vector3();
  const apply = (t) => {
    const p = Math.min(1, t / DUR) * (keys.length - 1); const i = Math.min(keys.length - 2, Math.floor(p)), f = p - i; const a = keys[i], b = keys[i + 1];
    sky.set(a[0] + (b[0] - a[0]) * f, 28);
    sunV.copy(sky.sky.material.uniforms.sunPosition.value).normalize();
    sunL.position.copy(sunV).multiplyScalar(40).add(sunL.target.position);
    sunL.color.copy(tmp[0].copy(a[1]).lerp(b[1], f)); sunL.intensity = a[2] + (b[2] - a[2]) * f;
    ou.sunDir.value.copy(sunV); ou.sunColor.value.copy(sunL.color); ou.skyC.value.copy(tmp[1].copy(a[3]).lerp(b[3], f));
    fog.color.copy(tmp[2].copy(a[4]).lerp(b[4], f)); hemi.color.copy(tmp[3].copy(a[5]).lerp(b[5], f));
    sky.sky.material.uniforms.turbidity.value = 3.5 + p * 1.5;
  };
  const sp = new URLSearchParams(location.search).get('t');
  let clockT = sp ? +sp : 0, envTimer = 0;
  apply(clockT); k.envFromSky(sky, 0.8);
  k.onUpdate((dt) => { clockT += dt; apply(clockT); envTimer += dt; if (envTimer > 20 && clockT < DUR + 30) { envTimer = 0; view.scene.environment = k.envFromSky(sky, 0.8); } });

  return { exposure: 0.95, background: null, fog, far: 2600 };
}
