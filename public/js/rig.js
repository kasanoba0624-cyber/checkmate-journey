// 상대 캐릭터 (그라데이션 데스매치 기본 사람 모델): 앉은 자세, 숨쉬기, 팔 뻗기(2관절 IK)
import * as THREE from 'three';

const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _q = new THREE.Quaternion(), _pq = new THREE.Quaternion(), _m = new THREE.Quaternion();

// bone 이 child 쪽을 가리키는 방향을 월드 방향 dir 로 돌림
function aim(bone, child, dir) {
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
    this.hands = {
      L: { target: new THREE.Vector3(), rest: new THREE.Vector3(), cur: new THREE.Vector3() },
      R: { target: new THREE.Vector3(), rest: new THREE.Vector3(), cur: new THREE.Vector3() },
    };
    this.lookTarget = new THREE.Vector3();
    this.anims = [];
  }

  setColor(c) { this.mesh.material.color.set(c); }

  // seat: 엉덩이 관절이 올 월드 위치, tableTop: 탁자 높이, tableZ: 앉은 사람 쪽 탁자 가장자리 z
  sitAt(seat, tableTop) {
    this.tableTop = tableTop;
    const B = this.bones;
    this.root.position.set(0, 0, 0);
    this.root.updateMatrixWorld(true);
    // 엉덩이 관절을 seat 로
    B.Hips.getWorldPosition(_a);
    this.root.position.add(seat.clone().sub(_a));
    this.root.updateMatrixWorld(true);
    this.applySitPose();
    this.sitPose = new Map();
    for (const b of Object.values(this.bones)) this.sitPose.set(b, b.quaternion.clone());
    // 손을 쉬는 위치: 탁자 위, 몸 앞 양쪽
    // 판(가장자리 z≈0.25) 바깥, 몸 앞 양옆 탁자 위
    const fz = seat.z - 0.22;
    this.hands.L.rest.set(-0.24, tableTop + 0.035, fz);
    this.hands.R.rest.set(0.24, tableTop + 0.035, fz);
    for (const h of Object.values(this.hands)) { h.target.copy(h.rest); h.cur.copy(h.rest); }
    this.lookTarget.set(0, tableTop, 0);
  }

  applySitPose() {
    const B = this.bones, V = (x, y, z) => new THREE.Vector3(x, y, z);
    for (const [b, q] of this.rest) b.quaternion.copy(q);
    this.root.updateMatrixWorld(true);
    // 앞쪽 = -z (월드)
    for (const s of ['Left', 'Right']) {
      aim(B[s + 'UpLeg'], B[s + 'Leg'], V(s === 'Left' ? -0.06 : 0.06, -0.08, -1));
      aim(B[s + 'Leg'], B[s + 'Foot'], V(0, -1, -0.12));
      aim(B[s + 'Foot'], B[s + 'ToeBase'], V(0, -0.35, -1));
    }
    aim(B.Spine, B.Spine1, V(0, 1, -0.1));
    aim(B.Spine1, B.Spine2, V(0, 1, -0.16));
    aim(B.Spine2, B.Neck, V(0, 1, -0.2));
  }

  // 2관절 IK: 어깨→팔꿈치→손이 target 에 닿게
  solveArm(side, target) {
    const B = this.bones, S = side === 'L' ? 'Left' : 'Right';
    const arm = B[S + 'Arm'], fore = B[S + 'ForeArm'], hand = B[S + 'Hand'];
    arm.updateWorldMatrix(true, true);
    const sp = arm.getWorldPosition(new THREE.Vector3());
    const ep = fore.getWorldPosition(new THREE.Vector3());
    const hp = hand.getWorldPosition(new THREE.Vector3());
    const a = sp.distanceTo(ep), b = ep.distanceTo(hp);
    const toT = target.clone().sub(sp);
    let d = toT.length();
    d = Math.min(Math.max(d, Math.abs(a - b) + 1e-3), (a + b) * 0.999);
    const dir = toT.normalize();
    const cosA = (a * a + d * d - b * b) / (2 * a * d), sinA = Math.sqrt(Math.max(0, 1 - cosA * cosA));
    // 팔꿈치는 바깥·아래·뒤쪽으로 굽힘 (캐릭터 오른쪽 = 월드 +x)
    const pole = new THREE.Vector3(side === 'L' ? -0.35 : 0.35, -1, 0.45);
    const p = pole.sub(dir.clone().multiplyScalar(pole.dot(dir))).normalize();
    const elbow = sp.clone().add(dir.clone().multiplyScalar(a * cosA)).add(p.multiplyScalar(a * sinA));
    aim(arm, fore, elbow.clone().sub(sp));
    const T = sp.clone().add(dir.multiplyScalar(d));
    aim(fore, hand, T.clone().sub(elbow));
    // 손등이 위로, 손끝은 아래로 살짝
    const idx = B[S + 'HandIndex1'];
    if (idx) aim(hand, idx, T.clone().sub(elbow).normalize().add(new THREE.Vector3(0, -0.9, 0)));
  }

  // 손을 target 으로 옮기는 애니메이션 (초 단위). 끝나면 resolve
  moveHand(side, to, dur) {
    const h = this.hands[side];
    return new Promise((resolve) => {
      this.anims = this.anims.filter((x) => x.side !== side);
      this.anims.push({ side, from: h.target.clone(), to: to.clone(), t: 0, dur, resolve, follow: null });
    });
  }
  // 움직이는 물체를 손이 따라감 (기물 옮길 때)
  follow(side, obj, offsetY = 0.03) { this.hands[side].follow = { obj, offsetY }; }
  unfollow(side) { this.hands[side].follow = null; }
  // 진행 중인 손동작을 멈추고 쉬는 자세로
  reset() { for (const s of ['L', 'R']) { this.hands[s].follow = null; } this.anims.forEach((a) => a.resolve()); this.anims = []; for (const s of ['L', 'R']) this.moveHand(s, this.hands[s].rest, 0.35); }

  update(dt, { thinking = false } = {}) {
    if (!this.sitPose) return;
    this.t += dt;
    const B = this.bones;
    for (const [b, q] of this.sitPose) b.quaternion.copy(q);
    // 숨쉬기: 상체가 살짝 오르내림
    const br = Math.sin(this.t * 1.6) * 0.012;
    B.Spine1.rotateX(br); B.Spine2.rotateX(br * 0.8);
    this.root.updateMatrixWorld(true);
    // 머리: 판을 내려다봄 (생각 중이면 천천히 좌우)
    const head = B.Head, top = B.HeadTop_End;
    const hp = head.getWorldPosition(new THREE.Vector3());
    const look = this.lookTarget.clone();
    if (thinking) look.x += Math.sin(this.t * 0.7) * 0.12;
    const fwd = look.sub(hp).normalize();
    // 머리 '위쪽' 방향 = 시선에 수직이면서 위를 향함
    const up = new THREE.Vector3(0, 1, 0).sub(fwd.clone().multiplyScalar(fwd.y)).normalize();
    aim(B.Neck, head, new THREE.Vector3(0, 1, 0).lerp(up, 0.4));
    aim(head, top, up);
    // 손 애니메이션
    for (const a of this.anims) {
      a.t += dt;
      const k = Math.min(1, a.t / a.dur), e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
      const h = this.hands[a.side];
      h.target.lerpVectors(a.from, a.to, e);
      h.target.y += Math.sin(Math.PI * k) * 0.05; // 살짝 들어 올리며 이동
      if (k >= 1) { a.done = true; a.resolve(); }
    }
    this.anims = this.anims.filter((a) => !a.done);
    for (const side of ['L', 'R']) {
      const h = this.hands[side];
      if (h.follow) { h.follow.obj.getWorldPosition(h.target); h.target.y += h.follow.offsetY; }
      h.cur.lerp(h.target, 1 - Math.exp(-dt * 30));
      this.solveArm(side, h.cur);
    }
  }
}
