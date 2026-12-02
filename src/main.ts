// An ugly sweater knitted on screen from one thread, loop by loop, while the knitter asks short questions.
import './style.css';
import { FORMS, FORM_LABELS, FORM_NAMES, H, PLAIN, RIB_BACK, type Form, type FormName } from './forms';
import {
  BAND_TYPES,
  BODY_LEFT,
  PREFERRED_HEIGHT,
  TYPE_NAMES,
  W,
  generate,
  int,
  mulberry32,
  type BandThought,
  type BandType,
  type Rng,
} from './patterns';

const HEM = 3;

function el<T extends Element>(selector: string): T {
  const found = document.querySelector<T>(selector);
  if (found === null) throw new Error(`Missing ${selector} in index.html`);
  return found;
}

// ---- The sweater: wools, bands, the colour of every stitch, and the questions along the way.

// The wools a ball can be changed to. A sweater starts with the first four: red, snow, green and gold.
const WOOLS = [
  '#d1162f',
  '#f8f4ea',
  '#0c8a43',
  '#f5b82e',
  '#1f55e0',
  '#f277a8',
  '#3fd0cb',
  '#b9d92f',
  '#8d44c2',
  '#f47f24',
  '#17141d',
];
const WOOL_NAMES = ['Red', 'Snow', 'Green', 'Gold', 'Blue', 'Pink', 'Ice', 'Lime', 'Purple', 'Orange', 'Black'];

interface Thought {
  row: number;
  q: string;
  a?: string;
}

// Asked at any time, whatever is on the needles. Each sweater gets a few of them.
const WANDERING: [q: string, a?: string, then?: [string, string]][] = [
  ['One thread. Is it a knot?', 'No. Pull the end.'],
  ['A scarf, joined with one twist. How many sides?', 'One.'],
  ['Three strands, crossed and crossed again. Is a cable a group?', 'Yes. Braids, B₃.'],
  ['Could I knit the Monster group?', 'In 196,883 dimensions.'],
  ['Will it fit?', 'Undecidable.'],
  ['Did I knit a gauge swatch?', 'No. Nobody does.'],
  ['XOR my pattern with a secret row. Who can read it?', 'Whoever has the row.'],
  ['Could I hide a message in the purls?', 'Spies did.'],
  ['Rip it out, knit it again. Is that undo?', 'Ctrl+Z, in wool.'],
  ['Punched cards wove cloth before they ran code. Who copied whom?', 'Babbage copied the loom.'],
  ['A hyperbolic plane can be crocheted. Why not a sweater?', 'Too many ruffles.'],
  ['Checking a sweater is easy. Is knitting one as easy?'],
  ['Will I get P ≠ NP for Xmas?'],
  ['Will a machine prove Riemann before I cast off?'],
  ['The pattern says “easy”. Was it written by a mathematician?'],
  ['Is this row random?', 'I rolled a die. 4.'],
  ['Should I be writing my thesis instead?'],
  // Nods to xkcd (927, 303, 149, 386; the die above is 221) ...
  ['14 competing stitch notations. Shall I invent one?', 'Now there are 15.'],
  ['Why am I not working?', 'My sweater is compiling.'],
  ['Knit me a sweater?', 'No.', ['sudo knit me a sweater?', 'Okay.']],
  ['Why am I still up?', 'Someone purled wrong on the internet.'],
  // ... to PhD Comics, like the thesis above ...
  ['Is this procrastination?', 'No. Literature review.'],
  ['What would my advisor say?', '“So, how is the thesis?”'],
  ['Is there free food at the knitting circle?'],
  // ... and in the manner of SMBC.
  ['Can I assume a spherical wearer?', 'Only in physics.'],
  ['Proof that it fits?', 'Left as an exercise to the wearer.'],
  ['Is an itchy sweater a proof by contradiction?', 'Of love, yes.'],
];

interface Band {
  type: BandType;
  start: number;
  h: number;
  cells: Uint8Array;
  thoughts: BandThought[];
}

interface Sweater {
  seed: number;
  form: Form;
  wools: string[];
  bands: Band[];
  wandering: Thought[];
  colours: Uint8Array; // W * H wool indices
  thoughts: Thought[];
}

function shuffle<T>(items: T[], rng: Rng): T[] {
  for (let i = items.length - 1; i > 0; i--) {
    const j = int(rng, 0, i);
    [items[i], items[j]] = [items[j] as T, items[i] as T];
  }
  return items;
}

/** Works out the colour of every stitch and the list of questions from the bands. */
function paint(sweater: Sweater): void {
  const { colours, bands } = sweater;
  colours.fill(0);
  const thoughts: Thought[] = [
    {
      row: 20,
      q: `Topologically speaking: ${sweater.form.openings} holes, or ${sweater.form.total.toLocaleString('en')}?`,
      a: 'Depends on the scale. Ask persistent homology.',
    },
    ...sweater.wandering,
  ];
  for (const band of bands) {
    colours.set(band.cells, band.start * W);
    const after = band.start + band.h;
    if (after < H) colours.fill(3, after * W, (after + 1) * W); // one plain row between two bands
    for (const t of band.thoughts) thoughts.push({ row: band.start + t.dr, q: t.q, a: t.a });
  }
  for (let i = 0; i < W * H; i++) if (sweater.form.shape[i] !== PLAIN) colours[i] = 2;
  thoughts.sort((p, q) => p.row - q.row);
  sweater.thoughts = thoughts;
}

function designSweater(seed: number, wools: string[], form: Form): Sweater {
  const rng = mulberry32(seed);
  const types = shuffle([...BAND_TYPES], rng);
  const bands: Band[] = [];
  for (let y = HEM, n = 0; y < H; n++) {
    const type = types[n % types.length] as BandType;
    const left = H - y;
    let h = PREFERRED_HEIGHT[type];
    if (left - h - 1 < 6) h = left;
    bands.push({ type, start: y, h, ...generate(type, h, rng) });
    y += h + 1;
  }
  // Every sweater has a cellular automaton somewhere.
  if (!bands.some((band) => band.type.startsWith('rule'))) {
    const band = bands[int(rng, 0, bands.length - 1)] as Band;
    const type = (['rule90', 'rule30', 'rule110'] as const)[int(rng, 0, 2)] ?? 'rule90';
    Object.assign(band, generate(type, band.h, rng), { type });
  }
  const wandering = shuffle([...WANDERING], rng)
    .slice(0, 4)
    .flatMap(([q, a, then], i) => {
      const row = 6 + i * 9;
      return then === undefined ? [{ row, q, a }] : [{ row, q, a }, { row, q: then[0], a: then[1] }];
    });
  const sweater: Sweater = {
    seed,
    form,
    wools,
    bands,
    wandering,
    colours: new Uint8Array(W * H),
    thoughts: [],
  };
  paint(sweater);
  return sweater;
}

// ---- The page: two canvases (the fabric, and what moves over it), one line of text, a few buttons.

const app = el<HTMLElement>('#app');
app.innerHTML = `
  <canvas class="fabric" role="img" aria-label="A sweater being knitted from one thread, loop by loop"></canvas>
  <canvas class="hands" aria-hidden="true"></canvas>
  <h1 class="title">
    <a href="https://advent-of-slop.quesma.com/day/2/" title="Made for day 2 of Advent of AI Slop">
      <canvas role="img" aria-label="Advent of AI Slop, day 2: Ugly sweater"></canvas>
    </a>
  </h1>
  <p class="thought" aria-live="polite"><span class="q"></span><span class="a"></span></p>
  <div class="wools" role="group" aria-label="Change a wool"></div>
  <div class="palette" role="group" aria-label="Colour for this wool" hidden></div>
  <div class="dock">
    <div class="patterns">
      <span class="name"></span>
      <div class="swatches" role="group" aria-label="Pattern of the band on the needles"></div>
      <div class="swatches forms" role="group" aria-label="Who the sweater is for"></div>
    </div>
    <nav>
      <button type="button" data-do="speed" aria-pressed="false" aria-label="Knit faster" title="Knit faster">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 5l9 7-9 7zM12 5l9 7-9 7z" /></svg>
      </button>
      <button type="button" data-do="new" aria-label="Unravel and knit another" title="Unravel and knit another">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5a7 7 0 1 1-6.6 4.7l1.9.7A5 5 0 1 0 12 7v3L7.5 6 12 2z" /></svg>
      </button>
    </nav>
  </div>
`;

const fabricCanvas = el<HTMLCanvasElement>('.fabric');
const handsCanvas = el<HTMLCanvasElement>('.hands');
const thoughtBox = el<HTMLElement>('.thought');
const qBox = el<HTMLElement>('.q');
const aBox = el<HTMLElement>('.a');
const speedButton = el<HTMLButtonElement>('[data-do="speed"]');
const swatchBox = el<HTMLElement>('.swatches');
const formBox = el<HTMLElement>('.forms');
const patternsBox = el<HTMLElement>('.patterns');
const titleBox = el<HTMLElement>('.title');
const nameBox = el<HTMLElement>('.name');
const dock = el<HTMLElement>('.dock');
const navBox = el<HTMLElement>('nav');

function context(canvas: HTMLCanvasElement): CanvasRenderingContext2D {
  const found = canvas.getContext('2d');
  if (found === null) throw new Error('No 2D canvas here');
  return found;
}
const fabric = context(fabricCanvas);
const hands = context(handsCanvas);

const params = new URLSearchParams(location.search);
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const newSeed = (): number => Math.floor(Math.random() * 1e6) + 1;

const wantedForm = params.get('form') as FormName | null;
let sweater = designSweater(
  Number(params.get('seed')) || newSeed(),
  WOOLS.slice(0, 4),
  FORMS[wantedForm !== null && FORM_NAMES.includes(wantedForm) ? wantedForm : 'male'],
);
// The form on the needles: the same lists as in sweater.form, under short names.
let { shape, order, rowStart, total: TOTAL } = sweater.form;
let done = 0; // stitches knitted so far; the fraction is the loop being made
// While the thread is pulled out: down to which stitch, how fast, and the sweater to start after, if any.
let pull: { to: number; rate: number; next: Sweater | null } | null = null;
let fast = false;

// Geometry, in canvas pixels. One stitch is cw wide, one row ch tall, and a loop reaches up into the next row.
const shelf = { x0: 0, x1: 0, y: 0, r: 20 }; // where the yarn balls sit, in canvas pixels
let cw = 12;
let ch = 9;
let ox = 0;
let oy = 0;
const LOOP = 1.7; // how tall a loop is, in rows
const LEAN = 0.27; // how far the legs of a loop lean

function fit(): void {
  const dpr = window.devicePixelRatio || 1;
  const width = Math.round(innerWidth * dpr);
  const height = Math.round(innerHeight * dpr);
  for (const canvas of [fabricCanvas, handsCanvas]) {
    canvas.width = width;
    canvas.height = height;
  }
  // Everything to click lives in a dock at the bottom: swatches, the yarn shelf, two buttons. On a wide screen
  // the shelf lies between the swatches and the buttons; on a narrow one it gets a row of its own above them.
  const edgeGap = 14; // the same margin as --edge in the stylesheet, on every side
  const between = [patternsBox.getBoundingClientRect().right + 20, navBox.getBoundingClientRect().left - 20] as const;
  const wide = between[1] - between[0] >= 460; // enough room there for balls of a decent size
  const x0 = wide ? between[0] : edgeGap;
  const x1 = wide ? between[1] : innerWidth - edgeGap;
  // Four balls in use and seven spare must fit side by side; on a low window they shrink with it.
  const r = Math.max(12, Math.min(32, innerHeight / 18, (x1 - x0 - 59) / 19.2));
  const under = wide ? 0 : dock.offsetHeight + 16;
  shelf.x0 = x0 * dpr;
  shelf.x1 = x1 * dpr;
  shelf.r = r * dpr;
  // Beside the buttons, the balls are centred on them; on a row of their own, they stand on the dock.
  shelf.y = (innerHeight - edgeGap - under - (wide ? Math.max(r, navBox.offsetHeight / 2) : r)) * dpr;
  // From the top: the label, a band for the question, the sweater, the yarn, the dock. The question's type
  // follows the window, and the band is at least two lines and an answer tall.
  const titleBottom = titleBox.getBoundingClientRect().bottom;
  const type = Math.max(18, Math.min(36, innerWidth * 0.045, innerHeight * 0.042));
  const top = (titleBottom + type * 3.6 + 12) * dpr;
  const bottom = (edgeGap + under + Math.max(2 * r, wide ? dock.offsetHeight : 0) + 22) * dpr;
  // The form on the needles fills the room that is left, needles included.
  const { box } = sweater.form;
  const across = box.right - box.left + 1;
  const up = box.top - box.bottom + 1 + 4.4;
  cw = Math.min(((width - 2 * edgeGap * dpr) * 0.92) / across, (height - top - bottom) / (up * 0.76), 30 * dpr);
  ch = cw * 0.76;
  ox = (width - across * cw) / 2 - box.left * cw;
  // Height the sweater cannot use is shared: some lifts it off the yarn, the rest goes to the question's band,
  // where the question sits in the middle.
  const spare = height - top - bottom - up * ch;
  const lift = Math.min(spare * 0.3, 90 * dpr);
  const sweaterTop = height - bottom - lift - up * ch;
  oy = sweaterTop + (4.1 + box.top + 1 - H) * ch;
  const root = document.documentElement.style;
  root.setProperty('--question-top', `${titleBottom}px`);
  root.setProperty('--question-height', `${sweaterTop / dpr - titleBottom}px`);
  root.setProperty('--question-type', `${type}px`);
  drawFabric();
}

/** A point of the thread: s runs from 0 to 1 along the loop of one stitch, left to right. */
function threadAt(cell: number, s: number): [number, number] {
  const x = ox + ((cell % W) + s + LEAN * Math.sin(4 * Math.PI * s)) * cw;
  const y = oy + (H - Math.floor(cell / W)) * ch - ((1 - Math.cos(2 * Math.PI * s)) / 2) * LOOP * ch;
  return [x, y];
}

function shade(hex: string, by: number): string {
  const n = parseInt(hex.slice(1), 16);
  const part = (shift: number): number => Math.round(((n >> shift) & 255) * by);
  return `rgb(${part(16)} ${part(8)} ${part(0)})`;
}

/** The dark edge of a thread. Near-black wool gets a lighter edge instead, or it would vanish. */
function edge(hex: string): string {
  const n = parseInt(hex.slice(1), 16);
  const light = ((n >> 16) & 255) + ((n >> 8) & 255) + (n & 255);
  return light < 120 ? '#4a4458' : shade(hex, 0.38);
}

// The wool each finished stitch was knitted with. Changing a ball changes only what is knitted after.
const laid: string[] = new Array<string>(W * H).fill('');

function baseOf(cell: number): string {
  return laid[cell] || (sweater.wools[sweater.colours[cell] ?? 0] ?? '#ffffff');
}

function woolOf(cell: number): string {
  const hex = baseOf(cell);
  return shape[cell] === RIB_BACK ? shade(hex, 0.72) : hex;
}

/** Draws a piece of the thread of one stitch: s from 0 to 1 runs along its loop, left to right. */
function strokeThread(ctx: CanvasRenderingContext2D, cell: number, from: number, to: number): void {
  const steps = Math.max(2, Math.ceil(16 * (to - from)));
  const wool = woolOf(cell);
  const trace = (): void => {
    ctx.beginPath();
    for (let i = 0; i <= steps; i++) {
      const [x, y] = threadAt(cell, from + ((to - from) * i) / steps);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  };
  ctx.lineJoin = 'round';
  ctx.lineCap = 'butt';
  ctx.strokeStyle = edge(baseOf(cell));
  ctx.lineWidth = cw * 0.54;
  trace();
  ctx.lineCap = 'round';
  ctx.strokeStyle = wool;
  ctx.lineWidth = cw * 0.4;
  trace();
  ctx.strokeStyle = 'rgb(255 255 255 / 0.22)'; // a little light along the thread
  ctx.lineWidth = cw * 0.1;
  trace();
}

function cellOf(position: number): number {
  const cell = order[position];
  if (cell === undefined) throw new Error(`No stitch ${position}`);
  return cell;
}

/**
 * Adds one finished stitch to the fabric. A loop is pulled through the loop under it: the two ends of its thread
 * lie behind the legs of the row below, and its own legs lie in front of that row's heads.
 */
function knit(position: number): void {
  const cell = cellOf(position);
  laid[cell] = baseOf(cell);
  strokeThread(fabric, cell, 0, 1);
  if (cell >= W) {
    for (const dx of [-1, 0, 1]) {
      const x = (cell % W) + dx;
      const under = cell - W + dx;
      if (x < 0 || x >= W || !laid[under]) continue; // nothing knitted there, or not yet
      if (dx >= 0) strokeThread(fabric, under, 0.2, 0.38);
      if (dx <= 0) strokeThread(fabric, under, 0.62, 0.8);
    }
  }
  strokeThread(fabric, cell, 0.1, 0.9);
  const before = position > 0 ? cellOf(position - 1) : -1;
  if (Math.abs(before - cell) === 1) strokeThread(fabric, before, 0.1, 0.9);
}

let drawn = 0; // whole stitches on the fabric canvas
function drawFabric(): void {
  fabric.clearRect(0, 0, fabricCanvas.width, fabricCanvas.height);
  drawn = 0;
  extendFabric();
}
function extendFabric(): void {
  const whole = Math.max(0, Math.floor(done));
  if (drawn > whole) {
    for (let i = whole; i < drawn; i++) laid[cellOf(i)] = '';
    drawFabric(); // loops overlap their neighbours, so pulling some out means drawing the rest again
    return;
  }
  while (drawn < whole) knit(drawn++);
}

// ---- What moves: the loop being made, the needles, the yarn balls and the threads running to them.

const ballTurn: number[] = [0, 0, 0, 0];
const ballSpeed: number[] = [0, 0, 0, 0];

/** The four balls in use: two at the left end of the shelf, two at the right. */
function ballPlace(index: number): [number, number, number] {
  const { x0, x1, y, r } = shelf;
  const step = 2 * r + r * 0.25;
  const x = index < 2 ? x0 + r + index * step : x1 - r - (3 - index) * step;
  return [x, y, r];
}

function drawBall(x: number, y: number, r: number, wool: string, turn: number): void {
  hands.save();
  hands.translate(x, y);
  hands.fillStyle = edge(wool);
  hands.beginPath();
  hands.arc(0, 0, r * 1.04, 0, 2 * Math.PI);
  hands.fill();
  hands.fillStyle = wool;
  hands.beginPath();
  hands.arc(0, 0, r, 0, 2 * Math.PI);
  hands.fill();
  hands.clip();
  hands.rotate(turn);
  hands.strokeStyle = edge(wool);
  hands.globalAlpha = 0.55;
  hands.lineWidth = r * 0.045;
  for (let i = 0; i < 7; i++) {
    hands.rotate(0.9);
    for (const squash of [0.25, 0.55, 0.85]) {
      hands.beginPath();
      hands.ellipse(0, 0, r, r * squash, 0, 0, 2 * Math.PI);
      hands.stroke();
    }
  }
  hands.restore();
}

function halo(x: number, y: number, r: number): void {
  hands.strokeStyle = '#ffd166';
  hands.lineWidth = Math.max(2, r * 0.09);
  hands.beginPath();
  hands.arc(x, y, r * 1.16, 0, 2 * Math.PI);
  hands.stroke();
}

// Choosing a wool: click a ball and the spare ones roll out along the shelf from behind it; click one of those.
let choosing: { slot: number; open: number; wanted: number } | null = null;

const spareWools = (): string[] => WOOLS.filter((hex) => !sweater.wools.includes(hex));

/** Where each spare ball is right now: it rolls between the ball it came from and its place on the shelf. */
function sparePlaces(): { hex: string; x: number; y: number; r: number; turn: number }[] {
  if (choosing === null) return [];
  const [fromX, y, r] = ballPlace(choosing.slot);
  const small = r * 0.8;
  const spare = spareWools();
  const pitch = 2 * small + r * 0.2;
  const eased = 1 - (1 - choosing.open) ** 3;
  return spare.map((hex, j) => {
    const to = (shelf.x0 + shelf.x1) / 2 + (j - (spare.length - 1) / 2) * pitch;
    const x = fromX + (to - fromX) * eased;
    return { hex, x, y: y + (r - small), r: small, turn: (x - fromX) / small };
  });
}

function drawYarnShelf(dt: number): void {
  if (choosing !== null) {
    choosing.open += (choosing.wanted - choosing.open) * Math.min(1, dt * 7);
    if (choosing.wanted === 0 && choosing.open < 0.02) choosing = null;
  }
  const focus = document.activeElement instanceof HTMLElement ? document.activeElement.dataset : {};
  for (const spare of sparePlaces()) {
    hands.globalAlpha = Math.min(1, (choosing?.open ?? 0) * 3);
    drawBall(spare.x, spare.y, spare.r, spare.hex, spare.turn);
    hands.globalAlpha = 1;
    if (focus['hex'] === spare.hex) halo(spare.x, spare.y, spare.r);
  }
  for (let i = 0; i < 4; i++) {
    const [x, y, r] = ballPlace(i);
    drawBall(x, y, r, sweater.wools[i] ?? '#ffffff', i * 1.3 + (ballTurn[i] ?? 0));
    if (choosing?.slot === i || focus['slot'] === String(i)) halo(x, y, r);
  }
}

function drawNeedle(tipX: number, tipY: number, angle: number): void {
  const length = cw * 8;
  hands.save();
  hands.translate(tipX, tipY);
  hands.rotate(angle);
  hands.lineCap = 'round';
  hands.strokeStyle = '#3a2c1c';
  hands.lineWidth = cw * 0.52;
  hands.beginPath();
  hands.moveTo(-cw * 1.2, 0);
  hands.lineTo(length, 0);
  hands.stroke();
  hands.strokeStyle = '#ecd9a4';
  hands.lineWidth = cw * 0.36;
  hands.stroke();
  hands.fillStyle = '#ecd9a4';
  hands.strokeStyle = '#3a2c1c';
  hands.lineWidth = cw * 0.08;
  hands.beginPath();
  hands.arc(length, 0, cw * 0.55, 0, 2 * Math.PI);
  hands.fill();
  hands.stroke();
  hands.restore();
}

// The point where the needles meet. It glides after the stitch being made instead of jumping from one to the next.
const tip = { x: 0, y: 0, placed: false };

const strandGlow: number[] = [0.3, 0.3, 0.3, 0.3]; // how solid each strand is; eased, so nothing flickers

function drawStrand(index: number): void {
  const [bx, by, br] = ballPlace(index);
  const wool = sweater.wools[index] ?? '#ffffff';
  hands.globalAlpha = strandGlow[index] ?? 1; // the wools that wait are faint, so the sweater shows through
  for (const [style, width] of [
    [edge(wool), cw * 0.54],
    [wool, cw * 0.4],
  ] as const) {
    hands.strokeStyle = style;
    hands.lineWidth = width;
    hands.lineCap = 'round';
    hands.beginPath();
    hands.moveTo(tip.x, tip.y);
    // It leaves the top of the ball almost level, then climbs to the needles.
    hands.quadraticCurveTo(bx + (tip.x - bx) * 0.6, by - br * 1.6, bx, by - br * 0.9);
    hands.stroke();
  }
  hands.globalAlpha = 1;
}

function drawHands(now: number, dt: number): void {
  hands.clearRect(0, 0, handsCanvas.width, handsCanvas.height);
  const working = done < TOTAL;
  const whole = Math.min(Math.floor(done), TOTAL - 1);
  const cell = cellOf(whole);
  const current = sweater.colours[cell] ?? 0;
  const busy = working || pull !== null;

  // Each ball turns while its wool is being used, and slows down gently when it is not.
  for (let i = 0; i < 4; i++) {
    const wanted = busy && i === current ? (fast || pull !== null ? 7 : 2.2) : 0;
    ballSpeed[i] = (ballSpeed[i] ?? 0) + (wanted - (ballSpeed[i] ?? 0)) * Math.min(1, dt * 3);
    ballTurn[i] = (ballTurn[i] ?? 0) + (ballSpeed[i] ?? 0) * dt * (pull !== null ? -1 : 1);
  }

  if (!busy) {
    drawYarnShelf(dt);
    tip.placed = false;
    return;
  }

  const part = done - whole;
  const backwards = Math.floor(cell / W) % 2 === 1;
  const wantX = ox + ((cell % W) + (backwards ? 1 - part : part)) * cw;
  const wantY = oy + (H - Math.floor(cell / W) - LOOP + 0.3) * ch;
  const ease = tip.placed ? Math.min(1, dt * 14) : 1;
  tip.x += (wantX - tip.x) * ease;
  tip.y += (wantY - tip.y) * ease;
  tip.placed = true;

  // All four wools hang from the needles the whole time, as in colourwork. The one in use is drawn last.
  for (let i = 0; i < 4; i++) {
    const glow = strandGlow[i] ?? 0.3;
    strandGlow[i] = glow + ((i === current ? 1 : 0.3) - glow) * Math.min(1, dt * (i === current ? 10 : 1.5));
  }
  for (let i = 0; i < 4; i++) if (i !== current) drawStrand(i);
  drawStrand(current);
  drawYarnShelf(dt);
  if (pull !== null) return;

  // The loop being made, then two needles held from above, swaying slowly.
  strokeThread(hands, cell, backwards ? 1 - Math.max(0.02, part) : 0, backwards ? 1 : Math.max(0.02, part));
  const sway = Math.sin(now / 900) * 0.035;
  drawNeedle(tip.x, tip.y, Math.PI + 0.3 + sway);
  drawNeedle(tip.x, tip.y, -0.3 + sway);
}

// ---- The questions: one at a time, the answer a moment later.

const waiting: Thought[] = [];
let asked = 0; // thoughts already handed to the queue
let showing: { thought: Thought; since: number } | null = null;

/** Forgets what is on screen and in the queue; the thoughts of rows from `position` on will be asked again. */
function resetThoughts(position: number): void {
  waiting.length = 0;
  asked = sweater.thoughts.filter((t) => (rowStart[t.row] ?? TOTAL) < position).length;
  showing = null;
  thoughtBox.classList.remove('on', 'answered');
}

const WORD = 260; // milliseconds from one word of a question to the next

function think(now: number): void {
  for (let t = sweater.thoughts[asked]; t !== undefined && (rowStart[t.row] ?? TOTAL) <= done; t = sweater.thoughts[asked]) {
    waiting.push(t);
    asked++;
  }
  const pace = fast ? 0.5 : 1;
  if (showing !== null) {
    const age = (now - showing.since) / pace;
    const { thought } = showing;
    // The question arrives a word at a time; then a pause to think; then the answer, if there is one.
    const said = thought.q.split(' ').length * WORD;
    if (age > said + 2800 && !thoughtBox.classList.contains('answered')) {
      thoughtBox.classList.add('answered');
    }
    const last = asked === sweater.thoughts.length && waiting.length === 0;
    const leaves = said + (thought.a === undefined ? 5000 : 2800 + 4500);
    if (age > leaves && !last) {
      thoughtBox.classList.remove('on', 'answered');
      if (age > leaves + 600) showing = null;
    }
  }
  if (fast && waiting.length > 1) waiting.splice(0, waiting.length - 1); // too quick to ask everything
  const next = showing === null ? waiting.shift() : undefined;
  if (next !== undefined) {
    showing = { thought: next, since: now };
    qBox.replaceChildren(
      ...next.q.split(' ').flatMap((word, i) => {
        const span = document.createElement('span');
        span.textContent = word;
        span.style.setProperty('--wait', `${(i * WORD * pace) / 1000}s`);
        return i === 0 ? [span] : [' ', span];
      }),
    );
    aBox.textContent = next.a ?? '';
    void qBox.offsetWidth; // the words must exist, unseen, before they can arrive
    thoughtBox.classList.add('on');
  }
}

// ---- Choosing: the pattern of the band on the needles, and the colour of each wool.

const swatches = new Map<BandType, HTMLButtonElement>();
const SWATCH = { w: 10, h: 8 };
for (const type of BAND_TYPES) {
  const button = document.createElement('button');
  button.type = 'button';
  button.title = TYPE_NAMES[type];
  button.setAttribute('aria-label', TYPE_NAMES[type]);
  button.setAttribute('aria-pressed', 'false');
  const canvas = document.createElement('canvas');
  canvas.width = SWATCH.w;
  canvas.height = SWATCH.h;
  const pen = context(canvas);
  const { cells } = generate(type, SWATCH.h, mulberry32(11));
  const greys = ['', '#e4dff0', '#8f899e', '#5b566a']; // one grey per wool, the base left empty
  for (let y = 0; y < SWATCH.h; y++) {
    for (let x = 0; x < SWATCH.w; x++) {
      const grey = greys[cells[y * W + BODY_LEFT + x] ?? 0];
      if (!grey) continue;
      pen.fillStyle = grey;
      pen.fillRect(x, SWATCH.h - 1 - y, 1, 1);
    }
  }
  button.append(canvas);
  button.addEventListener('click', () => changeBand(type));
  swatchBox.append(button);
  swatches.set(type, button);
}

// The same choice for the keyboard and screen readers: a list of buttons nobody sees, mirrored by the shelf.
const palette = el<HTMLElement>('.palette');

function closePalette(): void {
  if (choosing !== null) choosing.wanted = 0;
  palette.hidden = true;
}

function openPalette(index: number): void {
  if (choosing?.slot === index && choosing.wanted === 1) return closePalette();
  choosing = { slot: index, open: 0, wanted: 1 };
  palette.hidden = false;
  for (const button of palette.querySelectorAll('button')) {
    button.disabled = sweater.wools.includes(button.dataset['hex'] ?? '');
  }
}

function chooseWool(hex: string): void {
  if (choosing === null || choosing.wanted === 0 || sweater.wools.includes(hex)) return;
  sweater.wools[choosing.slot] = hex; // from the next stitch on
  closePalette();
}

WOOLS.forEach((hex, i) => {
  const button = document.createElement('button');
  button.type = 'button';
  button.dataset['hex'] = hex;
  button.setAttribute('aria-label', WOOL_NAMES[i] ?? hex);
  button.addEventListener('click', () => chooseWool(hex));
  palette.append(button);
});

const woolBox = el<HTMLElement>('.wools'); // the same four balls, for the keyboard and screen readers
for (let i = 0; i < 4; i++) {
  const button = document.createElement('button');
  button.type = 'button';
  button.dataset['slot'] = String(i);
  button.setAttribute('aria-label', `Change wool ${i + 1}`);
  button.addEventListener('click', () => {
    openPalette(i);
    palette.querySelector<HTMLButtonElement>('button:not(:disabled)')?.focus();
  });
  woolBox.append(button);
}
addEventListener('keydown', (event) => {
  if (event.key === 'Escape') closePalette();
});

/** The band being knitted now: the last one that has been started. */
function currentBand(): Band | undefined {
  const row = Math.floor(cellOf(Math.min(Math.floor(done), TOTAL - 1)) / W);
  return sweater.bands.findLast((band) => band.start <= row) ?? sweater.bands[0];
}

function changeBand(type: BandType): void {
  const band = currentBand();
  if (band === undefined || pull?.next) return;
  Object.assign(band, generate(type, band.h, mulberry32(newSeed())), { type });
  paint(sweater);
  const to = rowStart[band.start] ?? 0;
  resetThoughts(Math.min(done, to));
  if (still) {
    laid.fill('');
    drawFabric();
  } else if (done > to) pull = { to: Math.min(to, pull?.to ?? to), rate: Math.max(300, (done - to) / 0.8), next: null };
}

/** What is under the pointer on the yarn shelf: a spare ball, a ball in use, or nothing. */
function yarnAt(event: MouseEvent): { spare: string } | { slot: number } | null {
  const dpr = window.devicePixelRatio || 1;
  const px = event.clientX * dpr;
  const py = event.clientY * dpr;
  if (choosing !== null && choosing.wanted === 1 && choosing.open > 0.5) {
    for (const spare of sparePlaces()) {
      if (Math.hypot(px - spare.x, py - spare.y) < spare.r * 1.2) return { spare: spare.hex };
    }
  }
  for (let i = 0; i < 4; i++) {
    const [x, y, r] = ballPlace(i);
    if (Math.hypot(px - x, py - y) < r * 1.15) return { slot: i };
  }
  return null;
}
handsCanvas.addEventListener('click', (event) => {
  const yarn = yarnAt(event);
  if (yarn === null) closePalette();
  else if ('spare' in yarn) chooseWool(yarn.spare);
  else openPalette(yarn.slot);
});
handsCanvas.addEventListener('pointermove', (event) => {
  handsCanvas.style.cursor = yarnAt(event) !== null ? 'pointer' : '';
});

// Who it is for: the same patterns, unravelled and knitted again in another form.
const forms = new Map<FormName, HTMLButtonElement>();
for (const name of FORM_NAMES) {
  const form = FORMS[name];
  const button = document.createElement('button');
  button.type = 'button';
  button.title = FORM_LABELS[name];
  button.setAttribute('aria-label', FORM_LABELS[name]);
  button.setAttribute('aria-pressed', String(name === sweater.form.name));
  const canvas = document.createElement('canvas');
  const side = Math.max(form.box.right - form.box.left, form.box.top - form.box.bottom) + 1;
  canvas.width = side;
  canvas.height = side;
  const pen = context(canvas);
  pen.fillStyle = '#e4dff0';
  const dx = Math.floor((side - (form.box.right - form.box.left + 1)) / 2) - form.box.left;
  const dy = Math.floor((side - (form.box.top - form.box.bottom + 1)) / 2) + form.box.top;
  form.order.forEach((cell) => pen.fillRect((cell % W) + dx, dy - Math.floor(cell / W), 1, 1));
  button.append(canvas);
  button.addEventListener('click', () => {
    if (name !== sweater.form.name) replaceWith(designSweater(sweater.seed, sweater.wools, form));
  });
  formBox.append(button);
  forms.set(name, button);
}

/** Pulls out what is on the needles and starts the next sweater. */
function replaceWith(next: Sweater): void {
  if (still || done === 0) start(next);
  else {
    resetThoughts(0);
    pull = { to: 0, rate: Math.max(600, done / 1.1), next };
  }
}

// The title, knitted: one V for every dot of the letters.

// The same, three dots wide, for the smaller line above.
const SMALL: Record<string, string[]> = {
  A: ['010', '101', '111', '101', '101'],
  D: ['110', '101', '101', '101', '110'],
  V: ['101', '101', '101', '101', '010'],
  E: ['111', '100', '110', '100', '111'],
  N: ['111', '101', '101', '101', '101'],
  T: ['111', '010', '010', '010', '010'],
  O: ['111', '101', '101', '101', '111'],
  F: ['111', '100', '110', '100', '100'],
  I: ['111', '010', '010', '010', '111'],
  S: ['011', '100', '010', '001', '110'],
  L: ['100', '100', '100', '100', '111'],
  P: ['110', '101', '110', '100', '100'],
  Y: ['101', '101', '010', '010', '010'],
  '2': ['110', '001', '010', '100', '111'],
  U: ['101', '101', '101', '101', '111'],
  G: ['011', '100', '101', '101', '011'],
  W: ['101', '101', '101', '111', '101'],
  R: ['110', '101', '110', '101', '101'],
  ' ': ['00', '00', '00', '00', '00'],
};

/** A line of text as rows of dots, top row first. */
function dots(text: string, letters: Record<string, string[]>): string[] {
  const rows: string[] = [];
  for (const letter of text) {
    (letters[letter] ?? []).forEach((line, i) => (rows[i] = `${rows[i] ?? ''}${line}0`));
  }
  return rows.map((row) => row.slice(0, -1));
}

function drawTitle(): void {
  const canvas = el<HTMLCanvasElement>('.title canvas');
  // One line, three patches: [words, ground, letters]. Wools: 0 red, 1 snow, 2 green, 3 gold.
  const patches: [string, number, number][] = [
    ['ADVENT OF AI SLOP', 2, 1],
    ['DAY 2', 1, 0],
    ['UGLY SWEATER', 0, 1],
  ];
  const AIR = 3; // plain stitches either side of the words
  const rows: number[][] = Array.from({ length: 9 }, () => []);
  for (const [words, ground, letters] of patches) {
    const text = dots(words, SMALL);
    const wide = (text[0]?.length ?? 0) + 2 * AIR;
    rows.forEach((row, y) => {
      for (let x = 0; x < wide; x++) {
        const edge = y === 0 || y === 8;
        const dot = text[y - 2]?.[x - AIR] === '1';
        row.push(edge ? (x % 2 === 0 ? 3 : ground) : dot ? letters : ground);
      }
    });
  }
  const across = rows[0]?.length ?? 1;
  const dpr = window.devicePixelRatio || 1;
  const sw = Math.max(1, Math.round(Math.min(2.6, (innerWidth - 28) / across) * dpr));
  const sh = sw;
  canvas.width = across * sw;
  canvas.height = rows.length * sh;
  canvas.style.width = `${canvas.width / dpr}px`;
  const pen = context(canvas);
  pen.lineCap = 'round';
  pen.lineJoin = 'round';
  pen.lineWidth = sw * 0.36;
  rows.forEach((line, y) =>
    line.forEach((wool, x) => {
      const hex = WOOLS[wool] ?? '#ffffff';
      pen.fillStyle = shade(hex, 0.6);
      pen.fillRect(x * sw, y * sh, sw, sh);
      pen.strokeStyle = hex;
      pen.beginPath();
      pen.moveTo((x + 0.22) * sw, (y + 0.2) * sh);
      pen.lineTo((x + 0.5) * sw, (y + 0.8) * sh);
      pen.lineTo((x + 0.78) * sw, (y + 0.2) * sh);
      pen.stroke();
    }),
  );
}

// ---- Time.

function start(next: Sweater): void {
  sweater = next;
  ({ shape, order, rowStart, total: TOTAL } = sweater.form);
  for (const [name, button] of forms) button.setAttribute('aria-pressed', String(name === sweater.form.name));
  done = still ? TOTAL : 0;
  pull = null;
  resetThoughts(0);
  laid.fill('');
  closePalette();
  fit();
}

let last = performance.now();
let marked: BandType | undefined;
function tick(now: number): void {
  const dt = Math.max(0, Math.min(now - last, 100)) / 1000; // the first frame can be stamped before `last`
  last = now;
  if (pull !== null) {
    done = Math.max(pull.to, done - dt * pull.rate);
    if (done === pull.to) {
      if (pull.next !== null) start(pull.next);
      pull = null;
    }
  } else if (done < TOTAL) {
    done = Math.min(TOTAL, done + dt * (fast ? 110 : 17));
  }
  extendFabric();
  if (pull === null) think(now);
  drawHands(now, dt);
  const type = currentBand()?.type;
  if (type !== marked || nameBox.dataset['form'] !== sweater.form.name) {
    nameBox.dataset['form'] = sweater.form.name;
    for (const [key, button] of swatches) button.setAttribute('aria-pressed', String(key === type));
    nameBox.textContent = type === undefined ? '' : `${TYPE_NAMES[type]} · ${FORM_LABELS[sweater.form.name]}`;
    marked = type;
  }
  requestAnimationFrame(tick);
}

el<HTMLButtonElement>('[data-do="new"]').addEventListener('click', () => {
  const next = designSweater(newSeed(), sweater.wools, sweater.form);
  replaceWith(next);
});
speedButton.addEventListener('click', () => {
  fast = !fast;
  speedButton.setAttribute('aria-pressed', String(fast));
});

addEventListener('resize', () => {
  closePalette();
  drawTitle();
  fit();
});
// The dock is measured to lay everything out, so lay it out again whenever the dock itself changes: when the
// stylesheet arrives after this script, when the swatches wrap, when fonts load.
const dockWatch = new ResizeObserver(fit);
for (const part of [dock, patternsBox, navBox, titleBox]) dockWatch.observe(part);
if (still) done = TOTAL;
drawTitle();
fit();
requestAnimationFrame(tick);
