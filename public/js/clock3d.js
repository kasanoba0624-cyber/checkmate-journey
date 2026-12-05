// 코드로 만든 디지털 체스 시계 (Poly Haven에 없음). 수를 두면 둔 쪽 버튼이 눌림.
import * as THREE from 'three';

function lcdTexture() {
  const c = document.createElement('canvas'); c.width = 512; c.height = 128;
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return { c, t, ctx: c.getContext('2d') };
}

export class Clock3D {
  constructor() {
    this.group = new THREE.Group();
    const L = 0.2, D = 0.075, H = 0.06; // 길이(z), 깊이(x), 높이
    const body = new THREE.Mesh(new THREE.BoxGeometry(D, H, L), new THREE.MeshStandardMaterial({ color: 0x1b1d20, roughness: 0.42, metalness: 0.1 }));
    body.position.y = H / 2; body.castShadow = true; body.receiveShadow = true;
    // 앞면을 사용자 쪽으로 기울인 사다리꼴 느낌: 앞면 패널
    const face = new THREE.Mesh(new THREE.PlaneGeometry(L * 0.86, H * 0.62), null);
    this.lcd = lcdTexture();
    face.material = new THREE.MeshBasicMaterial({ map: this.lcd.t, toneMapped: false });
    face.rotation.y = Math.PI / 2; face.position.set(D / 2 + 0.0008, H * 0.5, 0);
    this.group.add(body, face);
    // 위쪽 버튼 두 개: z<0 쪽 = 아래쪽(내) 버튼, z>0 = 위쪽(상대) 버튼
    this.buttons = {};
    for (const [side, z] of [['near', -L * 0.27], ['far', L * 0.27]]) {
      const g = new THREE.Group();
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.02, 0.014, 24), new THREE.MeshStandardMaterial({ color: side === 'near' ? 0xd8d2c4 : 0x3a3d42, roughness: 0.5 }));
      cap.castShadow = true;
      g.add(cap); g.position.set(0, H + 0.007, z);
      this.group.add(g);
      this.buttons[side] = { g, press: 0 };
    }
    this.lit = null; this.last = '';
  }

  // near/far 시간 문자열과 흐르는 쪽, 깜빡임
  setDisplay(nearTxt, farTxt, running, lowNear, lowFar) {
    const key = nearTxt + '|' + farTxt + '|' + running + lowNear + lowFar + (Math.floor(performance.now() / 500) % 2);
    if (key === this.last) return; this.last = key;
    const { c, ctx, t } = this.lcd;
    ctx.fillStyle = '#9fb08a'; ctx.fillRect(0, 0, c.width, c.height);
    const g = ctx.createLinearGradient(0, 0, 0, c.height); g.addColorStop(0, 'rgba(255,255,255,.18)'); g.addColorStop(1, 'rgba(0,0,0,.12)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, c.width, c.height);
    ctx.fillStyle = '#1d2418'; ctx.fillRect(c.width / 2 - 2, 10, 4, c.height - 20);
    const blink = Math.floor(performance.now() / 500) % 2 === 0;
    const draw = (txt, x, on, low) => {
      ctx.font = 'bold 74px "DejaVu Sans Mono", ui-monospace, monospace';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillStyle = low && on && blink ? '#7a1a12' : '#1d2418';
      ctx.fillText(txt, x, c.height / 2 + 4);
      if (on) { ctx.fillStyle = '#1d2418'; ctx.beginPath(); ctx.arc(x, 14, 6, 0, Math.PI * 2); ctx.fill(); }
    };
    // 판 쪽에서 볼 때 왼쪽이 near(내 쪽) — 앞면은 +x 를 향하고 z<0 이 오른쪽에 보이므로 순서 주의
    draw(farTxt, c.width * 0.25, running === 'far', lowFar);
    draw(nearTxt, c.width * 0.75, running === 'near', lowNear);
    t.needsUpdate = true;
  }

  press(side) { this.buttons[side].press = 1; }

  update(dt) {
    for (const b of Object.values(this.buttons)) {
      b.press = Math.max(0, b.press - dt / 0.15);
      const k = Math.sin(Math.min(1, b.press) * Math.PI);
      b.g.position.y = 0.06 + 0.007 - k * 0.006;
    }
  }
}
