// 5. 따뜻한 커피숍 2인용 책상 (흐린 오전, 실내, 체스 시계 있음)
// 벽돌 벽과 노란 조명, 책장이 있는 아늑한 커피숍 — 방·카운터·창·거리까지 모두 3D로 지음
// 좌표: 나는 -z 쪽에 앉아 +z를 봄, 화면 오른쪽 = -x
import { THREE, TABLE_TOP } from './kit.js';

export async function build(k) {
  const T = TABLE_TOP;
  const X0 = -3.6, X1 = 3.6, Z0 = -3.0, Z1 = 5.0, H = 3.1;   // 방 크기

  // ---------- 재질 ----------
  const brick = k.mat('red_brick_03', { normalScale: 1.2 }); brick.side = THREE.DoubleSide;
  const plaster = k.mat('painted_plaster_wall', { color: 0xf0dcc0 }); plaster.side = THREE.DoubleSide;
  const ceilM = k.mat('plaster_grey_04', { color: 0xe9e0d2 }); ceilM.side = THREE.DoubleSide;
  const parquet = k.mat('herringbone_parquet', { color: 0xd9c2a4 });
  parquet.roughnessMap = null; parquet.roughness = 0.62;   // 젖은 듯 번들거리지 않게
  const darkWood = k.mat('dark_wood', { size: 1.2 });
  const marble = k.mat('marble_01', { roughness: 0.35, envIntensity: 0.9 });
  const paving = k.mat('concrete_pavement');
  const asphalt = k.mat('asphalt_02', { color: 0x9a9a9a });
  const steel = k.color(0xc8ccd2, 0.28, 0.9);
  const black = k.color(0x1b1b1d, 0.5, 0.2);
  const frameM = k.color(0x2a2522, 0.45, 0.6);

  // ---------- 방 ----------
  k.floor(X0, X1, Z0, Z1, 0, parquet);
  k.floor(X0, X1, Z0, Z1, H, ceilM, { down: true });
  // 천장 나무 들보
  for (let z = Z0 + 0.8; z < Z1; z += 1.6) k.box(X1 - X0, 0.16, 0.14, darkWood, { x: 0, y: H - 0.16, z, shadow: false });
  // 뒤(앞쪽 벽, z = Z1): 벽돌
  k.wall(X1, Z1, X0, Z1, 0, H, brick);
  // 오른쪽 벽(x = X0): 벽토 + 아래 나무 판벽
  k.wall(X0, Z1, X0, Z0, 0, H, plaster);
  k.box(0.04, 1.0, Z1 - Z0, darkWood, { x: X0 + 0.02, y: 0, z: (Z0 + Z1) / 2, shadow: false });
  k.box(0.06, 0.05, Z1 - Z0, darkWood, { x: X0 + 0.04, y: 1.0, z: (Z0 + Z1) / 2, shadow: false });
  // 왼쪽 벽(x = X1): 큰 창 셋 (아래는 벽돌 허리벽)
  const win = [[0.7, 2.6], [2.9, 4.8], [5.1, 7.1]];   // 벽 시작(z=Z0)에서 거리
  const WY0 = 0.62, WY1 = 2.62;
  k.wall(X1, Z0, X1, Z1, 0, H, brick, win.map(([u0, u1]) => ({ u0, u1, v0: WY0, v1: WY1 })));
  const glass = k.glass({ tint: 0xc9d6de, opacity: 0.12 });
  for (const [u0, u1] of win) {
    const zc = Z0 + (u0 + u1) / 2, w = u1 - u0;
    const g = new THREE.Mesh(new THREE.PlaneGeometry(w, WY1 - WY0), glass); g.rotation.y = -Math.PI / 2; g.position.set(X1 - 0.02, (WY0 + WY1) / 2, zc); k.add(g);
    // 창틀과 가로 창살
    k.box(0.1, 0.06, w + 0.1, frameM, { x: X1 - 0.03, y: WY0 - 0.06, z: zc });
    k.box(0.1, 0.06, w + 0.1, frameM, { x: X1 - 0.03, y: WY1, z: zc });
    k.box(0.08, 0.04, w, frameM, { x: X1 - 0.03, y: 1.95, z: zc });
    k.box(0.1, WY1 - WY0, 0.06, frameM, { x: X1 - 0.03, y: WY0, z: Z0 + u0 - 0.03 });
    k.box(0.1, WY1 - WY0, 0.06, frameM, { x: X1 - 0.03, y: WY0, z: Z0 + u1 + 0.03 });
    // 창턱
    k.box(0.28, 0.04, w + 0.12, darkWood, { x: X1 - 0.14, y: WY0 - 0.04, z: zc });
  }
  // 뒤쪽 벽(z = Z0, 내 등 뒤): 문 구멍
  k.wall(X0, Z0, X1, Z0, 0, H, plaster, [{ u0: 5.6, u1: 6.6, v0: 0, v1: 2.2 }]);

  // ---------- 바 카운터 (앞쪽 벽 앞) ----------
  const CX0 = -3.0, CX1 = 1.1, CZ = 4.2;
  k.box(CX1 - CX0, 1.0, 0.62, darkWood, { x: (CX0 + CX1) / 2, y: 0, z: CZ + 0.31 });
  k.box(CX1 - CX0 + 0.06, 0.045, 0.72, marble, { x: (CX0 + CX1) / 2, y: 1.0, z: CZ + 0.3 });
  k.box(CX1 - CX0, 0.08, 0.04, black, { x: (CX0 + CX1) / 2, y: 0.0, z: CZ - 0.01, shadow: false });   // 발 받침 그림자 띠
  // 뒤쪽 작업대
  k.box(CX1 - CX0, 0.9, 0.5, darkWood, { x: (CX0 + CX1) / 2, y: 0, z: Z1 - 0.26 });
  k.box(CX1 - CX0, 0.04, 0.52, marble, { x: (CX0 + CX1) / 2, y: 0.9, z: Z1 - 0.26 });

  // 에스프레소 머신 (코드로 만든 2그룹 머신)
  const em = new THREE.Group(); em.position.set(-2.05, 1.045, CZ + 0.32);
  const emBody = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.42, 0.52), steel); emBody.position.y = 0.21; em.add(emBody);
  const emRed = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.16, 0.01), k.color(0x8e1f1f, 0.35, 0.3)); emRed.position.set(0, 0.3, -0.262); em.add(emRed);
  const tray = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.02, 0.2), black); tray.position.set(0, 0.03, -0.33); em.add(tray);
  for (const gx of [-0.18, 0.18]) {
    const gh = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.05, 0.07, 20), steel); gh.position.set(gx, 0.17, -0.3); em.add(gh);
    const pf = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.16, 8), black); pf.rotation.x = Math.PI / 2; pf.position.set(gx, 0.13, -0.4); em.add(pf);
  }
  const wand = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.2, 8), steel); wand.position.set(0.34, 0.12, -0.3); wand.rotation.z = 0.25; em.add(wand);
  for (let i = 0; i < 6; i++) { const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.028, 0.06, 16), k.color(0xf4f1ea, 0.3)); cup.position.set(-0.3 + i * 0.12, 0.45, 0.05); em.add(cup); }
  em.traverse((m) => { if (m.isMesh) m.castShadow = !!k.quality.shadows; });
  k.add(em);
  // 그라인더
  const gr = new THREE.Group(); gr.position.set(-1.45, 1.045, CZ + 0.35);
  const grBase = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.26, 0.2), black); grBase.position.y = 0.13; gr.add(grBase);
  const hop = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.04, 0.2, 20, 1, true), k.glass({ tint: 0x6b4a2b, opacity: 0.45 })); hop.position.y = 0.36; gr.add(hop);
  const beans = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.04, 0.12, 16), k.color(0x3b2414, 0.8)); beans.position.y = 0.32; gr.add(beans);
  k.add(gr);
  // 계산대·케이크 진열·빵
  k.place(await k.model('CashRegister_01'), { x: 0.55, y: 1.045, z: CZ + 0.3, ry: Math.PI, height: 0.3 });
  const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.02, 32), k.color(0xf2eee6, 0.3)); stand.position.set(-0.55, 1.07, CZ + 0.28); k.add(stand);
  k.place(await k.model('carrot_cake'), { x: -0.55, y: 1.08, z: CZ + 0.28, width: 0.24 });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(0.19, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2), k.glass({ opacity: 0.18 })); dome.scale.y = 1.2; dome.position.set(-0.55, 1.08, CZ + 0.28); k.add(dome);
  const board = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.025, 0.22), k.mat('dark_wood', { size: 0.6, color: 0xc89a6a })); board.position.set(-0.05, 1.06, CZ + 0.28); k.add(board);
  for (const [dx, ry] of [[-0.12, 0.3], [0.0, -0.4], [0.12, 0.8]]) k.place(await k.model('croissant'), { x: -0.05 + dx, y: 1.075, z: CZ + 0.28, ry, width: 0.13 });
  // 바 의자
  for (const x of [-1.0, 0.15]) k.place(await k.model('bar_chair_round_01'), { x, z: CZ - 0.35, height: 0.78 });

  // 뒤 선반과 병·항아리
  const shelfA = await k.model('wooden_display_shelves_01');
  k.place(shelfA, { x: -1.0, y: 0.94, z: Z1 - 0.2, ry: Math.PI, height: 1.2 });
  const sb = k.box3(shelfA);
  for (const [i, name] of ['jug_01', 'ceramic_vase_01', 'jug_01', 'ceramic_vase_01'].entries()) k.place(await k.model(name), { x: sb.min.x + 0.2 + i * 0.32, y: sb.min.y + 0.3 + (i % 2) * 0.41, z: Z1 - 0.2, height: 0.16 });
  // 메뉴 칠판 (벽돌 벽에 건 칠판)
  const menuTex = k.canvasTex(1024, 512, (x, w, h) => {
    x.fillStyle = '#1f2421'; x.fillRect(0, 0, w, h);
    x.globalAlpha = 0.07; for (let i = 0; i < 300; i++) { x.fillStyle = '#fff'; x.fillRect(Math.random() * w, Math.random() * h, 40 * Math.random(), 1); } x.globalAlpha = 1;
    x.fillStyle = '#f3efe2'; x.font = '700 64px "Noto Sans KR", sans-serif'; x.fillText('MENU', 60, 90);
    x.font = '400 40px "Noto Sans KR", sans-serif';
    const items = [['에스프레소', '4,000'], ['아메리카노', '4,500'], ['카페 라테', '5,000'], ['카푸치노', '5,000'], ['바닐라 라테', '5,500']];
    items.forEach(([n, p], i) => { x.fillText(n, 70, 170 + i * 62); x.fillText(p, 760, 170 + i * 62); });
    x.font = '400 34px "Noto Sans KR", sans-serif'; x.fillStyle = '#f6c26b'; x.fillText('오늘의 케이크 · 크루아상', 60, 485);
    x.strokeStyle = '#c9b48a'; x.lineWidth = 8; x.strokeRect(8, 8, w - 16, h - 16);
  });
  const menu = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 0.85), new THREE.MeshStandardMaterial({ map: menuTex, roughness: 0.9 }));
  menu.position.set(-1.9, 2.35, Z1 - 0.03); menu.rotation.y = Math.PI; k.add(menu);
  k.box(1.78, 0.04, 0.04, darkWood, { x: -1.9, y: 1.89, z: Z1 - 0.04, shadow: false });
  k.box(1.78, 0.04, 0.04, darkWood, { x: -1.9, y: 2.77, z: Z1 - 0.04, shadow: false });
  // 가게 이름 네온 (따뜻한 노란빛)
  const signTex = k.canvasTex(1024, 256, (x, w, h) => { x.clearRect(0, 0, w, h); x.font = 'italic 700 150px Georgia, serif'; x.textAlign = 'center'; x.shadowColor = '#ffb347'; x.shadowBlur = 30; x.fillStyle = '#ffd28a'; x.fillText('Checkmate', w / 2, 175); });
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.375), new THREE.MeshBasicMaterial({ map: signTex, transparent: true, toneMapped: false }));
  sign.position.set(0.3, 2.45, Z1 - 0.03); sign.rotation.y = Math.PI; k.add(sign);

  // ---------- 조명 ----------
  const lampSrc = await k.model('hanging_industrial_lamp', { shadow: false });
  const lampB = k.box3(lampSrc), lampLen = lampB.max.y - lampB.min.y;
  const bulbMat = new THREE.MeshBasicMaterial({ color: 0xffe2a8, toneMapped: false });
  const pendant = (x, z, bulbY) => {
    const l = lampSrc.clone(true);
    const s = (H - bulbY + 0.04) / lampLen;
    k.place(l, { x, z, y: H - lampLen * s, scale: s });
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.035, 16, 12), bulbMat); b.position.set(x, bulbY, z); k.add(b);
    return new THREE.Vector3(x, bulbY, z);
  };
  for (const x of [-2.3, -1.0, 0.3]) {
    const p = pendant(x, CZ + 0.3, 1.95);
    const pl = new THREE.PointLight(0xffc98a, 2.4, 4.5, 2); pl.position.copy(p).add(new THREE.Vector3(0, -0.05, 0)); k.add(pl);
  }
  const over = pendant(0, 0.05, 1.66);   // 우리 탁자 위
  const spot = new THREE.SpotLight(0xffd9a0, 16, 6, 0.95, 0.65, 1.6); spot.position.copy(over).add(new THREE.Vector3(0, -0.04, 0));
  k.keyLight(spot, new THREE.Vector3(0, T, 0));
  // 흐린 오전 창빛 (창 쪽 +x 에서 부드럽게)
  const day = new THREE.DirectionalLight(0xdfe8f0, 1.1); day.position.set(8, 5, 2); day.target.position.set(0, 0.8, 1.5); k.add(day, day.target);
  k.add(new THREE.HemisphereLight(0xd9e2ea, 0x5a3f2a, 0.55));
  const amb = new THREE.PointLight(0xffb870, 1.2, 6, 2); amb.position.set(-2.4, 2.2, 1.0); k.add(amb);
  k.envRoom(0.32);

  // ---------- 우리 탁자·의자·찻잔 ----------
  const table = await k.model('round_wooden_table_01');
  k.place(table, { scale: 0.76 });
  const chair = await k.model('dining_chair_02');
  k.place(chair, { x: 0, z: 0.72, ry: Math.PI });
  const tea = await k.model('tea_set_01');
  const part = (name) => { let f = null; tea.traverse((o) => { if (!f && o.name === name) f = o; }); return f; };
  const putTea = (name, x, z, ry = 0) => {
    const o = part(name); if (!o) return;
    const c = o.clone(true); c.position.set(x, T, z); c.rotation.set(0, ry, 0); c.scale.copy(o.getWorldScale(new THREE.Vector3()));
    c.traverse((m) => { if (m.isMesh) { m.castShadow = !!k.quality.shadows; m.receiveShadow = true; } }); k.add(c);
  };
  putTea('tea_set_01_saucer_circular_03', 0.31, -0.3); putTea('tea_set_01_cup_small_01', 0.31, -0.3, 0.6);
  putTea('tea_set_01_saucer_circular_04', 0.16, 0.42); putTea('tea_set_01_cup_small_02', 0.16, 0.42, 2.4);

  // ---------- 다른 손님 자리 ----------
  // 창가 탁자 (화면 왼쪽 앞)
  const tB = { x: 2.45, z: 2.1 };
  k.place(await k.model('round_wooden_table_01'), { x: tB.x, z: tB.z, scale: 0.7 });
  k.place(await k.model('dining_chair_02'), { x: tB.x, z: tB.z + 0.62, ry: Math.PI });
  k.place(await k.model('dining_chair_02'), { x: tB.x, z: tB.z - 0.62 });
  putTea('tea_set_01_saucer_circular_03', tB.x - 0.08, tB.z + 0.18); putTea('tea_set_01_cup_small_01', tB.x - 0.08, tB.z + 0.18, 1.4);
  const book = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.02, 0.22), k.color(0x7a2f28, 0.7)); book.position.set(tB.x + 0.08, 0.715, tB.z + 0.12); book.rotation.y = 0.3; k.add(book);
  await k.sitter({ x: tB.x, z: tB.z + 0.6, face: Math.PI, color: '#7d8f9c', seatY: 0.47 });
  // 오른쪽 안쪽 탁자
  const tC = { x: -2.25, z: 2.7 };
  k.place(await k.model('round_wooden_table_01'), { x: tC.x, z: tC.z, scale: 0.7 });
  k.place(await k.model('dining_chair_02'), { x: tC.x - 0.62, z: tC.z, ry: Math.PI / 2 });
  k.place(await k.model('dining_chair_02'), { x: tC.x + 0.62, z: tC.z, ry: -Math.PI / 2 });
  putTea('tea_set_01_saucer_circular_04', tC.x - 0.12, tC.z - 0.05); putTea('tea_set_01_cup_small_02', tC.x - 0.12, tC.z - 0.05, 0.2);
  k.place(await k.model('croissant'), { x: tC.x + 0.05, y: 0.715, z: tC.z + 0.1, width: 0.12 });
  await k.sitter({ x: tC.x - 0.6, z: tC.z, face: Math.PI / 2, color: '#a3706a', seatY: 0.47, read: false });

  // ---------- 책장 코너 (화면 오른쪽) ----------
  const shelf = await k.model('wooden_bookshelf_worn');
  k.place(shelf, { x: X0 + 0.25, z: 0.6, ry: Math.PI / 2, height: 2.0 });
  const sbb = k.box3(shelf);
  const books = await k.model('book_encyclopedia_set_01');
  const bookRows = [0.3, 0.52, 0.74];
  for (const f of bookRows) for (const dz of [-0.28, 0.22]) { const b = books.clone(true); k.place(b, { x: X0 + 0.28, y: sbb.min.y + (sbb.max.y - sbb.min.y) * f, z: 0.6 + dz, ry: Math.PI / 2, height: 0.24 }); }
  k.place(await k.model('ArmChair_01'), { x: X0 + 0.75, z: -1.3, ry: Math.PI / 2 + 0.35, height: 0.95 });
  k.place(await k.model('coffee_table_round_01'), { x: X0 + 1.45, z: -0.9, height: 0.45 });
  k.place(await k.model('potted_plant_02'), { x: X0 + 0.45, z: 2.0, height: 1.5 });
  k.place(await k.model('potted_plant_04'), { x: X1 - 0.5, z: Z1 - 0.45, height: 1.2 });
  for (const [name, z] of [['hanging_picture_frame_01', 3.2], ['hanging_picture_frame_02', 4.2]]) {
    const f = await k.model(name);
    k.place(f, { x: X0 + 0.05, y: 1.45, z, ry: Math.PI / 2, height: 0.62 });
  }
  k.place(await k.model('wall_clock'), { x: X0 + 0.04, y: 2.25, z: 2.0, ry: Math.PI / 2, height: 0.36 });

  // ---------- 바깥 거리 (창 너머) ----------
  k.floor(X1, X1 + 2.8, -14, 20, -0.02, paving);
  k.box(0.18, 0.16, 34, k.color(0x9a9894, 0.85), { x: X1 + 2.8, y: -0.16, z: 3, shadow: false });
  k.floor(X1 + 2.9, X1 + 12, -14, 20, -0.16, asphalt);
  k.floor(X1 + 12, X1 + 15, -14, 20, -0.02, paving);
  for (let z = -8; z < 20; z += 4) k.box(0.12, 0.005, 2, k.color(0xdedbd2, 0.7), { x: X1 + 7.4, y: -0.16, z, shadow: false });
  // 맞은편 건물들 (벽·창·1층 상점까지 직접 지음)
  const walls = [k.mat('beige_wall_001'), k.mat('brick_wall_02'), k.mat('white_stucco', { color: 0xe7ddd0 }), k.mat('red_brick_03', { color: 0xd8b8a8 })];
  const shops = [{ sign: 'BAKERY', awning: 0x355c4a }, { sign: '꽃집 FLORA', awning: 0x8a4a5c }, { sign: 'BOOKS', awning: 0x2f4a6e }, { sign: 'DELI 24', awning: 0x7a5a2a }];
  let bz = -14, bi = 0;
  while (bz < 26) {
    const w = 8 + (bi * 3.7) % 5;
    k.building({ x: X1 + 15.6, z: bz + w / 2, front: -Math.PI / 2, w, d: 10, floors: 4 + (bi % 3), wall: walls[bi % walls.length], shop: shops[bi % shops.length], win: { pitch: 2.1 + (bi % 2) * 0.4 }, lit: 0.12 });
    bz += w; bi++;
  }
  // 우리 가게 건물 바깥벽(창 위쪽이 보일 때)
  k.box(0.3, 6, Z1 - Z0 + 0.6, brick, { x: X1 + 0.16, y: H, z: (Z0 + Z1) / 2, shadow: false });
  for (const z of [-1, 9]) k.place(await k.model('street_lamp_01', { shadow: false }), { x: X1 + 2.5, z, height: 4.2 });
  // 흐린 하늘
  k.skyDome({ top: 0x9fb0bd, horizon: 0xdfe3e6, bottom: 0x8d9296 });
  // 창밖 행인 (보도를 오감)
  await k.walker({ path: [[X1 + 1.1, -12], [X1 + 1.1, 18]], loop: false, speed: 1.15, color: '#4d5560', phase: 0.15 });
  await k.walker({ path: [[X1 + 1.8, 18], [X1 + 1.8, -12]], loop: false, speed: 1.0, color: '#8b6b4e', phase: 0.55 });
  await k.walker({ path: [[X1 + 13.3, -12], [X1 + 13.3, 18]], loop: false, speed: 1.2, color: '#606a52', phase: 0.35 });

  // ---------- 오가는 손님·바리스타 ----------
  await k.walker({ path: [[1.4, -2.5], [1.4, 3.4]], loop: false, speed: 0.9, color: '#9a8a74', phase: 0.3 });
  const barista = await k.walker({ path: [[-2.15, Z1 - 0.62], [0.45, Z1 - 0.62]], loop: false, speed: 0.45, color: '#3b3430', phase: 0.1 });

  // ---------- 김·먼지 ----------
  let steamOn = 0;
  k.onUpdate((dt, t) => { steamOn = Math.max(0, Math.sin(t * 0.45)) ** 6; });
  k.steam([
    { x: 0.31, y: T + 0.05, z: -0.3 }, { x: 0.16, y: T + 0.05, z: 0.42 }, { x: tB.x - 0.08, y: 0.76, z: tB.z + 0.18 },
    { x: -2.05 + 0.34 + 0.02, y: 1.13, z: CZ + 0.02, rise: 0.45, size: 1.8, alpha: 0.32, max: 2.0, on: () => steamOn },
  ], 54);
  k.dust(140, [-0.7, 0.7, 0.85, 1.6, -0.6, 0.7]);

  return { exposure: 1.0, background: new THREE.Color(0xdfe3e6), barista };
}
