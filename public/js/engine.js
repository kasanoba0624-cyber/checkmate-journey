// Stockfish 19 경량 단일 스레드판을 Web Worker로 돌리는 얇은 래퍼 (UCI 규약)
// analyze(fen, {depth, movetime, multipv}) → [{uci, cp, mate, score, pv}] (점수는 둘 차례 기준, 센티폰)

const MATE = 100000;

export class Engine {
  constructor(url = '/engine/stockfish-19-lite-single.js') {
    this.url = url;
    this.worker = null;
    this.ready = null;
    this.listeners = new Set();
    this.queue = Promise.resolve();
    this.busy = false;
  }

  start() {
    if (this.ready) return this.ready;
    this.worker = new Worker(this.url);
    this.worker.onmessage = (e) => {
      const line = typeof e.data === 'string' ? e.data : String(e.data);
      for (const fn of [...this.listeners]) fn(line);
    };
    this.ready = (async () => {
      await this.waitFor('uci', (l) => l === 'uciok');
      this.send('setoption name Hash value 16');
      await this.isReady();
    })();
    return this.ready;
  }

  send(cmd) { this.worker.postMessage(cmd); }

  waitFor(cmd, test, timeoutMs = 30000) {
    return new Promise((resolve, reject) => {
      const t = setTimeout(() => { this.listeners.delete(fn); reject(new Error('엔진 응답 없음: ' + cmd)); }, timeoutMs);
      const fn = (line) => { if (test(line)) { clearTimeout(t); this.listeners.delete(fn); resolve(line); } };
      this.listeners.add(fn);
      if (cmd) this.send(cmd);
    });
  }

  isReady() { return this.waitFor('isready', (l) => l === 'readyok'); }

  newGame() {
    return this.enqueue(async () => { this.send('ucinewgame'); await this.isReady(); });
  }

  // 요청을 하나씩 순서대로 처리 (봇 수 계산과 힌트가 겹치지 않게)
  enqueue(job) {
    const run = this.queue.then(async () => { await this.start(); this.busy = true; try { return await job(); } finally { this.busy = false; } });
    this.queue = run.catch(() => {});
    return run;
  }

  // 진행 중인 계산을 즉시 끝냄 (무르기 등)
  stop() { if (this.worker && this.busy) this.send('stop'); }

  analyze(fen, { depth = 10, movetime = 0, multipv = 1 } = {}) {
    return this.enqueue(async () => {
      const lines = new Map();
      const onInfo = (l) => {
        if (!l.startsWith('info ') || l.includes(' currmove ') || !l.includes(' pv ')) return;
        const tok = l.split(' ');
        const get = (k) => { const i = tok.indexOf(k); return i >= 0 ? tok[i + 1] : null; };
        const k = Number(get('multipv') || 1), d = Number(get('depth') || 0);
        const si = tok.indexOf('score');
        if (si < 0) return;
        const kind = tok[si + 1], val = Number(tok[si + 2]);
        const pv = tok.slice(tok.indexOf('pv') + 1);
        let score, cp = null, mate = null;
        if (kind === 'mate') { mate = val; score = val > 0 ? MATE - val * 100 : -MATE - val * 100; }
        else { cp = val; score = val; }
        const prev = lines.get(k);
        if (!prev || d >= prev.depth) lines.set(k, { k, depth: d, uci: pv[0], cp, mate, score, pv });
      };
      this.listeners.add(onInfo);
      try {
        this.send('setoption name MultiPV value ' + multipv);
        this.send('position fen ' + fen);
        let go = 'go depth ' + depth;
        if (movetime) go += ' movetime ' + movetime;
        const best = await this.waitFor(go, (l) => l.startsWith('bestmove'), 120000);
        const bm = best.split(' ')[1];
        const out = [...lines.values()].sort((a, b) => a.k - b.k).filter((x) => x.uci);
        if (!out.length && bm && bm !== '(none)') out.push({ k: 1, depth: 0, uci: bm, cp: 0, mate: null, score: 0, pv: [bm] });
        return out;
      } finally {
        this.listeners.delete(onInfo);
      }
    });
  }
}

export const MATE_SCORE = MATE;
