// 2D 체스판 (DOM). 클릭 두 번 또는 드래그, 터치 지원.
const FILES = 'abcdefgh';

export class Board2D {
  constructor(root, opts) {
    this.root = root;
    this.opts = opts; // { canMove(), legalFrom(sq) -> [{to, promotion}], onMove(from, to) -> void, colorOf(sq) }
    this.orientation = 'w';
    this.pieces = new Map(); // square -> {el, code}
    this.selected = null;
    this.drag = null;
    this.premoveHint = null;
    root.classList.add('board');
    root.innerHTML = `
      <div class="sq-layer"></div>
      <div class="mark-layer"></div>
      <div class="piece-layer"></div>
      <svg class="arrow-layer" viewBox="0 0 800 800"><defs>
        <marker id="ah" markerWidth="4" markerHeight="4" refX="2.2" refY="2" orient="auto"><path d="M0,0 L4,2 L0,4 z" fill="rgba(80,170,90,.85)"/></marker>
      </defs></svg>
      <div class="promo-layer" hidden></div>`;
    this.sqLayer = root.querySelector('.sq-layer');
    this.markLayer = root.querySelector('.mark-layer');
    this.pieceLayer = root.querySelector('.piece-layer');
    this.arrowLayer = root.querySelector('.arrow-layer');
    this.promoLayer = root.querySelector('.promo-layer');
    this.buildSquares();
    root.addEventListener('pointerdown', (e) => this.onDown(e));
    window.addEventListener('pointermove', (e) => this.onMoveEv(e));
    window.addEventListener('pointerup', (e) => this.onUp(e));
    window.addEventListener('pointercancel', () => this.cancelDrag());
    root.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  buildSquares() {
    this.sqLayer.innerHTML = '';
    for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) {
      const d = document.createElement('div');
      const sq = this.squareAt(c, r);
      d.className = 'sq ' + (((c + r) % 2) ? 'dark' : 'light');
      d.dataset.sq = sq;
      if (c === 0) { const s = document.createElement('span'); s.className = 'coord rank'; s.textContent = sq[1]; d.appendChild(s); }
      if (r === 7) { const s = document.createElement('span'); s.className = 'coord file'; s.textContent = sq[0]; d.appendChild(s); }
      this.sqLayer.appendChild(d);
    }
  }

  // 화면 칸(col,row: 왼쪽 위 0,0) <-> 체스 칸
  squareAt(c, r) { return this.orientation === 'w' ? FILES[c] + (8 - r) : FILES[7 - c] + (r + 1); }
  cr(sq) { const f = sq.charCodeAt(0) - 97, k = Number(sq[1]) - 1; return this.orientation === 'w' ? [f, 7 - k] : [7 - f, k]; }

  setOrientation(color) {
    if (this.orientation === color) return;
    this.orientation = color;
    this.buildSquares();
    for (const [sq, p] of this.pieces) this.place(p.el, sq);
    this.drawMarks();
  }

  place(el, sq) { const [c, r] = this.cr(sq); el.style.transform = `translate(${c * 100}%, ${r * 100}%)`; }

  // board: chess.js board() 배열
  setPosition(board, { lastMove = null, check = null, animate = null } = {}) {
    const next = new Map();
    for (const row of board) for (const s of row) if (s) next.set(s.square, s.color + s.type.toUpperCase());
    // 같은 칸 같은 기물은 그대로 두고 나머지만 바꿈
    for (const [sq, p] of this.pieces) if (next.get(sq) !== p.code) { p.el.remove(); this.pieces.delete(sq); }
    for (const [sq, code] of next) {
      if (this.pieces.has(sq)) continue;
      const el = document.createElement('div');
      el.className = 'piece';
      el.style.backgroundImage = `url(/pieces/${code}.svg)`;
      el.dataset.code = code;
      this.place(el, sq);
      this.pieceLayer.appendChild(el);
      this.pieces.set(sq, { el, code });
    }
    // 이동 애니메이션: 도착 칸 기물을 출발 칸에서 미끄러지게
    if (animate) for (const [from, to] of animate) {
      const p = this.pieces.get(to); if (!p) continue;
      const el = p.el; const [c0, r0] = this.cr(from);
      el.style.transition = 'none';
      el.style.transform = `translate(${c0 * 100}%, ${r0 * 100}%)`;
      el.getBoundingClientRect();
      el.style.transition = '';
      el.classList.add('moving');
      this.place(el, to);
      setTimeout(() => el.classList.remove('moving'), 220);
    }
    this.lastMove = lastMove; this.check = check;
    this.drawMarks();
  }

  setHint(from, to) { this.hint = from ? [from, to] : null; this.drawArrows(); }

  drawArrows() {
    this.arrowLayer.querySelectorAll('line').forEach((l) => l.remove());
    if (!this.hint) return;
    const [c1, r1] = this.cr(this.hint[0]), [c2, r2] = this.cr(this.hint[1]);
    const L = document.createElementNS('http://www.w3.org/2000/svg', 'line');
    const x1 = c1 * 100 + 50, y1 = r1 * 100 + 50, x2 = c2 * 100 + 50, y2 = r2 * 100 + 50;
    const len = Math.hypot(x2 - x1, y2 - y1), k = (len - 28) / len;
    L.setAttribute('x1', x1); L.setAttribute('y1', y1); L.setAttribute('x2', x1 + (x2 - x1) * k); L.setAttribute('y2', y1 + (y2 - y1) * k);
    L.setAttribute('stroke', 'rgba(80,170,90,.85)'); L.setAttribute('stroke-width', 18); L.setAttribute('stroke-linecap', 'round');
    L.setAttribute('marker-end', 'url(#ah)');
    this.arrowLayer.appendChild(L);
  }

  drawMarks() {
    this.markLayer.innerHTML = '';
    const add = (sq, cls) => { const d = document.createElement('div'); d.className = 'mark ' + cls; this.place(d, sq); this.markLayer.appendChild(d); return d; };
    if (this.lastMove) { add(this.lastMove[0], 'last'); add(this.lastMove[1], 'last'); }
    if (this.check) add(this.check, 'check');
    if (this.selected) {
      add(this.selected, 'sel');
      const seen = new Set();
      for (const m of this.opts.legalFrom(this.selected)) {
        if (seen.has(m.to)) continue; seen.add(m.to);
        add(m.to, this.pieces.has(m.to) || m.ep ? 'cap' : 'dot');
      }
    }
    if (this.hover) add(this.hover, 'hover');
    this.drawArrows();
  }

  select(sq) { this.selected = sq; this.drawMarks(); }

  squareFromPoint(x, y) {
    const r = this.root.getBoundingClientRect();
    const c = Math.floor((x - r.left) / (r.width / 8)), rr = Math.floor((y - r.top) / (r.height / 8));
    if (c < 0 || c > 7 || rr < 0 || rr > 7) return null;
    return this.squareAt(c, rr);
  }

  isMine(sq) { const p = this.pieces.get(sq); return p && this.opts.canSelect(p.code[0]); }

  onDown(e) {
    if (e.button !== undefined && e.button !== 0) return;
    if (!this.promoLayer.hidden) return;
    const sq = this.squareFromPoint(e.clientX, e.clientY); if (!sq) return;
    e.preventDefault();
    // 이미 고른 기물이 있고 그 기물의 합법 칸을 누르면 이동
    if (this.selected && sq !== this.selected && this.opts.legalFrom(this.selected).some((m) => m.to === sq)) {
      const from = this.selected; this.select(null); this.opts.onMove(from, sq); return;
    }
    if (this.isMine(sq)) {
      const wasSelected = this.selected === sq;
      this.select(sq);
      const p = this.pieces.get(sq);
      const rect = this.root.getBoundingClientRect();
      this.drag = { from: sq, el: p.el, startX: e.clientX, startY: e.clientY, size: rect.width / 8, moved: false, wasSelected, pid: e.pointerId };
      return;
    }
    this.select(null);
  }

  onMoveEv(e) {
    const d = this.drag; if (!d || e.pointerId !== d.pid) return;
    if (!d.moved && Math.hypot(e.clientX - d.startX, e.clientY - d.startY) < 4) return;
    if (!d.moved) { d.moved = true; d.el.classList.add('dragging'); }
    const rect = this.root.getBoundingClientRect();
    const x = e.clientX - rect.left - d.size / 2, y = e.clientY - rect.top - d.size / 2;
    d.el.style.transform = `translate(${x}px, ${y}px)`;
    const h = this.squareFromPoint(e.clientX, e.clientY);
    if (h !== this.hover) { this.hover = h; this.drawMarks(); }
  }

  onUp(e) {
    const d = this.drag; if (!d || e.pointerId !== d.pid) return;
    this.drag = null; this.hover = null;
    d.el.classList.remove('dragging');
    if (!d.moved) { // 클릭: 같은 기물을 다시 누르면 선택 해제
      if (d.wasSelected) this.select(null);
      return;
    }
    const to = this.squareFromPoint(e.clientX, e.clientY);
    if (to && to !== d.from && this.opts.legalFrom(d.from).some((m) => m.to === to)) {
      this.place(d.el, to); // 놓은 자리에 바로 고정 (애니메이션 없음)
      d.el.dataset.dropped = '1';
      this.select(null);
      this.opts.onMove(d.from, to, true);
    } else {
      this.place(d.el, d.from);
      if (to && to !== d.from) this.opts.onIllegal?.();
      this.drawMarks();
    }
  }

  cancelDrag() { if (this.drag) { this.place(this.drag.el, this.drag.from); this.drag.el.classList.remove('dragging'); this.drag = null; } }

  // 프로모션 선택창: 도착 칸 위에 퀸·룩·비숍·나이트를 세로로 띄움
  askPromotion(sq, color) {
    return new Promise((resolve) => {
      const [c, r] = this.cr(sq);
      const down = r === 0;
      const L = this.promoLayer;
      L.innerHTML = '';
      L.hidden = false;
      ['q', 'r', 'b', 'n'].forEach((p, i) => {
        const b = document.createElement('button');
        b.className = 'promo-choice';
        b.style.backgroundImage = `url(/pieces/${color}${p.toUpperCase()}.svg)`;
        b.style.left = (c * 12.5) + '%';
        b.style.top = ((down ? r + i : r - i) * 12.5) + '%';
        b.dataset.piece = p;
        b.setAttribute('aria-label', { q: '퀸', r: '룩', b: '비숍', n: '나이트' }[p]);
        b.onclick = (ev) => { ev.stopPropagation(); L.hidden = true; resolve(p); };
        L.appendChild(b);
      });
      L.onclick = () => { L.hidden = true; resolve(null); };
    });
  }
}
