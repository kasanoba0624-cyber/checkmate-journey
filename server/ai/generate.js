'use strict';
// AI 플레이어 300명 생성 (기획서 'AI 플레이어 300명')
// 같은 씨앗값이면 언제 만들어도 같은 300명이 나온다. 닉네임이 이미 사람에게 쓰였으면 다른 이름으로 바꾼다.
const MODES = ['bullet', 'blitz', 'rapid'];
const STYLES = ['attack', 'defense', 'position', 'trap', 'balance'];
const BANDS = [[100, 399, 20], [400, 799, 35], [800, 1199, 65], [1200, 1599, 75], [1600, 1999, 55], [2000, 2399, 35], [2400, 2800, 15]];

function rng(seed) {
  let h = 1779033703 ^ seed.length;
  for (let i = 0; i < seed.length; i++) { h = Math.imul(h ^ seed.charCodeAt(i), 3432918353); h = (h << 13) | (h >>> 19); }
  let a = h >>> 0;
  return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// 나라별 흔한 이름 (유명 선수 실명은 쓰지 않음, 성+이름 조합은 무작위)
const NAMES = {
  KR: { f: ['minjun', 'seoyeon', 'jiho', 'haeun', 'doyun', 'jiwoo', 'yejun', 'sumin', 'hyunwoo', 'eunji', 'taeyang', 'nari'], l: ['kim', 'lee', 'park', 'choi', 'jung', 'kang', 'cho', 'yoon', 'jang', 'lim'] },
  US: { f: ['tyler', 'ashley', 'brandon', 'kayla', 'jake', 'megan', 'dave', 'chris', 'amanda', 'josh', 'nicole', 'ryan'], l: ['miller', 'johnson', 'brown', 'davis', 'wilson', 'moore', 'taylor', 'clark', 'hall', 'young'] },
  GB: { f: ['oliver', 'sophie', 'harry', 'chloe', 'jack', 'emily', 'george', 'lucy', 'alfie', 'grace'], l: ['smith', 'jones', 'evans', 'walker', 'wright', 'green', 'hughes', 'cooper', 'ward', 'turner'] },
  DE: { f: ['lukas', 'lena', 'jonas', 'mia', 'felix', 'hannah', 'tobias', 'laura', 'jan', 'sarah'], l: ['mueller', 'schmidt', 'schneider', 'fischer', 'weber', 'wagner', 'becker', 'hoffmann', 'koch', 'richter'] },
  FR: { f: ['lucas', 'chloe', 'hugo', 'manon', 'theo', 'camille', 'louis', 'ines', 'nathan', 'lea'], l: ['martin', 'bernard', 'dubois', 'durand', 'lefebvre', 'moreau', 'laurent', 'simon', 'michel', 'garnier'] },
  ES: { f: ['pablo', 'lucia', 'alejandro', 'paula', 'diego', 'marta', 'javier', 'elena', 'sergio', 'carmen'], l: ['garcia', 'lopez', 'martinez', 'sanchez', 'romero', 'navarro', 'torres', 'ruiz', 'moreno', 'ortega'] },
  IT: { f: ['marco', 'giulia', 'luca', 'chiara', 'matteo', 'sara', 'andrea', 'francesca', 'davide', 'elisa'], l: ['rossi', 'russo', 'ferrari', 'esposito', 'bianchi', 'romano', 'colombo', 'ricci', 'greco', 'conti'] },
  PL: { f: ['anna', 'piotr', 'kasia', 'tomasz', 'marta', 'pawel', 'ola', 'michal', 'zofia', 'kuba'], l: ['kowalska', 'nowak', 'wisniewski', 'wojcik', 'kaminska', 'lewandowski', 'zielinska', 'szymanski', 'dabrowska', 'kozlowski'] },
  BR: { f: ['lucas', 'gabriel', 'ana', 'rafael', 'julia', 'mateus', 'larissa', 'thiago', 'beatriz', 'bruno'], l: ['ferreira', 'silva', 'souza', 'oliveira', 'costa', 'pereira', 'almeida', 'ribeiro', 'carvalho', 'gomes'] },
  JP: { f: ['kenji', 'yuki', 'haruto', 'sakura', 'sota', 'aoi', 'riku', 'hina', 'daiki', 'mei'], l: ['sato', 'suzuki', 'takahashi', 'tanaka', 'ito', 'watanabe', 'yamamoto', 'nakamura', 'kobayashi', 'kato'] },
  IN: { f: ['arjun', 'priya', 'rohan', 'ananya', 'vikram', 'sneha', 'aditya', 'kavya', 'rahul', 'isha'], l: ['sharma', 'patel', 'reddy', 'iyer', 'gupta', 'nair', 'singh', 'rao', 'joshi', 'mehta'] },
  NL: { f: ['daan', 'sanne', 'bram', 'lotte', 'joris', 'fleur', 'sem', 'eva', 'thijs', 'noor'], l: ['dejong', 'jansen', 'devries', 'bakker', 'visser', 'smit', 'meijer', 'mulder', 'bos', 'vos'] },
  SE: { f: ['erik', 'elsa', 'oskar', 'maja', 'nils', 'linnea', 'axel', 'ebba', 'gustav', 'saga'], l: ['andersson', 'johansson', 'karlsson', 'nilsson', 'eriksson', 'larsson', 'olsson', 'persson', 'svensson', 'berg'] },
  TR: { f: ['emre', 'elif', 'burak', 'zeynep', 'mert', 'ayse', 'can', 'selin', 'kerem', 'deniz'], l: ['yilmaz', 'kaya', 'demir', 'sahin', 'celik', 'aydin', 'ozturk', 'arslan', 'dogan', 'kilic'] },
  UA: { f: ['oleksii', 'iryna', 'dmytro', 'olena', 'andrii', 'kateryna', 'taras', 'yulia', 'bohdan', 'nadia'], l: ['shevchenko', 'kovalenko', 'bondarenko', 'tkachenko', 'kravchenko', 'oliinyk', 'melnyk', 'lysenko', 'marchenko', 'rudenko'] },
  VN: { f: ['minh', 'linh', 'huy', 'trang', 'tuan', 'mai', 'khoa', 'ngoc', 'duc', 'thao'], l: ['nguyen', 'tran', 'le', 'pham', 'hoang', 'vu', 'dang', 'bui', 'do', 'ngo'] },
  PH: { f: ['miguel', 'andrea', 'paolo', 'bea', 'carlo', 'nicole', 'josh', 'kim', 'renz', 'pia'], l: ['santos', 'reyes', 'cruz', 'bautista', 'garcia', 'mendoza', 'torres', 'flores', 'ramos', 'aquino'] },
  MX: { f: ['diego', 'fernanda', 'emilio', 'valeria', 'santiago', 'ximena', 'luis', 'regina', 'ivan', 'daniela'], l: ['hernandez', 'gonzalez', 'ramirez', 'flores', 'vargas', 'castillo', 'jimenez', 'mendez', 'rios', 'cortes'] },
  AR: { f: ['nico', 'agus', 'facu', 'sofi', 'tomi', 'cami', 'juani', 'flor', 'lauti', 'mica'], l: ['gomez', 'fernandez', 'diaz', 'alvarez', 'benitez', 'acosta', 'medina', 'herrera', 'suarez', 'molina'] },
  CA: { f: ['liam', 'emma', 'noah', 'olivia', 'ethan', 'ava', 'logan', 'zoe', 'owen', 'maya'], l: ['tremblay', 'gagnon', 'roy', 'macdonald', 'campbell', 'stewart', 'murray', 'fraser', 'leblanc', 'gauthier'] },
  AU: { f: ['mitch', 'tahlia', 'kyle', 'bree', 'lachlan', 'jess', 'brody', 'kelsey', 'cooper', 'jade'], l: ['nguyen', 'smith', 'kelly', 'ryan', 'walsh', 'murphy', 'obrien', 'harris', 'king', 'baker'] },
  CZ: { f: ['jakub', 'tereza', 'ondrej', 'eliska', 'vojta', 'anezka', 'matej', 'klara', 'lukas', 'nela'], l: ['novak', 'svoboda', 'dvorak', 'cerny', 'prochazka', 'kucera', 'vesely', 'horak', 'marek', 'pokorny'] },
};
const COUNTRY_W = { KR: 14, US: 12, GB: 6, DE: 7, FR: 5, ES: 5, IT: 4, PL: 5, BR: 5, JP: 4, IN: 7, NL: 3, SE: 2, TR: 3, UA: 3, VN: 3, PH: 3, MX: 3, AR: 2, CA: 3, AU: 3, CZ: 2 };
const EN = ['US', 'GB', 'CA', 'AU', 'IN', 'PH', 'DE', 'NL', 'SE', 'PL', 'FR', 'BR'];
const CHESS_A = ['Knight', 'Pawn', 'Rook', 'Bishop', 'Queen', 'Endgame', 'Gambit', 'Blitz', 'Fork', 'Tempo', 'Castle', 'Sicilian', 'Zugzwang', 'Fianchetto', 'Bullet', 'Opening'];
const CHESS_B = ['Owl', 'Stormer', 'Enjoyer', 'Hunter', 'Lover', 'Wizard', 'Monk', 'Rider', 'Fan', 'Goblin', 'Pilot', 'Nerd', 'Ninja', 'Bandit'];
const CHESS_ADJ = ['quiet', 'lazy', 'silent', 'brave', 'midnight', 'sneaky', 'happy', 'grumpy', 'lucky', 'swift', 'iron', 'sleepy', 'humble', 'rusty'];
const CHESS_N = ['bishop', 'knight', 'rook', 'pawn', 'queen', 'king', 'gambit', 'castle', 'fork', 'tempo'];
const CHESS_FIX = ['rook_and_roll', 'pawnstar', 'knightmare', 'checkmatey', 'bishopric', 'enpassant', 'zwischenzug', 'queensac', 'hangingpawn', 'backrankblues', 'opposition', 'smotheredmate', 'theLongCastle', 'pinnedpiece', 'fianchettoboy', 'kingswalk'];
const KO_A = ['새벽', '한밤', '주말', '출근길', '퇴근길', '점심', '고양이', '강아지', '감자', '고구마', '만두', '라면', '느긋한', '졸린', '월요일', '비오는날', '귤', '호떡', '야식', '산책'];
const KO_B = ['체스', '나이트', '비숍', '룩', '퀸', '폰', '장인', '수집가', '탐험가', '한판', '캐슬링', '앙파상', '체크', '포크', '외길'];
const KO_FIX = ['새벽체스', '퀸사이드캐슬링', '졸하나', '포크장인', '킹사이드', '말이달린다', '비숍대각선', '룩은직진', '한수만더', '무르기금지', '체크메이트각', '폰의반란', '앙파상몰랐음', '오프닝외움중', '엔드게임맛집', '시간패전문', '둘이서한판', '흑으로이김'];
const HOBBY = ['coffee', 'tea', 'mango', 'pizza', 'guitar', 'bike', 'hiking', 'sushi', 'ramen', 'garden', 'jazz', 'surf', 'pixel', 'cookie', 'noodle', 'cactus', 'piano', 'camping'];
const HOBBY_B = ['lover', 'fan', 'addict', 'time', 'life', 'mood', 'nerd', 'cat', 'dog', 'sun', 'rain'];
const WEATHER = ['rainyday', 'sunny', 'cloudy', 'snowy', 'windy', 'foggy', 'stormy', 'misty'];
const EMOJI = ['🦊', '🐱', '🐼', '🐧', '🦉', '🐻', '🐯', '🐨', '🌸', '🌵', '🍀', '☕', '🍜', '🎸', '🚲', '⛰️', '🌙', '⭐', '🎧', '📚', '🐢', '🦁', '🐙', '🍓', '🐳', '🌻', '🍩', '🎮', '🐶', '🦄', '🍉', '🏀', '🌊', '🪴', '🐸'];
const ACTIVITY = [['evening', 30], ['night', 14], ['day', 14], ['morning', 10], ['dawn', 8], ['allday', 24]];

function generateAIs(seed = 'checkmate-journey-ai-v1') {
  const R = rng(seed);
  const r = (a, b) => a + R() * (b - a);
  const ri = (a, b) => Math.floor(r(a, b + 1));
  const pick = (arr) => arr[Math.floor(R() * arr.length)];
  const wpick = (pairs) => { const tot = pairs.reduce((s, p) => s + p[1], 0); let x = R() * tot; for (const [v, w] of pairs) { x -= w; if (x <= 0) return v; } return pairs[0][0]; };
  const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(R() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const cap = (s) => s[0].toUpperCase() + s.slice(1);
  const used = new Set();
  const ok = (n) => n.length >= 2 && n.length <= 12 && /^[0-9A-Za-z가-힣_.\-]+$/.test(n) && !used.has(n.toLowerCase());

  function nameFor(kind) {
    for (let tries = 0; tries < 50; tries++) {
      let n, country;
      if (kind === 'name') {
        country = wpick(Object.entries(COUNTRY_W));
        const { f, l } = NAMES[country];
        const F = pick(f), L = pick(l), y = ri(1975, 2009);
        n = pick([
          `${F}_${String(ri(1, 12)).padStart(2, '0')}${String(ri(1, 28)).padStart(2, '0')}`, `${cap(F)}_${cap(L)}${ri(1, 99)}`, `${F}.${L}`, `${F}${y}`,
          `${F}_${L[0]}`, `${F}${L}`, `${L}${ri(1, 999)}`, `${cap(F)}${cap(L)}`, `${F}_${String(y).slice(2)}`, `${F[0]}${L}`,
        ]);
      } else if (kind === 'chess') {
        country = pick(EN);
        n = pick([`${pick(CHESS_A)}${pick(CHESS_B)}${R() < 0.5 ? ri(1, 99) : ''}`, `${pick(CHESS_ADJ)}${pick(CHESS_N)}`, `${pick(CHESS_A)}${pick(CHESS_B)}`, pick(CHESS_FIX), `${pick(CHESS_N)}_${pick(CHESS_ADJ)}`]);
      } else if (kind === 'ko') {
        country = 'KR';
        n = R() < 0.35 ? pick(KO_FIX) : `${pick(KO_A)}${pick(KO_B)}`;
      } else if (kind === 'hobby') {
        country = wpick(Object.entries(COUNTRY_W));
        const h = pick(HOBBY);
        const nm = NAMES[country] ? pick(NAMES[country].f) : 'dave';
        n = pick([`${h}_and_chess`, `${pick(WEATHER)}_${pick(['sun', 'tea', 'cat', 'jazz', 'walk'])}`, `${h}_${pick(HOBBY_B)}${ri(1, 99)}`, `${h}${nm}`, `${h}_${pick(HOBBY_B)}`]);
      } else {
        country = wpick(Object.entries(COUNTRY_W));
        const al = 'abcdefghijklmnopqrstuvwxyz', an = al + '0123456789';
        const rs = (k, s = an) => Array.from({ length: k }, () => s[Math.floor(R() * s.length)]).join('');
        const ch = al[Math.floor(R() * 26)];
        n = pick([`${rs(3, al)}${ri(1, 9)}_${rs(2, al)}`, `user${ri(10000, 99999)}`, `${ch.repeat(ri(4, 7))}${ri(1, 9)}`, `${rs(2, al)}${ri(100, 9999)}`, `${rs(5)}`]);
      }
      if (ok(n)) { used.add(n.toLowerCase()); return { n, country }; }
    }
    throw new Error('닉네임 생성 실패');
  }

  // 닉네임 형식 비율 35/25/15/15/10
  const kinds = shuffle([...Array(105).fill('name'), ...Array(75).fill('chess'), ...Array(45).fill('ko'), ...Array(45).fill('hobby'), ...Array(30).fill('random')]);
  const styles = shuffle(STYLES.flatMap((s) => Array(60).fill(s)));
  const bands = shuffle(BANDS.flatMap(([lo, hi, n]) => Array.from({ length: n }, () => [lo, hi])));
  const now = Date.now();
  const out = [];
  for (let i = 0; i < 300; i++) {
    const { n, country } = nameFor(kinds[i]);
    const [lo, hi] = bands[i];
    const base = Math.round(r(lo, hi));
    const main = wpick([['bullet', 30], ['blitz', 45], ['rapid', 25]]);
    // 세 모드 레이팅은 서로 ±150 안에서 다르게
    const ratings = {}, hidden = {}, history = {};
    const totalGames = Math.round(Math.exp(r(Math.log(60), Math.log(6000))));
    const joinDays = Math.min(6 * 365, Math.max(14, Math.round(totalGames / r(1, 8) + r(10, 200))));
    for (const m of MODES) {
      const rt = Math.max(100, Math.min(2800, base + Math.round(r(-75, 75))));
      const games = m === main ? totalGames : R() < 0.25 ? 0 : Math.round(totalGames * r(0.005, 0.25));
      const drawRate = 0.03 + 0.09 * (rt / 2800) * r(0.6, 1.3);
      const d = Math.round(games * drawRate);
      const w = Math.round((games - d) * r(0.44, 0.56));
      ratings[m] = { rating: rt, games, best: rt + (games > 30 ? Math.round(r(10, 140)) : Math.round(r(0, 30))), w, d, l: Math.max(0, games - d - w) };
      hidden[m] = rt + Math.round(r(-40, 40));   // 숨은 실력: 레이팅이 이 근처에서 오르내림
      // 지난 30일 레이팅 기록: 연승·연패가 섞인 기복 있는 그래프 (마지막 값 = 현재 레이팅)
      const pts = games === 0 ? 0 : m === main ? ri(25, 90) : ri(0, 10);
      const series = [];
      let v = rt, streak = 0;
      for (let k = 0; k < pts; k++) {
        if (R() < 0.35) streak = R() < 0.5 ? ri(2, 5) : -ri(2, 5);
        const dir = streak !== 0 ? Math.sign(streak) : (R() < 0.5 ? 1 : -1);
        if (streak) streak -= Math.sign(streak);
        series.push(v);
        v = Math.max(100, v - dir * ri(4, rt >= 2400 ? 8 : 14));   // 거꾸로 거슬러 올라가며 만듦
      }
      series.reverse();
      const t0 = now - 30 * 864e5;
      const hist = [{ t: t0 - 864e5, r: series.length ? series[0] : rt }];
      series.forEach((val, k) => hist.push({ t: Math.round(t0 + ((k + 1) / (series.length + 1)) * 30 * 864e5 + r(-3, 3) * 36e5), r: val }));
      history[m] = hist;
    }
    out.push({
      id: `a${String(i + 1).padStart(3, '0')}`,
      ai: true, nickname: n, nameKey: n.toLowerCase(), country,
      avatar: R() < 0.7 ? { e: pick(EMOJI), h: ri(0, 359) } : null,   // 70%만 그림, 30%는 기본 아바타
      createdAt: Math.round(now - joinDays * 864e5 - r(0, 864e5)),
      style: styles[i], main, ratings, hidden, history,
      speed: Math.round(r(0.7, 1.4) * 100) / 100,                // 손 빠르기 0.7~1.4배
      activity: wpick(ACTIVITY), breakSeed: ri(1, 1e9),
      rematch: Math.round(r(0.15, 0.85) * 100) / 100,            // 재대국 수락 확률
      resign: Math.round(Math.min(0.95, r(0.1, 0.6) + base / 5000) * 100) / 100,   // 기권 성향
      openingPlies: ri(12, 20),                                   // 오프닝 정석으로 빨리 두는 구간 (6~10수)
      streak: 0, form: 0, offlineUntil: 0, calib: { bullet: 1, blitz: 1, rapid: 1 }, humanStats: {},
      badges: [],
    });
  }
  return out;
}

module.exports = { generateAIs, BANDS, MODES };
