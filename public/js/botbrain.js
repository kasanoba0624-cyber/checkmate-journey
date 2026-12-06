// 봇 11명(브라우저)과 AI 300명(서버)이 함께 쓰는 수 선택 (기획서 '플레이 성향 5가지', '실력 조절')
// 수는 매번 Stockfish가 국면을 계산해 상위 후보(MultiPV)를 내고, 성향 가중치·온도·실수 확률로 그중 하나를 고른다.
// Chess(chess.js 클래스)는 브라우저와 Node에서 각자 넣어 준다.
export function createBrain(Chess) {
  // 성향별 선호 오프닝 (기획서 'AI 플레이어 300명 · 플레이 성향 5가지' 표)
  const BOOKS = {
    attack: { w: [['e4', 'e5', 'f4'], ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'g6', 'Be3', 'Bg7', 'f3']],
              b: [['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'g6'], ['e4', 'e5', 'f4', 'exf4'], ['d4', 'Nf6', 'c4', 'g6']] },
    defense: { w: [['d4', 'd5', 'c4', 'e6', 'Nc3', 'Nf6']], b: [['e4', 'c6', 'd4', 'd5'], ['e4', 'e6', 'd4', 'd5'], ['d4', 'd5', 'c4', 'e6']] },
    position: { w: [['d4', 'd5', 'c4'], ['c4', 'e5', 'Nc3'], ['c4', 'Nf6', 'Nc3'], ['c4', 'c5', 'Nf3']], b: [['d4', 'd5', 'c4', 'e6'], ['e4', 'e6', 'd4', 'd5'], ['c4', 'e5']] },
    trap: { w: [['d4', 'd5', 'Bf4', 'Nf6', 'e3', 'e6', 'Nf3'], ['d4', 'Nf6', 'Bf4', 'e6', 'e3']], b: [['e4', 'd5', 'exd5', 'Qxd5'], ['d4', 'e5']] },
    balance: { w: [['e4'], ['d4'], ['Nf3'], ['c4']], b: [['e4', 'e5'], ['e4', 'c5'], ['d4', 'd5'], ['d4', 'Nf6']] },
    englund: { w: [['d4', 'e5', 'dxe5', 'Nc6', 'Nf3', 'Qe7']], b: [['d4', 'e5', 'dxe5', 'Nc6', 'Nf3', 'Qe7', 'Bf4', 'Qb4+'], ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Nd4']] },
    najdorf: { w: [['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'a6', 'Bg5']], b: [['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'a6'], ['d4', 'Nf6', 'c4', 'c5']] },
  };

  const VAL = { p: 100, n: 300, b: 320, r: 500, q: 900, k: 0 };
  const rnd = (a, b) => a + Math.random() * (b - a);
  const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

  function bookMove(game, bot, color) {
    const hist = game.history();
    if (hist.length > 14) return null;
    const lines = [...(BOOKS[bot.book] ? BOOKS[bot.book][color] : []), ...(BOOKS[bot.style]?.[color] || [])];
    const cands = lines.filter((l) => l.length > hist.length && hist.every((m, i) => l[i] === m)).map((l) => l[hist.length]);
    if (!cands.length || Math.random() > 0.9) return null;
    const san = pick(cands);
    try { const g = new Chess(game.fen()); const mv = g.move(san); return mv ? mv.lan : null; } catch { return null; }
  }

  function material(game) {
    let n = 0;
    for (const row of game.board()) for (const sq of row) if (sq && sq.type !== 'k' && sq.type !== 'p') n += VAL[sq.type];
    return n; // 양쪽 합 (폰 제외)
  }

  function isEndgame(game) { return material(game) <= 2600; }

  function kingSquare(game, color) {
    for (const row of game.board()) for (const sq of row) if (sq && sq.type === 'k' && sq.color === color) return sq.square;
    return null;
  }
  const sqXY = (s) => [s.charCodeAt(0) - 97, Number(s[1]) - 1];
  const dist = (a, b) => { const [x1, y1] = sqXY(a), [x2, y2] = sqXY(b); return Math.max(Math.abs(x1 - x2), Math.abs(y1 - y2)); };

  // 후보 수 하나가 봇 성향에 얼마나 맞는지 (센티폰 단위 가산점)
  function styleBonus(game, mv, bot) {
    const me = mv.color, opp = me === 'w' ? 'b' : 'w';
    const ply = game.history().length;
    const g = new Chess(game.fen());
    g.move(mv);
    const check = g.inCheck();
    const captured = mv.captured ? VAL[mv.captured] : 0;
    const attackedAfter = g.isAttacked(mv.to, opp);
    const defendedAfter = g.isAttacked(mv.to, me);
    const sacrifice = attackedAfter && VAL[mv.piece] > captured + 50 && mv.piece !== 'k';
    const oppK = kingSquare(g, opp);
    const nearKing = oppK ? dist(mv.to, oppK) <= 2 : false;
    const castle = mv.flags.includes('k') || mv.flags.includes('q');
    let b = 0;
    switch (bot.style) {
      case 'attack':
        if (check) b += 40; if (mv.captured) b += 12; if (sacrifice) b += 35; if (nearKing) b += 22;
        if (mv.piece === 'p' && oppK && Math.abs(sqXY(mv.to)[0] - sqXY(oppK)[0]) <= 1) b += 15; // 폰 스톰
        break;
      case 'defense':
        if (mv.captured && Math.abs(VAL[mv.piece] - captured) <= 30) b += 35; // 같은 값 교환
        if (castle) b += 45; if (sacrifice) b -= 40;
        if (mv.piece === 'k' && !castle && !isEndgame(game)) b -= 25;
        break;
      case 'position': {
        const [x] = sqXY(mv.to);
        if (mv.piece === 'p' && x >= 2 && x <= 5 && !mv.captured) b += 12;
        if ((mv.piece === 'n' || mv.piece === 'b') && ply < 20 && (mv.from[1] === '1' || mv.from[1] === '8')) b += 22;
        if (mv.piece === 'q' && ply < 14) b -= 35;
        if (castle) b += 30; if (sacrifice) b -= 30; if (check && !mv.captured) b -= 5;
        break;
      }
      case 'trap': {
        // 상대 기물을 새로 위협하는 수, 오프닝 갬빗
        let threats = 0;
        const after = new Chess(g.fen().replace(/ [wb] /, ` ${me} `).replace(/ [a-h][36] /, ' - '));
        try { for (const m2 of after.moves({ verbose: true, square: mv.to })) if (m2.captured && VAL[m2.captured] >= VAL[mv.piece]) threats++; } catch { /* 국면이 특이하면 무시 */ }
        b += Math.min(threats, 2) * 18;
        if (ply < 12 && mv.piece === 'p' && attackedAfter && !defendedAfter) b += 20;
        if (check) b += 10;
        break;
      }
      default: break;
    }
    if (bot.earlyQueen && mv.piece === 'q' && ply < 16) b += 90;
    if (bot.earlyQueen && mv.piece === 'q' && (mv.to === 'f7' || mv.to === 'f2' || mv.to === 'h5' || mv.to === 'h4' || mv.to === 'f3' || mv.to === 'f6')) b += 40;
    return b;
  }

  // 마틴용: 지켜지지 않는 칸으로 기물을 옮겨 공짜로 내주는 수
  function hangingMoves(game) {
    const out = [];
    for (const mv of game.moves({ verbose: true })) {
      if (mv.piece === 'k' || mv.piece === 'p') continue;
      const g = new Chess(game.fen()); g.move(mv);
      const opp = mv.color === 'w' ? 'b' : 'w';
      if (g.isAttacked(mv.to, opp) && !g.isAttacked(mv.to, mv.color) && !g.isCheckmate()) out.push(mv);
    }
    return out;
  }

  // timeFrac: 남은 시간 비율(시간 제한 없으면 1)
  async function chooseBotMove(engine, game, bot, { timeFrac = 1, fast = false, blunderOnlyUnderPressure = false } = {}) {
    const color = game.turn();
    const legal = game.moves({ verbose: true });
    if (legal.length === 1) return { uci: legal[0].lan, reason: 'only' };

    const book = bookMove(game, bot, color);
    if (book) return { uci: book, reason: 'book' };

    const endgame = isEndgame(game);
    let depth = bot.depth, temp = bot.temp, randomRate = bot.randomRate, hangRate = bot.hangRate || 0;
    if (bot.endgameBoost && endgame) { depth += 4; temp *= 0.5; randomRate = 0; }
    // 시간 압박이면 실수가 늘어남 (남은 시간 10% 미만)
    const pressure = timeFrac < 0.1 ? 3 : timeFrac < 0.2 ? 1.6 : 1;
    temp *= pressure; randomRate *= pressure;
    if (pressure > 1) depth = Math.max(1, depth - 2);

    // '빠르게' 연출이면 계산을 0.9초 안에 끝냄 (기획서: 빠르게 0.3~1초)
    let movetime = bot.movetime || 0;
    if (fast && depth >= 10) movetime = movetime ? Math.min(movetime, 900) : 900;
    const lines = await engine.analyze(game.fen(), { depth, multipv: Math.min(bot.multipv, legal.length), movetime });
    if (!lines.length) return { uci: pick(legal).lan, reason: 'random' };
    const best = lines[0];

    // 낮은 레이팅 봇: 기물을 공짜로 내주거나 아무 수나 두는 실수
    const complex0 = lines.length > 2 && Math.abs(lines[0].score - lines[Math.min(2, lines.length - 1)].score) < 40;
    if (hangRate && (!blunderOnlyUnderPressure || pressure > 1 || complex0) && Math.random() < hangRate) {
      const h = hangingMoves(game); if (h.length) return { uci: pick(h).lan, reason: 'hang', lines };
    }
    // 그 외 봇은 복잡한 국면(후보 평가가 비슷함)이나 시간 압박에서만 블런더
    const complex = lines.length > 2 && Math.abs(lines[0].score - lines[Math.min(2, lines.length - 1)].score) < 40;
    if (randomRate && Math.random() < randomRate * (bot.rating < 900 || complex || pressure > 1 ? 1 : blunderOnlyUnderPressure ? 0 : 0.35)) {
      return { uci: pick(legal).lan, reason: 'blunder', lines };
    }
    if (!temp || lines.length === 1) return { uci: best.uci, reason: 'best', lines };

    // 성향 가중치 + 온도(소프트맥스)로 후보 중 선택. 메이트 수는 놓치지 않게 제한.
    const byUci = new Map(legal.map((m) => [m.lan, m]));
    const scored = lines.map((l) => {
      const mv = byUci.get(l.uci);
      const sb = mv ? styleBonus(game, mv, bot) : 0;
      const s = Math.max(-3000, Math.min(3000, l.score));
      return { ...l, sb, val: s + sb };
    });
    if (best.mate && best.mate > 0 && best.mate <= 2 && bot.rating >= 800) return { uci: best.uci, reason: 'mate', lines };
    const top = Math.max(...scored.map((x) => x.val));
    const w = scored.map((x) => Math.exp((x.val - top) / temp));
    const sum = w.reduce((a, b) => a + b, 0);
    let r = Math.random() * sum;
    for (let i = 0; i < scored.length; i++) { r -= w[i]; if (r <= 0) return { uci: scored[i].uci, reason: 'style', lines }; }
    return { uci: scored[0].uci, reason: 'style', lines };
  }

  return { chooseMove: chooseBotMove, isEndgame, styleBonus, BOOKS };
}
