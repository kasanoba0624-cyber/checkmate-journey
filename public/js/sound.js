// 효과음 (Web Audio로 직접 합성 — 외부 파일 없음)
let ctx = null;
let enabled = true;
try { enabled = localStorage.getItem('cj.sound') !== 'off'; } catch { /* 저장소 없음 */ }

function ac() {
  if (!ctx) { const C = window.AudioContext || window.webkitAudioContext; if (!C) return null; ctx = new C(); }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}
export function unlockAudio() { if (enabled) ac(); }
export function setSound(on) { enabled = on; try { localStorage.setItem('cj.sound', on ? 'on' : 'off'); } catch { /* 무시 */ } }
export function soundOn() { return enabled; }

// 나무 기물이 판에 닿는 소리: 짧은 잡음 + 낮은 공진
function knock(gain = 0.5, pitch = 180, len = 0.09) {
  const a = ac(); if (!a) return;
  const t = a.currentTime;
  const buf = a.createBuffer(1, Math.floor(a.sampleRate * len), a.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 6);
  const src = a.createBufferSource(); src.buffer = buf;
  const bp = a.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = pitch * 6; bp.Q.value = 1.4;
  const g = a.createGain(); g.gain.value = gain;
  src.connect(bp).connect(g).connect(a.destination); src.start(t);
  const o = a.createOscillator(); o.type = 'sine'; o.frequency.setValueAtTime(pitch, t); o.frequency.exponentialRampToValueAtTime(pitch * 0.6, t + len);
  const og = a.createGain(); og.gain.setValueAtTime(gain * 0.6, t); og.gain.exponentialRampToValueAtTime(0.001, t + len);
  o.connect(og).connect(a.destination); o.start(t); o.stop(t + len);
}
function tone(freq, len, gain = 0.15, type = 'sine', when = 0) {
  const a = ac(); if (!a) return;
  const t = a.currentTime + when;
  const o = a.createOscillator(); o.type = type; o.frequency.value = freq;
  const g = a.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  o.connect(g).connect(a.destination); o.start(t); o.stop(t + len + 0.02);
}

export const sfx = {
  move() { if (enabled) knock(0.55, 170); },
  capture() { if (enabled) { knock(0.7, 140, 0.12); setTimeout(() => knock(0.35, 220, 0.06), 45); } },
  check() { if (enabled) { knock(0.6, 170); tone(880, 0.12, 0.08, 'triangle', 0.03); } },
  castle() { if (enabled) { knock(0.5, 170); setTimeout(() => knock(0.5, 190), 110); } },
  promote() { if (enabled) { knock(0.5, 170); tone(660, 0.1, 0.07, 'triangle', 0.02); tone(990, 0.14, 0.07, 'triangle', 0.1); } },
  illegal() { if (enabled) tone(140, 0.12, 0.08, 'square'); },
  tick() { if (enabled) tone(1500, 0.035, 0.06, 'square'); },
  start() { if (enabled) { tone(523, 0.12, 0.08, 'triangle'); tone(784, 0.18, 0.08, 'triangle', 0.1); } },
  end(win) {
    if (!enabled) return;
    if (win === true) { tone(523, 0.15, 0.09, 'triangle'); tone(659, 0.15, 0.09, 'triangle', 0.12); tone(784, 0.3, 0.09, 'triangle', 0.24); }
    else if (win === false) { tone(392, 0.2, 0.08, 'triangle'); tone(311, 0.35, 0.08, 'triangle', 0.18); }
    else { tone(523, 0.2, 0.07, 'triangle'); tone(523, 0.3, 0.07, 'triangle', 0.2); }
  },
};
