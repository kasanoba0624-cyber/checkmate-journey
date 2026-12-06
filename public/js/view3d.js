// 3D 대국 화면: 커피숍 장면, 판·기물, 카메라, 조작, 상대 캐릭터, 체스 시계
// Board2D 와 같은 모양의 함수(setPosition, select, setHint, setOrientation, askPromotion)를 제공한다.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { OpponentRig } from './rig.js';
import { Clock3D } from './clock3d.js';
import { Kit, TABLE_TOP } from './scenes/kit.js';
import { SCENES } from './scenes/index.js';
import { Phone3D } from './phone3d.js';

const S = 0.058;               // 칸 크기 (m)
const FILES = 'abcdefgh';
const TYPES = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };
const easeInOut = (k) => (k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2);

export const QUALITY = {
  low: { pixelRatio: 1, shadows: false, bg: '2k', particles: 0.4, aa: false },
  mid: { pixelRatio: 1.5, shadows: true, shadowSize: 1024, bg: '2k', particles: 0.7, aa: true },
  high: { pixelRatio: 2, shadows: true, shadowSize: 2048, bg: '4k', particles: 1, aa: true },
};

export class View3D {
  constructor(container, opts) {
    this.container = container;
    this.opts = opts; // { canSelect(color), legalFrom(sq), onMove(from,to,dropped), onIllegal(), clockInfo() }
    this.orientation = 'w';
    this.flipped = false;
    this.pieces = new Map(); // square -> {obj, code}
    this.grave = [];         // 잡힌 기물 표시
    this.tweens = [];
    this.selected = null; this.hint = null; this.lastMove = null; this.check = null;
    this.ready = false;
    this.active = false;
  }

  // ---------------- 초기화 ----------------
  async init(quality = 'mid', onProgress = () => {}, sceneId = 'coffee') {
    this.quality = QUALITY[quality] || QUALITY.mid;
    const r = this.renderer = new THREE.WebGLRenderer({ antialias: this.quality.aa, powerPreference: 'high-performance' });
    r.setPixelRatio(Math.min(window.devicePixelRatio || 1, this.quality.pixelRatio));
    r.outputColorSpace = THREE.SRGBColorSpace;
    r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.0;
    r.shadowMap.enabled = !!this.quality.shadows; r.shadowMap.type = THREE.PCFSoftShadowMap;
    r.domElement.className = 'view3d-canvas';
    this.container.appendChild(r.domElement);
    const scene = this.scene = new THREE.Scene();
    const cam = this.camera = new THREE.PerspectiveCamera(42, 1, 0.03, 80);

    const manager = new THREE.LoadingManager();
    let total = 0, done = 0;
    manager.onStart = (_, l, t) => { total = t; };
    manager.onProgress = (_, l, t) => { done = l; total = t; onProgress(done / Math.max(1, total)); };
    const gl = new GLTFLoader(manager); gl.setMeshoptDecoder(MeshoptDecoder);
    const load = (n) => gl.loadAsync('/assets/models/' + n + '.glb').then((g) => g.scene);
    const [chess, rigScene, rigSrc] = await Promise.all([
      load('chess_set'),
      gl.loadAsync('/models/opponent.glb').then((g) => g.scene),
      gl.loadAsync('/models/opponent.glb').then((g) => g.scene),   // 다른 손님·행인용 원본
    ]);
    this.rigSrc = rigSrc;
    this.tableTop = TABLE_TOP;

    // 체스판 + 기물 원본
    this.boardGroup = new THREE.Group();
    this.boardGroup.position.set(0, this.tableTop, 0);
    scene.add(this.boardGroup);
    this.src = {};
    let boardMesh = null;
    // 맨 위 노드 단위로 찾음 (비숍처럼 재질이 2개면 묶음으로 들어옴)
    for (const o of [...chess.children]) {
      const m = /^piece_([a-z]+)_(white|black)/.exec(o.name);
      if (/^board/.test(o.name)) boardMesh = o;
      else if (m) {
        const code = (m[2] === 'white' ? 'w' : 'b') + Object.keys(TYPES).find((k) => TYPES[k] === m[1]).toUpperCase();
        if (!this.src[code]) this.src[code] = o;
      }
    }
    boardMesh.parent.remove(boardMesh);
    boardMesh.position.set(0, 0, 0);
    // 원본 무늬 그대로 a1(백 기준 왼쪽 아래)이 어두운 칸 — 픽셀로 확인함
    boardMesh.receiveShadow = true; boardMesh.castShadow = true;
    this.boardGroup.add(boardMesh);
    this.boardY = 0.017; // 판 윗면 (기물 원점 높이)
    // 기물 높이 (손끝이 닿을 기물 머리)
    this.pieceH = {};
    for (const [c, o] of Object.entries(this.src)) { const x = o.clone(); x.position.set(0, 0, 0); this.pieceH[c] = new THREE.Box3().setFromObject(x).max.y; }
    for (const o of Object.values(this.src)) o.traverse((m) => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } });
    boardMesh.traverse((m) => { if (m.isMesh) { m.receiveShadow = true; m.castShadow = true; } });

    // 표시용 레이어 (선택·마지막 수·합법 수·체크·힌트)
    this.markGroup = new THREE.Group(); this.boardGroup.add(this.markGroup);
    this.mat = {
      last: new THREE.MeshBasicMaterial({ color: 0xffcf40, transparent: true, opacity: 0.38, depthWrite: false }),
      sel: new THREE.MeshBasicMaterial({ color: 0xffcf40, transparent: true, opacity: 0.55, depthWrite: false }),
      hover: new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.35, depthWrite: false }),
      dot: new THREE.MeshBasicMaterial({ color: 0x1a7a3a, transparent: true, opacity: 0.6, depthWrite: false }),
      check: new THREE.MeshBasicMaterial({ map: radialTex('rgba(255,40,30,1)'), transparent: true, depthWrite: false }),
      hint: new THREE.MeshBasicMaterial({ color: 0x3fae55, transparent: true, opacity: 0.85, depthWrite: false }),
    };
    this.geo = {
      sq: new THREE.PlaneGeometry(S, S).rotateX(-Math.PI / 2),
      dot: new THREE.CircleGeometry(S * 0.15, 24).rotateX(-Math.PI / 2),
      ring: new THREE.RingGeometry(S * 0.36, S * 0.46, 32).rotateX(-Math.PI / 2),
      glow: new THREE.PlaneGeometry(S * 1.6, S * 1.6).rotateX(-Math.PI / 2),
    };

    // 체스 시계: 내 오른쪽(-x) 탁자 위, 앞면은 판 쪽(+x)을 향하되 나를 향해 조금 돌림 (시계가 있는 배경에서만)
    this.clock = new Clock3D();
    this.clock.group.position.set(-0.445, this.tableTop, 0.05);
    this.clock.group.rotation.y = 0.55; // 숫자판(+x)이 내 쪽으로 비스듬히
    scene.add(this.clock.group);
    this.clockVisible = true;

    // 상대 캐릭터 (의자·탁자는 배경마다 다름)
    this.rig = new OpponentRig(rigScene, { color: '#5a8fd8' });
    scene.add(this.rig.root);
    const bb = new THREE.Box3().setFromObject(boardMesh);
    this.boardHalf = Math.max(Math.abs(bb.min.x), bb.max.x, Math.abs(bb.min.z), bb.max.z);
    this.rig.sitAt(new THREE.Vector3(0, 0.56, 0.66), { top: this.tableTop, radius: 0.53, board: this.boardHalf });

    // 카메라: 자리에 앉은 눈높이에서 판을 내려다봄
    // 판 전체와 맞은편 상대의 얼굴까지 한 화면에 들어오게
    this.camTarget = new THREE.Vector3(0, this.tableTop + 0.2, 0.12);
    this.camHome = { yaw: 0, pitch: 0.3, dist: 1.0 };
    this.cam = { ...this.camHome };
    this.camGoal = { ...this.camHome };

    // 배경 (사진 없이 3D로 지은 공간)
    await this.setScene(sceneId, onProgress);

    this.applyBoardRotation();
    this.bindInput();
    this.resize();
    window.addEventListener('resize', () => this.resize());
    this.ready = true;
    this.clockT = 0;
    this.renderer.setAnimationLoop(() => this.frame());
  }

  setOpponentColor(c) { if (this.rig) this.rig.setColor(c); }
  // 시간 제한이 있는 대국 + 시계가 놓이는 배경일 때만 실물 시계를 보임
  setClockVisible(v) { this.clockWanted = v; this.clockVisible = v && !!(this.sceneDef && this.sceneDef.clock); if (this.clock) this.clock.group.visible = this.clockVisible; }

  // 배경 바꾸기: 이전 배경을 치우고 새 배경을 지음
  async setScene(id, onProgress = () => {}) {
    const def = SCENES.find((x) => x.id === id && x.view3d) || SCENES[0];
    if (this.sceneDef && this.sceneDef.id === def.id && this.kit) return;
    const mod = await import(`./scenes/${def.id}.js`);
    const kit = new Kit(this, onProgress);
    const built = await mod.build(kit, { THREE, view: this, top: this.tableTop });
    // 이전 배경 치우기
    if (this.kit) { this.scene.remove(this.kit.root); this.kit.dispose(); }
    this.kit = kit; this.sceneDef = def; this.sceneBuilt = built || {};
    this.scene.add(kit.root);
    this.scene.environment = kit.envMap || null;
    this.scene.environmentIntensity = kit.envIntensity ?? 0.5;
    this.scene.background = built && built.background !== undefined ? built.background : null;
    this.scene.fog = (built && built.fog) || null;
    this.renderer.toneMappingExposure = (built && built.exposure) || 1.0;
    this.camera.far = (built && built.far) || 80; this.camera.updateProjectionMatrix();
    if (built && built.rigColorHint) this.rig.mesh.material.envMapIntensity = built.rigColorHint;
    this.setClockVisible(this.clockWanted !== undefined ? this.clockWanted : true);
    this.envT = 0;
    this.setPhoneMode(!!def.phone, built || {});
  }

  // ---------------- 휴대폰 모드 (기차 비즈니스석) ----------------
  // 3D 판·상대는 숨기고, 내 자리 눈높이에서 주위를 자유롭게 둘러봄. 체스는 손에 든 폰(DOM 판)으로 둠
  setPhoneMode(on, built) {
    this.phoneMode = on;
    this.boardGroup.visible = !on; this.rig.root.visible = !on;
    if (!on) {
      if (this.phone) { this.phone.group.removeFromParent(); }
      if (this.phoneDown) { this.phoneDown = false; this.opts.onPhoneState?.(false); }
      this.phoneAnim = null; this.resize(); return;
    }
    if (!this.phone) this.phone = new Phone3D();
    if (!this.camera.parent) this.scene.add(this.camera);
    this.eye = (built.eye || new THREE.Vector3(0, 1.2, 0)).clone();
    this.rest = built.phoneRest || { pos: new THREE.Vector3(0, 0.75, 0.5), rotY: 0 };
    this.fpHome = { yaw: 0, pitch: -0.12, fov: 55 };
    this.fp = { ...this.fpHome }; this.fpGoal = { ...this.fpHome };
    this.phoneDown = false; this.phoneAnim = null;
    this.camera.add(this.phone.group);
    this.resize();
    this.drawPhone();
  }
  setPhoneRectGetter(fn) { this.phoneRect = fn; }
  // 손에 든 폰 자세 (카메라 기준): 화면이 DOM 앱 화면과 딱 겹치게
  heldPose() {
    const el = this.renderer.domElement, vw = el.clientWidth || innerWidth, vh = el.clientHeight || innerHeight;
    let r = this.phoneRect && this.phoneRect();
    if (!r || r.width < 10) r = { left: vw * 0.32 - vh * 0.26, top: vh * 0.07, width: vh * 0.52, height: vh * 0.86 };
    this.phone.setAspect(r.width / r.height);
    const tf = 2 * Math.tan(THREE.MathUtils.degToRad(this.camera.fov) / 2);
    const d = this.phone.screenH / (r.height / vh * tf);
    const m = d * tf / vh;
    const pos = new THREE.Vector3((r.left + r.width / 2 - vw / 2) * m, -(r.top + r.height / 2 - vh / 2) * m, -d - 0.0047);
    return { pos, quat: new THREE.Quaternion() };
  }
  restPose() {
    const q2 = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), this.rest.rotY).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2));
    return { pos: this.rest.pos.clone(), quat: q2 };
  }
  putPhoneDown() {
    if (!this.phoneMode || this.phoneDown || this.phoneAnim) return;
    const g = this.phone.group; g.updateMatrixWorld(true);
    const from = { pos: g.getWorldPosition(new THREE.Vector3()), quat: g.getWorldQuaternion(new THREE.Quaternion()) };
    this.scene.attach(g);
    this.phoneDown = true; this.opts.onPhoneState?.(true);
    this.drawPhone();
    this.phoneAnim = { t: 0, dur: 0.65, from, to: () => this.restPose(), done: () => { this.phoneAnim = null; } };
  }
  pickPhoneUp() {
    if (!this.phoneMode || !this.phoneDown || this.phoneAnim) return;
    const g = this.phone.group;
    const from = { pos: g.position.clone(), quat: g.quaternion.clone() };
    this.notice = null;
    this.phoneAnim = { t: 0, dur: 0.55, from, to: () => { const h = this.heldPose(); if (!h) return this.restPose(); this.camera.updateMatrixWorld(true); return { pos: h.pos.clone().applyMatrix4(this.camera.matrixWorld), quat: this.camera.getWorldQuaternion(new THREE.Quaternion()) }; },
      done: () => { this.phoneAnim = null; this.camera.attach(g); this.phoneDown = false; this.opts.onPhoneState?.(false); } };
  }
  drawPhone() {
    if (!this.phone || !this.phoneMode) return;
    this.phone.draw({ board: this.lastBoard || [], orientation: this.orientation, lastMove: this.lastMove, check: this.check, info: this.opts.phoneInfo?.() || {}, notice: this.notice });
  }

  setActive(on) {
    this.active = on;
    if (this.renderer) this.renderer.domElement.style.display = on ? 'block' : 'none';
    if (on) this.resize();
  }

  // 3D 영역(왼쪽 판 자리)의 중앙에 판이 오도록 화면 전체 캔버스의 시점을 옮김
  setRegion(rect) { this.region = rect; this.resize(); }

  resize() {
    if (!this.renderer) return;
    const w = window.innerWidth, h = window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.renderer.domElement.style.width = w + 'px'; this.renderer.domElement.style.height = h + 'px';
    const cam = this.camera; cam.aspect = w / h;
    const R = this.region;
    if (this.phoneMode) { cam.clearViewOffset(); cam.fov = this.fp ? this.fp.fov : 55; }
    else if (R && R.width > 0) {
      // 영역 중심이 화면 중심이 되도록 view offset
      const cx = R.left + R.width / 2, cy = R.top + R.height / 2;
      cam.setViewOffset(w, h, w / 2 - cx, h / 2 - cy, w, h);
      // 영역이 좁으면 시야를 넓혀 판이 잘리지 않게
      const fitW = R.width / R.height;
      cam.fov = fitW < 1.15 ? 50 * 1.15 / Math.max(0.6, fitW) : 50;
    } else cam.clearViewOffset();
    cam.updateProjectionMatrix();
  }

  // ---------------- 좌표 ----------------
  // 판 안(boardGroup 지역 좌표)의 칸 중심
  sqLocal(sq, y = 0) {
    const f = sq.charCodeAt(0) - 97, r = Number(sq[1]) - 1;
    return new THREE.Vector3((3.5 - f) * S, this.boardY + y, (r - 3.5) * S);
  }
  localToSq(p) {
    const f = Math.round(3.5 - p.x / S), r = Math.round(p.z / S + 3.5);
    if (f < 0 || f > 7 || r < 0 || r > 7) return null;
    if (Math.abs(p.x) > 4 * S || Math.abs(p.z) > 4 * S) return null;
    return FILES[f] + (r + 1);
  }
  applyBoardRotation() {
    // 백이면 그대로(백이 -z, 내 쪽), 흑이면 180°; 판 뒤집기는 그 반대
    const mine = this.orientation === 'w' ? 0 : Math.PI;
    this.boardGroup.rotation.y = mine;
  }
  setOrientation(color) { this.orientation = color; if (this.ready) this.applyBoardRotation(); }

  // ---------------- 기물 ----------------
  makePiece(code) {
    const src = this.src[code];
    const o = src.clone();
    o.position.set(0, 0, 0);
    // 원본 방향 그대로: 백 나이트는 +z(흑 쪽), 흑 나이트는 -z(백 쪽)를 봄 — 렌더로 확인함
    o.rotation.copy(src.rotation);
    o.userData.code = code;
    this.boardGroup.add(o);
    return o;
  }

  graveSlot(color, i) {
    // 흑 기물이 잡히면 백의 오른쪽(-x), 백 기물이 잡히면 흑의 오른쪽(+x)에 두 줄로 놓음 (판 지역 좌표)
    const row = Math.floor(i / 8), col = i % 8;
    const x = (4.75 + row * 0.7) * S;
    return color === 'b' ? new THREE.Vector3(-x, 0, (-3.5 + col) * S) : new THREE.Vector3(x, 0, (3.5 - col) * S);
  }

  // board: chess.js board(), animate: [[from,to],...]
  setPosition(board, { lastMove = null, check = null, animate = null } = {}) {
    this.lastBoard = board;
    if (!this.ready) { this.pending = { board, lastMove, check, animate }; return; }
    if (this.phoneMode) {
      this.lastMove = lastMove; this.check = check;
      // 내려놓은 폰에 상대 수 알림: 화면이 켜지고 부르르 떨림
      if (this.phoneDown && animate && animate.length && this.opts.lastMoverIsOpponent?.()) { this.notice = '상대가 수를 두었어요'; this.buzz = 0.7; }
      this.drawPhone();
    }
    const next = new Map();
    for (const row of board) for (const s of row) if (s) next.set(s.square, s.color + s.type.toUpperCase());
    const moved = [];
    const anim = [...(animate || [])];
    if (this.pendingDrop) { anim.unshift([this.pendingDrop.from, this.pendingDrop.to, 'drop']); this.pendingDrop = null; }
    const captured = [];
    // 1) 움직인 기물 옮기기
    for (const [from, to, kind] of anim) {
      const p = this.pieces.get(from);
      if (!p) continue;
      this.pieces.delete(from);
      const victim = this.pieces.get(to);
      if (victim && victim.obj !== p.obj) { this.pieces.delete(to); captured.push(victim); }
      this.pieces.set(to, p);
      moved.push({ p, from, to, kind });
    }
    // 2) 나머지 맞추기 (앙파상으로 잡힌 폰, 무르기, 국면 불러오기)
    for (const [sq, p] of [...this.pieces]) {
      if (next.get(sq) === p.code) continue;
      this.pieces.delete(sq);
      if (!next.has(sq) && anim.length) captured.push(p); // 앙파상
      else if (moved.some((m) => m.p === p) && next.get(sq)) { // 프로모션: 도착 뒤 기물 바꿈
        p.promoteTo = next.get(sq); this.pieces.set(sq, p); continue;
      } else { this.boardGroup.remove(p.obj); }
    }
    for (const [sq, code] of next) {
      if (this.pieces.has(sq)) continue;
      const obj = this.makePiece(code);
      obj.position.copy(this.sqLocal(sq));
      this.pieces.set(sq, { obj, code });
    }
    // 3) 애니메이션
    for (const m of moved) {
      const to = this.sqLocal(m.to);
      const fromPos = m.p.obj.position.clone();
      const drop = m.kind === 'drop';
      const dur = drop ? 0.12 : 0.42;
      this.tween(m.p.obj, fromPos, to, dur, drop ? 0 : 0.05, () => {
        if (m.p.promoteTo) {
          this.boardGroup.remove(m.p.obj);
          const obj = this.makePiece(m.p.promoteTo); obj.position.copy(to);
          m.p.obj = obj; m.p.code = m.p.promoteTo; m.p.promoteTo = null;
        }
      });
      if (this.carry && this.carry.to === m.to) { this.carry.obj = m.p.obj; }
    }
    // 4) 잡힌 기물: 판 옆으로 치움
    this.layoutGrave(board, captured);
    this.lastMove = lastMove; this.check = check;
    this.drawMarks();
  }

  layoutGrave(board, fresh) {
    const start = { p: 8, n: 2, b: 2, r: 2, q: 1 };
    const have = { w: { p: 0, n: 0, b: 0, r: 0, q: 0 }, b: { p: 0, n: 0, b: 0, r: 0, q: 0 } };
    for (const row of board) for (const s of row) if (s && s.type !== 'k') have[s.color][s.type]++;
    const want = [];
    for (const c of ['w', 'b']) { let i = 0; for (const t of ['q', 'r', 'b', 'n', 'p']) for (let k = 0; k < Math.max(0, start[t] - have[c][t]); k++) want.push({ code: c + t.toUpperCase(), slot: this.graveSlot(c, i++) }); }
    // 기존 표시물 재사용
    const pool = this.grave; this.grave = [];
    for (const w of want) {
      let idx = fresh.findIndex((f) => f.code === w.code);
      let obj;
      if (idx >= 0) { // 방금 잡힌 기물은 칸에서 옆으로 미끄러지듯 이동
        obj = fresh.splice(idx, 1)[0].obj;
        this.tween(obj, obj.position.clone(), w.slot, 0.5, 0.08, null, 0.25);
      } else {
        idx = pool.findIndex((g) => g.code === w.code);
        if (idx >= 0) { obj = pool.splice(idx, 1)[0].obj; obj.position.copy(w.slot); }
        else { obj = this.makePiece(w.code); obj.position.copy(w.slot); }
      }
      this.grave.push({ code: w.code, obj });
    }
    for (const g of pool) this.boardGroup.remove(g.obj);
    for (const f of fresh) this.boardGroup.remove(f.obj);
  }

  tween(obj, from, to, dur, lift, done, delay = 0) {
    this.tweens = this.tweens.filter((t) => t.obj !== obj);
    this.tweens.push({ obj, from, to, dur, lift, done, t: -delay });
  }

  // ---------------- 표시 ----------------
  select(sq) { this.selected = sq; this.drawMarks(); }
  setHint(from, to) { this.hint = from ? [from, to] : null; this.drawMarks(); }

  drawMarks() {
    if (!this.ready) return;
    const G = this.markGroup;
    while (G.children.length) G.remove(G.children[0]);
    const add = (geo, mat, sq, y = 0.0008) => { const m = new THREE.Mesh(geo, mat); m.position.copy(this.sqLocal(sq, y)); m.renderOrder = 2; G.add(m); return m; };
    if (this.lastMove) { add(this.geo.sq, this.mat.last, this.lastMove[0]); add(this.geo.sq, this.mat.last, this.lastMove[1]); }
    if (this.check) add(this.geo.glow, this.mat.check, this.check, 0.001);
    if (this.selected) {
      add(this.geo.sq, this.mat.sel, this.selected, 0.0009);
      const seen = new Set();
      for (const m of this.opts.legalFrom(this.selected)) {
        if (seen.has(m.to)) continue; seen.add(m.to);
        const cap = this.pieces.has(m.to) || m.ep;
        add(cap ? this.geo.ring : this.geo.dot, this.mat.dot, m.to, 0.0012);
      }
    }
    if (this.hover && this.drag && this.drag.moved) add(this.geo.sq, this.mat.hover, this.hover, 0.001);
    if (this.hint) {
      const a = this.sqLocal(this.hint[0], 0.0015), b = this.sqLocal(this.hint[1], 0.0015);
      const arrow = makeArrow(a, b, this.mat.hint); G.add(arrow);
    }
  }

  // ---------------- 입력 ----------------
  bindInput() {
    const el = this.renderer.domElement;
    this.ray = new THREE.Raycaster();
    this.ptrs = new Map();
    el.addEventListener('pointerdown', (e) => this.onDown(e));
    window.addEventListener('pointermove', (e) => this.onMove(e));
    window.addEventListener('pointerup', (e) => this.onUp(e));
    window.addEventListener('pointercancel', (e) => this.onUp(e, true));
    el.addEventListener('wheel', (e) => { e.preventDefault(); if (this.phoneMode) { this.fpGoal.fov = clamp(this.fpGoal.fov * (1 + Math.sign(e.deltaY) * 0.06), 30, 72); return; } this.camGoal.dist = clamp(this.camGoal.dist * (1 + Math.sign(e.deltaY) * 0.08), 0.55, 1.3); }, { passive: false });
    el.addEventListener('dblclick', () => { if (this.phoneMode) this.fpGoal = { ...this.fpHome }; else this.camGoal = { ...this.camHome }; });
    el.addEventListener('contextmenu', (e) => e.preventDefault());
    el.style.touchAction = 'none';
  }

  // 화면 좌표 → 판 위 지역 좌표
  pick(x, y, yLift = 0) {
    const rect = this.renderer.domElement.getBoundingClientRect();
    const ndc = new THREE.Vector2(((x - rect.left) / rect.width) * 2 - 1, -((y - rect.top) / rect.height) * 2 + 1);
    this.ray.setFromCamera(ndc, this.camera);
    const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -(this.tableTop + this.boardY + yLift));
    const hit = new THREE.Vector3();
    if (!this.ray.ray.intersectPlane(plane, hit)) return null;
    return this.boardGroup.worldToLocal(hit);
  }

  isMine(sq) { const p = this.pieces.get(sq); return p && this.opts.canSelect(p.code[0]); }

  onDown(e) {
    if (!this.active) return;
    this.ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (this.phoneMode) {
      if (this.ptrs.size === 2) { const [p1, p2] = [...this.ptrs.values()]; this.pinch = { d: Math.hypot(p1.x - p2.x, p1.y - p2.y), fov: this.fpGoal.fov }; this.look = null; return; }
      // 내려놓은 폰을 누르면 다시 집어 듦
      if (this.phoneDown && !this.phoneAnim) {
        const rect = this.renderer.domElement.getBoundingClientRect();
        this.ray.setFromCamera(new THREE.Vector2(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1), this.camera);
        if (this.ray.intersectObject(this.phone.group, true).length) { this.pickPhoneUp(); return; }
      }
      this.look = { x: e.clientX, y: e.clientY, yaw: this.fpGoal.yaw, pitch: this.fpGoal.pitch, pid: e.pointerId };
      return;
    }
    if (this.ptrs.size === 2) { // 두 손가락: 확대·축소
      const [p1, p2] = [...this.ptrs.values()];
      this.pinch = { d: Math.hypot(p1.x - p2.x, p1.y - p2.y), dist: this.camGoal.dist };
      if (this.drag) this.cancelDrag();
      this.orbit = null; return;
    }
    if (this.promoOpen) return;
    const lp = this.pick(e.clientX, e.clientY);
    const sq = lp && this.localToSq(lp);
    if (sq && this.selected && sq !== this.selected && this.opts.legalFrom(this.selected).some((m) => m.to === sq)) {
      const from = this.selected; this.select(null); this.opts.onMove(from, sq, false); return;
    }
    if (sq && this.isMine(sq)) {
      const was = this.selected === sq;
      this.select(sq);
      this.drag = { from: sq, obj: this.pieces.get(sq).obj, x: e.clientX, y: e.clientY, moved: false, was, pid: e.pointerId };
      return;
    }
    if (sq) this.select(null);
    this.orbit = { x: e.clientX, y: e.clientY, yaw: this.camGoal.yaw, pitch: this.camGoal.pitch, pid: e.pointerId };
  }

  onMove(e) {
    if (this.ptrs.has(e.pointerId)) this.ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (this.phoneMode) {
      if (this.pinch && this.ptrs.size === 2) { const [p1, p2] = [...this.ptrs.values()]; this.fpGoal.fov = clamp(this.pinch.fov * this.pinch.d / Math.max(20, Math.hypot(p1.x - p2.x, p1.y - p2.y)), 30, 72); return; }
      const l = this.look;
      if (l && e.pointerId === l.pid) {
        const h = this.renderer.domElement.clientHeight || 600, k = this.fp.fov / 55;
        this.fpGoal.yaw = clamp(l.yaw - (e.clientX - l.x) / h * 2.4 * k, -2.5, 2.5);
        this.fpGoal.pitch = clamp(l.pitch - (e.clientY - l.y) / h * 2.0 * k, -1.25, 0.95);
      }
      return;
    }
    if (this.pinch && this.ptrs.size === 2) {
      const [p1, p2] = [...this.ptrs.values()];
      const d = Math.hypot(p1.x - p2.x, p1.y - p2.y);
      this.camGoal.dist = clamp(this.pinch.dist * this.pinch.d / Math.max(20, d), 0.55, 1.3);
      return;
    }
    const d = this.drag;
    if (d && e.pointerId === d.pid) {
      if (!d.moved && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 5) return;
      d.moved = true;
      const lp = this.pick(e.clientX, e.clientY, 0.03);
      if (lp) { d.obj.position.set(lp.x, this.boardY + 0.03, lp.z); this.tweens = this.tweens.filter((t) => t.obj !== d.obj); }
      const h = this.pick(e.clientX, e.clientY); const hs = h && this.localToSq(h);
      if (hs !== this.hover) { this.hover = hs; this.drawMarks(); }
      return;
    }
    const o = this.orbit;
    if (o && e.pointerId === o.pid) {
      const h = this.renderer.domElement.clientHeight || 600;
      this.camGoal.yaw = clamp(o.yaw - (e.clientX - o.x) / h * 2.2, -0.75, 0.75);
      this.camGoal.pitch = clamp(o.pitch + (e.clientY - o.y) / h * 1.6, 0.12, 1.25);
    }
  }

  onUp(e, cancel = false) {
    this.ptrs.delete(e.pointerId);
    if (this.ptrs.size < 2) this.pinch = null;
    if (this.phoneMode) { if (this.look && e.pointerId === this.look.pid) this.look = null; return; }
    const d = this.drag;
    if (d && e.pointerId === d.pid) {
      this.drag = null; this.hover = null;
      if (!d.moved) { if (d.was) this.select(null); return; }
      const lp = !cancel && this.pick(e.clientX, e.clientY); const to = lp && this.localToSq(lp);
      if (to && to !== d.from && this.opts.legalFrom(d.from).some((m) => m.to === to)) {
        this.pendingDrop = { from: d.from, to };
        this.select(null);
        this.opts.onMove(d.from, to, true);
      } else {
        this.tween(d.obj, d.obj.position.clone(), this.sqLocal(d.from), 0.15, 0);
        if (to && to !== d.from) this.opts.onIllegal?.();
        this.drawMarks();
      }
      return;
    }
    if (this.orbit && e.pointerId === this.orbit.pid) this.orbit = null;
  }

  framePhone(dt) {
    const f = this.fp, g = this.fpGoal, s = 1 - Math.exp(-dt * 9);
    f.yaw += (g.yaw - f.yaw) * s; f.pitch += (g.pitch - f.pitch) * s;
    if (Math.abs(g.fov - f.fov) > 0.01) { f.fov += (g.fov - f.fov) * s; this.camera.fov = f.fov; this.camera.updateProjectionMatrix(); }
    const cam = this.camera;
    cam.position.copy(this.eye);
    const dir = new THREE.Vector3(Math.sin(f.yaw) * Math.cos(f.pitch), Math.sin(f.pitch), Math.cos(f.yaw) * Math.cos(f.pitch));
    cam.lookAt(cam.position.clone().add(dir));
    // 배경 움직임 (기차 흔들림은 배경 쪽에서 카메라를 살짝 흔듦)
    if (this.kit) { this.envT += dt; for (const fn of this.kit.updaters) fn(dt, this.envT, cam); }
    cam.updateMatrixWorld(true);
    const ph = this.phone, pg = ph.group;
    if (this.phoneAnim) {
      const a = this.phoneAnim; a.t += dt; const k = Math.min(1, a.t / a.dur), e = easeInOut(k);
      const to = a.to();
      if (pg.parent !== this.scene) this.scene.attach(pg);
      pg.position.lerpVectors(a.from.pos, to.pos, e); pg.position.y += Math.sin(Math.PI * k) * 0.05;
      pg.quaternion.slerpQuaternions(a.from.quat, to.quat, e);
      if (k >= 1) a.done();
    } else if (!this.phoneDown) {
      const h = this.heldPose();
      if (h) { pg.position.copy(h.pos); pg.quaternion.copy(h.quat); }
    } else {
      const r = this.restPose(); pg.position.copy(r.pos); pg.quaternion.copy(r.quat);
      if (this.buzz > 0) { this.buzz -= dt; pg.position.x += Math.sin(this.envT * 90) * 0.0015; pg.rotation.z += Math.sin(this.envT * 70) * 0.01; }
    }
    // 내려놓았을 때 시계 숫자가 흐르도록 1초마다 화면을 다시 그림
    if (this.phoneDown) { this.phoneT = (this.phoneT || 0) + dt; if (this.phoneT > 1) { this.phoneT = 0; this.drawPhone(); } }
    this.renderer.render(this.scene, cam);
  }

  cancelDrag() { const d = this.drag; if (!d) return; this.drag = null; this.tween(d.obj, d.obj.position.clone(), this.sqLocal(d.from), 0.15, 0); }

  // ---------------- 프로모션 선택창 (HTML) ----------------
  askPromotion(sq, color) {
    return new Promise((resolve) => {
      let box = this.container.querySelector('.promo3d');
      if (!box) { box = document.createElement('div'); box.className = 'promo3d'; this.container.appendChild(box); }
      box.innerHTML = '<div class="promo3d-title">프로모션할 기물을 고르세요</div><div class="promo3d-row"></div>';
      const row = box.querySelector('.promo3d-row');
      const R = this.region; if (R) { box.style.left = (R.left + R.width / 2) + 'px'; box.style.top = (R.top + R.height / 2) + 'px'; }
      this.promoOpen = true; box.hidden = false;
      const close = (v) => { box.hidden = true; this.promoOpen = false; resolve(v); };
      for (const p of ['q', 'r', 'b', 'n']) {
        const b = document.createElement('button'); b.className = 'promo-choice3d'; b.dataset.piece = p;
        b.style.backgroundImage = `url(/pieces/${color}${p.toUpperCase()}.svg)`;
        b.setAttribute('aria-label', { q: '퀸', r: '룩', b: '비숍', n: '나이트' }[p]);
        b.onclick = () => close(p); row.appendChild(b);
      }
      const cancel = document.createElement('button'); cancel.className = 'promo3d-cancel'; cancel.textContent = '취소'; cancel.onclick = () => close(null);
      box.appendChild(cancel);
    });
  }

  // ---------------- 상대 손동작 ----------------
  // 상대가 둘 수: 손을 출발 칸으로 뻗음 → (호출한 쪽이 수를 적용하면) 기물을 들고 도착 칸으로 → 돌아와 시계 누름
  async opponentReach(from, to) {
    if (!this.ready || !this.active) return;
    const side = this.handSide(from);
    const piece = this.pieces.get(from);
    // 손끝 높이: 기물 머리, 단 최소 6.8cm (손가락을 눕혀도 뒤 칸 킹 머리를 스치지 않는 높이 — 자동 검사로 확인)
    const h = Math.max(piece ? this.pieceH[piece.code] + 0.004 : 0.06, 0.068);
    const p = this.boardGroup.localToWorld(this.sqLocal(from, h)); // 손끝을 기물 머리에
    this.rig.unfollow('L'); this.rig.unfollow('R');
    await this.rig.moveHand(side, p, 0.32, true);
    this.carryH = h;
    this.carry = { to, side };
  }
  handSide(sq) { const w = this.boardGroup.localToWorld(this.sqLocal(sq)); return w.x >= 0 ? 'R' : 'L'; }

  // 상대 수가 판에 적용된 직후 호출: 손이 기물을 따라가고, 끝나면 시계를 누르고 쉬는 자세로
  async opponentFinish(pressClock) {
    const c = this.carry; this.carry = null;
    if (!c || !this.ready) return;
    if (c.obj) this.rig.follow(c.side, c.obj, this.carryH || 0.06);
    await sleep(440);
    this.rig.unfollow(c.side);
    const rig = this.rig;
    if (pressClock && this.clockVisible) {
      const btn = this.clock.buttons.far.g.getWorldPosition(new THREE.Vector3()); btn.y += 0.012; // 손끝이 버튼 윗면에
      await rig.moveHand('L', btn, 0.3, true);
      this.clock.press('far');
      await rig.moveHand('L', rig.hands.L.rest, 0.3);
      if (c.side === 'R') await rig.moveHand('R', rig.hands.R.rest, 0.25);
    } else await rig.moveHand(c.side, rig.hands[c.side].rest, 0.3);
  }

  // 상대 수가 취소되면(무르기·새 대국·대국 종료) 손을 거둠
  cancelOpponent() { this.carry = null; if (this.rig) this.rig.reset(); }

  myClockPress() { if (this.clockVisible && this.clock) this.clock.press('near'); }

  // ---------------- 매 프레임 ----------------
  frame() {
    if (!this.active) return;
    const now = performance.now(), dt = Math.min(0.2, this.lastT ? (now - this.lastT) / 1000 : 0.016); this.lastT = now;
    // 기물 이동
    for (const t of this.tweens) {
      t.t += dt;
      if (t.t < 0) continue;
      const k = Math.min(1, t.t / t.dur), e = easeInOut(k);
      t.obj.position.lerpVectors(t.from, t.to, e);
      t.obj.position.y += Math.sin(Math.PI * k) * t.lift;
      if (k >= 1) { t.end = true; t.done?.(); }
    }
    this.tweens = this.tweens.filter((t) => !t.end);
    if (this.phoneMode) { this.framePhone(dt); return; }
    // 카메라 (부드럽게 따라감)
    const c = this.cam, g = this.camGoal, s = 1 - Math.exp(-dt * 10);
    c.yaw += (g.yaw - c.yaw) * s; c.pitch += (g.pitch - c.pitch) * s; c.dist += (g.dist - c.dist) * s;
    const T = this.camTarget;
    const cp = Math.cos(c.pitch) * c.dist;
    this.camera.position.set(T.x - Math.sin(c.yaw) * cp, T.y + Math.sin(c.pitch) * c.dist, T.z - Math.cos(c.yaw) * cp);
    this.camera.lookAt(T);
    // 시계 표시
    if (this.clockVisible) {
      const info = this.opts.clockInfo?.();
      if (info) this.clock.setDisplay(info.near, info.far, info.running, info.lowNear, info.lowFar);
      this.clock.update(dt);
    }
    this.rig.update(dt, { thinking: !!this.opts.isThinking?.() });
    if (this.kit) { this.envT += dt; for (const fn of this.kit.updaters) fn(dt, this.envT, this.camera); }
    this.renderer.render(this.scene, this.camera);
  }
}

// ---------- 도우미 ----------
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function radialTex(color) {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const x = c.getContext('2d'); const g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, color); g.addColorStop(1, 'rgba(0,0,0,0)');
  x.fillStyle = g; x.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

function makeArrow(a, b, mat) {
  const dir = b.clone().sub(a); const len = dir.length();
  const w = S * 0.22, hw = S * 0.48, hl = S * 0.55, L = len - S * 0.25;
  const sh = new THREE.Shape();
  sh.moveTo(0, -w / 2); sh.lineTo(L - hl, -w / 2); sh.lineTo(L - hl, -hw / 2); sh.lineTo(L, 0); sh.lineTo(L - hl, hw / 2); sh.lineTo(L - hl, w / 2); sh.lineTo(0, w / 2); sh.closePath();
  const geo = new THREE.ShapeGeometry(sh); geo.rotateX(-Math.PI / 2);
  const m = new THREE.Mesh(geo, mat); m.position.copy(a);
  m.rotation.y = Math.atan2(-dir.z, dir.x);
  m.renderOrder = 3; return m;
}
