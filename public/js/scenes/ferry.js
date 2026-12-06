// 2. 밤바다를 가르는 여객선 뱃머리 갑판의 둥근 탁자 (밤, 체스 시계 있음)
// 달빛이 물에 길게 비치고, 배가 천천히 흔들리며, 뱃머리에 물보라. 멀리 등대 불빛과 다른 배들의 불빛
// 좌표: 나는 -z 쪽에 앉아 +z(뱃머리)를 봄. 갑판 = 0, 수면 = WY
// 배가 흔들리는 것은 바깥 세상(바다·하늘·멀리 있는 것)을 반대로 기울여서 표현 (탁자·판은 그대로)
import { THREE, TABLE_TOP, radialTex } from './kit.js';

export async function build(k) {
  const T = TABLE_TOP;
  const WY = -6.5;
  const world = new THREE.Group(); k.add(world);
  const toWorld = (o) => { world.add(o); return o; };

  // ---------- 재질 ----------
  const deckM = k.mat('wood_floor', { color: 0xb59a7c }); deckM.roughnessMap = null; deckM.roughness = 0.7;
  const white = k.color(0xe9ecef, 0.55, 0.2, { side: THREE.DoubleSide });
  const hullM = k.color(0x1e2f4a, 0.5, 0.3);
  const steel = k.color(0xd7dade, 0.35, 0.8);

  // ---------- 뱃머리: 갑판·선체·뱃전 ----------
  const outline = [[-4.2, -7], [4.2, -7], [4.2, 2.5], [3.2, 6.5], [1.6, 9.2], [0, 10.6], [-1.6, 9.2], [-3.2, 6.5], [-4.2, 2.5]];
  const shape = new THREE.Shape(outline.map(([x, z]) => new THREE.Vector2(x, z)));
  const deckG = new THREE.ExtrudeGeometry(shape, { depth: 0.12, bevelEnabled: false }); deckG.rotateX(Math.PI / 2);
  const deck = new THREE.Mesh(deckG, deckM); deck.receiveShadow = true; k.add(deck);
  // 선체 옆면 (바깥으로 살짝 벌어지며 수면까지)
  const hullPts = outline.slice(1).concat([outline[0]]);
  const hv = [], hi = [];
  const ring = (s, y) => outline.map(([x, z]) => [x * s, y, z * (s > 1 ? 1 + (s - 1) * 0.3 : 1)]);
  const top = ring(1.0, 0.0), mid = ring(1.04, -2.2), bot = ring(0.9, WY - 0.5);
  for (const r of [top, mid, bot]) for (const p of r) hv.push(...p);
  const n = outline.length;
  for (let r = 0; r < 2; r++) for (let i = 0; i < n; i++) { const a = r * n + i, b = r * n + (i + 1) % n, c = (r + 1) * n + i, d = (r + 1) * n + (i + 1) % n; hi.push(a, c, b, b, c, d); }
  const hullG = new THREE.BufferGeometry(); hullG.setAttribute('position', new THREE.Float32BufferAttribute(hv, 3)); hullG.setIndex(hi); hullG.computeVertexNormals();
  const hull = new THREE.Mesh(hullG, new THREE.MeshStandardMaterial({ color: 0x1e2f4a, roughness: 0.5, metalness: 0.3, side: THREE.DoubleSide })); k.add(hull);
  // 흰 뱃전(허리 높이 벽) + 위 난간
  const bulH = 0.62;
  for (let i = 1; i < n; i++) {
    const [ax, az] = outline[i], [bx, bz] = outline[(i + 1) % n];
    k.wall(ax, az, bx, bz, 0, bulH, white);
    const L = Math.hypot(bx - ax, bz - az), ry = Math.atan2(bx - ax, bz - az);
    const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, L, 8), steel); rail.rotation.x = Math.PI / 2; const rg = new THREE.Group(); rg.add(rail); rg.position.set((ax + bx) / 2, 1.08, (az + bz) / 2); rg.rotation.y = ry; k.add(rg);
    const r2 = rg.clone(); r2.position.y = 0.86; k.add(r2);
    const posts = Math.ceil(L / 1.2);
    for (let j = 0; j < posts; j++) { const t = j / posts; const p = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.08 - bulH, 6), steel); p.position.set(ax + (bx - ax) * t, bulH + (1.08 - bulH) / 2, az + (bz - az) * t); k.add(p); }
  }
  // 닻줄 감는 기계·말뚝 (뱃머리 끝)
  k.box(0.9, 0.5, 0.7, k.color(0x7a2a24, 0.6, 0.3), { x: 0, y: 0, z: 7.4 });
  for (const x of [-1.2, 1.2]) { const b = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 0.45, 12), k.color(0x2a2a2a, 0.5, 0.6)); b.position.set(x, 0.22, 6.2); k.add(b); }
  // 갑판 위 하얀 선 (승객 구역 표시)
  k.box(7.6, 0.005, 0.08, k.color(0xe6d37a, 0.8), { x: 0, y: 0.002, z: 3.6, shadow: false });

  // ---------- 내 뒤: 선실 벽(창 불빛)·문·구명환 ----------
  const cab = k.color(0xf1f2f0, 0.6, 0.1);
  k.box(8.4, 3.0, 0.3, cab, { x: 0, y: 0, z: -7.15 });
  k.box(6.4, 2.2, 0.3, cab, { x: 0, y: 3.0, z: -7.6 });
  const winM = new THREE.MeshStandardMaterial({ color: 0x241a10, emissive: new THREE.Color(0xffcf8a), emissiveIntensity: 1.1 });
  for (let i = 0; i < 5; i++) { const w = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 0.7), winM); w.position.set(-3.2 + i * 1.6, 1.55, -6.99); if (i !== 2) k.add(w); }
  for (let i = 0; i < 4; i++) { const w = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 0.8), winM); w.position.set(-2.4 + i * 1.6, 4.2, -7.44); k.add(w); }
  k.box(1.0, 2.1, 0.06, k.color(0x8c9399, 0.4, 0.6), { x: 0, y: 0, z: -6.98 });
  const buoy = await k.model('lifebuoy'); k.place(buoy, { x: 2.4, y: 0.9, z: -6.9, width: 0.75 }); buoy.rotation.x = 0;
  // 선실 벽 등
  for (const x of [-3.6, 3.6]) { const l = new THREE.Mesh(new THREE.SphereGeometry(0.09, 12, 8), new THREE.MeshBasicMaterial({ color: 0xffe2b0 })); l.position.set(x, 2.4, -6.9); k.add(l); const pl = new THREE.PointLight(0xffc888, 2.2, 7, 2); pl.position.copy(l.position).add(new THREE.Vector3(0, 0, 0.3)); k.add(pl); }

  // ---------- 줄 전구 (선실 위에서 뱃머리 기둥까지) ----------
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 5.6, 10), steel); mast.position.set(0, 2.8, 8.6); k.add(mast);
  const bulbM = new THREE.MeshBasicMaterial({ color: 0xffd9a0 });
  const wireM = new THREE.LineBasicMaterial({ color: 0x222222 });
  for (const sx of [-3.4, 0, 3.4]) {
    const a = new THREE.Vector3(sx, 4.6, -7.3), b = new THREE.Vector3(0, 5.4, 8.6);
    const pts = [];
    for (let i = 0; i <= 24; i++) { const t = i / 24; const p = a.clone().lerp(b, t); p.y -= Math.sin(Math.PI * t) * 1.1; pts.push(p); }
    k.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), wireM));
    for (let i = 1; i < 24; i += 2) { const s = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 6), bulbM); s.position.copy(pts[i]).y -= 0.06; k.add(s); }
  }
  // 탁자를 밝히는 주 조명 (줄 전구 쪽에서 내려오는 따뜻한 빛)
  const key = new THREE.SpotLight(0xffd6a0, 14, 7, 0.75, 0.7, 1.5); key.position.set(0.2, 3.4, -0.3);
  k.keyLight(key, new THREE.Vector3(0, T, 0));
  const fill = new THREE.PointLight(0xffc27a, 2.5, 9, 2); fill.position.set(0, 3.8, 3.5); k.add(fill);
  // 달빛
  const moonDir = new THREE.Vector3().setFromSphericalCoords(1, THREE.MathUtils.degToRad(90 - 21), THREE.MathUtils.degToRad(14));
  const moonL = new THREE.DirectionalLight(0xb8c8ff, 0.55); moonL.position.copy(moonDir).multiplyScalar(30); k.add(moonL);
  k.add(new THREE.HemisphereLight(0x2a3a5c, 0x0a0c12, 0.35));
  k.envRoom(0.08);

  // ---------- 하늘: 밤하늘·별·달 ----------
  toWorld(k.skyDome({ top: 0x03050c, horizon: 0x1b2740, bottom: 0x04060a, radius: 1500, exponent: 0.45 }));
  const starN = Math.round(1800 * Math.max(0.4, k.quality.particles));
  const sg = new THREE.BufferGeometry(), sp = new Float32Array(starN * 3), sc = new Float32Array(starN * 3);
  for (let i = 0; i < starN; i++) {
    const u = Math.random() * Math.PI * 2, v = Math.acos(1 - Math.random() * 0.95);
    sp[i * 3] = Math.sin(v) * Math.cos(u) * 1400; sp[i * 3 + 1] = Math.cos(v) * 1400; sp[i * 3 + 2] = Math.sin(v) * Math.sin(u) * 1400;
    const b = 0.4 + Math.random() * 0.6; sc[i * 3] = b; sc[i * 3 + 1] = b; sc[i * 3 + 2] = b * (0.9 + Math.random() * 0.2);
  }
  sg.setAttribute('position', new THREE.BufferAttribute(sp, 3)); sg.setAttribute('color', new THREE.BufferAttribute(sc, 3));
  const stars = new THREE.Points(sg, new THREE.PointsMaterial({ size: 1.6, sizeAttenuation: false, vertexColors: true, transparent: true, opacity: 0.9, fog: false, depthWrite: false }));
  stars.frustumCulled = false; toWorld(stars);
  const moonT = k.canvasTex(256, 256, (c, w, h) => {
    const g = c.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
    g.addColorStop(0, '#fffbea'); g.addColorStop(0.92, '#f2ecd6'); g.addColorStop(1, 'rgba(242,236,214,0)');
    c.fillStyle = g; c.beginPath(); c.arc(w / 2, h / 2, w / 2 - 2, 0, Math.PI * 2); c.fill();
    c.fillStyle = 'rgba(160,160,150,0.28)';
    for (const [x, y, r] of [[95, 90, 34], [150, 120, 24], [120, 170, 30], [170, 75, 16], [80, 150, 14]]) { c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill(); }
  });
  const moon = new THREE.Sprite(new THREE.SpriteMaterial({ map: moonT, fog: false, depthWrite: false }));
  moon.position.copy(moonDir).multiplyScalar(1300); moon.scale.setScalar(52); toWorld(moon);
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: radialTex('rgba(190,205,255,0.45)'), fog: false, depthWrite: false, blending: THREE.AdditiveBlending }));
  halo.position.copy(moon.position); halo.scale.setScalar(300); toWorld(halo);

  // ---------- 바다 (달빛 길) ----------
  const ocean = toWorld(k.ocean({ y: WY, cz: 0, size: 5000, deep: 0x06121f, shallow: 0x06121f, sky: 0x1a2740, foam: false, night: 1, drift: [0, 5.5], glint: 60, waveScale: 1.3 }));
  ocean.material.uniforms.sunDir.value.copy(moonDir); ocean.material.uniforms.sunColor.value.set(0x9aa6c8);
  // 뱃머리가 가르는 하얀 물결 (선체 양옆으로 퍼짐)
  const wakeM = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { time: { value: 0 } },
    vertexShader: 'varying vec2 vU; void main(){ vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `uniform float time; varying vec2 vU;
      float h(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
      float n2(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x), mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x), f.y); }
      void main(){ float n = n2(vec2(vU.x*18.0, vU.y*6.0 + time*2.2)) * n2(vec2(vU.x*41.0, vU.y*14.0 + time*3.1));
        float edge = smoothstep(0.0, 0.25, vU.x) * (1.0 - smoothstep(0.55, 1.0, vU.x)) * smoothstep(0.0, 0.15, vU.y);
        gl_FragColor = vec4(vec3(0.75,0.82,0.9), clamp(n*1.8, 0.0, 1.0) * edge * 0.55); }`,
  });
  k.onUpdate((dt, t) => { wakeM.uniforms.time.value = t; });
  for (const sgn of [-1, 1]) {
    const w = new THREE.Mesh(new THREE.PlaneGeometry(6, 26), wakeM); w.rotation.x = -Math.PI / 2; w.rotation.z = sgn * 0.42;
    w.position.set(sgn * 4.8, WY + 0.05, 1.5); toWorld(w);
  }

  // ---------- 멀리: 등대 (도는 불빛) ----------
  const lh = new THREE.Group();
  const land = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), k.color(0x0c1116, 1)); land.scale.set(220, 26, 90); lh.add(land);
  const tower = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 4.4, 34, 14), k.color(0xd8d6d0, 0.7)); tower.position.y = 26 + 17; lh.add(tower);
  for (const y of [32, 44]) { const b = new THREE.Mesh(new THREE.CylinderGeometry(3.6, 3.9, 4, 14), k.color(0x8a2a24, 0.7)); b.position.y = y; lh.add(b); }
  const lampM = new THREE.MeshBasicMaterial({ color: 0xfff2c8 }); const lamp = new THREE.Mesh(new THREE.SphereGeometry(2.4, 12, 8), lampM); lamp.position.y = 62; lh.add(lamp);
  const beamM = new THREE.MeshBasicMaterial({ color: 0xfff0c0, transparent: true, opacity: 0.09, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
  const beamG = new THREE.ConeGeometry(18, 420, 24, 1, true); beamG.translate(0, -210, 0); beamG.rotateZ(Math.PI / 2);
  const beam = new THREE.Group(); beam.position.y = 62; lh.add(beam);
  for (const r of [0, Math.PI]) { const b = new THREE.Mesh(beamG, beamM); b.rotation.y = r; beam.add(b); }
  const flare = new THREE.Sprite(new THREE.SpriteMaterial({ map: radialTex('rgba(255,240,200,1)'), fog: false, depthWrite: false, blending: THREE.AdditiveBlending, transparent: true }));
  flare.position.y = 62; flare.scale.setScalar(40); lh.add(flare);
  lh.position.set(-520, WY, 1150); toWorld(lh);
  const lhDir = new THREE.Vector3(520, 0, -1150).normalize();
  k.onUpdate((dt, t) => {
    beam.rotation.y = t * 0.55;
    const d = new THREE.Vector3(Math.cos(beam.rotation.y), 0, -Math.sin(beam.rotation.y));
    const face = Math.max(Math.abs(d.dot(lhDir)) - 0.9, 0) * 10;   // 빛줄기가 이쪽을 향할 때 번쩍
    flare.material.opacity = 0.25 + face * 0.9; flare.scale.setScalar(30 + face * 90);
  });

  // ---------- 다른 배들의 불빛 ----------
  const navM = { red: new THREE.MeshBasicMaterial({ color: 0xff3020, fog: false }), green: new THREE.MeshBasicMaterial({ color: 0x30ff70, fog: false }), white: new THREE.MeshBasicMaterial({ color: 0xfff6e0, fog: false }), win: new THREE.MeshBasicMaterial({ color: 0xffcf86, fog: false }) };
  const ship = (len) => {
    const g = new THREE.Group();
    const hullS = new THREE.Mesh(new THREE.BoxGeometry(len * 0.16, len * 0.08, len), k.color(0x0b0f14, 0.8)); hullS.position.y = len * 0.04; g.add(hullS);
    const sup = new THREE.Mesh(new THREE.BoxGeometry(len * 0.13, len * 0.07, len * 0.35), k.color(0x14181d, 0.8)); sup.position.set(0, len * 0.115, -len * 0.15); g.add(sup);
    for (let i = 0; i < 9; i++) for (const s of [-1, 1]) { const w = new THREE.Mesh(new THREE.BoxGeometry(0.1, len * 0.012, len * 0.02), navM.win); w.position.set(s * len * 0.066, len * 0.1, -len * 0.3 + i * len * 0.037); if (Math.random() < 0.8) g.add(w); }
    const mh = new THREE.Mesh(new THREE.SphereGeometry(len * 0.012, 6, 4), navM.white); mh.position.set(0, len * 0.24, len * 0.1); g.add(mh);
    const r = new THREE.Mesh(new THREE.SphereGeometry(len * 0.01, 6, 4), navM.red); r.position.set(-len * 0.08, len * 0.12, 0); g.add(r);
    const gr = new THREE.Mesh(new THREE.SphereGeometry(len * 0.01, 6, 4), navM.green); gr.position.set(len * 0.08, len * 0.12, 0); g.add(gr);
    toWorld(g); return g;
  };
  const ships = [[90, [-900, WY, 700], [900, WY, 760], 4], [60, [700, WY, 420], [-700, WY, 380], 3], [120, [900, WY, 1500], [-900, WY, 1450], 5], [45, [-600, WY, 260], [600, WY, 320], 2.5]];
  for (const [len, a, b, sp2] of ships) k.mover(ship(len), { from: a, to: b, speed: sp2, phase: Math.random() });
  // 부표 불빛 (깜빡임)
  const buoys = [];
  for (let i = 0; i < 4; i++) { const b = new THREE.Mesh(new THREE.SphereGeometry(0.6, 8, 6), new THREE.MeshBasicMaterial({ color: i % 2 ? 0x40ff80 : 0xff4030, fog: false })); b.position.set(-160 + i * 110, WY + 1.2, 260 + (i % 2) * 140); toWorld(b); buoys.push(b); }
  k.onUpdate((dt, t) => { buoys.forEach((b, i) => { b.visible = ((t + i * 0.7) % 3) < 0.5; }); });

  // ---------- 다른 승객 ----------
  k.place(await k.model('round_wooden_table_01'), { x: 2.6, z: -3.6, scale: 0.7 });
  k.place(await k.model('dining_chair_02'), { x: 2.6, z: -3.0, ry: Math.PI });
  k.place(await k.model('dining_chair_02'), { x: 2.6, z: -4.2 });
  await k.sitter({ x: 2.6, z: -3.02, face: Math.PI, color: '#5b6f86', seatY: 0.47 });
  k.place(await k.model('metal_stool_01'), { x: -3.4, z: -5.4, height: 0.7 });
  await k.walker({ path: [[-3.3, -5.6], [-3.3, 3.0], [-1.2, 6.8], [1.2, 6.8], [3.3, 3.0], [3.4, -2.2]], loop: false, speed: 0.6, color: '#7a6250', phase: 0.2 });

  // ---------- 우리 탁자 ----------
  k.place(await k.model('round_wooden_table_01'), { scale: 0.76 });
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
  k.steam([{ x: 0.31, y: T + 0.05, z: -0.3 }, { x: 0.16, y: T + 0.05, z: 0.42 }], 24);

  // ---------- 흔들림 + 물보라 ----------
  const sprayM = new THREE.SpriteMaterial({ map: radialTex('rgba(220,232,255,0.9)'), transparent: true, depthWrite: false, opacity: 0 });
  const NS = Math.round(70 * k.quality.particles);
  const spray = [];
  for (let i = 0; i < NS; i++) { const s = new THREE.Sprite(sprayM.clone()); s.visible = false; k.add(s); spray.push({ s, life: 9, v: new THREE.Vector3() }); }
  let lastPitch = 0, burst = 0;
  k.onUpdate((dt, t) => {
    const pitch = Math.sin(t * 0.52) * 0.011 + Math.sin(t * 1.13) * 0.004;
    const roll = Math.sin(t * 0.37 + 1) * 0.016 + Math.sin(t * 0.91) * 0.005;
    world.rotation.set(-pitch, 0, -roll);
    world.position.y = -Math.sin(t * 0.52 + 0.4) * 0.12;
    // 뱃머리가 물에 내려앉을 때 물보라
    if (lastPitch > 0.008 && pitch <= 0.008) burst = 0.5;
    lastPitch = pitch;
    if (burst > 0) {
      burst -= dt;
      for (const p of spray) if (p.life > 1.6 && Math.random() < 0.35) {
        const sd = Math.random() < 0.5 ? -1 : 1;
        p.life = 0; p.s.visible = true;
        p.s.position.set(sd * (0.4 + Math.random() * 1.4), WY + 4.5 + Math.random(), 10.2 - Math.random() * 1.5);
        p.v.set(sd * (1.5 + Math.random() * 2), 3 + Math.random() * 3.5, -0.5 + Math.random());
        break;
      }
    }
    for (const p of spray) {
      if (p.life > 1.6) { p.s.visible = false; continue; }
      p.life += dt; p.v.y -= 9.8 * dt;
      p.s.position.addScaledVector(p.v, dt);
      const sz = 0.5 + p.life * 1.6; p.s.scale.set(sz, sz, sz);
      p.s.material.opacity = Math.max(0, 0.45 * (1 - p.life / 1.6));
    }
  });

  const fog = new THREE.Fog(0x0d1424, 250, 2300);
  return { exposure: 1.05, background: new THREE.Color(0x03050c), fog, far: 2600 };
}
