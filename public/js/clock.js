// 체스 시계: 수를 두면 자동으로 눌림 (둔 쪽 멈춤 + 증가 시간, 상대 쪽 시작)
// 시간은 밀리초. base 0 이면 시간 제한 없음.
export class ChessClock {
  constructor(baseMs, incMs) {
    this.base = baseMs; this.inc = incMs;
    this.ms = { w: baseMs, b: baseMs };
    this.running = null;   // 'w' | 'b' | null
    this.stamp = 0;
    this.flagged = null;
  }
  get timed() { return this.base > 0; }
  now() { return performance.now(); }
  // 현재 남은 시간 (흐르는 쪽은 실시간 반영)
  get(color) {
    if (!this.timed) return Infinity;
    if (this.running === color) return Math.max(0, this.ms[color] - (this.now() - this.stamp));
    return this.ms[color];
  }
  start(color) { if (!this.timed || this.flagged) return; this.running = color; this.stamp = this.now(); }
  // color 가 수를 둔 직후 호출 → color 멈추고 증가 시간, 상대 시작
  press(color, startOther = true) {
    if (!this.timed || this.flagged) return;
    if (this.running === color) this.ms[color] = Math.max(0, this.ms[color] - (this.now() - this.stamp));
    this.ms[color] += this.inc;
    this.running = null;
    if (startOther) this.start(color === 'w' ? 'b' : 'w');
  }
  pause() {
    if (!this.running) return;
    const c = this.running;
    this.ms[c] = Math.max(0, this.ms[c] - (this.now() - this.stamp));
    this.running = null;
  }
  // 시간이 다 된 쪽이 있으면 그 색을 돌려줌
  check() {
    if (!this.timed || this.flagged || !this.running) return null;
    if (this.get(this.running) <= 0) { this.ms[this.running] = 0; this.flagged = this.running; this.running = null; return this.flagged; }
    return null;
  }
  snapshot() { return { w: this.ms.w, b: this.ms.b, running: this.running }; }
  restore(s) { this.ms.w = s.w; this.ms.b = s.b; this.running = null; this.flagged = null; }
}

export function fmtClock(ms) {
  if (!isFinite(ms)) return '∞';
  if (ms < 10000) { // 10초 미만은 0.1초 단위
    const s = Math.max(0, ms) / 1000;
    return '0:0' + s.toFixed(1);
  }
  const total = Math.ceil(ms / 1000), h = Math.floor(total / 3600), m = Math.floor((total % 3600) / 60), s = total % 60;
  return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(s).padStart(2, '0');
}
