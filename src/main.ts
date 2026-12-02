// An ugly sweater knitted on screen from one thread, loop by loop, while the knitter asks short questions.
import './style.css';
import {
  AROUND,
  BAND_TYPES,
  BODY_LEFT,
  PREFERRED_HEIGHT,
  W,
  generate,
  int,
  mulberry32,
  pick,
  type BandPattern,
  type BandType,
  type Rng,
} from './patterns';

const H = 40; // rows, row 0 at the hem
const HEM = 3;
const SLEEVE_ROW = 25; // the sleeves start here and go straight out, so every row is one unbroken run
const BODY_RIGHT = BODY_LEFT + AROUND / 2;

function el<T extends Element>(selector: string): T {
  const found = document.querySelector<T>(selector);
  if (found === null) throw new Error(`Missing ${selector} in index.html`);
  return found;
}

// ---- The shape: which cells are sweater, and which of those are ribbing.

const PLAIN = 1;
const RIB = 2;
const RIB_BACK = 3;

function shapeAt(x: number, y: number): number {
  const cx = x + 0.5;
  const cy = y + 0.5;
  const fromNeck = Math.hypot(cx - W / 2, cy - (H + 1));
  if (fromNeck < 5) return 0;
  const rib = (n: number): number => (Math.floor(n / 2) & 1 ? RIB_BACK : RIB);
  if (cx > BODY_LEFT && cx < BODY_RIGHT) {
    if (fromNeck < 6.6) return rib(x);
    return y < HEM ? rib(x - BODY_LEFT) : PLAIN;
  }
  const out = cx < BODY_LEFT ? BODY_LEFT - cx : cx - BODY_RIGHT; // how far along the sleeve
  if (cy > SLEEVE_ROW + out * 0.3 && cy < H - out * 0.12) return out > 11 ? rib(y) : PLAIN;
  return 0;
}

const shape = new Uint8Array(W * H);
const order: number[] = []; // the cells in the order they are knitted: back and forth, as on two needles
const rowStart: number[] = []; // for each row, how many stitches are knitted before it starts
for (let y = 0; y < H; y++) {
  rowStart.push(order.length);
  for (let i = 0; i < W; i++) {
    const x = y % 2 === 0 ? i : W - 1 - i;
    const s = shapeAt(x, y);
    shape[y * W + x] = s;
    if (s !== 0) order.push(y * W + x);
  }
}
rowStart.push(order.length);
const TOTAL = order.length;

// ---- The sweater: wools, bands, the colour of every stitch, and the questions along the way.

const BASES = ['#c8323a', '#2f9a5f', '#3d62c4', '#8a45b5', '#1f9a9a'];
const BRIGHTS = ['#f3ead6', '#f07fa8', '#b5d334', '#e8b22e', '#45cfca', '#f2812e'];

interface Thought {
  row: number;
  q: string;
  a?: string;
  mistake?: boolean; // the answer is a ring around the wrong stitch
}

interface Sweater {
  wools: string[];
  colours: Uint8Array; // W * H wool indices
  mistake: number; // the cell of the one wrong stitch
  thoughts: Thought[];
}

function pickWools(rng: Rng): string[] {
  const base = pick(rng, BASES);
  const first = pick(rng, BRIGHTS);
  const second = pick(
    rng,
    BRIGHTS.filter((w) => w !== first),
  );
  const third = pick(
    rng,
    [...BRIGHTS, ...BASES].filter((w) => w !== base && w !== first && w !== second),
  );
  return [base, first, second, third];
}

function designSweater(seed: number): Sweater {
  const rng = mulberry32(seed);
  const wools = pickWools(rng);
  const types = [...BAND_TYPES];
  for (let i = types.length - 1; i > 0; i--) {
    const j = int(rng, 0, i);
    [types[i], types[j]] = [types[j] as BandType, types[i] as BandType];
  }
  const colours = new Uint8Array(W * H);
  const thoughts: Thought[] = [
    { row: 0, q: 'How many stitches in a sweater?', a: `${TOTAL.toLocaleString('en')}. Front only.` },
    { row: SLEEVE_ROW + 2, q: 'How many holes has a sweater?', a: 'Three.' },
    { row: H - 5, q: 'One thread. Is it a knot?', a: 'No. Pull the end.' },
  ];
  for (let y = HEM, n = 0; y < H; n++) {
    const type = types[n % types.length] as BandType;
    const left = H - y;
    let h = PREFERRED_HEIGHT[type];
    if (left - h - 1 < 6) h = left;
    const band: BandPattern = generate(type, h, rng);
    colours.set(band.cells, y * W);
    for (const t of band.thoughts) thoughts.push({ row: y + t.dr, q: t.q, a: t.a });
    y += h;
    if (y < H) colours.fill(3, y * W, ++y * W); // one plain row between two bands
  }
  for (let i = 0; i < W * H; i++) if (shape[i] !== PLAIN) colours[i] = 2;
  let mistake = 0;
  do mistake = int(rng, HEM * W, W * (H - 6));
  while (shape[mistake] !== PLAIN || mistake % W < BODY_LEFT || mistake % W >= BODY_RIGHT);
  colours[mistake] = ((colours[mistake] ?? 0) + int(rng, 1, 3)) % 4;
  thoughts.sort((p, q) => p.row - q.row);
  thoughts.push({ row: H, q: 'One stitch is wrong. Which?', mistake: true }, { row: H, q: 'Is it ugly enough?' });
  return { wools, colours, mistake, thoughts };
}

// ---- The page: two canvases (the fabric, and what moves over it) and one line of text.

const app = el<HTMLElement>('#app');
app.innerHTML = `
  <canvas class="fabric" role="img" aria-label="A sweater being knitted from one thread, loop by loop"></canvas>
  <canvas class="hands" aria-hidden="true"></canvas>
  <p class="thought" aria-live="polite"><span class="q"></span><span class="a"></span></p>
  <nav>
    <button type="button" data-do="speed" aria-pressed="false" aria-label="Knit faster" title="Knit faster">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 5l9 7-9 7zM12 5l9 7-9 7z" /></svg>
    </button>
    <button type="button" data-do="new" aria-label="Unravel and knit another" title="Unravel and knit another">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5a7 7 0 1 1-6.6 4.7l1.9.7A5 5 0 1 0 12 7v3L7.5 6 12 2z" /></svg>
    </button>
  </nav>
`;

const fabricCanvas = el<HTMLCanvasElement>('.fabric');
const handsCanvas = el<HTMLCanvasElement>('.hands');
const thoughtBox = el<HTMLElement>('.thought');
const qBox = el<HTMLElement>('.q');
const aBox = el<HTMLElement>('.a');
const speedButton = el<HTMLButtonElement>('[data-do="speed"]');

function context(canvas: HTMLCanvasElement): CanvasRenderingContext2D {
  const found = canvas.getContext('2d');
  if (found === null) throw new Error('No 2D canvas here');
  return found;
}
const fabric = context(fabricCanvas);
const hands = context(handsCanvas);

const params = new URLSearchParams(location.search);
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;

let sweater = designSweater(Number(params.get('seed')) || Math.floor(Math.random() * 1e6) + 1);
let done = 0; // stitches knitted so far; the fraction is the loop being made
let unravelling: Sweater | null = null; // the next sweater, waiting for this one to be pulled out
let fast = false;

// Geometry, in canvas pixels. One stitch is cw wide, one row ch tall, and a loop reaches up into the next row.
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
  const top = height * 0.2; // room for the question
  cw = Math.min((width * 0.94) / W, (height - top) / ((H + 5) * 0.76));
  ch = cw * 0.76;
  ox = (width - W * cw) / 2;
  oy = top + (height - top - (H + 2) * ch) / 2;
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

function woolOf(cell: number): string {
  const hex = sweater.wools[sweater.colours[cell] ?? 0] ?? '#ffffff';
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
  ctx.strokeStyle = shade(wool, 0.38);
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

/**
 * Adds one finished stitch to the fabric. A loop is pulled through the loop under it: the two ends of its thread
 * lie behind the legs of the row below, and its own legs lie in front of that row's heads.
 */
function knit(position: number): void {
  const cell = cellOf(position);
  strokeThread(fabric, cell, 0, 1);
  if (cell >= W) {
    for (const dx of [-1, 0, 1]) {
      const x = (cell % W) + dx;
      const under = cell - W + dx;
      if (x < 0 || x >= W || shape[under] === 0) continue;
      if (dx >= 0) strokeThread(fabric, under, 0.2, 0.38);
      if (dx <= 0) strokeThread(fabric, under, 0.62, 0.8);
    }
  }
  strokeThread(fabric, cell, 0.1, 0.9);
  const before = position > 0 ? cellOf(position - 1) : -1;
  if (Math.abs(before - cell) === 1) strokeThread(fabric, before, 0.1, 0.9);
}

function cellOf(position: number): number {
  const cell = order[position];
  if (cell === undefined) throw new Error(`No stitch ${position}`);
  return cell;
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
    drawFabric(); // loops overlap their neighbours, so pulling some out means drawing the rest again
    return;
  }
  while (drawn < whole) knit(drawn++);
}

// ---- What moves: the loop being made, the needles, the yarn balls and the thread running to them.

const ballTurn: number[] = [0, 0, 0, 0];
const ballSpeed: number[] = [0, 0, 0, 0];

function ballPlace(index: number): [number, number, number] {
  const r = cw * 2.6;
  const side = index < 2 ? -1 : 1;
  const step = index % 2;
  const x = ox + (side < 0 ? BODY_LEFT - 4.5 - step * 6.5 : BODY_RIGHT + 4.5 + step * 6.5) * cw;
  return [x, oy + (H - 1.5 - step * 2.5) * ch, r];
}

function drawBall(index: number): void {
  const [x, y, r] = ballPlace(index);
  const wool = sweater.wools[index] ?? '#ffffff';
  hands.save();
  hands.translate(x, y);
  hands.fillStyle = shade(wool, 0.38);
  hands.beginPath();
  hands.arc(0, 0, r + cw * 0.09, 0, 2 * Math.PI);
  hands.fill();
  hands.fillStyle = wool;
  hands.beginPath();
  hands.arc(0, 0, r, 0, 2 * Math.PI);
  hands.fill();
  hands.clip();
  hands.rotate(index * 1.3 + (ballTurn[index] ?? 0));
  hands.strokeStyle = shade(wool, 0.7);
  hands.lineWidth = cw * 0.12;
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

function drawNeedle(tipX: number, tipY: number, angle: number): void {
  const length = cw * 11;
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

function drawStrand(index: number, lively: boolean): void {
  const [bx, by, br] = ballPlace(index);
  const wool = sweater.wools[index] ?? '#ffffff';
  const sag = Math.abs(tip.x - bx) * 0.2 + cw * 2.5;
  for (const [style, width] of [
    [shade(wool, 0.38), cw * 0.54],
    [lively ? wool : shade(wool, 0.8), cw * 0.4],
  ] as const) {
    hands.strokeStyle = style;
    hands.lineWidth = width;
    hands.lineCap = 'round';
    hands.beginPath();
    hands.moveTo(tip.x, tip.y);
    hands.quadraticCurveTo((tip.x + bx) / 2, Math.max(tip.y, by) + sag, bx, by - br * 0.9);
    hands.stroke();
  }
}

function drawHands(now: number, dt: number): void {
  hands.clearRect(0, 0, handsCanvas.width, handsCanvas.height);
  const working = done < TOTAL;
  const whole = Math.min(Math.floor(done), TOTAL - 1);
  const cell = cellOf(whole);
  const current = sweater.colours[cell] ?? 0;
  const busy = working || unravelling !== null;

  // Each ball turns while its wool is being used, and slows down gently when it is not.
  for (let i = 0; i < 4; i++) {
    const wanted = busy && i === current ? (fast || unravelling !== null ? 7 : 2.2) : 0;
    ballSpeed[i] = (ballSpeed[i] ?? 0) + (wanted - (ballSpeed[i] ?? 0)) * Math.min(1, dt * 3);
    ballTurn[i] = (ballTurn[i] ?? 0) + (ballSpeed[i] ?? 0) * dt * (unravelling !== null ? -1 : 1);
  }

  if (ring > 0) {
    const [x, y] = threadAt(sweater.mistake, 0.5);
    hands.strokeStyle = '#ffffff';
    hands.lineWidth = cw * 0.22;
    hands.beginPath();
    hands.arc(x, y + LOOP * ch * 0.5, cw * (1.6 + 0.2 * Math.sin(now / 400)), 0, 2 * Math.PI);
    hands.stroke();
  }
  if (!busy) {
    for (let i = 0; i < 4; i++) drawBall(i);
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
  for (let i = 0; i < 4; i++) if (i !== current) drawStrand(i, false);
  drawStrand(current, true);
  for (let i = 0; i < 4; i++) drawBall(i);
  if (unravelling !== null) return;

  // The loop being made, then two needles held from above, swaying slowly.
  strokeThread(hands, cell, backwards ? 1 - Math.max(0.02, part) : 0, backwards ? 1 : Math.max(0.02, part));
  const sway = Math.sin(now / 900) * 0.035;
  drawNeedle(tip.x, tip.y, Math.PI + 0.42 + sway);
  drawNeedle(tip.x, tip.y, -0.42 + sway);
}

// ---- The questions: one at a time, the answer a moment later.

const waiting: Thought[] = [];
let asked = 0; // thoughts already handed to the queue
let showing: { thought: Thought; since: number } | null = null;
let ring = 0; // above zero while the wrong stitch is circled

function resetThoughts(): void {
  waiting.length = 0;
  asked = 0;
  showing = null;
  ring = 0;
  thoughtBox.classList.remove('on', 'answered');
}

function think(now: number): void {
  for (let t = sweater.thoughts[asked]; t !== undefined && (rowStart[t.row] ?? TOTAL) <= done; t = sweater.thoughts[asked]) {
    waiting.push(t);
    asked++;
  }
  const pace = fast ? 0.35 : 1;
  if (showing !== null) {
    const age = (now - showing.since) / pace;
    const { thought } = showing;
    if (age > 2400 && !thoughtBox.classList.contains('answered')) {
      thoughtBox.classList.add('answered');
      if (thought.mistake === true) ring = 1;
    }
    const last = asked === sweater.thoughts.length && waiting.length === 0;
    if (age > (thought.a === undefined && thought.mistake !== true ? 4200 : 5600) && !last) {
      thoughtBox.classList.remove('on', 'answered');
      if (age > 6200) showing = null;
    }
  }
  if (fast && waiting.length > 1) waiting.splice(0, waiting.length - 1); // too quick to ask everything
  const next = showing === null ? waiting.shift() : undefined;
  if (next !== undefined) {
    showing = { thought: next, since: now };
    qBox.textContent = next.q;
    aBox.textContent = next.a ?? '';
    thoughtBox.classList.add('on');
  }
}

// ---- Time.

function start(next: Sweater): void {
  sweater = next;
  done = 0;
  unravelling = null;
  resetThoughts();
  drawFabric();
}

let last = performance.now();
function tick(now: number): void {
  const dt = Math.max(0, Math.min(now - last, 100)) / 1000; // the first frame can be stamped before `last`
  last = now;
  if (unravelling !== null) {
    done = Math.max(0, done - dt * Math.max(600, TOTAL * 0.9));
    if (done === 0) start(unravelling);
  } else if (done < TOTAL) {
    done = Math.min(TOTAL, done + dt * (fast ? 110 : 19));
  }
  extendFabric();
  if (unravelling === null) think(now);
  drawHands(now, dt);
  requestAnimationFrame(tick);
}

el<HTMLButtonElement>('[data-do="new"]').addEventListener('click', () => {
  const next = designSweater(Math.floor(Math.random() * 1e6) + 1);
  resetThoughts();
  if (still || done === 0) start(next);
  else unravelling = next;
  if (still) done = TOTAL;
});
speedButton.addEventListener('click', () => {
  fast = !fast;
  speedButton.setAttribute('aria-pressed', String(fast));
});

addEventListener('resize', fit);
if (still) done = TOTAL;
fit();
requestAnimationFrame(tick);
