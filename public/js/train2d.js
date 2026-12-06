// 기차 안 (2D 전용 배경): 비 오는 날 달리는 기차의 창가. 창밖으로 들판 → 터널 → 강(철교) → 도시가 차례로 지나가고,
// 유리에 빗줄기가 비스듬히 흐르며, 차체가 살짝 흔들림. 휴대폰 체스 앱 화면은 DOM(보드)이 맡음
const TAU = Math.PI * 2;
const hash = (n) => { const s = Math.sin(n * 127.1) * 43758.5453; return s - Math.floor(s); };
const vnoise = (x) => { const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f); return hash(i) * (1 - u) + hash(i + 1) * u; };
const SEGS = [['field', 38], ['tunnel', 7], ['river', 16], ['field2', 20], ['city', 30], ['tunnel', 6]];
const LOOP = SEGS.reduce((a, s) => a + s[1], 0);

export class TrainView {
  constructor(canvas) {
    this.cv = canvas; this.ctx = canvas.getContext('2d');
    this.t = 0; this.running = false; this.last = 0;
    this.drops = []; this.streaks = [];
    for (let i = 0; i < 90; i++) this.drops.push({ x: Math.random(), y: Math.random(), r: 1 + Math.random() * 3, a: 0.25 + Math.random() * 0.4 });
    for (let i = 0; i < 26; i++) this.streaks.push({ x: Math.random(), y: Math.random(), sp: 0.12 + Math.random() * 0.22, len: 0.03 + Math.random() * 0.06 });
    this._frame = (ts) => { if (!this.running) return; const dt = Math.min(0.05, (ts - (this.last || ts)) / 1000); this.last = ts; this.t += dt; this.draw(dt); requestAnimationFrame(this._frame); };
    this.resize = this.resize.bind(this);
  }
  start() { if (this.running) return; this.running = true; this.last = 0; window.addEventListener('resize', this.resize); this.resize(); requestAnimationFrame(this._frame); }
  stop() { this.running = false; window.removeEventListener('resize', this.resize); }
  resize() { const d = Math.min(2, window.devicePixelRatio || 1); this.dpr = d; this.cv.width = Math.round(innerWidth * d); this.cv.height = Math.round(innerHeight * d); }

  seg(t) { let x = t % LOOP; for (const [n, len] of SEGS) { if (x < len) return { name: n, k: x / len, left: len - x, into: x }; x -= len; } return { name: 'field', k: 0, left: 1, into: 0 }; }

  draw(dt) {
    const c = this.ctx, W = this.cv.width, H = this.cv.height, t = this.t;
    c.setTransform(1, 0, 0, 1, 0, 0);
    // 흔들림: 레일 이음매마다 툭, 평소엔 잔잔하게
    const jolt = Math.max(0, Math.sin(t * 2.7)) ** 30 * 3;
    const ox = Math.sin(t * 11) * 0.8 + Math.sin(t * 3.3) * 1.2, oy = Math.sin(t * 17) * 0.6 + jolt;
    c.translate(ox * this.dpr, oy * this.dpr);
    // 창 위치
    const wx0 = W * 0.04, wx1 = W * 0.96, wy0 = H * 0.07, wy1 = H * 0.7, R = 28 * this.dpr;
    // 실내 벽
    c.fillStyle = '#2b3534'; c.fillRect(-20, -20, W + 40, H + 40);
    const wall = c.createLinearGradient(0, 0, 0, H); wall.addColorStop(0, '#3a4746'); wall.addColorStop(1, '#222b2a'); c.fillStyle = wall; c.fillRect(-20, -20, W + 40, H + 40);
    // 바깥 (창 안쪽으로 잘라서)
    c.save(); this.round(wx0, wy0, wx1 - wx0, wy1 - wy0, R); c.clip();
    this.outside(c, wx0, wy0, wx1 - wx0, wy1 - wy0, t);
    this.rain(c, wx0, wy0, wx1 - wx0, wy1 - wy0, dt);
    // 유리 반사
    const gl = c.createLinearGradient(wx0, wy0, wx1, wy1); gl.addColorStop(0, 'rgba(255,255,255,0.07)'); gl.addColorStop(0.5, 'rgba(255,255,255,0)'); gl.addColorStop(1, 'rgba(255,255,255,0.04)'); c.fillStyle = gl; c.fillRect(wx0, wy0, wx1 - wx0, wy1 - wy0);
    c.restore();
    // 창틀 (알루미늄) + 가운데 세로 틀
    c.lineWidth = 14 * this.dpr; c.strokeStyle = '#9aa2a8'; this.round(wx0, wy0, wx1 - wx0, wy1 - wy0, R); c.stroke();
    c.lineWidth = 3 * this.dpr; c.strokeStyle = '#d0d6da'; this.round(wx0 + 6 * this.dpr, wy0 + 6 * this.dpr, wx1 - wx0 - 12 * this.dpr, wy1 - wy0 - 12 * this.dpr, R - 6 * this.dpr); c.stroke();
    c.fillStyle = '#8d959b'; c.fillRect(W * 0.5 - 6 * this.dpr, wy0, 12 * this.dpr, wy1 - wy0);
    // 커튼 (양옆, 주름)
    for (const side of [0, 1]) {
      const cx0 = side ? wx1 - W * 0.07 : wx0 - W * 0.03, cw = W * 0.1;
      for (let i = 0; i < 7; i++) { const x = cx0 + i * cw / 7; const g = c.createLinearGradient(x, 0, x + cw / 7, 0); g.addColorStop(0, '#6a2f2a'); g.addColorStop(0.5, '#8e443c'); g.addColorStop(1, '#5a2724'); c.fillStyle = g; c.fillRect(x, wy0 - 30 * this.dpr, cw / 7 + 1, wy1 - wy0 + 50 * this.dpr); }
      c.fillStyle = '#4a201c'; c.fillRect(cx0, wy0 + (wy1 - wy0) * 0.55, cw, 10 * this.dpr);
    }
    c.fillStyle = '#c8ccd0'; c.fillRect(wx0 - 30, wy0 - 34 * this.dpr, wx1 - wx0 + 60, 6 * this.dpr);   // 커튼 봉
    // 창턱 + 접이식 탁자
    c.fillStyle = '#a7aeb3'; c.fillRect(wx0 - 10, wy1 + 4 * this.dpr, wx1 - wx0 + 20, 14 * this.dpr);
    const tb = c.createLinearGradient(0, wy1 + 18 * this.dpr, 0, H); tb.addColorStop(0, '#6e4a32'); tb.addColorStop(1, '#3e281a'); c.fillStyle = tb;
    c.beginPath(); c.moveTo(wx0 - 10, wy1 + 18 * this.dpr); c.lineTo(wx1 + 10, wy1 + 18 * this.dpr); c.lineTo(W + 40, H + 30); c.lineTo(-40, H + 30); c.closePath(); c.fill();
    // 탁자 위 종이컵 (김)
    const cx = W * 0.85, cy = H * 0.86, s = this.dpr;
    c.fillStyle = '#efe8dc'; c.beginPath(); c.moveTo(cx - 22 * s, cy - 50 * s); c.lineTo(cx + 22 * s, cy - 50 * s); c.lineTo(cx + 17 * s, cy); c.lineTo(cx - 17 * s, cy); c.closePath(); c.fill();
    c.fillStyle = '#7a4a2a'; c.fillRect(cx - 21 * s, cy - 34 * s, 42 * s, 12 * s);
    for (let i = 0; i < 3; i++) { const y = cy - 60 * s - ((t * 18 + i * 20) % 60) * s; c.strokeStyle = `rgba(255,255,255,${0.18 * (1 - ((t * 18 + i * 20) % 60) / 60)})`; c.lineWidth = 3 * s; c.beginPath(); c.moveTo(cx, y + 14 * s); c.quadraticCurveTo(cx + Math.sin(t * 2 + i) * 10 * s, y, cx, y - 14 * s); c.stroke(); }
    // 터널 안에선 실내가 형광등 빛으로
    const sg = this.seg(t);
    if (sg.name === 'tunnel') { c.fillStyle = 'rgba(200,220,255,0.05)'; c.fillRect(-20, -20, W + 40, H + 40); }
  }

  round(x, y, w, h, r) { const c = this.ctx; c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); }

  outside(c, x, y, w, h, t) {
    const sg = this.seg(t);
    const sp = w * 0.9;              // 가까운 것들이 지나가는 속도 (px/s)
    const night = sg.name === 'city' ? 0.35 : 0;
    // 하늘 (흐림·비)
    const sky = c.createLinearGradient(0, y, 0, y + h); sky.addColorStop(0, night ? '#3e4652' : '#66727e'); sky.addColorStop(1, night ? '#6a6e78' : '#a7b1b8'); c.fillStyle = sky; c.fillRect(x, y, w, h);
    // 구름 띠
    c.fillStyle = 'rgba(70,78,88,0.35)'; for (let i = 0; i < 6; i++) { const cx = x + ((i * 0.27 * w - t * w * 0.006) % (w * 1.6) + w * 1.6) % (w * 1.6) - w * 0.3; c.beginPath(); c.ellipse(cx, y + h * (0.12 + (i % 3) * 0.07), w * 0.25, h * 0.06, 0, 0, TAU); c.fill(); }
    const hor = y + h * 0.58;
    // 먼 산
    c.fillStyle = night ? '#4a5060' : '#7c8892';
    c.beginPath(); c.moveTo(x, hor); for (let i = 0; i <= 60; i++) { const px = x + i * w / 60; c.lineTo(px, hor - h * 0.16 * vnoise(i * 0.25 + t * 0.03) - h * 0.04); } c.lineTo(x + w, hor); c.closePath(); c.fill();

    if (sg.name === 'field' || sg.name === 'field2') {
      c.fillStyle = '#6c7f4c'; c.fillRect(x, hor, w, h);
      // 밭 고랑 (원근)
      c.strokeStyle = 'rgba(60,72,40,0.5)'; c.lineWidth = 2 * this.dpr; for (let i = 0; i < 14; i++) { const yy = hor + (i / 14) ** 2 * h * 0.45; c.beginPath(); c.moveTo(x, yy); c.lineTo(x + w, yy); c.stroke(); }
      // 중간: 나무·집 (천천히)
      for (let i = 0; i < 9; i++) { const px = x + (((i * 0.19 + 0.05) * w * 2 - t * sp * 0.18) % (w * 2) + w * 2) % (w * 2) - w * 0.4; const kind = hash(i + 3); if (kind < 0.6) { c.fillStyle = '#3e5434'; c.beginPath(); c.ellipse(px, hor - h * 0.06, w * 0.03, h * 0.07, 0, 0, TAU); c.fill(); c.fillStyle = '#4a3a2a'; c.fillRect(px - 2 * this.dpr, hor - h * 0.01, 4 * this.dpr, h * 0.03); } else { c.fillStyle = '#c8bca8'; c.fillRect(px, hor - h * 0.06, w * 0.05, h * 0.06); c.fillStyle = '#8a3a2a'; c.beginPath(); c.moveTo(px - w * 0.006, hor - h * 0.06); c.lineTo(px + w * 0.025, hor - h * 0.1); c.lineTo(px + w * 0.056, hor - h * 0.06); c.fill(); } }
    } else if (sg.name === 'river') {
      c.fillStyle = '#5e6f52'; c.fillRect(x, hor, w, h * 0.06);
      const wg = c.createLinearGradient(0, hor + h * 0.06, 0, y + h); wg.addColorStop(0, '#6c7c88'); wg.addColorStop(1, '#4a5864'); c.fillStyle = wg; c.fillRect(x, hor + h * 0.06, w, h);
      c.strokeStyle = 'rgba(220,230,240,0.25)'; c.lineWidth = 1.5 * this.dpr; for (let i = 0; i < 30; i++) { const yy = hor + h * 0.08 + hash(i) * h * 0.35; const px = x + ((hash(i + 9) * w - t * sp * 0.05 * (1 + yy / h)) % w + w) % w; c.beginPath(); c.moveTo(px, yy); c.lineTo(px + w * 0.04, yy); c.stroke(); }
      // 철교 트러스 (빠르게)
      const fade = Math.min(1, sg.into / 1.2, sg.left / 1.2);
      if (fade > 0) { c.strokeStyle = `rgba(40,44,48,${0.9 * fade})`; c.lineWidth = 7 * this.dpr; const pitch = w * 0.22; const off = ((-t * sp * 1.3) % pitch + pitch) % pitch; for (let px = x - pitch + off; px < x + w + pitch; px += pitch) { c.beginPath(); c.moveTo(px, y); c.lineTo(px + pitch / 2, y + h); c.lineTo(px + pitch, y); c.stroke(); } c.lineWidth = 10 * this.dpr; c.beginPath(); c.moveTo(x, y + h * 0.04); c.lineTo(x + w, y + h * 0.04); c.stroke(); }
    } else if (sg.name === 'city') {
      c.fillStyle = '#4a4e56'; c.fillRect(x, hor, w, h);
      for (let layer = 0; layer < 2; layer++) {
        const v = layer ? 0.35 : 0.12, base = hor + (layer ? h * 0.12 : 0);
        for (let i = 0; i < 14; i++) {
          const bw = w * (0.08 + hash(i + layer * 31) * 0.08), bh = h * (0.18 + hash(i * 7 + layer) * 0.35);
          const px = x + (((i * 0.13) * w * 2.2 - t * sp * v) % (w * 2.2) + w * 2.2) % (w * 2.2) - w * 0.4;
          c.fillStyle = layer ? '#3a3e46' : '#5a5e68'; c.fillRect(px, base - bh, bw, bh + h);
          for (let fy = base - bh + 8 * this.dpr; fy < base - 6 * this.dpr; fy += 12 * this.dpr) for (let fx = px + 6 * this.dpr; fx < px + bw - 8 * this.dpr; fx += 11 * this.dpr) if (hash(fx * 0.37 + fy * 0.11 + i) > 0.55) { c.fillStyle = 'rgba(255,214,150,0.85)'; c.fillRect(fx, fy, 5 * this.dpr, 6 * this.dpr); }
        }
      }
    }
    // 가까운 전신주와 전선 (휙휙)
    if (sg.name !== 'tunnel') {
      const pitch = w * 0.75, off = ((-t * sp * 1.6) % pitch + pitch) % pitch;
      const poles = []; for (let px = x - pitch + off; px < x + w + pitch; px += pitch) poles.push(px);
      c.strokeStyle = 'rgba(30,30,32,0.8)'; c.lineWidth = 1.6 * this.dpr;
      for (let k = 0; k < 3; k++) { c.beginPath(); for (let i = 0; i < poles.length - 1; i++) { const a = poles[i], b = poles[i + 1], yy = y + h * (0.12 + k * 0.04); c.moveTo(a, yy); c.quadraticCurveTo((a + b) / 2, yy + h * 0.06, b, yy); } c.stroke(); }
      c.fillStyle = '#2a2622'; for (const px of poles) { c.fillRect(px - 5 * this.dpr, y, 10 * this.dpr, h); c.fillRect(px - 22 * this.dpr, y + h * 0.11, 44 * this.dpr, 5 * this.dpr); }
    }
    // 터널: 어둡게 + 지나가는 주황 등
    if (sg.name === 'tunnel') {
      const inA = Math.min(1, sg.into / 0.5, sg.left / 0.5);
      c.fillStyle = `rgba(10,10,12,${0.92 * inA + 0.05})`; c.fillRect(x, y, w, h);
      const pitch = w * 0.5, off = ((-t * sp * 2) % pitch + pitch) % pitch;
      for (let px = x - pitch + off; px < x + w + pitch; px += pitch) { const g = c.createRadialGradient(px, y + h * 0.18, 0, px, y + h * 0.18, w * 0.08); g.addColorStop(0, `rgba(255,170,80,${0.9 * inA})`); g.addColorStop(1, 'rgba(255,170,80,0)'); c.fillStyle = g; c.fillRect(px - w * 0.1, y, w * 0.2, h * 0.4); c.fillStyle = `rgba(255,150,60,${inA})`; c.fillRect(px - w * 0.05, y + h * 0.18 - 2 * this.dpr, w * 0.1, 4 * this.dpr); }
    }
    // 비 오는 날의 뿌연 공기
    c.fillStyle = 'rgba(160,170,180,0.12)'; c.fillRect(x, y, w, h);
  }

  rain(c, x, y, w, h, dt) {
    // 맺힌 방울 (움직이는 기차라 아주 천천히 뒤로 밀림)
    for (const d of this.drops) {
      d.x -= dt * 0.004; if (d.x < 0) { d.x = 1; d.y = Math.random(); }
      const px = x + d.x * w, py = y + d.y * h, r = d.r * this.dpr;
      c.fillStyle = `rgba(200,210,220,${d.a * 0.5})`; c.beginPath(); c.arc(px, py, r, 0, TAU); c.fill();
      c.fillStyle = `rgba(255,255,255,${d.a * 0.6})`; c.beginPath(); c.arc(px - r * 0.3, py - r * 0.3, r * 0.35, 0, TAU); c.fill();
    }
    // 바람에 비스듬히 흐르는 빗줄기
    c.lineCap = 'round';
    for (const s of this.streaks) {
      s.x -= s.sp * dt * 1.6; s.y += s.sp * dt * 0.7;
      if (s.x < -0.05 || s.y > 1.05) { s.x = 0.2 + Math.random() * 0.85; s.y = Math.random() * 0.6; }
      const px = x + s.x * w, py = y + s.y * h;
      c.strokeStyle = 'rgba(220,230,240,0.35)'; c.lineWidth = 2 * this.dpr; c.beginPath(); c.moveTo(px, py); c.lineTo(px + s.len * w * 1.6, py - s.len * h * 0.7); c.stroke();
    }
  }
}
