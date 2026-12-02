// The pattern bands of the sweater. Each band fills a grid of colour indices (0 = base wool, 1 to 3 = contrast
// wools) and brings the questions the knitter asks while knitting it. Answers are computed from the band itself.

export const W = 110; // stitches across the whole flat picture, sleeves included
export const BODY_LEFT = 31; // first column of the body; patterns count their repeats from here
export const AROUND = 96; // stitches around the body: 48 on the front, 48 on the back

export type Rng = () => number;

export function mulberry32(seed: number): Rng {
  let a = seed >>> 0;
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

const article = (word: string | undefined, a: string): string => (/^[aeiou]/.test(word ?? '') ? `${a}n` : a);
const mod = (a: number, b: number): number => ((a % b) + b) % b;
const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b));

export interface BandThought {
  dr: number; // rows above the start of the band at which the thought comes
  q: string;
  a?: string; // absent: the question is rhetorical
}

export interface BandPattern {
  cells: Uint8Array; // W * h colour indices, row 0 at the bottom
  label: string;
  thoughts: BandThought[];
}

export const BAND_TYPES = ['argyle', 'stripes', 'motif', 'automaton', 'remainders', 'fibonacci'] as const;
export type BandType = (typeof BAND_TYPES)[number];

export const TYPE_NAMES: Record<BandType, string> = {
  argyle: 'Diamonds',
  stripes: 'Two stripes',
  motif: 'Little pictures',
  automaton: 'Rule from the row below',
  remainders: 'Remainders',
  fibonacci: 'Growing stripes',
};

export const PREFERRED_HEIGHT: Record<BandType, number> = {
  argyle: 16,
  stripes: 10,
  motif: 12,
  automaton: 16,
  remainders: 16,
  fibonacci: 12,
};

type Generator = (h: number, rng: Rng, wool: readonly string[]) => BandPattern;

const argyle: Generator = (h, rng, wool) => {
  const w = int(rng, 8, Math.max(8, Math.min(18, h - 1)));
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
  let a: string;
  if (w % 2 === 1) {
    a = `Never on a stitch. ${w} is odd, so they slip past each other between row ${(w - 1) / 2} and row ${(w + 1) / 2}.`;
  } else if (w / 2 < h) {
    a = `On row ${w / 2}: each has come ${w / 2} stitches, and ${w / 2} + ${w / 2} = ${w}.`;
  } else {
    a = `On row ${w / 2}, but this band stops after ${h} rows. They cross in my head only.`;
  }
  return {
    cells,
    label: `Diamonds, ${w} wide`,
    thoughts: [
      {
        dr: 1,
        q: `For the ${wool[2]} line I go one stitch over on every row, always the same. Is that what makes a line straight?`,
        a: 'Yes. The same step sideways for every row up, and nothing else.',
      },
      {
        dr: Math.min(h - 1, 5),
        q: `Two ${wool[2]} lines start ${w} stitches apart and lean toward each other, one stitch a row. On which row do they cross?`,
        a,
      },
    ],
  };
};

const stripes: Generator = (h, rng, wool) => {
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
    label: `Stripes every ${a} and every ${b} rows`,
    thoughts: [
      {
        dr: 1,
        q: `${article(wool[1], 'A')} ${wool[1]} row every ${a} rows, ${article(wool[2], 'a')} ${wool[2]} row every ${b}. On which row do both fall due at once?`,
        a:
          both <= h
            ? `Row ${both}, the first number that both ${a} and ${b} divide. I knitted that row ${wool[3]} to keep the peace.`
            : `Row ${both}, the first number that both ${a} and ${b} divide. This band is only ${h} rows, so I am spared.`,
      },
    ],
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

const motif: Generator = (h, rng) => {
  const m = pick(rng, MOTIFS);
  const mw = m.rows[0]?.length ?? 0;
  const mh = m.rows.length;
  const p = mw + int(rng, 1, 5);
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
  const whole = Math.floor(AROUND / p);
  const left = AROUND % p;
  return {
    cells,
    label: `One ${m.one} every ${p} stitches`,
    thoughts: [
      {
        dr: 1,
        q: `One ${m.one} takes ${p} stitches with its gap, and the body is ${AROUND} around. Does the last ${m.one} come out whole?`,
        a:
          left === 0
            ? `Yes: ${AROUND} = ${whole} × ${p}. ${whole} whole ${m.many}, nothing left over.`
            : `No: ${AROUND} = ${whole} × ${p} + ${left}. The last ${m.one} gets ${left} of its ${p} stitches. It is on the back, at the seam, where nobody looks.`,
      },
    ],
  };
};

const automaton: Generator = (h, rng, wool) => {
  const rule = pick(rng, [90, 90, 30, 110]);
  const cells = new Uint8Array(W * h);
  for (let x = 0; x < W; x++) {
    cells[x] = rule === 90 ? (mod(x - BODY_LEFT, 16) === 8 ? 1 : 0) : rng() < 0.5 ? 1 : 0;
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
  let thought: BandThought;
  if (rule === 90) {
    thought = {
      dr: Math.min(h - 1, 6),
      q: `A stitch is ${wool[1]} only when the two under it, left and right, differ. I never planned any triangles. So who did?`,
    };
  } else if (rule === 30) {
    thought = {
      dr: 2,
      q: 'Each stitch only looks at the three stitches under it. Will this band ever repeat itself?',
      a:
        repeatsAt > 0
          ? `It already has: row ${repeatsAt + 1} is a row I knitted before.`
          : `Some day it must: a row has only so many colourings. Not in these ${h} rows, though. I checked.`,
    };
  } else {
    thought = {
      dr: 2,
      q: 'They say this rule, three stitches deciding the one above, can compute anything a computer can. Is my sweater thinking?',
    };
  }
  return { cells, label: `Rule ${rule}`, thoughts: [thought] };
};

const remainders: Generator = (h, rng) => {
  const n = int(rng, 9, 40);
  const cells = new Uint8Array(W * h);
  for (let r = 0; r < h; r++) {
    for (let x = 0; x < W; x++) {
      const v = ((x - W / 2) ** 2 + r * r) % n;
      cells[r * W + x] = v < n / 3 ? 1 : v < (2 * n) / 3 ? 2 : 0;
    }
  }
  return {
    cells,
    label: `Remainders after dividing by ${n}`,
    thoughts: [
      {
        dr: Math.min(h - 1, 4),
        q: `For each stitch I take column² + row², divide by ${n} and keep only the remainder. Where do all the circles come from?`,
        a: `column² + row² stays the same all along a circle around the middle. The remainder starts over every ${n}, so the rings come back, again and again.`,
      },
    ],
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
    label: `Stripes of ${heights.join(', ')} rows`,
    thoughts: [
      {
        dr: Math.min(h - 1, 4),
        q: 'Each stripe is as tall as the two under it put together. How tall should the next one be?',
        a:
          room > 0
            ? `${a} rows. I only had room for ${room}.`
            : `${a} rows, and there is no room left for it. The one after would be ${b}.`,
      },
    ],
  };
};

const GENERATORS: Record<BandType, Generator> = { argyle, stripes, motif, automaton, remainders, fibonacci };

export function generate(type: BandType, h: number, rng: Rng, wool: readonly string[]): BandPattern {
  return GENERATORS[type](h, rng, wool);
}
