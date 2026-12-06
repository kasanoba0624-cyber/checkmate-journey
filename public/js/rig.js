// 상대 캐릭터 (그라데이션 데스매치 기본 사람 모델): 앉은 자세, 숨쉬기, 몸 숙이기·반쯤 일어서기, 팔 뻗기(2관절 IK)
// 자동 검사 기준: 팔·손·몸·다리 정점이 탁자 상판·판·기물 높이(킹 + 1.5cm) 안으로 0개, 64칸 모두 손끝이 닿음,
// 등→목 꺾임 20° 이하, 목→머리 35° 이하.
import * as THREE from 'three';

const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _q = new THREE.Quaternion(), _pq = new THREE.Quaternion(), _m = new THREE.Quaternion();
const UP = new THREE.Vector3(0, 1, 0);
const DOWN = new THREE.Vector3(0, -1, 0);
const deg = THREE.MathUtils.degToRad;

// bone 이 child 쪽을 가리키는 방향을 월드 방향 dir 로 돌림
export function aim(bone, child, dir) {
  bone.updateWorldMatrix(true, false);
  child.updateWorldMatrix(false, false);
  bone.getWorldPosition(_a); child.getWorldPosition(_b);
  const cur = _b.sub(_a);
  if (cur.lengthSq() < 1e-10 || dir.lengthSq() < 1e-10) return;
  _q.setFromUnitVectors(cur.normalize(), dir.clone().normalize());
  bone.parent.getWorldQuaternion(_pq);
  _m.copy(_pq).invert().multiply(_q).multiply(_pq);
  bone.quaternion.premultiply(_m);
  bone.updateWorldMatrix(false, true);
}

// 방향 a 를 b 쪽으로 돌리되 최대 maxRad 까지만
function turnToward(a, b, maxRad) {
  const ang = a.angleTo(b);
  if (ang <= maxRad || ang < 1e-6) return b.clone();
  const axis = new THREE.Vector3().crossVectors(a, b);
  if (axis.lengthSq() < 1e-10) return a.clone();
  return a.clone().applyAxisAngle(axis.normalize(), maxRad);
}

// 2관절 위치 풀이: 시작점 s, 길이 a·b, 목표 t, 굽힘 방향 pole → 가운데 관절 위치
function twoBone(s, a, b, t, pole) {
  const toT = t.clone().sub(s);
  let d = toT.length();
  d = Math.min(Math.max(d, Math.abs(a - b) + 1e-3), (a + b) * 0.999);
  const dir = toT.normalize();
  const cosA = (a * a + d * d - b * b) / (2 * a * d), sinA = Math.sqrt(Math.max(0, 1 - cosA * cosA));
  const p = pole.clone().sub(dir.clone().multiplyScalar(pole.dot(dir))).normalize();
  return { mid: s.clone().add(dir.clone().multiplyScalar(a * cosA)).add(p.multiplyScalar(a * sinA)), dir, d, cosA, sinA };
}

export class OpponentRig {
  constructor(gltfScene, { color = '#5a8fd8' } = {}) {
    this.root = new THREE.Group();
    this.model = gltfScene;
    this.root.add(this.model);
    this.bones = {};
    this.model.traverse((o) => {
      if (o.isBone || /^mixamorig/.test(o.name)) this.bones[o.name.replace('mixamorig:', '').replace('mixamorig', '')] = o;
      if (o.isSkinnedMesh || o.isMesh) {
        o.castShadow = true; o.receiveShadow = true; o.frustumCulled = false;
        o.material = new THREE.MeshStandardMaterial({ color: new THREE.Color(color), roughness: 0.55, metalness: 0.05 });
        this.mesh = o;
      }
    });
    this.rest = new Map();
    for (const b of Object.values(this.bones)) this.rest.set(b, b.quaternion.clone());
    this.model.rotation.y = Math.PI; // 모델은 +z 를 봄 → 맞은편(-z)을 보게
    this.t = 0;
    this.lean = 0; this.leanDir = new THREE.Vector3(0, 0, -1);
    const hand = () => ({ target: new THREE.Vector3(), rest: new THREE.Vector3(), cur: new THREE.Vector3(), grip: false, follow: null });
    this.hands = { L: hand(), R: hand() };
    this.lookTarget = new THREE.Vector3();
    this.anims = [];
  }

  setColor(c) { this.mesh.material.color.set(c); }
  P(name) { return this.bones[name].getWorldPosition(new THREE.Vector3()); }

  // seat: 엉덩이 관절이 올 월드 위치, table: { top, radius, board(판 반폭) }
  sitAt(seat, table) {
    this.table = table;
    const B = this.bones;
    this.root.position.set(0, 0, 0);
    this.root.updateMatrixWorld(true);
    B.Hips.getWorldPosition(_a);
    this.root.position.add(seat.clone().sub(_a));
    this.root.updateMatrixWorld(true);
    this.seat = seat.clone();
    this.basePos = this.root.position.clone();
    // 앉은 다리
    for (const [b, q] of this.rest) b.quaternion.copy(q);
    this.root.updateMatrixWorld(true);
    for (const s of ['Left', 'Right']) {
      aim(B[s + 'UpLeg'], B[s + 'Leg'], new THREE.Vector3(s === 'Left' ? -0.06 : 0.06, -0.08, -1));
      aim(B[s + 'Leg'], B[s + 'Foot'], new THREE.Vector3(0, -1, -0.12));
      aim(B[s + 'Foot'], B[s + 'ToeBase'], new THREE.Vector3(0, -0.35, -1));
    }
    this.root.updateMatrixWorld(true);
    // 다리 길이와 앉았을 때 발 위치 (일어설 때 발은 바닥에 붙여 둠)
    this.leg = {};
    for (const s of ['Left', 'Right']) {
      this.leg[s] = {
        a: this.P(s + 'UpLeg').distanceTo(this.P(s + 'Leg')),
        b: this.P(s + 'Leg').distanceTo(this.P(s + 'Foot')),
        foot: this.P(s + 'Foot'),
      };
    }
    this.applySpine(0, this.leanDir);
    this.sitPose = new Map();
    for (const b of Object.values(this.bones)) this.sitPose.set(b, b.quaternion.clone());
    // 쉬는 손: 판 바깥 양옆, 아래팔을 탁자에 얹은 자세
    this.hands.L.rest.set(-(table.board + 0.07), table.top + 0.07, seat.z - 0.33);
    this.hands.R.rest.set(table.board + 0.07, table.top + 0.07, seat.z - 0.33);
    for (const h of Object.values(this.hands)) { h.target.copy(h.rest); h.cur.copy(h.rest); h.grip = false; }
    this.lookTarget.set(0, table.top, 0);
    this.armLen = this.P('RightArm').distanceTo(this.P('RightForeArm')) + this.P('RightForeArm').distanceTo(this.P('RightHand'));
    this.handLen = this.P('RightHand').distanceTo(this.P('RightHandIndex4'));
    this.shoulderRest = { L: this.P('LeftArm'), R: this.P('RightArm') };
    this.handWidth = { L: this.measureHandWidth('Left'), R: this.measureHandWidth('Right') };
    // 장갑 모양 손(폭 약 9cm)을 폭 방향(손 뼈 x축)으로 0.6배: 기물을 집을 때 옆 칸 기물에 닿지 않게
    for (const S of ['Left', 'Right']) { const w = this.handWidth[S[0]].clone(); this.bones[S + 'Hand'].scale.set(Math.abs(w.x) > 0.8 ? 0.6 : 1, Math.abs(w.y) > 0.8 ? 0.6 : 1, Math.abs(w.z) > 0.8 ? 0.6 : 1); }
  }

  // 손(장갑 모양, 폭 약 9cm)의 넓은 방향을 손 뼈 기준 좌표로 구함: 손가락 정점들의 퍼짐(주성분)
  measureHandWidth(S) {
    const mesh = this.mesh, g = mesh.geometry, pos = g.attributes.position, si = g.attributes.skinIndex, sw = g.attributes.skinWeight;
    const names = mesh.skeleton.bones.map((b) => b.name.replace(/^mixamorig:?/, ''));
    mesh.updateMatrixWorld(true); mesh.skeleton.update();
    const pts = [], v = new THREE.Vector3();
    for (let i = 0; i < pos.count; i++) {
      let best = 0, w = -1;
      for (let k = 0; k < 4; k++) { const ww = sw.getComponent(i, k); if (ww > w) { w = ww; best = si.getComponent(i, k); } }
      if (!/HandIndex[23]$/.test(names[best]) || !names[best].startsWith(S)) continue;
      v.fromBufferAttribute(pos, i); mesh.applyBoneTransform(i, v); v.applyMatrix4(mesh.matrixWorld); pts.push(v.clone());
    }
    const f = this.P(S + 'HandIndex4').sub(this.P(S + 'HandIndex1')).normalize();
    const c = pts.reduce((a, p) => a.add(p), new THREE.Vector3()).multiplyScalar(1 / Math.max(1, pts.length));
    const q = pts.map((p) => { const d = p.clone().sub(c); return d.sub(f.clone().multiplyScalar(d.dot(f))); });
    let w = new THREE.Vector3(1, 0.3, 0.2).sub(f.clone().multiplyScalar(f.x + 0.3 * f.y + 0.2 * f.z)).normalize();
    for (let it = 0; it < 30; it++) { // 거듭제곱법으로 가장 넓게 퍼진 방향
      const n = new THREE.Vector3();
      for (const d of q) n.add(d.clone().multiplyScalar(d.dot(w)));
      if (n.lengthSq() < 1e-12) break; w = n.normalize();
    }
    const hq = this.bones[S + 'Hand'].getWorldQuaternion(new THREE.Quaternion()).invert();
    return w.applyQuaternion(hq); // 손 뼈 기준
  }

  // 몸: 필요하면 반쯤 일어서고(발은 바닥에, 무릎은 탁자 아래), 그 위로 상체를 숙임
  applyBody(lean, dir) {
    const B = this.bones, T = this.table;
    const rise = 0.24 * Math.min(1, lean * 1.4);
    this.root.position.copy(this.basePos).add(new THREE.Vector3(0, rise, 0));
    this.root.updateMatrixWorld(true);
    const rf = rise / 0.24;
    for (const s of ['Left', 'Right']) {
      const L = this.leg[s];
      const hip = this.P(s + 'UpLeg');
      const foot = L.foot.clone().add(new THREE.Vector3(0, 0, 0.24 * rf)); // 일어서며 발을 뒤로 당김
      const pole = new THREE.Vector3(s === 'Left' ? -0.15 : 0.15, 0, -1);  // 무릎은 앞쪽(-z)
      const { mid } = twoBone(hip, L.a, L.b, foot, pole);
      aim(B[s + 'UpLeg'], B[s + 'Leg'], mid.clone().sub(hip));
      aim(B[s + 'Leg'], B[s + 'Foot'], foot.clone().sub(mid));
      aim(B[s + 'Foot'], B[s + 'ToeBase'], new THREE.Vector3(0, -0.35, -1));
    }
    this.applySpine(lean, dir);
    // 목뿌리가 판 위로 낮게 오면(기물에 닿을 높이) 그만큼 몸을 더 일으킴
    if (T) {
      const n = this.P('Neck');
      const minY = T.top + 0.017 + 0.095 + 0.09;
      if (Math.abs(n.x) < T.board + 0.08 && Math.abs(n.z) < T.board + 0.08 && n.y < minY) {
        this.root.position.y += minY - n.y; this.root.updateMatrixWorld(true);
      }
    }
  }

  applySpine(lean, dir) {
    const B = this.bones;
    // 허리→등→가슴 순으로 숙임이 쌓임 (누적 비율), 수직에서 최대 75°
    const seg = (base, share) => {
      const ang = Math.min(base + lean * 0.95 * share, deg(75));
      return UP.clone().multiplyScalar(Math.cos(ang)).add(dir.clone().multiplyScalar(Math.sin(ang)));
    };
    aim(B.Spine, B.Spine1, seg(0.1, 0.45));
    aim(B.Spine1, B.Spine2, seg(0.16, 0.75));
    aim(B.Spine2, B.Neck, seg(0.2, 1.0));
  }

  // 2관절 IK: 어깨→팔꿈치→손목이 wrist 에 오게. fingerDir 가 있으면 손가락을 그 방향으로.
  solveArm(side, wrist, fingerDir) {
    const B = this.bones, S = side === 'L' ? 'Left' : 'Right', T = this.table;
    const arm = B[S + 'Arm'], fore = B[S + 'ForeArm'], hand = B[S + 'Hand'];
    arm.updateWorldMatrix(true, true);
    const sp = this.P(S + 'Arm');
    const a = sp.distanceTo(this.P(S + 'ForeArm')), b = this.P(S + 'ForeArm').distanceTo(this.P(S + 'Hand'));
    // 팔꿈치 최저 높이: 탁자 위면 상판 + 팔 두께, 판 위면 가장 큰 기물(킹 9.5cm) + 팔 두께
    const onTable = (v) => Math.hypot(v.x, v.z) < T.radius + 0.06;
    const overB = (v) => Math.abs(v.x) < T.board + 0.05 && Math.abs(v.z) < T.board + 0.05;
    const minYAt = (v) => (overB(v) ? T.top + 0.017 + 0.095 + 0.065 : onTable(v) ? T.top + 0.055 : -Infinity);
    const pole = new THREE.Vector3(side === 'L' ? -0.6 : 0.6, -0.35, 0.8); // 바깥·뒤로, 조금 아래로
    const base = twoBone(sp, a, b, wrist, pole);
    const p0 = pole.clone().sub(base.dir.clone().multiplyScalar(pole.dot(base.dir))).normalize();
    let elbow = null, bestScore = -Infinity;
    for (let k = 0; k <= 24; k++) { // 0°, ±15°, ±30° … 기본 방향에 가까운 것부터
      const ang = (k % 2 ? 1 : -1) * Math.ceil(k / 2) * (Math.PI / 12);
      const p = p0.clone().applyAxisAngle(base.dir, ang);
      const e = sp.clone().add(base.dir.clone().multiplyScalar(a * base.cosA)).add(p.multiplyScalar(a * base.sinA));
      const margin = e.y - minYAt(e);
      if (margin >= 0) { elbow = e; break; }
      if (margin > bestScore) { bestScore = margin; elbow = e; }
    }
    aim(arm, fore, elbow.clone().sub(sp));
    const W = sp.clone().add(base.dir.clone().multiplyScalar(base.d));
    aim(fore, hand, W.clone().sub(elbow));
    const idx = B[S + 'HandIndex1'];
    if (!idx) return;
    let want;
    if (fingerDir) want = fingerDir.clone();
    else want = W.clone().sub(elbow).normalize().add(new THREE.Vector3(0, -0.6, 0)).normalize();
    // 손끝이 상판(판 위면 판)보다 위에 오게
    const overBoard = Math.abs(W.x) < T.board + 0.03 && Math.abs(W.z) < T.board + 0.03;
    const floorY = T.top + (overBoard ? 0.017 + 0.03 : 0.055);
    const minDy = (floorY - W.y) / (this.handLen + 0.01);
    if (want.y < minDy) { const h = Math.sqrt(Math.max(0, 1 - minDy * minDy)); const hz = new THREE.Vector3(want.x, 0, want.z); if (hz.lengthSq() < 1e-6) hz.set(0, 0, -1); hz.normalize(); want.copy(hz.multiplyScalar(h)).setY(Math.min(1, minDy)); }
    aim(hand, idx, want);
    // 기물을 집을 때: 손 넓은 면의 방향을 맞춤
    if (fingerDir && this.handWidth) {
      const axis = want.clone().normalize();
      const hq = hand.getWorldQuaternion(new THREE.Quaternion());
      const wNow = this.handWidth[side].clone().applyQuaternion(hq);
      wNow.sub(axis.clone().multiplyScalar(wNow.dot(axis)));
      if (wNow.lengthSq() > 1e-8) {
        wNow.normalize();
        // 손의 넓은 면을 수평으로(손가락에 수직인 수평 방향): 가장자리가 손가락 선보다 아래로 내려가지 않음
        let bestT = new THREE.Vector3().crossVectors(axis, UP);
        if (bestT.lengthSq() < 1e-8) bestT = new THREE.Vector3(1, 0, 0); else bestT.normalize();
        if (wNow.dot(bestT) < 0) bestT.negate();
        if (bestT) {
          const ang = Math.atan2(axis.dot(new THREE.Vector3().crossVectors(wNow, bestT)), wNow.dot(bestT));
          const q = new THREE.Quaternion().setFromAxisAngle(axis, ang);
          const pq = hand.parent.getWorldQuaternion(new THREE.Quaternion());
          hand.quaternion.premultiply(pq.clone().invert().multiply(q).multiply(pq));
          hand.updateWorldMatrix(false, true);
        }
      }
    }
  }

  // 손 옮기기 (초). grip=true 면 to 는 손끝이 닿을 점(기물 머리·시계 버튼), false 면 손목 위치
  moveHand(side, to, dur, grip = false) {
    const h = this.hands[side];
    return new Promise((resolve) => {
      this.anims = this.anims.filter((x) => x.side !== side);
      this.anims.push({ side, from: h.target.clone(), to: to.clone(), t: 0, dur, resolve, grip });
    });
  }
  // 움직이는 기물을 손끝이 따라감 (height: 기물 높이)
  follow(side, obj, height) { this.hands[side].follow = { obj, height }; this.hands[side].grip = true; }
  unfollow(side) { this.hands[side].follow = null; }
  // 진행 중인 손동작을 멈추고 쉬는 자세로
  reset() {
    for (const s of ['L', 'R']) this.hands[s].follow = null;
    this.anims.forEach((a) => a.resolve()); this.anims = [];
    for (const s of ['L', 'R']) this.moveHand(s, this.hands[s].rest, 0.35, false);
  }

  // 손끝 목표 → 손목 위치와 손가락 방향. 먼 칸일수록 손가락을 비스듬히(최대 50°) 뻗음
  wristFor(side) {
    const h = this.hands[side];
    if (!h.grip) return { wrist: h.cur.clone(), fingerDir: null };
    const sh = this.shoulderRest[side];
    const hz = new THREE.Vector3(h.cur.x - sh.x, 0, h.cur.z - sh.z);
    const dist = hz.length(); hz.normalize();
    // 최대 50°: 손끝이 기물 머리(폰 이상)에 있으면 바로 뒤 칸 위를 지나는 높이가 킹(9.5cm)보다 높음
    const th = deg(50) * Math.min(1, Math.max(0, (dist - 0.3) / 0.35));
    const fingerDir = DOWN.clone().multiplyScalar(Math.cos(th)).add(hz.multiplyScalar(Math.sin(th))).normalize();
    // 손가락을 많이 눕힐수록 손끝을 조금 띄움 (최대 1.3cm): 손등 두께가 뒤 칸 킹 머리에 닿지 않게
    const tip = h.cur.clone().add(new THREE.Vector3(0, 0.013 * (th / deg(50)), 0));
    return { wrist: tip.sub(fingerDir.clone().multiplyScalar(this.handLen)), fingerDir };
  }

  // 손이 닿도록 필요한 숙임 정도
  neededLean(wr) {
    let need = 0; const dir = new THREE.Vector3();
    for (const s of ['L', 'R']) {
      const gap = wr[s].wrist.distanceTo(this.shoulderRest[s]) - this.armLen * 0.9;
      if (gap > 0) {
        const n = Math.min(1.6, gap / 0.12);
        if (n > need) { need = n; dir.set(wr[s].wrist.x - this.seat.x, 0, wr[s].wrist.z - this.seat.z); }
      }
    }
    if (need > 0 && dir.lengthSq() > 1e-6) this.leanDir.lerp(dir.normalize(), 0.5).normalize();
    else this.leanDir.lerp(new THREE.Vector3(0, 0, -1), 0.1).normalize();
    return need;
  }

  update(dt, { thinking = false } = {}) {
    if (!this.sitPose) return;
    this.t += dt;
    const B = this.bones, T = this.table;
    for (const a of this.anims) {
      a.t += dt;
      const k = Math.min(1, a.t / a.dur), e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
      const h = this.hands[a.side];
      h.target.lerpVectors(a.from, a.to, e);
      h.target.y += Math.sin(Math.PI * k) * 0.05;
      h.grip = a.grip;
      if (k >= 1) { a.done = true; a.resolve(); }
    }
    this.anims = this.anims.filter((x) => !x.done);
    for (const side of ['L', 'R']) {
      const h = this.hands[side];
      if (h.follow) { h.follow.obj.getWorldPosition(h.target); h.target.y += h.follow.height; }
      h.cur.lerp(h.target, 1 - Math.exp(-dt * 30));
      if (!h.grip && Math.hypot(h.cur.x, h.cur.z) < T.radius + 0.05) h.cur.y = Math.max(h.cur.y, T.top + 0.065);
    }
    let wr = { L: this.wristFor('L'), R: this.wristFor('R') };
    const want = this.neededLean(wr);
    this.lean += (want - this.lean) * (1 - Math.exp(-dt * 8));
    for (const [b, q] of this.sitPose) b.quaternion.copy(q);
    this.root.updateMatrixWorld(true);
    this.applyBody(this.lean, this.leanDir);
    const br = Math.sin(this.t * 1.6) * 0.012; // 숨쉬기
    B.Spine1.rotateX(br); B.Spine2.rotateX(br * 0.8);
    this.root.updateMatrixWorld(true);
    // 목·머리: 목은 등뼈 방향을 따르고(최대 20° 들어 올림, 판 위로 낮으면 최대 60°), 머리는 목에서 최대 35°
    const head = B.Head, top = B.HeadTop_End;
    const spineDir = this.P('Neck').sub(this.P('Spine2')).normalize();
    const headMin = T.top + 0.017 + 0.095 + 0.15;
    let neckDir;
    for (let d = 20; d <= 60; d += 5) {
      neckDir = turnToward(spineDir, UP, deg(d));
      aim(B.Neck, head, neckDir);
      const hp = this.P('Head');
      if (!(Math.abs(hp.x) < T.board + 0.08 && Math.abs(hp.z) < T.board + 0.08) || hp.y >= headMin) break;
    }
    const look = this.lookTarget.clone();
    if (thinking) look.x += Math.sin(this.t * 0.7) * 0.12;
    const fwd = look.sub(this.P('Head')).normalize();
    let upWant = UP.clone().sub(fwd.clone().multiplyScalar(fwd.y));
    upWant = upWant.lengthSq() > 1e-6 ? upWant.normalize() : neckDir.clone();
    aim(head, top, turnToward(neckDir, upWant, deg(35)));
    wr = { L: this.wristFor('L'), R: this.wristFor('R') };
    for (const side of ['L', 'R']) this.solveArm(side, wr[side].wrist, wr[side].fingerDir);
  }
}
