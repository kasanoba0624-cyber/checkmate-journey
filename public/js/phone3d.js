// 3D 휴대폰: 손에 들면 화면 위에 실제 체스 앱(DOM 판)이 정확히 겹쳐지고,
// 탁자에 내려놓으면 화면 그림(캔버스)으로 지금 국면이 보임
import * as THREE from 'three';

const W0 = 0.074, H0 = 0.158, T0 = 0.0085, R0 = 0.0105, BEZEL = 0.0032;
const CODES = ['wP', 'wN', 'wB', 'wR', 'wQ', 'wK', 'bP', 'bN', 'bB', 'bR', 'bQ', 'bK'];
const LIGHT = '#ebecd0', DARK = '#739552', BG = '#302e2b', BAR = '#262421';

export class Phone3D {
  constructor() {
    this.group = new THREE.Group();
    // 몸체: 둥근 사각형을 두께만큼 밀어냄 (모서리는 살짝 깎음)
    const sh = new THREE.Shape(); const w = W0 / 2, h = H0 / 2, r = R0;
    sh.moveTo(-w + r, -h); sh.lineTo(w - r, -h); sh.quadraticCurveTo(w, -h, w, -h + r); sh.lineTo(w, h - r); sh.quadraticCurveTo(w, h, w - r, h); sh.lineTo(-w + r, h); sh.quadraticCurveTo(-w, h, -w, h - r); sh.lineTo(-w, -h + r); sh.quadraticCurveTo(-w, -h, -w + r, -h);
    const bodyG = new THREE.ExtrudeGeometry(sh, { depth: T0 - 0.002, bevelEnabled: true, bevelThickness: 0.001, bevelSize: 0.001, bevelSegments: 3, curveSegments: 10 });
    bodyG.translate(0, 0, -T0 / 2 + 0.001);
    const frame = new THREE.MeshStandardMaterial({ color: 0x2a2c30, roughness: 0.3, metalness: 0.85 });
    const glassBlack = new THREE.MeshStandardMaterial({ color: 0x050506, roughness: 0.08, metalness: 0.2 });
    this.body = new THREE.Mesh(bodyG, [glassBlack, frame]);
    this.body.castShadow = true; this.group.add(this.body);
    // 뒷면 카메라 섬
    const cam = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.03, 0.0016), frame); cam.position.set(-0.016, 0.055, -T0 / 2 - 0.0008); this.group.add(cam);
    for (const [x, y] of [[-0.022, 0.062], [-0.022, 0.048], [-0.01, 0.055]]) { const l = new THREE.Mesh(new THREE.CylinderGeometry(0.0045, 0.0045, 0.002, 16), glassBlack); l.rotation.x = Math.PI / 2; l.position.set(x, y, -T0 / 2 - 0.0018); this.group.add(l); }
    // 화면
    this.canvas = document.createElement('canvas'); this.canvas.width = 600; this.canvas.height = 1280;
    this.tex = new THREE.CanvasTexture(this.canvas); this.tex.colorSpace = THREE.SRGBColorSpace; this.tex.anisotropy = 4;
    this.screenMat = new THREE.MeshBasicMaterial({ map: this.tex, toneMapped: false });
    this.screen = new THREE.Mesh(new THREE.PlaneGeometry(W0 - BEZEL * 2, H0 - BEZEL * 2), this.screenMat);
    this.screen.position.z = T0 / 2 + 0.0004; this.group.add(this.screen);
    this.screenW = W0 - BEZEL * 2; this.screenH = H0 - BEZEL * 2;
    // 기물 그림
    this.img = {};
    this.loaded = 0;
    for (const c of CODES) { const im = new Image(); im.onload = () => { this.loaded++; if (this.last) this.draw(this.last); }; im.src = `/pieces/${c}.svg`; this.img[c] = im; }
    this.flash = 0;
  }

  // 화면 비율(가로/세로)을 손에 든 앱 화면과 같게
  setAspect(a) {
    if (Math.abs((this.aspect || 0) - a) < 0.005) return;
    this.aspect = a;
    this.screenH = H0 - BEZEL * 2; this.screenW = this.screenH * a;
    const w = this.screenW + BEZEL * 2;
    this.body.scale.x = w / W0;
    this.screen.geometry.dispose(); this.screen.geometry = new THREE.PlaneGeometry(this.screenW, this.screenH);
    this.canvas.width = 600; this.canvas.height = Math.round(600 / a);
    this.tex.dispose(); this.tex = new THREE.CanvasTexture(this.canvas); this.tex.colorSpace = THREE.SRGBColorSpace; this.screenMat.map = this.tex; this.screenMat.needsUpdate = true;
    if (this.last) this.draw(this.last);
  }

  // 지금 국면을 체스 앱 화면처럼 그림
  draw(st) {
    this.last = st;
    const c = this.canvas.getContext('2d'), W = this.canvas.width, H = this.canvas.height;
    c.fillStyle = BG; c.fillRect(0, 0, W, H);
    const pad = 16, bw = W - pad * 2;
    const info = st.info || {};
    // 상태줄
    c.fillStyle = '#e8e6e3'; c.font = '600 22px system-ui, sans-serif'; c.textBaseline = 'middle';
    c.textAlign = 'left'; c.fillText('9:41', 24, 26); c.textAlign = 'center'; c.fillText('체스', W / 2, 26); c.textAlign = 'right'; c.fillText('LTE 87%', W - 24, 26);
    const bar = (y, p) => {
      c.fillStyle = BAR; this.rr(c, pad, y, bw, 58, 10); c.fill();
      c.fillStyle = p && p.active ? '#81b64c' : '#5a5653'; this.rr(c, pad + 8, y + 8, 42, 42, 8); c.fill();
      c.fillStyle = '#fff'; c.textAlign = 'left'; c.font = '700 24px "Noto Sans KR", system-ui, sans-serif'; c.fillText((p && p.name) || '', pad + 62, y + 29);
      if (p && p.clock) { c.textAlign = 'right'; c.fillStyle = p.active ? '#fff' : '#a9a6a2'; c.font = '700 28px ui-monospace, monospace'; c.fillText(p.clock, W - pad - 14, y + 30); }
    };
    let y = 52;
    bar(y, info.top); y += 66;
    const sq = bw / 8, flip = st.orientation === 'b';
    const map = new Map(); for (const row of st.board || []) for (const s of row) if (s) map.set(s.square, s.color + s.type.toUpperCase());
    for (let r = 0; r < 8; r++) for (let f = 0; f < 8; f++) {
      const file = flip ? 7 - f : f, rank = flip ? r : 7 - r;
      const name = 'abcdefgh'[file] + (rank + 1);
      const x = pad + f * sq, yy = y + r * sq;
      c.fillStyle = (file + rank) % 2 ? LIGHT : DARK; c.fillRect(x, yy, sq + 0.5, sq + 0.5);
      if (st.lastMove && (st.lastMove[0] === name || st.lastMove[1] === name)) { c.fillStyle = 'rgba(255,255,51,0.42)'; c.fillRect(x, yy, sq + 0.5, sq + 0.5); }
      if (st.check === name) { const g = c.createRadialGradient(x + sq / 2, yy + sq / 2, 2, x + sq / 2, yy + sq / 2, sq * 0.6); g.addColorStop(0, 'rgba(255,40,30,0.9)'); g.addColorStop(1, 'rgba(255,40,30,0)'); c.fillStyle = g; c.fillRect(x, yy, sq, sq); }
      const p = map.get(name); const im = p && this.img[p];
      if (im && im.complete && im.naturalWidth) c.drawImage(im, x + 2, yy + 2, sq - 4, sq - 4);
    }
    y += bw + 8;
    bar(y, info.bottom); y += 66;
    // 기보 줄
    c.fillStyle = BAR; this.rr(c, pad, y, bw, 46, 10); c.fill();
    c.fillStyle = '#d9d7d3'; c.font = '500 22px system-ui, sans-serif'; c.textAlign = 'right';
    c.fillText((info.moves || '').slice(-38), W - pad - 12, y + 24);
    // 새 알림 (상대가 두었을 때)
    if (st.notice) {
      c.fillStyle = 'rgba(30,30,32,0.92)'; this.rr(c, pad + 10, 64, bw - 20, 70, 16); c.fill();
      c.fillStyle = '#fff'; c.textAlign = 'left'; c.font = '700 24px "Noto Sans KR", system-ui, sans-serif'; c.fillText(st.notice, pad + 30, 99);
    }
    this.tex.needsUpdate = true;
  }

  rr(c, x, y, w, h, r) { c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); }
}
