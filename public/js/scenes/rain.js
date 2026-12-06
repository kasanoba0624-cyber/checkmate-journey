// 4. 비 오는 밤, 작은 카페의 창가 (밤, 체스 시계 있음)
// 창유리에 빗방울이 맺혀 흘러내리고, 젖은 길에 네온과 자동차 불빛이 번짐. 우산 쓴 사람들, 가끔 번개
// 좌표: 나는 -z 쪽에 앉아 +z(창·거리)를 봄, 화면 오른쪽 = -x
import { THREE, TABLE_TOP, radialTex } from './kit.js';

export async function build(k) {
  const T = TABLE_TOP;
  const X0 = -3.2, X1 = 3.2, Z0 = -3.2, Z1 = 2.4, H = 2.9;

  // ---------- 재질 ----------
  const brick = k.mat('brick_wall_02', { color: 0xc9a896 }); brick.side = THREE.DoubleSide;
  const plaster = k.mat('painted_plaster_wall', { color: 0xd9c4a6 }); plaster.side = THREE.DoubleSide;
  const floorM = k.mat('herringbone_parquet', { color: 0xa8825f }); floorM.roughnessMap = null; floorM.roughness = 0.6;
  const ceilM = k.mat('plaster_grey_04', { color: 0xcfc5b6 }); ceilM.side = THREE.DoubleSide;
  const darkWood = k.mat('dark_wood', { size: 1.2 });
  const frameM = k.color(0x1f1a16, 0.5, 0.4);

  // ---------- 방 ----------
  k.floor(X0, X1, Z0, Z1, 0, floorM);
  k.floor(X0, X1, Z0, Z1, H, ceilM, { down: true });
  for (let z = Z0 + 0.7; z < Z1; z += 1.4) k.box(X1 - X0, 0.14, 0.12, darkWood, { x: 0, y: H - 0.14, z, shadow: false });
  // 앞(+z): 큰 창 하나 (아래는 나무 허리벽)
  const WX0 = 0.45, WX1 = X1 - X0 - 0.45, WY0 = 0.78, WY1 = 2.55;
  k.wall(X1, Z1, X0, Z1, 0, H, brick, [{ u0: WX0, u1: WX1, v0: WY0, v1: WY1 }]);
  k.box(X1 - X0, WY0, 0.1, darkWood, { x: 0, y: 0, z: Z1 - 0.06, shadow: false });
  k.box(WX1 - WX0 + 0.1, 0.06, 0.32, darkWood, { x: (X0 + WX0 + X0 + WX1) / 2, y: WY0 - 0.03, z: Z1 - 0.1, shadow: false });   // 창턱
  for (const u of [WX0, (WX0 + WX1) / 2, WX1]) k.box(0.08, WY1 - WY0, 0.1, frameM, { x: X0 + u, y: WY0, z: Z1, shadow: false });
  k.box(WX1 - WX0, 0.07, 0.1, frameM, { x: X0 + (WX0 + WX1) / 2, y: WY1 - 0.07, z: Z1, shadow: false });
  k.box(WX1 - WX0, 0.06, 0.1, frameM, { x: X0 + (WX0 + WX1) / 2, y: 2.05, z: Z1, shadow: false });
  k.wall(X1, Z0, X1, Z1, 0, H, plaster);   // 왼쪽
  k.wall(X0, Z1, X0, Z0, 0, H, brick);     // 오른쪽
  k.wall(X0, Z0, X1, Z0, 0, H, plaster);   // 뒤
  k.box(0.04, 0.9, Z1 - Z0, darkWood, { x: X1 - 0.02, y: 0, z: (Z0 + Z1) / 2, shadow: false });

  // ---------- 창유리 + 빗방울 ----------
  const dropM = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { time: { value: 0 }, flash: { value: 0 } },
    vertexShader: 'varying vec2 vU; void main(){ vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `uniform float time; uniform float flash; varying vec2 vU;
      float h1(float n){ return fract(sin(n*91.3)*47453.5453); }
      float h2(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
      // 맺힌 방울 (격자마다 하나, 커졌다 사라짐)
      float staticDrops(vec2 uv, float t, out vec2 nrm){
        vec2 g = uv * vec2(28.0, 18.0); vec2 id = floor(g); vec2 f = fract(g) - 0.5;
        float r = h2(id); vec2 o = vec2(h2(id+3.1), h2(id+7.7)) - 0.5;
        vec2 d = f - o*0.6; float life = fract(t*0.05 + r);
        float rad = 0.12 + 0.18*h2(id+1.3);
        float m = smoothstep(rad, rad*0.75, length(d)) * smoothstep(1.0, 0.85, life) * step(0.5, r);
        nrm = d / rad; return m;
      }
      // 흘러내리는 방울 (줄마다, 꼬리 자국)
      float slideDrops(vec2 uv, float t, out vec2 nrm){
        float cols = 9.0; float c = floor(uv.x * cols); float rx = h1(c+1.0);
        float sp = 0.06 + 0.08*rx; float y = fract(-t*sp + rx*7.0);
        float x = (c + 0.5 + (rx-0.5)*0.6) / cols + sin(uv.y*30.0 + rx*10.0)*0.004;
        vec2 d = vec2((uv.x - x)*cols*4.0, (uv.y - y)*18.0);
        float head = smoothstep(0.5, 0.25, length(d));
        float trail = smoothstep(0.12, 0.0, abs(uv.x - x)*cols) * smoothstep(y, y+0.25, uv.y) * (1.0 - smoothstep(y+0.25, y+0.45, uv.y)) * 0.5;
        float dots = step(0.82, h2(vec2(c, floor(uv.y*60.0)))) * trail * 1.6;
        nrm = d; return clamp(head + dots, 0.0, 1.0);
      }
      void main(){
        vec2 n1, n2; float a = staticDrops(vU, time, n1); float b = slideDrops(vU, time, n2);
        float m = max(a, b); vec2 n = a > b ? n1 : n2;
        float rim = smoothstep(0.5, 1.0, length(n));
        // 방울은 바깥 빛을 거꾸로 모음: 아래쪽은 위의 어두운 하늘, 위쪽은 아래의 따뜻한 불빛
        vec3 col = mix(vec3(0.16,0.18,0.22), vec3(0.95,0.8,0.62), clamp(-n.y*0.5+0.5, 0.0, 1.0));
        col += vec3(1.0) * smoothstep(0.3, 0.0, length(n - vec2(-0.3, 0.35))) * 0.7 + flash*0.6;
        gl_FragColor = vec4(col, clamp(m * (0.28 + rim*0.35), 0.0, 0.8) + 0.03);
      }`,
  });
  const glassW = WX1 - WX0, glassH = WY1 - WY0;
  const gl = new THREE.Mesh(new THREE.PlaneGeometry(glassW, glassH), dropM);
  gl.position.set(X0 + (WX0 + WX1) / 2, (WY0 + WY1) / 2, Z1 - 0.01); gl.rotation.y = Math.PI; gl.renderOrder = 3; k.add(gl);
  const tint = new THREE.Mesh(new THREE.PlaneGeometry(glassW, glassH), k.glass({ tint: 0x9fb0c0, opacity: 0.08 })); tint.position.copy(gl.position).z += 0.02; k.add(tint);
  k.onUpdate((dt, t) => { dropM.uniforms.time.value = t; });

  // ---------- 실내 조명 ----------
  const lamps = [];
  for (const [x, z, y] of [[0, 0.05, 1.7], [-2.1, 1.3, 1.95], [2.1, -1.0, 1.95]]) {
    const l = await k.model('hanging_industrial_lamp', { shadow: false });
    k.place(l, { x, z, y, width: 0.34 });
    const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, H - y - 0.3, 4), frameM); cord.position.set(x, (H + y + 0.3) / 2, z); k.add(cord);
    lamps.push(new THREE.Vector3(x, y, z));
  }
  const key = new THREE.SpotLight(0xffcf94, 15, 5, 0.95, 0.6, 1.6); key.position.set(0, 1.66, 0.05);
  k.keyLight(key, new THREE.Vector3(0, T, 0));
  for (const p of lamps.slice(1)) { const pl = new THREE.PointLight(0xffb870, 2.6, 4.5, 2); pl.position.copy(p).y -= 0.1; k.add(pl); }
  const amb = new THREE.PointLight(0xff9f58, 1.0, 6, 2); amb.position.set(0, 2.3, -2.2); k.add(amb);
  k.add(new THREE.HemisphereLight(0x2c3a52, 0x2a1c12, 0.35));
  k.envRoom(0.18);

  // ---------- 가구 ----------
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
  // 오른쪽 벽: 책장 + 안락의자
  const shelf = await k.model('wooden_bookshelf_worn'); k.place(shelf, { x: X0 + 0.25, z: -1.4, ry: Math.PI / 2, height: 2.0 });
  k.place(await k.model('book_encyclopedia_set_01'), { x: X0 + 0.25, y: 1.02, z: -1.4, ry: Math.PI / 2, width: 0.5 });
  k.place(await k.model('ArmChair_01'), { x: X0 + 0.7, z: 0.9, ry: Math.PI / 2 + 0.4, height: 0.9 });
  k.place(await k.model('potted_plant_04'), { x: X0 + 0.35, z: Z1 - 0.35, height: 1.1 });
  // 왼쪽 벽: 작은 탁자 손님 + 액자 + 시계
  k.place(await k.model('small_wooden_table_01'), { x: 2.2, z: 0.9, height: 0.74 });
  k.place(await k.model('painted_wooden_chair_01'), { x: 2.2, z: 1.5, ry: Math.PI });
  await k.sitter({ x: 2.2, z: 1.48, face: Math.PI, color: '#6e5a72', seatY: 0.46 });
  k.place(await k.model('hanging_picture_frame_02'), { x: X1 - 0.03, y: 1.45, z: -0.6, ry: -Math.PI / 2, height: 0.6 });
  k.place(await k.model('wall_clock'), { x: X1 - 0.03, y: 1.9, z: 0.9, ry: -Math.PI / 2, height: 0.36 });
  k.place(await k.model('jug_01'), { x: X0 + 0.5 + WX0, y: WY0 + 0.02, z: Z1 - 0.12, height: 0.22 });
  k.steam([{ x: 0.31, y: T + 0.05, z: -0.3 }, { x: 0.16, y: T + 0.05, z: 0.42 }], 28);
  k.dust(80, [-0.7, 0.7, 0.85, 1.55, -0.6, 0.7]);

  // ---------- 바깥: 젖은 길·건너편 가게들 ----------
  const SZ = Z1 + 0.2;                       // 보도 시작
  const wetPave = k.mat('concrete_pavement', { color: 0x5a5a5e }); wetPave.roughnessMap = null; wetPave.roughness = 0.18;
  const wetRoad = k.mat('asphalt_02', { color: 0x3a3a3e }); wetRoad.roughnessMap = null; wetRoad.roughness = 0.12; wetRoad.metalness = 0.15;
  k.floor(-60, 60, SZ, SZ + 4, 0.0, wetPave);
  k.box(120, 0.15, 0.2, k.color(0x6d6d70, 0.4), { x: 0, y: -0.02, z: SZ + 4, shadow: false });
  k.floor(-60, 60, SZ + 4, SZ + 14, -0.12, wetRoad);
  for (let x = -60; x < 60; x += 6) k.box(3, 0.01, 0.15, k.color(0xb8b6a8, 0.3), { x, y: -0.115, z: SZ + 9, shadow: false });
  k.floor(-60, 60, SZ + 14, SZ + 17.5, 0.0, wetPave);
  // 우리 가게 바깥벽 (창 위·옆)
  k.box(16, 3.2, 0.3, brick, { x: 0, y: H, z: Z1 + 0.16, shadow: false });
  k.box(5, H, 0.3, brick, { x: X0 - 2.5, y: 0, z: Z1 + 0.16, shadow: false });
  k.box(5, H, 0.3, brick, { x: X1 + 2.5, y: 0, z: Z1 + 0.16, shadow: false });
  // 바깥 차양 (창 위)
  const aw = k.box(X1 - X0 + 0.6, 0.06, 1.1, k.color(0x5a2420, 0.8), { x: 0, y: H + 0.35, z: Z1 + 0.7, shadow: false }); aw.rotation.x = 0.28;
  // 건너편 건물들 (앞면이 우리를 봄)
  const walls = [k.mat('brick_wall_02', { color: 0x9a8070 }), k.mat('beige_wall_001', { color: 0x8a8070 }), k.mat('red_brick_03', { color: 0x8a6a60 }), k.mat('white_stucco', { color: 0x8c8a86 })];
  const shops = [
    { sign: '노래방', awning: 0x3a1f4a, signBg: '#140a1c', signFg: '#ff5fd2', signGlow: 1.4, inside: 0xff6ad5, insideI: 0.22 },
    { sign: '24 MART', awning: 0x1f4a3a, signBg: '#0a1a14', signFg: '#53ffb0', signGlow: 1.3, inside: 0xe8fff4, insideI: 0.32 },
    { sign: 'PHO 쌀국수', awning: 0x6a2a1a, signBg: '#1c0c08', signFg: '#ffb347', signGlow: 1.2, inside: 0xffc27a, insideI: 0.26 },
    { sign: 'BAR', awning: 0x1a2a4a, signBg: '#080c1c', signFg: '#5fc8ff', signGlow: 1.5, inside: 0x6fb0ff, insideI: 0.2 },
    { sign: '세탁소', awning: 0x40403a, signBg: '#101010', signFg: '#f2f2e0', signGlow: 1.0, inside: 0xfff0d8, insideI: 0.22 },
  ];
  const neon = [];
  let bx = -34, bi = 0;
  while (bx < 34) {
    const w = 7 + (bi * 2.3) % 4;
    const sh = shops[bi % shops.length];
    k.building({ x: bx + w / 2, z: SZ + 17.5, front: Math.PI, w, d: 10, floors: 3 + (bi % 3), wall: walls[bi % walls.length], shop: sh, win: { pitch: 2.2, glass: 0x15181c, litColor: 0xffc883, litI: 1.1 }, lit: 0.35, roof: 0x222326 });
    neon.push({ x: bx + w / 2, color: new THREE.Color(sh.signFg), w: w - 1.6 });
    bx += w; bi++;
  }
  // 세로 네온 간판 (건물 벽에 붙은)
  for (const [x, y, txt, col] of [[-21, 5.2, '여관', '#ff4040'], [-4, 6.5, '호프', '#ffd040'], [12, 5.8, 'PC방', '#40d0ff'], [27, 5, '약국', '#40ff80']]) {
    const t = k.canvasTex(128, 384, (c, w, h) => { c.fillStyle = '#0a0a0a'; c.fillRect(0, 0, w, h); c.shadowColor = col; c.shadowBlur = 18; c.fillStyle = col; c.font = '700 92px "Noto Sans KR", sans-serif'; c.textAlign = 'center'; const chars = [...txt]; chars.forEach((ch, i) => c.fillText(ch, w / 2, 100 + i * (260 / Math.max(1, chars.length - 1 || 1)))); });
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.7, 2.1, 0.18), [k.color(0x111111, 0.5), k.color(0x111111, 0.5), k.color(0x111111, 0.5), k.color(0x111111, 0.5), new THREE.MeshStandardMaterial({ map: t, emissive: new THREE.Color(0xffffff), emissiveMap: t, emissiveIntensity: 1.6 }), k.color(0x111111, 0.5)]);
    m.position.set(x, y, SZ + 17.0); m.rotation.y = Math.PI; k.add(m);
    neon.push({ x, color: new THREE.Color(col), w: 0.8, high: true });
  }
  // 젖은 길에 번진 네온 반사 (아래로 길게 늘어진 빛줄기, 일렁임)
  const streakM = (col) => new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { col: { value: col }, time: { value: 0 }, amt: { value: 1 } },
    vertexShader: 'varying vec2 vU; void main(){ vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `uniform vec3 col; uniform float time; uniform float amt; varying vec2 vU;
      float h(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
      void main(){ float x = abs(vU.x - 0.5) * 2.0; float rip = 0.6 + 0.4*sin(vU.y*80.0 + time*3.0 + h(floor(vU*vec2(8.0,60.0)))*6.0);
        float a = (1.0 - smoothstep(0.2, 1.0, x)) * pow(vU.y, 1.6) * rip * 0.55 * amt;
        gl_FragColor = vec4(col * a, a); }`,
  });
  const streaks = [];
  for (const n of neon) {
    const m = streakM(n.color);
    const g = new THREE.Mesh(new THREE.PlaneGeometry(n.w * 0.8, n.high ? 9 : 7), m); g.rotation.x = -Math.PI / 2;
    g.position.set(n.x, -0.1, SZ + 17.5 - (n.high ? 4.5 : 3.5) - 0.3); k.add(g); streaks.push(m);
  }
  k.onUpdate((dt, t) => { for (const m of streaks) m.uniforms.time.value = t; });
  // 가로등 (나트륨 빛)
  for (const x of [-14, 8]) {
    const l = await k.model('street_lamp_01'); k.place(l, { x, z: SZ + 3.4, height: 4.6 });
    const pl = new THREE.PointLight(0xffb060, 6, 16, 1.6); pl.position.set(x, 4.3, SZ + 3.0); k.add(pl);
    const gs = new THREE.Sprite(new THREE.SpriteMaterial({ map: radialTex('rgba(255,180,90,0.6)'), depthWrite: false, blending: THREE.AdditiveBlending })); gs.position.copy(pl.position); gs.scale.setScalar(2.4); k.add(gs);
    const sm = streakM(new THREE.Color(0xffa050)); const g = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 6), sm); g.rotation.x = -Math.PI / 2; g.position.set(x, -0.1, SZ + 7.5); k.add(g); streaks.push(sm);
  }

  // ---------- 지나가는 차 (전조등·후미등, 길에 비친 빛) ----------
  const carCols = [0x2b2f36, 0x8a1c1c, 0xcfd2d6, 0x1c2c4a];
  for (let i = 0; i < 4; i++) {
    const c = k.car(carCols[i]);
    const dir = i % 2 ? 1 : -1, lane = SZ + (dir > 0 ? 6.6 : 11.4);
    // 길에 비친 전조등 빛
    const hl = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 7), streakM(new THREE.Color(0xfff0d0))); hl.rotation.x = -Math.PI / 2; hl.position.set(0, 0.03, 5.6); c.add(hl);
    const tl = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 3), streakM(new THREE.Color(0xff2a10))); tl.rotation.x = -Math.PI / 2; tl.rotation.z = Math.PI; tl.position.set(0, 0.03, -3.6); c.add(tl);
    streaks.push(hl.material, tl.material);
    const beam = new THREE.SpotLight(0xfff2d8, 18, 22, 0.5, 0.6, 1.4); beam.position.set(0, 0.7, 2.2); beam.target.position.set(0, 0, 12); c.add(beam, beam.target);
    k.mover(c, { from: [-dir * 70, -0.12, lane], to: [dir * 70, -0.12, lane], speed: 9 + i * 2.5, phase: i * 0.27 });
  }

  // ---------- 우산 쓴 사람들 ----------
  const ppl = [['#2f3640', 0x1c1c1c], ['#7a5a48', 0xb0342c], ['#4a5a6a', 0x2a4a8a], ['#8a7a6a', 0xe0c040], ['#3a3a4a', 0x111111]];
  for (let i = 0; i < ppl.length; i++) {
    const near = i < 3; const z = near ? SZ + 1.2 + i * 0.9 : SZ + 15.6 + (i - 3) * 0.8;
    const dir = i % 2 ? 1 : -1;
    await k.walker({ path: [[-dir * 26, z], [dir * 26, z]], loop: false, speed: 1.0 + i * 0.1, color: ppl[i][0], phase: i / ppl.length, umbrella: ppl[i][1] });
  }

  // ---------- 비 ----------
  const RN = Math.round(1600 * k.quality.particles);
  const rg = new THREE.BufferGeometry(); const rp = new Float32Array(RN * 6); const rs = [];
  const box = [-22, 22, -0.1, 12, SZ - 0.2, SZ + 22];
  for (let i = 0; i < RN; i++) rs.push([box[0] + Math.random() * (box[1] - box[0]), box[2] + Math.random() * (box[3] - box[2]), box[4] + Math.random() * (box[5] - box[4]), 9 + Math.random() * 3]);
  rg.setAttribute('position', new THREE.BufferAttribute(rp, 3));
  const rain = new THREE.LineSegments(rg, new THREE.LineBasicMaterial({ color: 0x9fb4c8, transparent: true, opacity: 0.35, depthWrite: false }));
  rain.frustumCulled = false; k.add(rain);
  // 땅에 떨어지며 튀는 물방울 (작은 고리)
  const SN = Math.round(160 * k.quality.particles);
  const splM = new THREE.MeshBasicMaterial({ color: 0xb8c8d8, transparent: true, opacity: 0.4, depthWrite: false });
  const spl = []; const splG = new THREE.RingGeometry(0.02, 0.035, 10); splG.rotateX(-Math.PI / 2);
  for (let i = 0; i < SN; i++) { const m = new THREE.Mesh(splG, splM.clone()); m.position.set(-14 + Math.random() * 28, 0.01, SZ + Math.random() * 6); k.add(m); spl.push({ m, t: Math.random() }); }
  k.onUpdate((dt) => {
    for (let i = 0; i < RN; i++) {
      const r = rs[i]; r[1] -= r[3] * dt; r[0] -= 0.8 * dt;
      if (r[1] < box[2]) { r[1] = box[3]; r[0] = box[0] + Math.random() * (box[1] - box[0]); }
      const j = i * 6; rp[j] = r[0]; rp[j + 1] = r[1]; rp[j + 2] = r[2]; rp[j + 3] = r[0] + 0.03; rp[j + 4] = r[1] + 0.35; rp[j + 5] = r[2];
    }
    rg.attributes.position.needsUpdate = true;
    for (const s of spl) { s.t += dt * 2.2; if (s.t > 1) { s.t = 0; s.m.position.x = -14 + Math.random() * 28; s.m.position.z = SZ + Math.random() * 6; } const sc = 0.5 + s.t * 2.5; s.m.scale.set(sc, 1, sc); s.m.material.opacity = 0.45 * (1 - s.t); }
  });

  // ---------- 밤하늘 + 번개 ----------
  const sky = k.skyDome({ top: 0x07090e, horizon: 0x1c2026, bottom: 0x0a0b0d, radius: 200 });
  const flashL = new THREE.DirectionalLight(0xdfe8ff, 0); flashL.position.set(-10, 30, 40); k.add(flashL);
  const su = sky.material.uniforms; const baseTop = su.top.value.clone(), baseHor = su.horizon.value.clone();
  let next = 6 + Math.random() * 10, seq = null, lt = 0;
  k.onUpdate((dt) => {
    lt += dt;
    if (!seq && lt > next) { seq = [[0, 1], [0.07, 0.15], [0.16, 0.85], [0.26, 0.25], [0.45, 0]]; lt = 0; }
    let f = 0;
    if (seq) {
      for (let i = seq.length - 1; i >= 0; i--) if (lt >= seq[i][0]) { const a = seq[i], b = seq[i + 1]; f = b ? a[1] + (b[1] - a[1]) * ((lt - a[0]) / (b[0] - a[0])) : 0; break; }
      if (lt > 0.5) { seq = null; lt = 0; next = 14 + Math.random() * 26; }
    }
    flashL.intensity = f * 5;
    su.top.value.copy(baseTop).lerp(new THREE.Color(0x9aa8c8), f * 0.8);
    su.horizon.value.copy(baseHor).lerp(new THREE.Color(0xc8d0e8), f * 0.8);
    dropM.uniforms.flash.value = f;
  });

  return { exposure: 1.05, background: new THREE.Color(0x07090e), fog: new THREE.Fog(0x0e1116, 18, 70), far: 120 };
}
