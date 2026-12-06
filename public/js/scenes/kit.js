// 배경(장면) 만들기 공통 도구 — 모든 배경은 사진 없이 3D 모델·PBR 재질·코드로 지은 공간
//   모델: Poly Haven(CC0) GLB, 재질: Poly Haven PBR 텍스처(색·노멀·AO/거칠기/금속), 하늘·물·빛: 셰이더와 코드
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { aim } from '../rig.js';
import { Sky } from 'three/addons/objects/Sky.js';

export const TABLE_TOP = 0.7628;    // 모든 배경에서 대국 탁자 윗면 높이 (판·상대 팔 동작 기준)

// 텍스처 실제 크기(m) — 바닥·벽에 실제 크기대로 깔리게
const TEX_SIZE = {
  red_brick_03: 1, herringbone_parquet: 3.4, marble_01: 1.5, plaster_grey_04: 1.5, dark_wood: 2, concrete_pavement: 1.8, asphalt_02: 3,
  painted_plaster_wall: 2, beige_wall_001: 3, white_stucco: 2, brick_wall_02: 2, wood_floor: 1.7, oak_veneer_01: 1.83,
  snow_02: 2, bark_brown_02: 1, rustic_stone_wall: 1.52, brown_planks_05: 1, forest_ground_04: 3.15, forest_leaves_02: 3, coast_sand_01: 6,
  cobblestone_floor_01: 1, roof_slates_02: 3, grass_ground: 2.5, rock_ground: 1.5, oak_wood_planks: 1.2,
};

export class Kit {
  constructor(view, onProgress = () => {}) {
    this.v = view;
    this.renderer = view.renderer;
    this.quality = view.quality;
    this.root = new THREE.Group(); this.root.name = 'scene-env';
    this.updaters = [];
    this.disposables = [];
    this.loading = 0; this.loaded = 0; this.onProgress = onProgress;
    this.gltf = new GLTFLoader(); this.gltf.setMeshoptDecoder(MeshoptDecoder);
    this.tl = new THREE.TextureLoader();
    this.cache = view._modelCache || (view._modelCache = new Map());
    this.texCache = view._texCache || (view._texCache = new Map());
    this.maxAniso = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
  }
  track(p) { this.loading++; this.onProgress(this.loaded / this.loading); return p.finally(() => { this.loaded++; this.onProgress(this.loaded / this.loading); }); }
  add(...objs) { for (const o of objs) this.root.add(o); return objs[0]; }
  onUpdate(fn) { this.updaters.push(fn); }

  // ---------- 모델 ----------
  async model(name, { shadow = true, receive = true } = {}) {
    if (!this.cache.has(name)) this.cache.set(name, this.track(this.gltf.loadAsync(`/assets/models/${name}.glb`)).then((g) => g.scene));
    const src = await this.cache.get(name);
    const o = src.clone(true);
    o.traverse((m) => { if (m.isMesh) { m.castShadow = shadow && !!this.quality.shadows; m.receiveShadow = receive; } });
    return o;
  }
  // 바닥에 놓기: 모델의 바닥(min.y)을 y에 맞추고, 원하면 높이·폭에 맞춰 크기 조절
  place(o, { x = 0, y = 0, z = 0, ry = 0, scale = 1, height = null, width = null } = {}) {
    o.rotation.y = ry; o.scale.setScalar(scale); o.position.set(0, 0, 0); o.updateMatrixWorld(true);
    let bb = new THREE.Box3().setFromObject(o);
    if (height) { o.scale.multiplyScalar(height / (bb.max.y - bb.min.y)); o.updateMatrixWorld(true); bb = new THREE.Box3().setFromObject(o); }
    if (width) { o.scale.multiplyScalar(width / Math.max(bb.max.x - bb.min.x, bb.max.z - bb.min.z)); o.updateMatrixWorld(true); bb = new THREE.Box3().setFromObject(o); }
    const cx = (bb.min.x + bb.max.x) / 2, cz = (bb.min.z + bb.max.z) / 2;
    o.position.set(x - cx, y - bb.min.y, z - cz);
    this.root.add(o);
    return o;
  }
  box3(o) { o.updateMatrixWorld(true); return new THREE.Box3().setFromObject(o); }

  // ---------- 재질 ----------
  tex(url, srgb) {
    const key = url + (srgb ? '|s' : '');
    if (!this.texCache.has(key)) {
      const t = this.tl.load(url, undefined, undefined, () => {});
      this.track(new Promise((res) => { const c = () => (t.image ? res() : setTimeout(c, 30)); c(); }));
      t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = this.maxAniso;
      if (srgb) t.colorSpace = THREE.SRGBColorSpace;
      this.texCache.set(key, t);
    }
    return this.texCache.get(key);
  }
  // id: Poly Haven 재질 이름. UV는 미터 단위로 만들고 재질 크기로 나눔(1/size)
  mat(id, opts = {}) {
    const size = opts.size || TEX_SIZE[id] || 2;
    const m = new THREE.MeshStandardMaterial({
      map: this.tex(`/assets/tex/${id}_diff.webp`, true),
      normalMap: this.tex(`/assets/tex/${id}_nor.webp`, false),
      roughnessMap: this.tex(`/assets/tex/${id}_arm.webp`, false),
      aoMap: this.tex(`/assets/tex/${id}_arm.webp`, false),
      metalness: opts.metalness ?? 0, roughness: opts.roughness ?? 1, color: opts.color ?? 0xffffff,
    });
    m.userData.size = size;
    if (opts.normalScale) m.normalScale.setScalar(opts.normalScale);
    if (opts.aoIntensity != null) m.aoMapIntensity = opts.aoIntensity;
    if (opts.envIntensity != null) m.envMapIntensity = opts.envIntensity;
    return m;
  }
  // UV를 미터 단위로 다시 매김 (재질 크기에 맞게 반복)
  uvWorld(geo, size, axes) {
    const pos = geo.attributes.position, nrm = geo.attributes.normal, uv = geo.attributes.uv;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      let u, v;
      if (axes) { u = [x, y, z][axes[0]]; v = [x, y, z][axes[1]]; }
      else {
        const nx = Math.abs(nrm.getX(i)), ny = Math.abs(nrm.getY(i)), nz = Math.abs(nrm.getZ(i));
        if (ny >= nx && ny >= nz) { u = x; v = z; } else if (nx >= nz) { u = z; v = y; } else { u = x; v = y; }
      }
      uv.setXY(i, u / size, v / size);
    }
    uv.needsUpdate = true;
    return geo;
  }
  box(w, h, d, mat, { x = 0, y = 0, z = 0, ry = 0, shadow = true, receive = true } = {}) {
    const g = new THREE.BoxGeometry(w, h, d);
    if (mat.userData.size) { g.translate(x, y + h / 2, z); this.uvWorld(g, mat.userData.size); g.translate(-x, -(y + h / 2), -z); }
    const m = new THREE.Mesh(g, mat);
    m.position.set(x, y + h / 2, z); m.rotation.y = ry;
    m.castShadow = shadow && !!this.quality.shadows; m.receiveShadow = receive;
    this.root.add(m); return m;
  }
  // 바닥·천장 (xz 평면)
  floor(x0, x1, z0, z1, y, mat, { down = false } = {}) {
    const g = new THREE.PlaneGeometry(x1 - x0, z1 - z0); g.rotateX(down ? Math.PI / 2 : -Math.PI / 2); g.translate((x0 + x1) / 2, y, (z0 + z1) / 2);
    if (mat.userData.size) this.uvWorld(g, mat.userData.size, [0, 2]);
    const m = new THREE.Mesh(g, mat); m.receiveShadow = true; this.root.add(m); return m;
  }
  // 벽: 두 점(a→b, 바닥 xz) 사이 세로면, 창·문 구멍 [{u0,u1,v0,v1}] (u: a에서부터 거리, v: 높이)
  wall(ax, az, bx, bz, y0, y1, mat, holes = [], { thick = 0 } = {}) {
    const len = Math.hypot(bx - ax, bz - az);
    const sh = new THREE.Shape();
    sh.moveTo(0, y0); sh.lineTo(len, y0); sh.lineTo(len, y1); sh.lineTo(0, y1); sh.closePath();
    for (const h of holes) { const p = new THREE.Path(); p.moveTo(h.u0, h.v0); p.lineTo(h.u0, h.v1); p.lineTo(h.u1, h.v1); p.lineTo(h.u1, h.v0); p.closePath(); sh.holes.push(p); }
    const g = new THREE.ShapeGeometry(sh);
    if (mat.userData.size) this.uvWorld(g, mat.userData.size, [0, 1]);
    const m = new THREE.Mesh(g, mat);
    m.position.set(ax, 0, az);
    m.rotation.y = -Math.atan2(bz - az, bx - ax);
    m.receiveShadow = true; m.castShadow = !!this.quality.shadows;
    this.root.add(m);
    return m;
  }
  glass({ tint = 0xbfd7e6, opacity = 0.14, rough = 0.05 } = {}) {
    return new THREE.MeshStandardMaterial({ color: tint, metalness: 0.0, roughness: rough, transparent: true, opacity, envMapIntensity: 1.6, depthWrite: false, side: THREE.DoubleSide });
  }
  color(c, rough = 0.6, metal = 0, extra = {}) { return new THREE.MeshStandardMaterial({ color: c, roughness: rough, metalness: metal, ...extra }); }

  // ---------- 빛·환경 ----------
  // 반사용 환경광: 사진 없이 코드로 만든 방(RoomEnvironment) 또는 이 장면의 하늘에서
  envRoom(intensity = 0.4) {
    const pm = new THREE.PMREMGenerator(this.renderer);
    const rt = pm.fromScene(new RoomEnvironment(), 0.04);
    pm.dispose();
    this.disposables.push(rt);
    this.envMap = rt.texture; this.envIntensity = intensity;
  }
  envFrom(scene, intensity = 1) {
    const pm = new THREE.PMREMGenerator(this.renderer);
    const rt = pm.fromScene(scene, 0.02);
    pm.dispose();
    this.disposables.push(rt);
    this.envMap = rt.texture; this.envIntensity = intensity;
  }
  // 대국 탁자를 비추며 그림자를 만드는 주 조명
  keyLight(light, target = new THREE.Vector3(0, TABLE_TOP, 0)) {
    light.castShadow = !!this.quality.shadows;
    if (light.castShadow) {
      const s = this.quality.shadowSize || 1024;
      light.shadow.mapSize.set(s, s); light.shadow.bias = -0.0004; light.shadow.normalBias = 0.012;
      if (light.isDirectionalLight) { const c = light.shadow.camera; c.left = -3.5; c.right = 3.5; c.top = 3.5; c.bottom = -3.5; c.near = 0.5; c.far = 30; }
      else { light.shadow.radius = 4; light.shadow.camera.near = 0.2; light.shadow.camera.far = 8; }
    }
    if (light.target) { light.target.position.copy(target); this.root.add(light.target); }
    this.root.add(light);
    return light;
  }
  // 하늘 돔 (위·지평선·아래 색 그라데이션), 사진 없이
  skyDome({ top = 0x8fa6b8, horizon = 0xd6dde3, bottom = 0x9aa3a8, radius = 300, exponent = 0.6 } = {}) {
    const mat = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: { top: { value: new THREE.Color(top) }, horizon: { value: new THREE.Color(horizon) }, bottom: { value: new THREE.Color(bottom) }, ex: { value: exponent } },
      vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: 'uniform vec3 top; uniform vec3 horizon; uniform vec3 bottom; uniform float ex; varying vec3 vP; void main(){ float h = vP.y; vec3 c = h > 0.0 ? mix(horizon, top, pow(h, ex)) : mix(horizon, bottom, pow(-h, 0.5)); gl_FragColor = vec4(c,1.0);\n#include <colorspace_fragment>\n}',
    });
    const m = new THREE.Mesh(new THREE.SphereGeometry(radius, 32, 16), mat);
    m.frustumCulled = false; m.renderOrder = -10;
    this.root.add(m); return m;
  }

  // 건물 한 채: 벽 재질 + 층마다 창(유리·창틀·창턱) + 1층 상점(유리·차양·간판)
  //   front: 건물 앞면이 보는 방향(라디안, 0 = +z). x,z = 앞면 가운데 바닥
  building({ x, y = 0, z, front = 0, w = 10, d = 8, floors = 5, floorH = 3.2, wall, win = {}, shop = null, roof = 0x5b5f63, lit = 0 }) {
    const g = new THREE.Group();
    const h = floors * floorH + (shop ? 1.0 : 0);
    const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wall);
    body.position.set(0, h / 2, -d / 2);
    if (wall.userData.size) { body.geometry.translate(0, h / 2, -d / 2); this.uvWorld(body.geometry, wall.userData.size); body.geometry.translate(0, -h / 2, d / 2); }
    body.receiveShadow = true; g.add(body);
    const cornice = new THREE.Mesh(new THREE.BoxGeometry(w + 0.3, 0.35, 0.5), this.color(win.cornice ?? 0xd8d2c6, 0.8)); cornice.position.set(0, h - 0.2, 0.1); g.add(cornice);
    const roofM = new THREE.Mesh(new THREE.BoxGeometry(w, 0.3, d), this.color(roof, 0.9)); roofM.position.set(0, h + 0.15, -d / 2); g.add(roofM);
    // 창: 유리(어두운 반사) + 흰 창틀 + 창턱, 몇 개는 불 켜진 방
    const cols = Math.max(2, Math.floor(w / (win.pitch || 2.2)));
    const ww = win.w || 1.1, wh = win.h || 1.6;
    const glassM = new THREE.MeshStandardMaterial({ color: win.glass ?? 0x2b3440, roughness: 0.08, metalness: 0.4, envMapIntensity: 1.2 });
    const litM = new THREE.MeshStandardMaterial({ color: 0x1a1610, emissive: new THREE.Color(win.litColor ?? 0xffd08a), emissiveIntensity: win.litI ?? 0.9, roughness: 0.3 });
    const frameM = this.color(win.frame ?? 0xf1ede6, 0.6);
    const f0 = shop ? 1 : 0;
    const panes = [], frames = [];
    for (let fl = f0; fl < floors; fl++) for (let c = 0; c < cols; c++) {
      const cx = -w / 2 + (c + 0.5) * (w / cols), cy = (shop ? 1.0 : 0) + fl * floorH + floorH * 0.55;
      panes.push([cx, cy, Math.random() < lit]);
      frames.push([cx, cy]);
    }
    const paneG = new THREE.BoxGeometry(ww, wh, 0.05);
    const pick = (onlyLit) => panes.filter((p) => p[2] === onlyLit);
    for (const [isLit, mat] of [[false, glassM], [true, litM]]) {
      const list = pick(isLit); if (!list.length) continue;
      const im = new THREE.InstancedMesh(paneG, mat, list.length);
      list.forEach(([cx, cy], i) => im.setMatrixAt(i, new THREE.Matrix4().makeTranslation(cx, cy, 0.02)));
      g.add(im);
    }
    const fr = [new THREE.BoxGeometry(ww + 0.16, 0.08, 0.12), new THREE.BoxGeometry(0.08, wh + 0.16, 0.12), new THREE.BoxGeometry(ww + 0.3, 0.1, 0.22)];
    const fim = new THREE.InstancedMesh(fr[0], frameM, frames.length * 2), sim = new THREE.InstancedMesh(fr[1], frameM, frames.length * 3), lim = new THREE.InstancedMesh(fr[2], frameM, frames.length);
    frames.forEach(([cx, cy], i) => {
      fim.setMatrixAt(i * 2, new THREE.Matrix4().makeTranslation(cx, cy + wh / 2 + 0.04, 0.05));
      fim.setMatrixAt(i * 2 + 1, new THREE.Matrix4().makeTranslation(cx, cy - wh / 2 - 0.04, 0.05));
      sim.setMatrixAt(i * 3, new THREE.Matrix4().makeTranslation(cx - ww / 2 - 0.04, cy, 0.05));
      sim.setMatrixAt(i * 3 + 1, new THREE.Matrix4().makeTranslation(cx + ww / 2 + 0.04, cy, 0.05));
      sim.setMatrixAt(i * 3 + 2, new THREE.Matrix4().makeTranslation(cx, cy, 0.05));
      lim.setMatrixAt(i, new THREE.Matrix4().makeTranslation(cx, cy - wh / 2 - 0.12, 0.1));
    });
    g.add(fim, sim, lim);
    // 1층 상점
    if (shop) {
      const sh = floorH + 1.0;
      // 가게 안: 진열대·조명·손님 실루엣을 그린 그림 (유리 너머로 보임)
      const inC = new THREE.Color(shop.inside ?? 0xffc98a);
      const inT = this.canvasTex(256, 128, (c, W, H) => {
        const g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, `rgb(${inC.r * 200 | 0},${inC.g * 200 | 0},${inC.b * 200 | 0})`); g.addColorStop(1, `rgb(${inC.r * 70 | 0},${inC.g * 70 | 0},${inC.b * 70 | 0})`);
        c.fillStyle = g; c.fillRect(0, 0, W, H);
        for (let i = 0; i < 5; i++) { c.fillStyle = `rgba(255,255,240,${0.5 + Math.random() * 0.4})`; c.fillRect(20 + i * 50, 6, 26, 4); }
        for (let r = 0; r < 3; r++) { c.fillStyle = 'rgba(40,30,25,0.75)'; c.fillRect(10, 34 + r * 28, W * 0.42, 4); c.fillRect(W * 0.55, 34 + r * 28, W * 0.4, 4); for (let i = 0; i < 18; i++) { c.fillStyle = `hsl(${Math.random() * 360},45%,${35 + Math.random() * 30}%)`; const x = (i < 9 ? 12 : W * 0.55 - 90) + i * 11, hh = 8 + Math.random() * 10; c.fillRect(x, 34 + r * 28 - hh, 8, hh); } }
        for (let i = 0; i < 2; i++) { c.fillStyle = 'rgba(20,16,14,0.85)'; const x = 60 + Math.random() * 140; c.beginPath(); c.arc(x, 70, 9, 0, 7); c.fill(); c.fillRect(x - 11, 79, 22, 50); }
      });
      const sg = new THREE.Mesh(new THREE.BoxGeometry(w - 1.2, sh - 1.2, 0.05), new THREE.MeshStandardMaterial({ color: 0x111111, emissive: new THREE.Color(0xffffff), emissiveMap: inT, emissiveIntensity: (shop.insideI ?? 0.25) * 2.2, roughness: 0.08, metalness: 0.5 }));
      sg.position.set(0, 0.2 + (sh - 1.2) / 2, 0.03); g.add(sg);
      const aw = new THREE.Mesh(new THREE.BoxGeometry(w - 0.8, 0.08, 1.3), this.color(shop.awning ?? 0x7a2e2a, 0.85)); aw.position.set(0, sh - 0.75, 0.65); aw.rotation.x = 0.22; g.add(aw);
      if (shop.sign) {
        const t = this.canvasTex(1024, 160, (c, W, H) => { c.fillStyle = shop.signBg || '#1d1a17'; c.fillRect(0, 0, W, H); c.fillStyle = shop.signFg || '#f2d7a0'; c.font = '700 92px Georgia, "Noto Sans KR", serif'; c.textAlign = 'center'; c.fillText(shop.sign, W / 2, 112); });
        const sgn = new THREE.Mesh(new THREE.PlaneGeometry(w - 1.6, (w - 1.6) * 160 / 1024), new THREE.MeshStandardMaterial({ map: t, emissive: new THREE.Color(0xffffff), emissiveMap: t, emissiveIntensity: shop.signGlow ?? 0.3 }));
        sgn.position.set(0, sh - 0.3, 0.06); g.add(sgn);
      }
    }
    g.position.set(x, y, z); g.rotation.y = front;
    this.root.add(g);
    return g;
  }

  // ---------- 하늘·바다·자연 (사진 없이 셰이더와 코드로) ----------
  // 대기 산란 하늘: 해 높이(elev, 도)·방위(az, 도, 0 = +z 앞쪽)를 바꾸면 노을까지 자연스럽게
  sky({ elev = 30, az = 0, turbidity = 4, rayleigh = 1.6, mie = 0.004, mieG = 0.82, scale = 1500 } = {}) {
    const sky = new Sky(); sky.scale.setScalar(scale);
    const u = sky.material.uniforms;
    u.turbidity.value = turbidity; u.rayleigh.value = rayleigh; u.mieCoefficient.value = mie; u.mieDirectionalG.value = mieG;
    const sun = new THREE.Vector3();
    const set = (e, a) => { sun.setFromSphericalCoords(1, THREE.MathUtils.degToRad(90 - e), THREE.MathUtils.degToRad(a)); u.sunPosition.value.copy(sun); };
    set(elev, az);
    sky.frustumCulled = false;
    this.root.add(sky);
    return { sky, sun, set };
  }
  // 하늘을 환경광(반사)으로: 하늘만 따로 담은 장면에서 PMREM
  envFromSky(skyObj, intensity = 1) {
    const sc = new THREE.Scene();
    const c = new Sky(); c.scale.setScalar(4000);
    for (const k of Object.keys(skyObj.sky.material.uniforms)) { const v = skyObj.sky.material.uniforms[k].value; c.material.uniforms[k].value = v && v.clone ? v.clone() : v; }
    sc.add(c);
    if (this._envRT) this._envRT.dispose();
    const pm = new THREE.PMREMGenerator(this.renderer);
    this._envRT = pm.fromScene(sc, 0, 0.1, 5000);
    pm.dispose();
    this.envMap = this._envRT.texture; this.envIntensity = intensity;
    if (!this.disposables.includes(this._envRT)) this.disposables.push(this._envRT);
    return this.envMap;
  }
  // 바다: 거리에 따른 색(얕은 곳→깊은 곳), 움직이는 물결 반짝임, 해변 쪽 부서지는 파도 거품
  //   shore: 해변선이 놓인 z(이보다 작은 z는 모래), 바다는 +z 쪽으로 펼쳐짐 (dir로 회전 가능)
  ocean({ y = 0, size = 6000, cx = 0, cz = 0, shoreZ = -1e9, deep = 0x0b3d5c, shallow = 0x2aa6a8, sky = 0x9cc6e6, foam = true, night = 0, waveScale = 1, rotY = 0, drift = [0, 0], glint = 220 } = {}) {
    const mat = new THREE.ShaderMaterial({
      transparent: false, fog: true,
      uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {
        time: { value: 0 }, sunDir: { value: new THREE.Vector3(0, 0.5, 1).normalize() }, sunColor: { value: new THREE.Color(1, 0.95, 0.85) },
        deep: { value: new THREE.Color(deep) }, shallow: { value: new THREE.Color(shallow) }, skyC: { value: new THREE.Color(sky) },
        shoreZ: { value: shoreZ }, foamOn: { value: foam ? 1 : 0 }, night: { value: night }, waveScale: { value: waveScale }, flow: { value: new THREE.Vector2() }, glint: { value: glint },
      }]),
      vertexShader: `varying vec3 vW; varying vec3 vL;
        #include <fog_pars_vertex>
        void main(){ vec4 w = modelMatrix * vec4(position,1.0); vW = w.xyz; vL = position; vec4 mvPosition = viewMatrix * w; gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
        }`,
      fragmentShader: `uniform float time; uniform vec3 sunDir; uniform vec3 sunColor; uniform vec3 deep; uniform vec3 shallow; uniform vec3 skyC; uniform float shoreZ; uniform float foamOn; uniform float night; uniform float waveScale; uniform vec2 flow; uniform float glint;
        varying vec3 vW; varying vec3 vL;
        #include <fog_pars_fragment>
        float h(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
        float n2(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x), mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x), f.y); }
        vec3 waveN(vec2 p){
          float t = time; vec2 g = vec2(0.0);
          vec2 d1 = normalize(vec2(0.3,1.0)), d2 = normalize(vec2(-0.7,0.6)), d3 = normalize(vec2(0.9,0.2)), d4 = normalize(vec2(-0.2,-1.0));
          g += d1 * cos(dot(d1,p)*0.21*waveScale + t*0.9) * 0.6;
          g += d2 * cos(dot(d2,p)*0.43*waveScale + t*1.3) * 0.35;
          g += d3 * cos(dot(d3,p)*0.97*waveScale + t*1.9) * 0.2;
          g += d4 * cos(dot(d4,p)*2.1*waveScale + t*2.7) * 0.1;
          float nn = n2(p*0.35 + t*0.15) - 0.5; g += vec2(nn, -nn)*0.4;
          return normalize(vec3(-g.x*0.12, 1.0, -g.y*0.12));
        }
        void main(){
          vec3 V = normalize(cameraPosition - vW);
          vec3 N = waveN(vW.xz + flow);
          float dist = length(vW.xz - cameraPosition.xz);
          N = normalize(mix(N, vec3(0,1,0), clamp(dist/2500.0, 0.0, 0.85)));
          float fres = pow(1.0 - max(dot(N, V), 0.0), 4.0) * 0.85 + 0.04;
          float dshore = vL.y > -1e8 ? (vW.z - shoreZ) : 1000.0;
          vec3 water = mix(shallow, deep, clamp(dshore / 90.0, 0.0, 1.0));
          vec3 R = reflect(-V, N);
          vec3 refl = mix(skyC, skyC*1.15, clamp(R.y,0.0,1.0));
          vec3 col = mix(water, refl, fres) * mix(1.0, 0.25, night);
          float spec = pow(max(dot(R, sunDir), 0.0), glint) * 3.5 + pow(max(dot(R, sunDir), 0.0), 18.0) * 0.12;
          col += sunColor * spec;
          if (foamOn > 0.5) {
            float fz = dshore;
            float wave = fract(time*0.09 + fz*0.012);
            float band = smoothstep(0.0, 6.0, fz) * (1.0 - smoothstep(6.0, 40.0, fz));
            float lines = smoothstep(0.86, 0.98, sin(fz*0.25 - time*1.1 + n2(vW.xz*0.08)*3.0)) * band;
            float edge = 1.0 - smoothstep(0.0, 5.0, fz);
            float fn = n2(vW.xz*0.6 + time*0.3);
            col = mix(col, vec3(0.95,0.97,0.98), clamp((lines*0.8 + edge*0.9) * fn * 1.4, 0.0, 0.92));
          }
          gl_FragColor = vec4(col, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
          #include <fog_fragment>
        }`,
    });
    const g = new THREE.PlaneGeometry(size, size, 1, 1); g.rotateX(-Math.PI / 2);
    const m = new THREE.Mesh(g, mat); m.position.set(cx, y, cz); m.rotation.y = rotY; m.receiveShadow = false;
    this.root.add(m);
    this.onUpdate((dt, t) => { mat.uniforms.time.value = t; mat.uniforms.flow.value.x += drift[0] * dt; mat.uniforms.flow.value.y += drift[1] * dt; });
    return m;
  }
  // 야자수: 휜 줄기(마디 무늬) + 깃 모양 잎
  palm({ x, y = 0, z, h = 10, lean = 0.12, dir = Math.random() * 6.28, fronds = 11 }) {
    const g = new THREE.Group();
    if (!this._palmMats) {
      const bark = this.canvasTex(64, 256, (c, w, hh) => { c.fillStyle = '#7d6a52'; c.fillRect(0, 0, w, hh); for (let i = 0; i < hh; i += 8) { c.fillStyle = i % 16 ? '#6a5844' : '#8f7b60'; c.fillRect(0, i, w, 3); } });
      bark.wrapS = bark.wrapT = THREE.RepeatWrapping; bark.repeat.set(1, 6);
      const leaf = this.canvasTex(256, 64, (c, w, hh) => {
        c.clearRect(0, 0, w, hh);
        c.strokeStyle = '#4c6b2a'; c.lineWidth = 3; c.beginPath(); c.moveTo(0, hh / 2); c.lineTo(w, hh / 2); c.stroke();
        for (let i = 4; i < w - 4; i += 5) { const L = (hh / 2 - 3) * Math.sin(Math.PI * i / w) ** 0.6; const gc = 60 + Math.floor(Math.random() * 40); c.strokeStyle = `rgb(${40 + gc / 3},${90 + gc},${30 + gc / 4})`; c.lineWidth = 2.4; c.beginPath(); c.moveTo(i, hh / 2); c.lineTo(i + 7, hh / 2 - L); c.moveTo(i, hh / 2); c.lineTo(i + 7, hh / 2 + L); c.stroke(); }
      });
      this._palmMats = { bark: new THREE.MeshStandardMaterial({ map: bark, roughness: 0.95 }), leaf: new THREE.MeshStandardMaterial({ map: leaf, alphaTest: 0.35, side: THREE.DoubleSide, roughness: 0.8 }) };
    }
    const lv = new THREE.Vector3(Math.cos(dir), 0, Math.sin(dir)).multiplyScalar(lean * h);
    const curve = new THREE.QuadraticBezierCurve3(new THREE.Vector3(0, 0, 0), new THREE.Vector3(lv.x * 0.2, h * 0.55, lv.z * 0.2), new THREE.Vector3(lv.x, h, lv.z));
    const trunk = new THREE.Mesh(new THREE.TubeGeometry(curve, 16, h * 0.022, 8, false), this._palmMats.bark);
    trunk.castShadow = !!this.quality.shadows; g.add(trunk);
    const top = curve.getPoint(1);
    const fg = new THREE.PlaneGeometry(h * 0.42, h * 0.1, 10, 1); fg.translate(h * 0.21, 0, 0);
    // 잎을 아래로 휘게
    const pa = fg.attributes.position;
    for (let i = 0; i < pa.count; i++) { const px = pa.getX(i); pa.setY(i, pa.getY(i) - (px / (h * 0.42)) ** 2 * h * 0.16); }
    fg.computeVertexNormals();
    for (let i = 0; i < fronds; i++) {
      const f = new THREE.Mesh(fg, this._palmMats.leaf);
      f.position.copy(top);
      f.rotation.set(Math.PI / 2 + (Math.random() - 0.5) * 0.4, 0, 0);
      const w = new THREE.Group(); w.position.copy(top); f.position.set(0, 0, 0);
      f.rotation.set(-Math.PI / 2 + 0.1, 0, -0.25 - Math.random() * 0.35);
      w.rotation.y = (i / fronds) * Math.PI * 2 + Math.random() * 0.3;
      w.add(f); g.add(w);
      w.userData.sway = Math.random() * 6;
    }
    g.position.set(x, y, z);
    this.root.add(g);
    return g;
  }
  // 작은 배: 요트(돛), 서퍼(보드 위 사람), 모터보트
  boat(kind = 'yacht', scale = 1) {
    const g = new THREE.Group();
    const white = this.color(0xf4f4f0, 0.4), dark = this.color(0x2a3440, 0.5);
    if (kind === 'yacht') {
      const hull = new THREE.Mesh(new THREE.CylinderGeometry(0.0, 1.4, 9, 4, 1), white); hull.rotation.z = Math.PI / 2; hull.scale.set(1, 1, 0.45); hull.rotation.y = Math.PI / 2; hull.position.y = 0.4; g.add(hull);
      const deck = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.4, 7), white); deck.position.y = 0.6; g.add(deck);
      const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 11, 6), this.color(0xcfcfcf, 0.3, 0.7)); mast.position.set(0, 6, 0.6); g.add(mast);
      const sail = new THREE.Mesh(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 1.2, 0.7), new THREE.Vector3(0, 11, 0.62), new THREE.Vector3(0, 1.2, -3.2)]), this.color(0xfbfaf5, 0.7, 0, { side: THREE.DoubleSide }));
      sail.geometry.computeVertexNormals(); g.add(sail);
      const jib = new THREE.Mesh(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 1.2, 1.0), new THREE.Vector3(0, 9.5, 0.66), new THREE.Vector3(0, 1.2, 3.6)]), this.color(0xf0f0ea, 0.7, 0, { side: THREE.DoubleSide }));
      jib.geometry.computeVertexNormals(); g.add(jib);
    } else if (kind === 'surfer') {
      const board = new THREE.Mesh(new THREE.CapsuleGeometry(0.28, 1.6, 4, 8), this.color(0xf2c14e, 0.5)); board.rotation.x = Math.PI / 2; board.scale.y = 0.15; board.position.y = 0.05; g.add(board);
      const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.17, 0.7, 4, 8), dark); body.position.y = 0.75; body.rotation.z = 0.25; g.add(body);
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 6), this.color(0x6b4a33, 0.7)); head.position.set(0.15, 1.28, 0); g.add(head);
    } else {
      const hull = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.9, 7), white); hull.position.y = 0.45; g.add(hull);
      const cab = new THREE.Mesh(new THREE.BoxGeometry(1.8, 1.0, 2.4), this.color(0x30475e, 0.3, 0.2)); cab.position.set(0, 1.3, -0.6); g.add(cab);
    }
    g.scale.setScalar(scale);
    this.root.add(g);
    return g;
  }
  // 자동차(멀리서 보이는 크기): 차체 + 지붕 + 앞뒤 등
  car(color = 0xb03030) {
    const g = new THREE.Group();
    const body = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.7, 4.3), this.color(color, 0.35, 0.6)); body.position.y = 0.55; g.add(body);
    const top = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.55, 2.2), this.color(0x1d2530, 0.15, 0.6)); top.position.set(0, 1.15, -0.2); g.add(top);
    const lampM = new THREE.MeshBasicMaterial({ color: 0xfff3d6, toneMapped: false }), tailM = new THREE.MeshBasicMaterial({ color: 0xff2a1a, toneMapped: false });
    for (const sx of [-0.6, 0.6]) { const h = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.15, 0.05), lampM); h.position.set(sx, 0.65, 2.16); g.add(h); const t = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.15, 0.05), tailM); t.position.set(sx, 0.7, -2.16); g.add(t); }
    g.userData.lamps = [lampM, tailM];
    this.root.add(g);
    return g;
  }
  // 직선 위를 오가는 물체 (자동차·배 등): 끝에 닿으면 처음부터
  mover(obj, { from, to, speed = 5, phase = Math.random(), bob = 0, bobSpeed = 1 }) {
    const a = new THREE.Vector3(...from), b = new THREE.Vector3(...to), L = a.distanceTo(b);
    obj.rotation.y = Math.atan2(b.x - a.x, b.z - a.z);
    let d = phase * L, t0 = Math.random() * 6;
    this.onUpdate((dt, t) => {
      d = (d + speed * dt) % L;
      obj.position.lerpVectors(a, b, d / L);
      if (bob) { obj.position.y += Math.sin(t * bobSpeed + t0) * bob; obj.rotation.z = Math.sin(t * bobSpeed * 0.8 + t0) * bob * 0.2; }
    });
    return obj;
  }

  // ---------- 자연 (코드로 짓는 나무·땅·하늘·생물) ----------
  // 높이 함수로 만든 땅: h(x, z) → 높이
  terrain({ x0 = -100, x1 = 100, z0 = -100, z1 = 100, seg = 128, h = () => 0, mat, y = 0, colorFn = null }) {
    const g = new THREE.PlaneGeometry(x1 - x0, z1 - z0, seg, seg); g.rotateX(-Math.PI / 2); g.translate((x0 + x1) / 2, 0, (z0 + z1) / 2);
    const pa = g.attributes.position; const cols = colorFn ? new Float32Array(pa.count * 3) : null; const c = new THREE.Color();
    for (let i = 0; i < pa.count; i++) { const x = pa.getX(i), z = pa.getZ(i), hh = h(x, z); pa.setY(i, hh); if (cols) { colorFn(x, z, hh, c); cols[i * 3] = c.r; cols[i * 3 + 1] = c.g; cols[i * 3 + 2] = c.b; } }
    if (cols) g.setAttribute('color', new THREE.BufferAttribute(cols, 3));
    g.computeVertexNormals();
    // 월드 단위 UV
    const uv = g.attributes.uv; const sz = (mat && mat.userData.size) || 2;
    for (let i = 0; i < pa.count; i++) uv.setXY(i, pa.getX(i) / sz, pa.getZ(i) / sz);
    const m = new THREE.Mesh(g, mat); m.position.y = y; m.receiveShadow = true; this.root.add(m); return m;
  }
  // 값 노이즈 (지형·구름 등에 쓰는 매끈한 난수)
  noise2(x, z) {
    const h = (a, b) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };
    const ix = Math.floor(x), iz = Math.floor(z), fx = x - ix, fz = z - iz, u = fx * fx * (3 - 2 * fx), v = fz * fz * (3 - 2 * fz);
    return (h(ix, iz) * (1 - u) + h(ix + 1, iz) * u) * (1 - v) + (h(ix, iz + 1) * (1 - u) + h(ix + 1, iz + 1) * u) * v;
  }
  fbm(x, z, oct = 5) { let a = 0, s = 0.5, f = 1; for (let i = 0; i < oct; i++) { a += s * this.noise2(x * f, z * f); f *= 2.03; s *= 0.5; } return a; }
  // 침엽수 숲: 줄기 + 층층이 쌓인 들쭉날쭉한 원뿔 (한 번에 여러 그루, 인스턴스)
  conifers(list, { color = 0x2f4a2c, snow = 0, trunk = 0x4a3426 } = {}) {
    if (!list.length) return;
    const tierG = new THREE.ConeGeometry(1, 1, 10, 2, false); tierG.translate(0, 0.5, 0);
    const pa = tierG.attributes.position; const cols = new Float32Array(pa.count * 3); const base = new THREE.Color(color), wht = new THREE.Color(0xf4f7fa), c = new THREE.Color();
    for (let i = 0; i < pa.count; i++) {
      const y = pa.getY(i); const r = Math.hypot(pa.getX(i), pa.getZ(i));
      if (y < 0.05 && r > 0.5) { const a = Math.atan2(pa.getZ(i), pa.getX(i)); const k = 1 + 0.18 * Math.sin(a * 7 + i); pa.setX(i, pa.getX(i) * k); pa.setZ(i, pa.getZ(i) * k); pa.setY(i, y - 0.08 * Math.random()); }
      c.copy(base).multiplyScalar(0.55 + y * 0.6); if (snow) c.lerp(wht, Math.min(1, snow * (y > 0.3 ? 1 : 0.4)));
      cols[i * 3] = c.r; cols[i * 3 + 1] = c.g; cols[i * 3 + 2] = c.b;
    }
    tierG.setAttribute('color', new THREE.BufferAttribute(cols, 3)); tierG.computeVertexNormals();
    const tiers = 6;
    const im = new THREE.InstancedMesh(tierG, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, flatShading: true }), list.length * tiers);
    const tr = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.5, 0.7, 1, 6).translate(0, 0.5, 0), this.color(trunk, 0.95), list.length);
    const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), P = new THREE.Vector3(), E = new THREE.Euler();
    list.forEach((t, i) => {
      const h = t.h, w = h * (t.w || 0.2);
      M.compose(P.set(t.x, t.y, t.z), Q.identity(), S.set(h * 0.035, h * 0.35, h * 0.035)); tr.setMatrixAt(i, M);
      for (let j = 0; j < tiers; j++) {
        const k = j / tiers; const tw = w * (1 - k * 0.8); const th = h * 0.3 * (1 - k * 0.3);
        E.set(0, Math.random() * 6.28, 0); Q.setFromEuler(E);
        M.compose(P.set(t.x, t.y + h * 0.12 + k * h * 0.66, t.z), Q, S.set(tw, th, tw)); im.setMatrixAt(i * tiers + j, M);
      }
    });
    im.castShadow = tr.castShadow = !!this.quality.shadows; im.receiveShadow = true;
    this.root.add(im, tr); return im;
  }
  // 활엽수: 줄기·가지 + 잎 덩어리 (인스턴스)
  broadleafs(list, { leaf = 0x4f7a32, trunk = 0x5a4632 } = {}) {
    if (!list.length) return;
    const blobG = new THREE.IcosahedronGeometry(1, 2);
    const pa = blobG.attributes.position; const cols = new Float32Array(pa.count * 3); const base = new THREE.Color(leaf), c = new THREE.Color();
    for (let i = 0; i < pa.count; i++) { const v = new THREE.Vector3().fromBufferAttribute(pa, i); const k = 1 + (this.noise2(v.x * 3 + 5, v.z * 3 + v.y * 2) - 0.5) * 0.45; v.multiplyScalar(k); pa.setXYZ(i, v.x, v.y, v.z); c.copy(base).multiplyScalar(0.55 + (v.y + 1) * 0.3); cols[i * 3] = c.r; cols[i * 3 + 1] = c.g; cols[i * 3 + 2] = c.b; }
    blobG.setAttribute('color', new THREE.BufferAttribute(cols, 3)); blobG.computeVertexNormals();
    const per = 7;
    const im = new THREE.InstancedMesh(blobG, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, flatShading: true }), list.length * per);
    const trunkMat = this._barkMat || (this._barkMat = this.mat('bark_brown_02', { color: 0xb8a690 }));
    const tr = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.6, 1, 1, 8).translate(0, 0.5, 0), trunkMat, list.length * 3);
    const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), P = new THREE.Vector3(), E = new THREE.Euler();
    list.forEach((t, i) => {
      const h = t.h, r = t.r || h * 0.32;
      M.compose(P.set(t.x, t.y, t.z), Q.identity(), S.set(h * 0.045, h * 0.62, h * 0.045)); tr.setMatrixAt(i * 3, M);
      for (let b = 1; b < 3; b++) { E.set(0.7 * (b === 1 ? 1 : -1), Math.random() * 6, 0); Q.setFromEuler(E); M.compose(P.set(t.x, t.y + h * 0.4, t.z), Q, S.set(h * 0.02, h * 0.35, h * 0.02)); tr.setMatrixAt(i * 3 + b, M); }
      for (let j = 0; j < per; j++) {
        const a = j / per * 6.28 + Math.random(), rr = j === 0 ? 0 : r * (0.45 + Math.random() * 0.25);
        E.set(Math.random(), Math.random() * 6, 0); Q.setFromEuler(E);
        const sc = r * (j === 0 ? 0.75 : 0.5 + Math.random() * 0.2);
        M.compose(P.set(t.x + Math.cos(a) * rr, t.y + h * 0.68 + (j === 0 ? r * 0.25 : (Math.random() - 0.3) * r * 0.5), t.z + Math.sin(a) * rr), Q, S.set(sc, sc * 0.85, sc)); im.setMatrixAt(i * per + j, M);
      }
    });
    im.castShadow = tr.castShadow = !!this.quality.shadows; im.receiveShadow = true;
    this.root.add(im, tr); return im;
  }
  // 밤하늘: 그라데이션 + 별 + 은하수 띠 (셰이더 한 장)
  nightSky({ radius = 1400, top = 0x02040a, horizon = 0x101a2c, milky = 1, stars = 1, glow = 0x000000 } = {}) {
    const mat = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: { top: { value: new THREE.Color(top) }, hor: { value: new THREE.Color(horizon) }, milky: { value: milky }, starA: { value: stars }, time: { value: 0 }, glow: { value: new THREE.Color(glow) } },
      vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: `uniform vec3 top; uniform vec3 hor; uniform float milky; uniform float starA; uniform float time; uniform vec3 glow; varying vec3 vP;
        float h(vec3 p){ return fract(sin(dot(p, vec3(127.1,311.7,74.7)))*43758.5453); }
        float n3(vec3 p){ vec3 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f);
          return mix(mix(mix(h(i),h(i+vec3(1,0,0)),f.x), mix(h(i+vec3(0,1,0)),h(i+vec3(1,1,0)),f.x), f.y), mix(mix(h(i+vec3(0,0,1)),h(i+vec3(1,0,1)),f.x), mix(h(i+vec3(0,1,1)),h(i+vec3(1,1,1)),f.x), f.y), f.z); }
        float fbm(vec3 p){ float a=0.0, s=0.5; for(int i=0;i<5;i++){ a+=s*n3(p); p*=2.03; s*=0.5; } return a; }
        void main(){
          vec3 d = normalize(vP); float y = max(d.y, 0.0);
          vec3 col = mix(hor, top, pow(y, 0.45)) + glow * pow(1.0 - y, 6.0);
          // 은하수: 기울어진 큰 원을 따라 흐린 띠 + 먼지 구름
          vec3 ax = normalize(vec3(0.9, 0.2, -0.3)); float band = exp(-pow(dot(d, ax) / 0.16, 2.0));
          float dust = fbm(d * 9.0); float fine = fbm(d * 30.0);
          col += milky * band * (vec3(0.42,0.43,0.55) * (0.35 + fine*0.8) - vec3(0.25,0.22,0.2) * smoothstep(0.5, 0.75, dust)) * smoothstep(0.0, 0.25, y);
          // 별
          vec3 g = d * 420.0; vec3 id = floor(g); float r = h(id);
          float st = step(0.975, r) * smoothstep(0.35, 0.0, length(fract(g) - 0.5)) * (0.6 + 0.4*sin(time*2.0 + r*90.0)) * 1.5;
          vec3 g2 = d * 160.0; float r2 = h(floor(g2)); st += step(0.996, r2) * smoothstep(0.3, 0.0, length(fract(g2) - 0.5)) * 1.6;
          st += band * milky * step(0.975, h(floor(d*700.0))) * 0.7;
          col += vec3(0.9,0.92,1.0) * st * starA * smoothstep(0.0, 0.12, y);
          gl_FragColor = vec4(col, 1.0);
          #include <colorspace_fragment>
        }`,
    });
    const m = new THREE.Mesh(new THREE.SphereGeometry(radius, 48, 24), mat); m.frustumCulled = false; m.renderOrder = -10;
    this.root.add(m);
    this.onUpdate((dt, t) => { mat.uniforms.time.value = t; });
    return m;
  }
  // 오로라: 하늘에 걸린 휘어진 빛의 커튼 몇 장 (가산 합성, 천천히 일렁임)
  aurora({ center = [0, 0, 900], width = 1800, height = 380, base = 220, sheets = 3 } = {}) {
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false,
      uniforms: { time: { value: 0 } },
      vertexShader: `uniform float time; varying vec2 vU; void main(){ vU = uv; vec3 p = position; p.z += sin(uv.x*9.0 + time*0.15)*70.0 + sin(uv.x*23.0 - time*0.3)*20.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(p,1.0); }`,
      fragmentShader: `uniform float time; varying vec2 vU;
        float h(float n){ return fract(sin(n)*43758.5453); }
        float n1(float x){ float i=floor(x), f=fract(x); f=f*f*(3.0-2.0*f); return mix(h(i), h(i+1.0), f); }
        void main(){
          float rays = n1(vU.x*140.0 + time*0.6) * 0.6 + n1(vU.x*37.0 - time*0.25) * 0.6;
          float fadeX = smoothstep(0.0, 0.15, vU.x) * smoothstep(1.0, 0.85, vU.x);
          float y = vU.y; float bottom = smoothstep(0.0, 0.08, y); float topFade = pow(1.0 - y, 1.6);
          float pulse = 0.65 + 0.35*sin(time*0.4 + vU.x*6.0);
          vec3 col = mix(vec3(0.15,1.0,0.45), vec3(0.6,0.25,0.95), smoothstep(0.35, 0.95, y));
          float a = rays * fadeX * bottom * topFade * pulse;
          gl_FragColor = vec4(col * a * 0.55, a);
        }`,
    });
    const grp = new THREE.Group();
    for (let i = 0; i < sheets; i++) {
      const g = new THREE.PlaneGeometry(width * (1 - i * 0.15), height * (1 - i * 0.2), 96, 1);
      const m = new THREE.Mesh(g, mat); m.position.set(center[0] + (i - 1) * 260, base + height / 2 + i * 30, center[2] + i * 180); m.rotation.y = (i - 1) * 0.25; m.frustumCulled = false; grp.add(m);
    }
    this.root.add(grp);
    this.onUpdate((dt, t) => { mat.uniforms.time.value = t; });
    return grp;
  }
  // 눈 내림
  snowfall(n, box = [-12, 12, 0, 10, -2, 20], size = 0.05) {
    n = Math.round(n * this.quality.particles); if (!n) return;
    const g = new THREE.BufferGeometry(); const pos = new Float32Array(n * 3); const seed = [];
    for (let i = 0; i < n; i++) { seed.push([box[0] + Math.random() * (box[1] - box[0]), box[2] + Math.random() * (box[3] - box[2]), box[4] + Math.random() * (box[5] - box[4]), 0.5 + Math.random() * 0.7, Math.random() * 6]); }
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const pts = new THREE.Points(g, new THREE.PointsMaterial({ map: radialTex('rgba(255,255,255,1)'), size, transparent: true, depthWrite: false, opacity: 0.95 }));
    pts.frustumCulled = false; this.root.add(pts);
    this.onUpdate((dt, t) => {
      for (let i = 0; i < n; i++) { const s = seed[i]; s[1] -= s[3] * dt; if (s[1] < box[2]) s[1] = box[3]; pos[i * 3] = s[0] + Math.sin(t * 0.7 + s[4]) * 0.35; pos[i * 3 + 1] = s[1]; pos[i * 3 + 2] = s[2] + Math.cos(t * 0.5 + s[4]) * 0.25; }
      g.attributes.position.needsUpdate = true;
    });
    return pts;
  }
  // 불: 불꽃 스프라이트 + 깜빡이는 빛 + 위로 날리는 불티
  fire({ x, y, z, scale = 1, light = 6, range = 7, embers = 40 }) {
    const g = new THREE.Group(); g.position.set(x, y, z); this.root.add(g);
    const flameT = this.canvasTex(64, 128, (c, w, h) => { const gr = c.createRadialGradient(w / 2, h * 0.72, 2, w / 2, h * 0.6, h * 0.55); gr.addColorStop(0, 'rgba(255,250,210,1)'); gr.addColorStop(0.25, 'rgba(255,190,70,0.95)'); gr.addColorStop(0.6, 'rgba(240,90,20,0.55)'); gr.addColorStop(1, 'rgba(120,20,0,0)'); c.fillStyle = gr; c.beginPath(); c.moveTo(w / 2, 0); c.quadraticCurveTo(w, h * 0.7, w / 2, h); c.quadraticCurveTo(0, h * 0.7, w / 2, 0); c.fill(); });
    const flames = [];
    for (let i = 0; i < 7; i++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: flameT, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
      s.center.set(0.5, 0); g.add(s); flames.push({ s, ph: Math.random() * 6, ox: (Math.random() - 0.5) * 0.22 * scale, oz: (Math.random() - 0.5) * 0.22 * scale, k: 0.6 + Math.random() * 0.5 });
    }
    const glowS = new THREE.Sprite(new THREE.SpriteMaterial({ map: radialTex('rgba(255,140,40,0.5)'), blending: THREE.AdditiveBlending, depthWrite: false })); glowS.position.y = 0.25 * scale; glowS.scale.setScalar(1.6 * scale); g.add(glowS);
    const pl = new THREE.PointLight(0xff8a3a, light, range, 1.8); pl.position.set(0, 0.45 * scale, 0); pl.castShadow = false; g.add(pl);
    const en = Math.round(embers * this.quality.particles);
    const eg = new THREE.BufferGeometry(); const ep = new Float32Array(en * 3); const es = [];
    for (let i = 0; i < en; i++) es.push([0, Math.random() * 2, 0, 0.6 + Math.random() * 0.9, Math.random() * 6, (Math.random() - 0.5) * 0.3, (Math.random() - 0.5) * 0.3]);
    eg.setAttribute('position', new THREE.BufferAttribute(ep, 3));
    const ePts = new THREE.Points(eg, new THREE.PointsMaterial({ color: 0xffa040, size: 0.03 * scale, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false }));
    ePts.frustumCulled = false; g.add(ePts);
    this.onUpdate((dt, t) => {
      for (const f of flames) { const fl = 0.75 + 0.25 * Math.sin(t * 9 * f.k + f.ph) + 0.12 * Math.sin(t * 23 + f.ph * 3); f.s.scale.set(0.32 * scale * f.k * (0.8 + 0.2 * fl), 0.7 * scale * f.k * fl, 1); f.s.position.set(f.ox + Math.sin(t * 3 + f.ph) * 0.02, 0, f.oz); }
      pl.intensity = light * (0.8 + 0.15 * Math.sin(t * 11) + 0.1 * Math.sin(t * 27 + 1.3));
      for (let i = 0; i < en; i++) { const e = es[i]; e[1] += dt * e[3]; if (e[1] > 2.2 * scale) { e[1] = 0.1; e[5] = (Math.random() - 0.5) * 0.3; e[6] = (Math.random() - 0.5) * 0.3; } ep[i * 3] = e[5] * e[1] + Math.sin(t * 2 + e[4]) * 0.08 * e[1]; ep[i * 3 + 1] = e[1]; ep[i * 3 + 2] = e[6] * e[1]; }
      eg.attributes.position.needsUpdate = true;
    });
    return { group: g, light: pl };
  }
  // 날아다니는 새 무리 (날개를 퍼덕이는 V자). kind: 'bird' 작은 새 / 'gull' 갈매기 / 'pigeon'
  flock({ n = 6, center = [0, 20, 40], radius = 25, height = 4, speed = 0.25, size = 1, color = 0x2a2a2a, glide = 0.3 } = {}) {
    const wingG = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 0.15), new THREE.Vector3(0.7, 0, -0.05), new THREE.Vector3(0, 0, -0.2)]);
    wingG.computeVertexNormals();
    const mat = this.color(color, 0.8, 0, { side: THREE.DoubleSide });
    const birds = [];
    for (let i = 0; i < n; i++) {
      const b = new THREE.Group();
      const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.06, 0.28, 3, 6), mat); body.rotation.x = Math.PI / 2; b.add(body);
      const L = new THREE.Mesh(wingG, mat), R = new THREE.Mesh(wingG, mat); R.scale.x = -1; b.add(L, R);
      b.scale.setScalar(size); this.root.add(b);
      birds.push({ b, L, R, ph: Math.random() * 6, r: radius * (0.6 + Math.random() * 0.6), a0: Math.random() * 6, hy: (Math.random() - 0.5) * height, sp: speed * (0.8 + Math.random() * 0.4) * (Math.random() < 0.3 ? -1 : 1) });
    }
    this.onUpdate((dt, t) => {
      for (const o of birds) {
        const a = o.a0 + t * o.sp;
        o.b.position.set(center[0] + Math.cos(a) * o.r, center[1] + o.hy + Math.sin(t * 0.5 + o.ph) * 1.2, center[2] + Math.sin(a) * o.r * 0.6);
        o.b.rotation.y = Math.atan2(-Math.sin(a) * o.sp, Math.cos(a) * o.sp * 0.6) ;
        o.b.rotation.z = -Math.sign(o.sp) * 0.25;
        const flap = (Math.sin(t * 6 + o.ph) > glide * 2 - 1) ? Math.sin(t * 14 + o.ph) * 0.7 : 0.05;
        o.L.rotation.z = flap; o.R.rotation.z = -flap;
      }
    });
    return birds;
  }
  // 나비: 작은 두 날개가 팔랑이며 이리저리
  butterflies(n, box, colors = [0xf2b134, 0xffffff, 0x6fb8ff, 0xff7a3a]) {
    n = Math.max(1, Math.round(n * Math.max(0.5, this.quality.particles)));
    const wg = new THREE.CircleGeometry(0.035, 8); wg.translate(0.035, 0, 0);
    const bs = [];
    for (let i = 0; i < n; i++) {
      const m = this.color(colors[i % colors.length], 0.7, 0, { side: THREE.DoubleSide });
      const b = new THREE.Group(); const L = new THREE.Mesh(wg, m), R = new THREE.Mesh(wg, m); R.scale.x = -1; L.rotation.x = R.rotation.x = -Math.PI / 2; const lg = new THREE.Group(), rg = new THREE.Group(); lg.add(L); rg.add(R); b.add(lg, rg); this.root.add(b);
      bs.push({ b, lg, rg, p: new THREE.Vector3(box[0] + Math.random() * (box[1] - box[0]), box[2] + Math.random() * (box[3] - box[2]), box[4] + Math.random() * (box[5] - box[4])), ph: Math.random() * 9, v: new THREE.Vector3() });
    }
    this.onUpdate((dt, t) => {
      for (const o of bs) {
        o.v.set(Math.sin(t * 0.7 + o.ph) , Math.sin(t * 1.9 + o.ph * 2) * 0.6, Math.cos(t * 0.5 + o.ph * 1.3)).multiplyScalar(0.5);
        o.p.addScaledVector(o.v, dt);
        o.p.x = THREE.MathUtils.clamp(o.p.x, box[0], box[1]); o.p.y = THREE.MathUtils.clamp(o.p.y, box[2], box[3]); o.p.z = THREE.MathUtils.clamp(o.p.z, box[4], box[5]);
        o.b.position.copy(o.p); o.b.rotation.y = Math.atan2(o.v.x, o.v.z);
        const f = Math.sin(t * 22 + o.ph) * 1.1; o.lg.rotation.z = f; o.rg.rotation.z = -f;
      }
    });
  }
  // 떨어지는 나뭇잎
  leaves(n, box, colors = [0xc9892e, 0x9a6a24, 0xb24a22, 0x7a8a30]) {
    n = Math.round(n * this.quality.particles); if (!n) return;
    const g = new THREE.PlaneGeometry(0.06, 0.04);
    const ls = [];
    for (let i = 0; i < n; i++) { const m = new THREE.Mesh(g, this.color(colors[i % colors.length], 0.8, 0, { side: THREE.DoubleSide })); this.root.add(m); ls.push({ m, s: [box[0] + Math.random() * (box[1] - box[0]), box[2] + Math.random() * (box[3] - box[2]), box[4] + Math.random() * (box[5] - box[4])], ph: Math.random() * 6, sp: 0.25 + Math.random() * 0.3 }); }
    this.onUpdate((dt, t) => {
      for (const l of ls) { l.s[1] -= l.sp * dt; if (l.s[1] < box[2]) l.s[1] = box[3]; l.m.position.set(l.s[0] + Math.sin(t * 1.3 + l.ph) * 0.5, l.s[1], l.s[2] + Math.cos(t * 0.9 + l.ph) * 0.3); l.m.rotation.set(t * 2 + l.ph, t * 1.3, Math.sin(t * 3 + l.ph)); }
    });
  }
  // 반딧불이
  fireflies(n, box) {
    n = Math.round(n * this.quality.particles); if (!n) return;
    const g = new THREE.BufferGeometry(); const pos = new Float32Array(n * 3); const col = new Float32Array(n * 3); const sd = [];
    for (let i = 0; i < n; i++) sd.push([box[0] + Math.random() * (box[1] - box[0]), box[2] + Math.random() * (box[3] - box[2]), box[4] + Math.random() * (box[5] - box[4]), Math.random() * 9]);
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const p = new THREE.Points(g, new THREE.PointsMaterial({ map: radialTex('rgba(255,255,255,1)'), size: 0.12, vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    p.frustumCulled = false; this.root.add(p);
    this.onUpdate((dt, t) => {
      for (let i = 0; i < n; i++) { const [x, y, z, ph] = sd[i]; pos[i * 3] = x + Math.sin(t * 0.3 + ph) * 1.2; pos[i * 3 + 1] = y + Math.sin(t * 0.5 + ph * 2) * 0.4; pos[i * 3 + 2] = z + Math.cos(t * 0.27 + ph) * 1.2; const b = Math.max(0, Math.sin(t * 1.3 + ph * 3)) ** 3; col[i * 3] = 0.8 * b; col[i * 3 + 1] = 1.0 * b; col[i * 3 + 2] = 0.35 * b; }
      g.attributes.position.needsUpdate = true; g.attributes.color.needsUpdate = true;
    });
  }
  // 별똥별: 가끔 하늘을 가로지르는 빛줄기
  shootingStars({ radius = 1200, every = [5, 14] } = {}) {
    const mat = new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, fog: false, blending: THREE.AdditiveBlending, depthWrite: false });
    const g = new THREE.BufferGeometry(); const pos = new Float32Array(6); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const line = new THREE.Line(g, mat); line.frustumCulled = false; this.root.add(line);
    let next = every[0], t0 = -1, a = new THREE.Vector3(), d = new THREE.Vector3();
    this.onUpdate((dt, t) => {
      if (t0 < 0 && t > next) { t0 = t; a.setFromSphericalCoords(radius, 0.35 + Math.random() * 0.6, Math.random() * 1.6 - 0.8 + (Math.random() < 0.5 ? 0 : Math.PI * 0.3)); d.set(Math.random() - 0.5, -0.35, Math.random() - 0.5).normalize(); }
      if (t0 >= 0) {
        const k = (t - t0) / 0.9; if (k > 1) { t0 = -1; next = t + every[0] + Math.random() * (every[1] - every[0]); mat.opacity = 0; return; }
        const head = a.clone().addScaledVector(d, k * 260), tail = a.clone().addScaledVector(d, Math.max(0, k * 260 - 90));
        pos.set([tail.x, tail.y, tail.z, head.x, head.y, head.z]); g.attributes.position.needsUpdate = true; mat.opacity = Math.sin(Math.PI * k);
      }
    });
  }
  // 구름 바다 (발아래로 펼쳐진 솜 같은 구름층, 천천히 흐름)
  cloudSea({ y = -40, size = 4000, sun = new THREE.Vector3(0, 0.3, 1), sunColor = 0xffd6a8, shade = 0x8a9ab8 } = {}) {
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, fog: true,
      uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { time: { value: 0 }, sunDir: { value: sun.clone().normalize() }, sunC: { value: new THREE.Color(sunColor) }, shade: { value: new THREE.Color(shade) } }]),
      vertexShader: `varying vec3 vW;
        #include <fog_pars_vertex>
        void main(){ vec4 w = modelMatrix * vec4(position,1.0); vW = w.xyz; vec4 mvPosition = viewMatrix * w; gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
        }`,
      fragmentShader: `uniform float time; uniform vec3 sunDir; uniform vec3 sunC; uniform vec3 shade; varying vec3 vW;
        #include <fog_pars_fragment>
        float h(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
        float n2(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x), mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x), f.y); }
        float fbm(vec2 p){ float a=0.0, s=0.5; for(int i=0;i<6;i++){ a+=s*n2(p); p=p*2.02+vec2(1.7,9.2); s*=0.5; } return a; }
        void main(){
          vec2 p = vW.xz * 0.004 + vec2(time*0.004, time*0.002);
          float d = fbm(p); float d2 = fbm(p + vec2(0.03, 0.02) * sunDir.xz * 3.0);
          float cov = smoothstep(0.32, 0.62, d);
          float lit = clamp((d - d2) * 6.0 + 0.55, 0.0, 1.0);
          vec3 col = mix(shade, vec3(1.0), smoothstep(0.35, 0.8, d)) ; col = mix(col, col * sunC * 1.25, lit * 0.8);
          float dist = length(vW.xz - cameraPosition.xz);
          float a = mix(cov, 1.0, smoothstep(300.0, 1500.0, dist));
          gl_FragColor = vec4(col, a);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
          #include <fog_fragment>
        }`,
    });
    const g = new THREE.PlaneGeometry(size, size, 1, 1); g.rotateX(-Math.PI / 2);
    const m = new THREE.Mesh(g, mat); m.position.y = y; this.root.add(m);
    const m2 = m.clone(); m2.material = mat.clone(); m2.material.uniforms = THREE.UniformsUtils.clone(mat.uniforms); m2.position.y = y - 6; this.root.add(m2);
    this.onUpdate((dt, t) => { mat.uniforms.time.value = t; m2.material.uniforms.time.value = t + 400; });
    return [m, m2];
  }
  // 빛줄기 (숲 사이로 내리쬐는 햇살): 세로로 긴 반투명 판, 가산 합성
  shafts(list, color = 0xfff0c8) {
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      uniforms: { col: { value: new THREE.Color(color) }, time: { value: 0 } },
      vertexShader: 'varying vec2 vU; void main(){ vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: 'uniform vec3 col; uniform float time; varying vec2 vU; void main(){ float x = abs(vU.x-0.5)*2.0; float a = (1.0-smoothstep(0.1,1.0,x)) * smoothstep(0.0,0.35,vU.y) * smoothstep(1.0,0.6,vU.y) * (0.75+0.25*sin(time*0.6+vU.x*5.0)) * 0.16; gl_FragColor = vec4(col*a, a); }',
    });
    for (const s of list) {
      for (const r of [0, Math.PI / 2]) {
        const m = new THREE.Mesh(new THREE.PlaneGeometry(s.w || 2, s.h || 14), mat);
        m.position.set(s.x, s.y + (s.h || 14) / 2, s.z); m.rotation.set(0, (s.ry || 0) + r, s.tilt || 0.35); this.root.add(m);
      }
    }
    this.onUpdate((dt, t) => { mat.uniforms.time.value = t; });
  }

  // 캔버스로 그린 텍스처 (메뉴판·간판 등)
  canvasTex(w, h, draw) {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    draw(c.getContext('2d'), w, h);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = this.maxAniso;
    return t;
  }

  // ---------- 사람 (상대 캐릭터와 같은 모델) ----------
  async personSrc() {
    if (!this.v._walk) this.v._walk = this.track(fetch('/models/walk.json').then((r) => r.json()));
    return { src: this.v.rigSrc, walk: await this.v._walk };
  }
  async person(color = '#8a7a6a') {
    const { src, walk } = await this.personSrc();
    const o = SkeletonUtils.clone(src);
    const bones = {};
    o.traverse((m) => {
      if (m.isBone || /^mixamorig/.test(m.name)) bones[m.name.replace(/^mixamorig:?/, '')] = m;
      if (m.isSkinnedMesh) { m.material = new THREE.MeshStandardMaterial({ color, roughness: 0.6 }); m.castShadow = !!this.quality.shadows; m.frustumCulled = false; }
    });
    const root = new THREE.Group(); root.add(o);
    return { root, model: o, bones, walk };
  }
  // 걷는 사람: 경로(점 목록)를 따라 왕복·순환. 걸음은 코드로 (다리·팔 흔들기, 무릎 굽힘, 몸 위아래)
  async walker({ path, loop = true, speed = 1.1, color, phase = 0, y = 0, scale = 1, umbrella = null }) {
    const p = await this.person(color);
    const B = p.bones;
    const pts = path.map((q) => new THREE.Vector3(q[0], 0, q[1]));
    const segs = [];
    const n = loop ? pts.length : pts.length - 1;
    for (let i = 0; i < n; i++) { const a = pts[i], b = pts[(i + 1) % pts.length]; segs.push({ a, b, L: a.distanceTo(b) }); }
    const route = loop ? segs : segs.concat(segs.slice().reverse().map((s) => ({ a: s.b, b: s.a, L: s.L })));
    let len = 0; for (const s of route) { s.s = len; len += s.L; }
    let d = phase * len;
    this.add(p.root);
    // 우산 (오른손으로 들고 머리 위에)
    if (umbrella) {
      const ug = new THREE.Group();
      const can = new THREE.Mesh(new THREE.ConeGeometry(0.62, 0.32, 10, 1, true), this.color(umbrella, 0.45, 0.1, { side: THREE.DoubleSide }));
      can.position.y = 2.08; ug.add(can);
      const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.95, 5), this.color(0x222222, 0.5, 0.6)); stick.position.y = 1.55; ug.add(stick);
      ug.position.set(-0.08, 0, 0.12); ug.rotation.x = 0.08;
      p.root.add(ug);
    }
    // 바로 선 자세에서 발바닥이 바닥에 닿는 높이
    const down = new THREE.Vector3(0, -1, 0);
    p.root.updateMatrixWorld(true);
    for (const s of ['Left', 'Right']) { aim(B[s + 'UpLeg'], B[s + 'Leg'], down); aim(B[s + 'Leg'], B[s + 'Foot'], down); }
    p.root.updateMatrixWorld(true);
    const footY = Math.min(B.LeftToeBase.getWorldPosition(new THREE.Vector3()).y, B.LeftFoot.getWorldPosition(new THREE.Vector3()).y - 0.06);
    const lift = -footY * scale + y;
    p.root.scale.setScalar(scale);
    const stride = 1.35;              // 걸음 한 주기에 나아가는 거리 (m)
    let yaw = 0, ph = Math.random() * 6;
    const f = new THREE.Vector3(), sd = new THREE.Vector3(), v = new THREE.Vector3();
    const dirOf = (fw, dn, sideAmt, out = new THREE.Vector3()) => out.copy(down).multiplyScalar(dn).addScaledVector(f, fw).addScaledVector(sd, sideAmt);
    this.onUpdate((dt) => {
      d = (d + speed * dt) % len;
      ph += (speed * dt / stride) * Math.PI * 2;
      const s = route.find((x) => d >= x.s && d < x.s + x.L) || route[0];
      const k = (d - s.s) / s.L;
      p.root.position.lerpVectors(s.a, s.b, k);
      const want = Math.atan2(s.b.x - s.a.x, s.b.z - s.a.z);
      let df = want - yaw; while (df > Math.PI) df -= 2 * Math.PI; while (df < -Math.PI) df += 2 * Math.PI;
      yaw += df * Math.min(1, dt * 5);
      p.root.rotation.y = yaw;
      p.root.position.y = lift + (0.018 * Math.abs(Math.cos(ph)) - 0.012) * scale;
      p.root.updateMatrixWorld(true);
      f.set(Math.sin(yaw), 0, Math.cos(yaw)); sd.set(f.z, 0, -f.x);
      for (const [side, off, sg] of [['Left', 0, 1], ['Right', Math.PI, -1]]) {
        const a = Math.sin(ph + off) * 0.42;                    // 허벅지 앞뒤
        const knee = Math.max(0, Math.cos(ph + off)) * 0.75;      // 다리를 앞으로 가져갈 때 무릎 굽힘
        aim(B[side + 'UpLeg'], B[side + 'Leg'], dirOf(Math.sin(a), Math.cos(a), sg * 0.03, v));
        aim(B[side + 'Leg'], B[side + 'Foot'], dirOf(Math.sin(a - knee), Math.cos(a - knee), 0, v));
        aim(B[side + 'Foot'], B[side + 'ToeBase'], dirOf(1, 0.25, 0, v));
        if (umbrella && side === 'Right') {             // 우산 든 팔: 앞으로 굽혀 손잡이를 쥠
          aim(B.RightArm, B.RightForeArm, dirOf(0.45, 0.85, -0.12, v));
          aim(B.RightForeArm, B.RightHand, dirOf(0.35, -0.95, 0.2, v));
          continue;
        }
        const b = -Math.sin(ph + off) * 0.32;                    // 팔은 다리와 반대로
        aim(B[side + 'Arm'], B[side + 'ForeArm'], dirOf(Math.sin(b), Math.cos(b), sg * 0.16, v));
        aim(B[side + 'ForeArm'], B[side + 'Hand'], dirOf(Math.sin(b + 0.28), Math.cos(b + 0.28), sg * 0.06, v));
      }
    });
    return p;
  }
  walkClip(walk) {
    if (this.v._walkClip) return this.v._walkClip;
    const w = walk.clips.walk, NB = walk.bones.length;
    const times = Array.from({ length: w.n }, (_, i) => (i / (w.n - 1)) * w.dur);
    const tracks = [];
    for (let b = 0; b < NB; b++) {
      const vals = [];
      for (let f = 0; f < w.n; f++) for (let k = 0; k < 4; k++) vals.push(w.q[(f * NB + b) * 4 + k]);
      // 불러온 모델의 뼈 이름은 ':'가 빠져 있음 (mixamorig:Hips → mixamorigHips)
      tracks.push(new THREE.QuaternionKeyframeTrack(THREE.PropertyBinding.sanitizeNodeName(walk.bones[b]) + '.quaternion', times, vals));
    }
    tracks.push(new THREE.VectorKeyframeTrack(THREE.PropertyBinding.sanitizeNodeName(walk.bones[0]) + '.position', times, w.hips));
    return (this.v._walkClip = new THREE.AnimationClip('walk', w.dur, tracks));
  }
  // 앉은 사람 (다른 손님): 의자에 앉아 탁자 위에 팔을 얹고 책·잔을 봄, 숨쉬듯 살짝 움직임
  async sitter({ x, z, face = 0, color, seatY = 0.5, read = true }) {
    const p = await this.person(color);
    const B = p.bones;
    this.add(p.root);
    p.root.rotation.y = face;
    p.root.updateMatrixWorld(true);
    const hips = B.Hips.getWorldPosition(new THREE.Vector3());
    p.root.position.set(x, seatY + 0.08 - hips.y + p.root.position.y, z);
    p.root.updateMatrixWorld(true);
    const fwd = new THREE.Vector3(Math.sin(face), 0, Math.cos(face));
    const side = new THREE.Vector3(fwd.z, 0, -fwd.x);
    const v = (f, s, y) => fwd.clone().multiplyScalar(f).add(side.clone().multiplyScalar(s)).add(new THREE.Vector3(0, y, 0));
    for (const s of ['Left', 'Right']) {
      const sg = s === 'Left' ? 1 : -1;
      aim(B[s + 'UpLeg'], B[s + 'Leg'], v(1, sg * 0.08, -0.1));
      aim(B[s + 'Leg'], B[s + 'Foot'], v(0.12, 0, -1));
      aim(B[s + 'Foot'], B[s + 'ToeBase'], v(1, 0, -0.35));
    }
    aim(B.Spine, B.Spine2, v(0.18, 0, 1));
    for (const s of ['Left', 'Right']) {
      const sg = s === 'Left' ? 1 : -1;
      aim(B[s + 'Arm'], B[s + 'ForeArm'], v(0.55, sg * 0.25, -0.75));
      aim(B[s + 'ForeArm'], B[s + 'Hand'], v(1, -sg * 0.35, read ? 0.15 : 0));
    }
    aim(B.Neck, B.Head, v(0.35, 0, 1));
    p.root.updateMatrixWorld(true);
    const base = B.Spine.quaternion.clone(), hb = B.Head.quaternion.clone();
    let t = Math.random() * 10;
    const tilt = new THREE.Quaternion();
    this.onUpdate((dt) => {
      t += dt;
      tilt.setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.sin(t * 1.2) * 0.012);
      B.Spine.quaternion.copy(base).multiply(tilt);
      tilt.setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.sin(t * 0.23) * 0.12);
      B.Head.quaternion.copy(hb).multiply(tilt);
    });
    return p;
  }

  // ---------- 입자 ----------
  steam(sources, n = 36) {
    n = Math.round(n * this.quality.particles);
    if (!n || !sources.length) return;
    const tex = radialTex('rgba(255,255,255,0.55)');
    const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, opacity: 0 });
    const parts = [];
    for (let i = 0; i < n; i++) {
      const s = new THREE.Sprite(mat.clone()); this.root.add(s);
      const src = sources[i % sources.length];
      parts.push({ s, src, life: Math.random() * (src.max || 2.6), dx: 0, dz: 0 });
    }
    this.onUpdate((dt) => {
      for (const p of parts) {
        const max = p.src.max || 2.6, rise = p.src.rise || 0.22, size = p.src.size || 1;
        p.life += dt; if (p.life > max) { p.life = 0; p.dx = (Math.random() - 0.5) * 0.02; p.dz = (Math.random() - 0.5) * 0.02; }
        const k = p.life / max;
        p.s.position.set(p.src.x + p.dx * k * 3 + Math.sin(p.life * 2 + p.dz * 100) * 0.008, p.src.y + k * rise, p.src.z + p.dz * k * 3);
        const sz = (0.025 + k * 0.07) * size; p.s.scale.set(sz, sz, sz);
        p.s.material.opacity = Math.sin(Math.PI * k) * (p.src.alpha || 0.16) * (p.src.on ? p.src.on() : 1);
      }
    });
  }
  // 조명 아래 먼지 (box: [x0,x1,y0,y1,z0,z1])
  dust(n, box = [-0.8, 0.8, 0.8, 1.9, -0.6, 0.8], color = 0xffe6b8, size = 0.004) {
    n = Math.round(n * this.quality.particles);
    if (!n) return;
    const g = new THREE.BufferGeometry(); const pos = new Float32Array(n * 3); const seed = [];
    for (let i = 0; i < n; i++) seed.push([box[0] + Math.random() * (box[1] - box[0]), box[2] + Math.random() * (box[3] - box[2]), box[4] + Math.random() * (box[5] - box[4]), Math.random() * 10]);
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const pts = new THREE.Points(g, new THREE.PointsMaterial({ size, color, transparent: true, opacity: 0.55, depthWrite: false }));
    pts.frustumCulled = false; this.root.add(pts);
    let t = 0;
    this.onUpdate((dt) => {
      t += dt;
      for (let i = 0; i < n; i++) { const [x, y, z, ph] = seed[i]; pos[i * 3] = x + Math.sin(t * 0.13 + ph) * 0.06; pos[i * 3 + 1] = y + Math.sin(t * 0.09 + ph * 2) * 0.05; pos[i * 3 + 2] = z + Math.cos(t * 0.11 + ph) * 0.06; }
      g.attributes.position.needsUpdate = true;
    });
  }

  dispose() {
    this.root.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
      if (o.material) for (const m of [].concat(o.material)) { for (const k of ['map', 'emissiveMap']) if (m[k] && m[k].isCanvasTexture) m[k].dispose(); m.dispose(); }
    });
    for (const d of this.disposables) d.dispose();
  }
}

export function radialTex(color) {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const x = c.getContext('2d'); const g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, color); g.addColorStop(1, 'rgba(0,0,0,0)');
  x.fillStyle = g; x.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export { THREE };
