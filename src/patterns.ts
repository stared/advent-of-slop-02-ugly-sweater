// The pattern bands of the sweater. Each band fills a grid of colour indices (0 = base wool, 1 to 3 = contrast
// wools) and brings the questions the knitter asks while knitting it. Answers are computed from the band itself.

export const W = 50; // stitches across the whole flat picture, sleeves included
export const BODY_LEFT = 14; // first column of the body; patterns count their repeats from here
export const AROUND = 44; // stitches around the body: 22 on the front, 22 on the back

export type Rng = () => number;

export function mulberry32(seed: number): Rng {
  let a = Math.imul(seed ^ 0x9e3779b9, 0x85ebca6b) >>> 0; // so that neighbouring seeds give unlike sweaters
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const int = (rng: Rng, lo: number, hi: number): number => lo + Math.floor(rng() * (hi - lo + 1));
export function pick<T>(rng: Rng, items: readonly T[]): T {
  const item = items[Math.floor(rng() * items.length)];
  if (item === undefined) throw new Error('pick from an empty list');
  return item;
}

const mod = (a: number, b: number): number => ((a % b) + b) % b;
const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b));

export interface BandThought {
  dr: number; // rows above the start of the band at which the thought comes
  q: string;
  a?: string; // absent: the question is rhetorical
}

export interface BandPattern {
  cells: Uint8Array; // W * h colour indices, row 0 at the bottom
  thoughts: BandThought[];
}

export const BAND_TYPES = [
  'argyle',
  'stripes',
  'motif',
  'aliens',
  'rule90',
  'rule30',
  'rule110',
  'remainders',
  'fibonacci',
  'primes',
  'carpet',
  'collatz',
] as const;
export type BandType = (typeof BAND_TYPES)[number];

export const TYPE_NAMES: Record<BandType, string> = {
  argyle: 'Diamonds',
  stripes: 'Two stripes',
  motif: 'Little pictures',
  aliens: 'Pixel aliens',
  rule90: 'Rule 90: XOR',
  rule30: 'Rule 30: chaos',
  rule110: 'Rule 110: universal',
  remainders: 'Remainders',
  fibonacci: 'Fibonacci stripes',
  primes: 'Prime numbers',
  carpet: 'Sierpiński carpet',
  collatz: 'Collatz, 3n + 1',
};

export const PREFERRED_HEIGHT: Record<BandType, number> = {
  argyle: 9,
  stripes: 7,
  motif: 9,
  aliens: 9,
  rule90: 8,
  rule30: 8,
  rule110: 8,
  remainders: 9,
  fibonacci: 7,
  primes: 7,
  carpet: 9,
  collatz: 8,
};

type Generator = (h: number, rng: Rng) => BandPattern;

const argyle: Generator = (h, rng) => {
  const w = int(rng, 6, Math.max(6, Math.min(10, h - 1)));
  const half = Math.floor(w / 2);
  const cells = new Uint8Array(W * h);
  for (let r = 0; r < h; r++) {
    for (let x = 0; x < W; x++) {
      const u = x - BODY_LEFT;
      const onLine = mod(u - r, w) === 0 || mod(u + r, w) === 0;
      const diamond = (Math.floor((u + r + half) / w) + Math.floor((u - r + half) / w)) & 1;
      cells[r * W + x] = onLine ? 2 : diamond ? 1 : 0;
    }
  }
  return {
    cells,
    thoughts: [
      { dr: 1, q: 'One stitch over, every row. Is that a straight line?', a: 'Yes.' },
      {
        dr: Math.min(h - 1, 5),
        q: `Two lines, ${w} stitches apart, leaning in. Where do they meet?`,
        a: w % 2 === 1 ? `Nowhere. ${w} is odd.` : `Row ${w / 2}.`,
      },
    ],
  };
};

const stripes: Generator = (h, rng) => {
  // Pairs where neither number divides the other, so that both stripes get rows of their own.
  const [a, b] = pick(rng, [[2, 3], [3, 2], [2, 5], [3, 4], [4, 3], [3, 5], [5, 3], [4, 5], [4, 6], [6, 4]] as const);
  const both = (a * b) / gcd(a, b);
  const cells = new Uint8Array(W * h);
  for (let r = 0; r < h; r++) {
    const n = r + 1;
    const c = n % both === 0 ? 3 : n % a === 0 ? 1 : n % b === 0 ? 2 : 0;
    cells.fill(c, r * W, (r + 1) * W);
  }
  return {
    cells,
    thoughts: [{ dr: 1, q: `Every ${a} rows. Every ${b} rows. When do they collide?`, a: `Row ${both}.` }],
  };
};

interface Motif {
  one: string;
  many: string;
  rows: string[]; // top to bottom
}

const MOTIFS: Motif[] = [
  {
    one: 'tree',
    many: 'trees',
    rows: ['...#...', '..###..', '..###..', '.#####.', '.#####.', '#######', '...#...', '...#...'],
  },
  { one: 'heart', many: 'hearts', rows: ['.##.##.', '#######', '#######', '.#####.', '..###..', '...#...'] },
  {
    one: 'snowflake',
    many: 'snowflakes',
    rows: ['#..#..#', '.#.#.#.', '..###..', '#######', '..###..', '.#.#.#.', '#..#..#'],
  },
  { one: 'π', many: 'πs', rows: ['#######', '.#...#.', '.#...#.', '.#...#.', '.#...#.', '#....##'] },
  { one: 'question mark', many: 'question marks', rows: ['.###.', '#...#', '....#', '...#.', '..#..', '.....', '..#..'] },
];

// An alien of our own, in the spirit of the arcade.
const ALIEN: Motif = {
  one: 'alien',
  many: 'aliens',
  rows: ['..#...#..', '...###...', '.#######.', '##.###.##', '#########', '.#.#.#.#.', '#.......#'],
};

const pictures = (m: Motif, h: number, rng: Rng): BandPattern => {
  const mw = m.rows[0]?.length ?? 0;
  const mh = m.rows.length;
  const p = mw + int(rng, 1, 3);
  const cells = new Uint8Array(W * h);
  for (let r = 0; r < h; r++) {
    const v = mod(r - 1, mh + 2);
    const line = m.rows[mh - 1 - v]; // undefined in the gap between two rows of pictures
    if (r < 1 || line === undefined) continue;
    const colour = 1 + (Math.floor((r - 1) / (mh + 2)) & 1);
    for (let x = 0; x < W; x++) {
      if (line[mod(x - BODY_LEFT, p)] === '#') cells[r * W + x] = colour;
    }
  }
  const whole = Math.floor(W / p);
  const left = W % p;
  return {
    cells,
    thoughts: [
      m === ALIEN
        ? { dr: 1, q: 'They come one row lower each pass. When do they land?' }
        : {
            dr: 1,
            q: `${p} stitches a ${m.one}. ${W} across. Does it fit?`,
            a: left === 0 ? `Yes. ${whole} of them.` : `No. ${left} left over.`,
          },
    ],
  };
};

const motif: Generator = (h, rng) => pictures(pick(rng, MOTIFS), h, rng);
const aliens: Generator = (h, rng) => pictures(ALIEN, h, rng);

const automaton = (rule: 90 | 30 | 110, h: number, rng: Rng): BandPattern => {
  const cells = new Uint8Array(W * h);
  for (let x = 0; x < W; x++) {
    cells[x] = rule === 90 ? (mod(x - BODY_LEFT, 16) === 5 ? 1 : 0) : rng() < 0.5 ? 1 : 0;
  }
  let repeatsAt = 0;
  const seen = new Map<string, number>([[cells.subarray(0, W).join(''), 0]]);
  for (let r = 1; r < h; r++) {
    for (let x = 0; x < W; x++) {
      const under = (r - 1) * W;
      const l = cells[under + mod(x - 1, W)] ?? 0;
      const c = cells[under + x] ?? 0;
      const rt = cells[under + mod(x + 1, W)] ?? 0;
      cells[r * W + x] = (rule >> ((l << 2) | (c << 1) | rt)) & 1;
    }
    const key = cells.subarray(r * W, (r + 1) * W).join('');
    if (repeatsAt === 0 && seen.has(key)) repeatsAt = r;
    seen.set(key, r);
  }
  const thought: BandThought =
    rule === 90
      ? { dr: Math.min(h - 1, 3), q: 'Each stitch: XOR of the two below. Who planned the triangles?' }
      : rule === 30
        ? { dr: 2, q: 'Will it ever repeat?', a: repeatsAt > 0 ? `It did. Row ${repeatsAt + 1}.` : 'Not in this sweater.' }
        : { dr: 2, q: 'Rule 110 can compute anything. Is my sweater thinking?' };
  return { cells, thoughts: [thought] };
};

const remainders: Generator = (h, rng) => {
  const n = int(rng, 7, 24);
  const cells = new Uint8Array(W * h);
  for (let r = 0; r < h; r++) {
    for (let x = 0; x < W; x++) {
      const v = ((x - W / 2) ** 2 + r * r) % n;
      cells[r * W + x] = v < n / 3 ? 1 : v < (2 * n) / 3 ? 2 : 0;
    }
  }
  return {
    cells,
    thoughts: [{ dr: Math.min(h - 1, 3), q: `column² + row², remainder by ${n}. Why circles?` }],
  };
};

const fibonacci: Generator = (h) => {
  const cells = new Uint8Array(W * h);
  let a = 1;
  let b = 1;
  let r = 0;
  let stripe = 0;
  const heights: number[] = [];
  while (r + a <= h) {
    cells.fill(1 + (stripe & 1), r * W, (r + a) * W);
    heights.push(a);
    r += a;
    [a, b] = [b, a + b];
    stripe++;
  }
  const room = h - r;
  if (room > 0) cells.fill(1 + (stripe & 1), r * W, h * W);
  return {
    cells,
    thoughts: [{ dr: Math.min(h - 1, 4), q: `${heights.join(', ')}… How tall is the next stripe?`, a: `${a}.` }],
  };
};

const isPrime = (n: number): boolean => {
  if (n < 2) return false;
  for (let d = 2; d * d <= n; d++) if (n % d === 0) return false;
  return true;
};

const primes: Generator = (h) => {
  // The stitches of the band are counted 1, 2, 3… row after row; the prime ones are bright.
  const cells = new Uint8Array(W * h);
  for (let i = 0; i < W * h; i++) cells[i] = isPrime(i + 1) ? 1 : 0;
  return { cells, thoughts: [{ dr: Math.min(h - 1, 2), q: 'A bright stitch at every prime. Where is the next?', a: 'Ask Riemann.' }] };
};

const carpet: Generator = (h) => {
  // A stitch is a hole when, written in threes, its column and its row have a 1 in the same place.
  const hole = (x: number, y: number): boolean => {
    for (; x > 0 || y > 0; x = Math.floor(x / 3), y = Math.floor(y / 3)) if (x % 3 === 1 && y % 3 === 1) return true;
    return false;
  };
  const cells = new Uint8Array(W * h);
  for (let r = 0; r < h; r++) {
    for (let x = 0; x < W; x++) cells[r * W + x] = hole(mod(x - BODY_LEFT, 27), r) ? 0 : 1;
  }
  return { cells, thoughts: [{ dr: Math.min(h - 1, 3), q: 'Holes inside holes, for ever. How much wool is left?', a: 'None.' }] };
};

const collatz: Generator = (h) => {
  // One bar a stitch: how many steps the number takes to fall to 1, halving or tripling and adding one.
  const steps = (n: number): number => {
    let count = 0;
    for (; n !== 1; count++) n = n % 2 === 0 ? n / 2 : 3 * n + 1;
    return count;
  };
  const cells = new Uint8Array(W * h);
  for (let x = 0; x < W; x++) {
    const bar = Math.ceil(Math.sqrt(steps(x + 1) / 112) * h); // 27 takes 111 steps; the root keeps short bars visible
    for (let r = 0; r < Math.min(h, bar); r++) cells[r * W + x] = 1 + (x & 1);
  }
  return { cells, thoughts: [{ dr: Math.min(h - 1, 2), q: 'Halve it, or triple it and add one. Does it always reach 1?' }] };
};

const GENERATORS: Record<BandType, Generator> = {
  argyle,
  stripes,
  motif,
  aliens,
  rule90: (h, rng) => automaton(90, h, rng),
  rule30: (h, rng) => automaton(30, h, rng),
  rule110: (h, rng) => automaton(110, h, rng),
  remainders,
  fibonacci,
  primes,
  carpet,
  collatz,
};

export function generate(type: BandType, h: number, rng: Rng): BandPattern {
  return GENERATORS[type](h, rng);
}
