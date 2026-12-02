// Who the sweater is for. Each form says which cells of the W x H grid are sweater and which of those are ribbing.
import { W, mulberry32, type Rng } from './patterns';

export const H = 40; // rows, row 0 at the bottom

export const PLAIN = 1;
export const RIB = 2;
export const RIB_BACK = 3;

export const FORM_NAMES = ['elf', 'male', 'female', 'tall', 'dog', 'octopus', 'crab'] as const;
export type FormName = (typeof FORM_NAMES)[number];

export const FORM_LABELS: Record<FormName, string> = {
  elf: 'Short, for an elf',
  male: 'Medium, male body',
  female: 'Medium, female body',
  tall: 'Tall',
  dog: 'Dog',
  octopus: 'Octopus',
  crab: 'Crab',
};

export interface Form {
  name: FormName;
  shape: Uint8Array; // W * H: 0 for nothing, else PLAIN, RIB or RIB_BACK
  order: number[]; // the cells in the order they are knitted: back and forth, one piece at a time
  rowStart: number[]; // for each row, the first stitch knitted in it or above it
  total: number;
  box: { left: number; right: number; bottom: number; top: number }; // the cells it reaches, inclusive
  openings: number; // hem, neck, cuffs: every way in or out
}

const MID = W / 2;
const rib = (n: number): number => (Math.floor(n / 2) & 1 ? RIB_BACK : RIB);

/** Distance from a point to a stretch from a to b, and how far along it (0 to 1) the nearest point lies. */
function near(px: number, py: number, ax: number, ay: number, bx: number, by: number): [number, number] {
  const dx = bx - ax;
  const dy = by - ay;
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy)));
  return [Math.hypot(px - ax - t * dx, py - ay - t * dy), t];
}

type Shaper = (cx: number, cy: number, x: number, y: number) => number;

/** A body, a round neck and two straight sleeves, in the given measures. */
function person(m: {
  half: (cy: number) => number; // half the width of the body at a height
  top: number;
  neck: number; // radius of the neck hole
  sleeveFrom: number;
  sleeveDrop: number; // how much the underside of a sleeve rises per stitch outwards
  sleeveSlope: number; // how much its upper side falls
  sleeveLength: number;
  hem: number;
}): Shaper {
  return (cx, cy, x, y) => {
    const fromNeck = Math.hypot(cx - MID, cy - (m.top + 1));
    if (fromNeck < m.neck || cy > m.top) return 0;
    const half = m.half(cy);
    const off = Math.abs(cx - MID);
    if (off < half) {
      if (fromNeck < m.neck + 1.6) return rib(x);
      return y < m.hem ? rib(x) : PLAIN;
    }
    const out = off - half;
    if (out < m.sleeveLength && cy > m.sleeveFrom + out * m.sleeveDrop && cy < m.top - out * m.sleeveSlope) {
      return out > m.sleeveLength - 3 ? rib(y) : PLAIN;
    }
    return 0;
  };
}

const SHAPERS: Record<FormName, Shaper> = {
  // Short and wide, with a pointed hem.
  elf: (cx, cy, x, y) => {
    const point = Math.abs((((cx - MID) % 4) + 4) % 4 - 2) / 2; // 0 to 1 and back, every four stitches
    if (cy < 3 * point) return 0;
    return person({
      half: () => 9,
      top: 24,
      neck: 4.2,
      sleeveFrom: 15,
      sleeveDrop: 0.45,
      sleeveSlope: 0.15,
      sleeveLength: 9,
      hem: 4,
    })(cx, cy, x, y);
  },
  male: person({
    half: () => 11,
    top: 40,
    neck: 5,
    sleeveFrom: 25,
    sleeveDrop: 0.3,
    sleeveSlope: 0.12,
    sleeveLength: 14,
    hem: 3,
  }),
  // Taken in at the waist, with a wider neck and slimmer sleeves.
  female: person({
    half: (cy) => (cy < 16 ? 10.5 - 2.5 * (cy / 16) : Math.min(10, 8 + (cy - 16) * 0.22)),
    top: 40,
    neck: 6.4,
    sleeveFrom: 28,
    sleeveDrop: 0.42,
    sleeveSlope: 0.2,
    sleeveLength: 14,
    hem: 3,
  }),
  // Narrow, with long sleeves hanging down.
  tall: (cx, cy, x, y) => {
    const fromNeck = Math.hypot(cx - MID, cy - 41);
    if (fromNeck < 4) return 0;
    const off = Math.abs(cx - MID);
    if (off < 7) {
      if (fromNeck < 5.6) return rib(x);
      return y < 4 ? rib(x) : PLAIN;
    }
    const [away, along] = near(off, cy, 7, 36, 20, 9);
    if (away < 3.1 && cy < 39.5) return along > 0.88 ? rib(along * 30) : PLAIN;
    return 0;
  },
  // Seen from the side, head to the left: a tube with four legs and a turtleneck.
  dog: (cx, cy, x, y) => {
    if (cx > 9 && cx < 43 && cy > 14 && cy < 30) return cx > 40 ? rib(y) : PLAIN;
    for (const leg of [14, 36]) {
      if (Math.abs(cx - leg) < 3 && cy > 5 && cy <= 14) return cy < 8 ? rib(x) : PLAIN;
    }
    const [away, along] = near(cx, cy, 12, 27, 5, 37);
    if (away < 3.8) return along > 0.5 ? rib(along * 12) : PLAIN;
    return 0;
  },
  // A round mantle and eight arms that spread on the way down.
  octopus: (cx, cy, _x, y) => {
    if (cy >= 17) {
      const inMantle = cy < 21 ? Math.abs(cx - MID) < 13 : ((cx - MID) / 13) ** 2 + ((cy - 21) / 17) ** 2 < 1;
      return inMantle ? PLAIN : 0;
    }
    for (let k = 0; k < 8; k++) {
      const middle = MID + (k - 3.5) * (3.25 + (17 - cy) * 0.13) + Math.sin(cy * 0.5 + k) * 0.35;
      if (Math.abs(cx - middle) < 1.3) return cy < 3 ? rib(y) : PLAIN;
    }
    return 0;
  },
  // A flat shell, eight legs and two claws.
  crab: (cx, cy) => {
    const mx = cx > MID ? W - cx : cx; // the right half mirrors the left
    const claw = Math.hypot(mx - 7.5, cy - 33.5);
    if (claw < 4.6) {
      const notch = Math.abs(Math.atan2(cy - 33.5, mx - 7.5) - 1.0) < 0.3 && claw > 1.3;
      return notch ? 0 : rib(claw * 2);
    }
    if (near(mx, cy, 14, 21, 8.5, 30.5)[0] < 2.2) return PLAIN;
    if (((mx - MID) / 13) ** 2 + ((cy - 16) / 8) ** 2 < 1) return PLAIN;
    const legs: [number, number, number, number][] = [
      [13, 17, 2.5, 15],
      [13.5, 13.5, 3.5, 8],
      [15.5, 11, 7, 3],
      [18.5, 9.5, 12.5, 0.8],
    ];
    for (const [ax, ay, bx, by] of legs) {
      const [away, along] = near(mx, cy, ax, ay, bx, by);
      if (away < 1.15) return along > 0.72 ? rib(along * 14) : PLAIN;
    }
    return 0;
  },
};

const OPENINGS: Record<FormName, number> = { elf: 4, male: 4, female: 4, tall: 4, dog: 6, octopus: 8, crab: 10 };

interface Run {
  row: number;
  from: number; // first and last column of an unbroken run of stitches in one row
  to: number;
  below: number[]; // the runs it stands on
  above: number[];
}

/**
 * The order of knitting: one piece at a time, as by hand. A sleeve, a leg or an arm is knitted on its own, from its
 * cuff up, and joined where it meets the rest; a run of stitches is only made once everything under it is there.
 */
function knittingOrder(shape: Uint8Array, rng: Rng): number[] {
  const runs: Run[] = [];
  const inRow: number[][] = [];
  for (let y = 0; y < H; y++) {
    const here: number[] = [];
    for (let x = 0; x < W; x++) {
      if (shape[y * W + x] === 0) continue;
      const from = x;
      while (x + 1 < W && shape[y * W + x + 1] !== 0) x++;
      const run: Run = { row: y, from, to: x, below: [], above: [] };
      for (const other of inRow[y - 1] ?? []) {
        const under = runs[other] as Run;
        if (under.from <= run.to && run.from <= under.to) {
          run.below.push(other);
          under.above.push(runs.length);
        }
      }
      here.push(runs.length);
      runs.push(run);
    }
    inRow.push(here);
  }
  const made = runs.map(() => false);
  const ready = (index: number): boolean => !made[index] && (runs[index] as Run).below.every((under) => made[under]);
  const order: number[] = [];
  let last: Run | undefined;
  for (let count = 0; count < runs.length; count++) {
    // Carry on upwards if the piece allows it; otherwise start, or resume, any piece that can be worked.
    const pool = last?.above.filter(ready) ?? [];
    if (pool.length === 0) runs.forEach((_, index) => ready(index) && pool.push(index));
    const next = pool[Math.floor(rng() * pool.length)] as number;
    const run = runs[next] as Run;
    made[next] = true;
    last = run;
    for (let i = 0; i <= run.to - run.from; i++) {
      order.push(run.row * W + (run.row % 2 === 0 ? run.from + i : run.to - i)); // back and forth
    }
  }
  return order;
}

function build(name: FormName): Form {
  const shape = new Uint8Array(W * H);
  const box = { left: W, right: 0, bottom: H, top: 0 };
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const kind = SHAPERS[name](x + 0.5, y + 0.5, x, y);
      shape[y * W + x] = kind;
      if (kind === 0) continue;
      box.left = Math.min(box.left, x);
      box.right = Math.max(box.right, x);
      box.bottom = Math.min(box.bottom, y);
      box.top = Math.max(box.top, y);
    }
  }
  return { name, shape, box, openings: OPENINGS[name], ...knitting(shape, mulberry32(1)) };
}

/** An order of knitting for a shape, drawn with the given dice, and what follows from it. */
function knitting(shape: Uint8Array, rng: Rng): Pick<Form, 'order' | 'rowStart' | 'total'> {
  const order = knittingOrder(shape, rng);
  // For each row, the first stitch that lies in it or above it: pull the thread back to there and nothing of
  // that row is left.
  const rowStart = new Array<number>(H + 1).fill(order.length);
  order.forEach((cell, position) => {
    for (let y = Math.floor(cell / W); y >= 0 && (rowStart[y] ?? 0) > position; y--) rowStart[y] = position;
  });
  return { order, rowStart, total: order.length };
}

/** The same form, its pieces knitted in another order. */
export const reordered = (form: Form, rng: Rng): Form => ({ ...form, ...knitting(form.shape, rng) });

export const FORMS = Object.fromEntries(FORM_NAMES.map((name) => [name, build(name)])) as Record<FormName, Form>;
