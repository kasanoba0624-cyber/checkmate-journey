'use strict';
// 서버용 Stockfish (AI 300명): 별도 프로세스 여러 개를 띄워 두고 요청을 나눠 맡김 (기획서 '서버 부하와 시계')
// analyze(fen, {depth, multipv, movetime}) → [{uci, cp, mate, score}] (둘 차례 기준 센티폰) — 브라우저 engine.js와 같은 모양
const { spawn } = require('child_process');
const findEngine = require('stockfish').findEngine;
const MATE = 100000;

class Proc {
  constructor(path) {
    this.path = path; this.listeners = new Set(); this.queue = Promise.resolve(); this.start();
  }
  start() {
    this.dead = false;
    this.child = spawn(process.execPath, [this.path], { stdio: ['pipe', 'pipe', 'ignore'] });
    let buf = '';
    this.child.stdout.on('data', (d) => {
      buf += d;
      let i;
      while ((i = buf.indexOf('\n')) >= 0) { const l = buf.slice(0, i).trim(); buf = buf.slice(i + 1); for (const fn of [...this.listeners]) fn(l); }
    });
    this.child.on('exit', () => { this.dead = true; for (const fn of [...this.listeners]) fn('__exit__'); });
    this.child.stdin.on('error', () => {});
    this.ready = this.waitFor('uci', (l) => l === 'uciok').then(() => { this.send('setoption name Hash value 8'); return this.waitFor('isready', (l) => l === 'readyok'); });
  }
  send(cmd) { if (!this.dead) this.child.stdin.write(cmd + '\n'); }
  waitFor(cmd, test, ms = 30000) {
    return new Promise((res, rej) => {
      const t = setTimeout(() => { this.listeners.delete(fn); rej(new Error('엔진 응답 없음')); }, ms);
      const fn = (l) => { if (l === '__exit__') { clearTimeout(t); this.listeners.delete(fn); rej(new Error('엔진 종료')); } else if (test(l)) { clearTimeout(t); this.listeners.delete(fn); res(l); } };
      this.listeners.add(fn);
      if (cmd) this.send(cmd);
    });
  }
  analyze(fen, { depth = 8, multipv = 1, movetime = 0 }) {
    const run = this.queue.then(async () => {
      if (this.dead) this.start();
      await this.ready;
      const lines = new Map();
      const onInfo = (l) => {
        if (!l.startsWith('info ') || l.includes(' currmove ') || !l.includes(' pv ')) return;
        const tok = l.split(' ');
        const get = (k) => { const i = tok.indexOf(k); return i >= 0 ? tok[i + 1] : null; };
        const k = Number(get('multipv') || 1), d = Number(get('depth') || 0);
        const si = tok.indexOf('score'); if (si < 0) return;
        const kind = tok[si + 1], val = Number(tok[si + 2]);
        const pv = tok.slice(tok.indexOf('pv') + 1);
        let score, cp = null, mate = null;
        if (kind === 'mate') { mate = val; score = val > 0 ? MATE - val * 100 : -MATE - val * 100; } else { cp = val; score = val; }
        const prev = lines.get(k);
        if (!prev || d >= prev.depth) lines.set(k, { k, depth: d, uci: pv[0], cp, mate, score });
      };
      this.listeners.add(onInfo);
      try {
        this.send('setoption name MultiPV value ' + multipv);
        this.send('position fen ' + fen);
        let go = 'go depth ' + depth;
        if (movetime) go += ' movetime ' + Math.max(50, Math.round(movetime));
        const best = await this.waitFor(go, (l) => l.startsWith('bestmove'), Math.max(10000, movetime * 3));
        const bm = best.split(' ')[1];
        const out = [...lines.values()].sort((a, b) => a.k - b.k).filter((x) => x.uci);
        if (!out.length && bm && bm !== '(none)') out.push({ k: 1, depth: 0, uci: bm, cp: 0, mate: null, score: 0 });
        return out;
      } finally { this.listeners.delete(onInfo); }
    });
    this.queue = run.catch(() => {});
    return run;
  }
  pending() { return this.listeners.size; }
  kill() { try { this.child.kill(); } catch { /* */ } }
}

class EnginePool {
  constructor(size = 2) {
    this.path = findEngine('lite-single');
    this.size = size; this.procs = []; this.next = 0; this.load = [];
  }
  get(i) { if (!this.procs[i]) { this.procs[i] = new Proc(this.path); this.load[i] = 0; } return this.procs[i]; }
  // 가장 한가한 프로세스에 맡김
  async analyze(fen, opts) {
    let best = 0;
    for (let i = 0; i < this.size; i++) { this.get(i); if (this.load[i] < this.load[best]) best = i; }
    this.load[best]++;
    try { return await this.get(best).analyze(fen, opts); } finally { this.load[best]--; }
  }
  close() { for (const p of this.procs) if (p) p.kill(); }
}

module.exports = { EnginePool, MATE };
