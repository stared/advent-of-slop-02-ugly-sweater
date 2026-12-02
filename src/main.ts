// An ugly sweater that knits itself, stitch by stitch, while the knitter asks mathematical questions about it.
import './style.css';
import {
  AROUND,
  BAND_TYPES,
  BODY_LEFT,
  PREFERRED_HEIGHT,
  TYPE_NAMES,
  W,
  generate,
  int,
  mulberry32,
  pick,
  type BandPattern,
  type BandType,
  type Rng,
} from './patterns';

const H = 83; // rows, row 0 at the hem
const HEM = 6;
const ROW_RATIO = 0.86; // a knitted stitch is a little wider than tall

function el<T extends HTMLElement>(selector: string): T {
  const found = document.querySelector<T>(selector);
  if (found === null) throw new Error(`Missing ${selector} in index.html`);
  return found;
}

// ---- The shape: which cells of the W x H grid are sweater, and which of those are ribbing.

const PLAIN = 1;
const KNIT_RIB = 2;
const PURL_RIB = 3;

const SLEEVE: [number, number][] = [
  [76, 50],
  [96, 6],
  [110, 13],
  [88, 74],
  [76, 78],
];
const NECK = { x: W / 2, y: 85, hole: 10, collar: 13 };

function inPolygon(px: number, py: number, poly: [number, number][]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i] as [number, number];
    const [xj, yj] = poly[j] as [number, number];
    if (yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

function shapeAt(x: number, y: number): number {
  const cy = y + 0.5;
  const cx = x + 0.5 > W / 2 ? x + 0.5 : W - (x + 0.5); // the left half mirrors the right
  const fromNeck = Math.hypot(cx - NECK.x, cy - NECK.y);
  if (fromNeck < NECK.hole) return 0;
  const rib = (n: number): number => (Math.floor(n / 2) & 1 ? PURL_RIB : KNIT_RIB);
  if (cx < BODY_LEFT + AROUND / 2 && cy < H - (cx - W / 2) * 0.22) {
    if (fromNeck < NECK.collar) return rib(Math.atan2(cy - NECK.y, x + 0.5 - NECK.x) * NECK.collar);
    return y < HEM ? rib(x - BODY_LEFT) : PLAIN;
  }
  if (inPolygon(cx, cy, SLEEVE)) {
    // The cuff: the last stitches before the line from (96, 6) to (110, 13).
    const along = ((cx - 96) * 14 + (cy - 6) * 7) / Math.hypot(14, 7);
    const away = ((cx - 96) * 7 - (cy - 6) * 14) / Math.hypot(14, 7);
    return Math.abs(away) < 4.5 ? rib(along) : PLAIN;
  }
  return 0;
}

const shape = new Uint8Array(W * H);
const order: number[] = []; // the cells in the order they are knitted: row by row, left to right
const rowStart: number[] = []; // for each row, how many stitches are knitted before it starts
for (let y = 0; y < H; y++) {
  rowStart.push(order.length);
  for (let x = 0; x < W; x++) {
    const s = shapeAt(x, y);
    shape[y * W + x] = s;
    if (s !== 0) order.push(y * W + x);
  }
}
rowStart.push(order.length);
const TOTAL = order.length;

// ---- The sweater: wools, bands, the colour of every stitch, and the thoughts along the way.

interface Wool {
  name: string;
  hex: string;
}
const DARK: Wool[] = [
  { name: 'red', hex: '#b4232c' },
  { name: 'green', hex: '#1d6b44' },
  { name: 'navy', hex: '#22346b' },
  { name: 'purple', hex: '#5e2b78' },
  { name: 'teal', hex: '#0f6e70' },
];
const LIGHT: Wool[] = [
  { name: 'cream', hex: '#f3ead6' },
  { name: 'pink', hex: '#f07fa8' },
  { name: 'lime', hex: '#b5d334' },
  { name: 'mustard', hex: '#e0ac2b' },
  { name: 'turquoise', hex: '#3fc4c0' },
  { name: 'orange', hex: '#ee7d2c' },
];

interface Band extends BandPattern {
  type: BandType;
  start: number;
  h: number;
}

interface Thought {
  row: number;
  q: string;
  a?: string;
  button?: string;
  mistake?: boolean;
}

interface Sweater {
  wools: Wool[];
  bands: Band[];
  colours: Uint8Array; // W * H wool indices
  mistake: number; // the cell of the one wrong stitch
  thoughts: Thought[];
}

function pickWools(rng: Rng): Wool[] {
  const base = pick(rng, DARK);
  const first = pick(rng, LIGHT);
  const second = pick(
    rng,
    LIGHT.filter((w) => w !== first),
  );
  const third = pick(
    rng,
    [...LIGHT, ...DARK].filter((w) => w !== base && w !== first && w !== second),
  );
  return [base, first, second, third];
}

function makeBand(type: BandType, start: number, h: number, rng: Rng, wools: Wool[]): Band {
  return {
    type,
    start,
    h,
    ...generate(
      type,
      h,
      rng,
      wools.map((w) => w.name),
    ),
  };
}

function paint(sweater: Sweater): void {
  const { colours, bands } = sweater;
  // Between the bands: one solid row and one row of every other stitch.
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) colours[y * W + x] = 0;
  }
  for (const band of bands) {
    for (let r = 0; r < band.h; r++) {
      colours.set(band.cells.subarray(r * W, (r + 1) * W), (band.start + r) * W);
    }
    const y = band.start + band.h;
    if (y + 1 < H) {
      for (let x = 0; x < W; x++) {
        colours[y * W + x] = 3;
        colours[(y + 1) * W + x] = x & 1 ? 3 : 0;
      }
    }
  }
  for (let i = 0; i < W * H; i++) if (shape[i] !== PLAIN) colours[i] = 2;
}

function placeMistake(sweater: Sweater, rng: Rng, fromRow: number): void {
  for (;;) {
    const cell = int(rng, Math.max(fromRow, HEM) * W, W * (H - 6) - 1);
    if (shape[cell] !== PLAIN) continue;
    sweater.mistake = cell;
    sweater.colours[cell] = ((sweater.colours[cell] ?? 0) + int(rng, 1, 3)) % 4;
    return;
  }
}

function collectThoughts(sweater: Sweater): void {
  const mx = sweater.mistake % W;
  const my = Math.floor(sweater.mistake / W);
  const before = (rowStart[52] ?? 0).toLocaleString('en');
  const thoughts: Thought[] = [
    {
      row: 0,
      q: `Cast on ${AROUND}. How many stitches from here until it is a sweater?`,
      a: `${TOTAL.toLocaleString('en')} on the side you can see. About twice that with the back.`,
    },
    { row: 3, q: 'Knit 2, purl 2, knit 2, purl 2. Is a row of ribbing just a number written in binary?' },
    {
      row: 9,
      q: 'Four openings: hem, neck, two cuffs. So does a sweater have four holes?',
      a: 'Three. Stretch the hem wide and press the sweater flat: a disc, with three holes in it.',
    },
    {
      row: 34,
      q: 'Knitting in the round: is this row 35, or am I still on row 1 of one long spiral?',
      a: 'One spiral. I am 34 turns up it.',
    },
    {
      row: 52,
      q: 'It is one thread from the cast-on to here. So is the whole sweater one enormous knot?',
      a: `No. Pull the end and all ${before} stitches so far run back into a straight thread. A real knot would not let go.`,
    },
    {
      row: 78,
      q: 'At the shoulders I lose stitches at the same pace on every row. What shape is that edge?',
      a: 'A straight line. The same step every row, as always.',
    },
    {
      row: H,
      q: 'There is one wrong stitch in this sweater. Would anyone ever find it?',
      a: `Row ${my + 1}, stitch ${mx + 1} from the left.`,
      button: 'Find it',
      mistake: true,
    },
    { row: H, q: 'Is it ugly enough?' },
  ];
  for (const band of sweater.bands) {
    for (const t of band.thoughts) thoughts.push({ row: band.start + t.dr, q: t.q, a: t.a });
  }
  sweater.thoughts = thoughts
    .map((t, i) => ({ t, i }))
    .sort((p, q) => p.t.row - q.t.row || p.i - q.i)
    .map((p) => p.t);
}

function designSweater(seed: number): Sweater {
  const rng = mulberry32(seed);
  const wools = pickWools(rng);
  const types = [...BAND_TYPES];
  for (let i = types.length - 1; i > 0; i--) {
    const j = int(rng, 0, i);
    [types[i], types[j]] = [types[j] as BandType, types[i] as BandType];
  }
  const bands: Band[] = [];
  for (let y = HEM, n = 0; y < H; n++) {
    const type = types[n % types.length] as BandType;
    const left = H - y;
    let h = PREFERRED_HEIGHT[type];
    if (left - h - 2 < 8) h = left;
    bands.push(makeBand(type, y, h, rng, wools));
    y += h + 2;
  }
  const sweater: Sweater = { wools, bands, colours: new Uint8Array(W * H), mistake: 0, thoughts: [] };
  paint(sweater);
  placeMistake(sweater, rng, HEM);
  collectThoughts(sweater);
  return sweater;
}

// ---- The page.

const app = el<HTMLElement>('#app');
app.innerHTML = `
  <header>
    <h1>Ugly sweater</h1>
    <p>It knits itself, one stitch at a time. The knitter cannot stop asking questions.</p>
  </header>
  <section class="work">
    <div class="frame">
      <canvas aria-label="A sweater being knitted, row by row"></canvas>
      <span class="needle" hidden></span>
      <span class="ring" hidden></span>
    </div>
    <div class="tools">
      <button type="button" data-do="new">Knit another</button>
      <button type="button" data-do="speed" aria-pressed="false">Knit faster</button>
      <button type="button" data-do="save">Save picture</button>
      <span class="count" aria-hidden="true"></span>
    </div>
  </section>
  <section class="mind">
    <h2>What the knitter asks</h2>
    <ol class="thoughts" aria-live="polite"></ol>
  </section>
  <section class="pattern">
    <h2>The pattern, from the neck down</h2>
    <ol class="bands"></ol>
    <p class="hint">Change a band and the sweater is unravelled down to it.</p>
  </section>
  <footer>
    After a story in <cite>Surely You're Joking, Mr. Feynman!</cite>: he overhears two students working out how to
    make a straight line and where two lines will meet, and takes it for analytic geometry. They are knitting
    argyle socks.
  </footer>
`;

const canvas = el<HTMLCanvasElement>('canvas');
const frame = el<HTMLElement>('.frame');
const needle = el<HTMLElement>('.needle');
const ring = el<HTMLElement>('.ring');
const bandList = el<HTMLElement>('.bands');
const thoughtList = el<HTMLElement>('.thoughts');
const counter = el<HTMLElement>('.count');
const speedButton = el<HTMLButtonElement>('[data-do="speed"]');
const maybeContext = canvas.getContext('2d');
if (maybeContext === null) throw new Error('No 2D canvas here');
const ctx = maybeContext;

const params = new URLSearchParams(location.search);
const still = params.has('instant') || matchMedia('(prefers-reduced-motion: reduce)').matches;
document.documentElement.classList.toggle('still', still);
// With ?instant&rows=40 the sweater stops, half done, at that row.
const stopAt = rowStart[Number(params.get('rows') ?? H)] ?? TOTAL;

let seed = Number(params.get('seed')) || Math.floor(Math.random() * 1e6) + 1;
let sweater = designSweater(seed);
let done = 0; // stitches knitted so far
let unravelTo: number | null = null;
let shown = 0; // thoughts on the page
let fast = false;
let cw = 8;
let ch = 7;

// ---- Drawing.

function shade(hex: string, by: number): string {
  const n = parseInt(hex.slice(1), 16);
  const part = (shift: number): number => Math.round(((n >> shift) & 255) * by);
  return `rgb(${part(16)} ${part(8)} ${part(0)})`;
}

function cellOf(position: number): number {
  const cell = order[position];
  if (cell === undefined) throw new Error(`No stitch ${position}`);
  return cell;
}

function drawStitch(position: number): void {
  const cell = cellOf(position);
  const x = (cell % W) * cw;
  const y = (H - 1 - Math.floor(cell / W)) * ch;
  const hex = sweater.wools[sweater.colours[cell] ?? 0]?.hex ?? '#000000';
  ctx.fillStyle = shade(hex, 0.62);
  ctx.fillRect(x, y, cw, ch);
  ctx.lineWidth = cw * 0.34;
  ctx.beginPath();
  if (shape[cell] === PURL_RIB) {
    ctx.strokeStyle = shade(hex, 0.8);
    ctx.moveTo(x + cw * 0.2, y + ch * 0.6);
    ctx.quadraticCurveTo(x + cw * 0.5, y + ch * 0.2, x + cw * 0.8, y + ch * 0.6);
  } else {
    ctx.strokeStyle = hex;
    ctx.moveTo(x + cw * 0.22, y + ch * 0.22);
    ctx.lineTo(x + cw * 0.5, y + ch * 0.8);
    ctx.lineTo(x + cw * 0.78, y + ch * 0.22);
  }
  ctx.stroke();
}

function eraseStitch(position: number): void {
  const cell = cellOf(position);
  ctx.clearRect((cell % W) * cw, (H - 1 - Math.floor(cell / W)) * ch, cw, ch);
}

function fit(): void {
  const dpr = window.devicePixelRatio || 1;
  const size = Math.max(3, Math.floor((frame.clientWidth * dpr) / W));
  if (size === cw && canvas.width === W * cw) return;
  cw = size;
  ch = Math.round(cw * ROW_RATIO);
  canvas.width = W * cw;
  canvas.height = H * ch;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (let i = 0; i < done; i++) drawStitch(i);
}

function place(marker: HTMLElement, cell: number): void {
  marker.style.left = `${(((cell % W) + 0.5) / W) * 100}%`;
  marker.style.top = `${((H - 1 - Math.floor(cell / W) + 0.5) / H) * 100}%`;
}

// ---- Thoughts.

function addThought(thought: Thought): void {
  const item = document.createElement('li');
  const q = document.createElement('p');
  q.className = 'q';
  q.textContent = thought.q;
  item.append(q);
  if (thought.a !== undefined) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = thought.button ?? 'Work it out';
    const a = document.createElement('p');
    a.className = 'a';
    a.textContent = thought.a;
    a.hidden = true;
    button.addEventListener('click', () => {
      button.remove();
      a.hidden = false;
      if (thought.mistake === true) {
        place(ring, sweater.mistake);
        ring.hidden = false;
      }
    });
    item.append(button, a);
  }
  thoughtList.prepend(item); // the newest on top
}

/** Keeps on the page exactly the thoughts whose row has been reached. */
function syncThoughts(limit: number): void {
  const due = (t: Thought | undefined): boolean => t !== undefined && (rowStart[t.row] ?? TOTAL) <= limit;
  while (shown > 0 && !due(sweater.thoughts[shown - 1])) {
    thoughtList.firstElementChild?.remove();
    shown--;
    ring.hidden = true;
  }
  if (unravelTo !== null) return;
  for (let t = sweater.thoughts[shown]; t !== undefined && due(t); t = sweater.thoughts[shown]) {
    addThought(t);
    shown++;
  }
}

// ---- The list of bands, with a way to change each.

function renderBands(): void {
  bandList.replaceChildren(
    ...sweater.bands
      .map((band, index) => {
        const item = document.createElement('li');
        const label = document.createElement('span');
        label.textContent = band.label;
        const select = document.createElement('select');
        select.setAttribute('aria-label', `Kind of band ${index + 1} from the hem`);
        for (const type of BAND_TYPES) select.add(new Option(TYPE_NAMES[type], type, false, type === band.type));
        select.addEventListener('change', () => changeBand(index, select.value as BandType));
        const again = document.createElement('button');
        again.type = 'button';
        again.textContent = 'Other numbers';
        again.addEventListener('click', () => changeBand(index, band.type));
        item.append(label, select, again);
        return item;
      })
      .reverse(),
  );
}

function changeBand(index: number, type: BandType): void {
  const old = sweater.bands[index];
  if (old === undefined) return;
  const rng = mulberry32(Math.floor(Math.random() * 2 ** 32));
  sweater.bands[index] = makeBand(type, old.start, old.h, rng, sweater.wools);
  const mistakeRow = Math.floor(sweater.mistake / W);
  const kept = sweater.mistake;
  const keptColour = sweater.colours[kept] ?? 0;
  paint(sweater);
  if (mistakeRow >= old.start) placeMistake(sweater, rng, old.start);
  else sweater.colours[kept] = keptColour;
  const from = rowStart[old.start] ?? 0;
  syncThoughts(Math.min(done, from - 1)); // forget what was asked from this band up
  collectThoughts(sweater);
  if (done > from) unravelTo = Math.min(unravelTo ?? done, from);
  renderBands();
  if (still) step(Infinity);
}

// ---- Knitting.

function step(stitches: number): void {
  if (unravelTo !== null) {
    const target = Math.max(unravelTo, done - stitches * 5);
    while (done > target) eraseStitch(--done);
    if (done <= unravelTo) unravelTo = null;
    if (unravelTo !== null) return;
    if (!still) return;
  }
  const target = Math.min(still ? stopAt : TOTAL, done + stitches);
  while (done < target) drawStitch(done++);
  syncThoughts(done);
}

let last = performance.now();
let owed = 0;
function tick(now: number): void {
  owed += (Math.min(now - last, 100) / 1000) * (fast ? 1500 : 190);
  last = now;
  const whole = Math.floor(owed);
  owed -= whole;
  if (whole > 0 && (done < TOTAL || unravelTo !== null)) step(whole);
  needle.hidden = done >= TOTAL || done === 0;
  if (!needle.hidden) place(needle, cellOf(done - 1));
  needle.classList.toggle('back', unravelTo !== null);
  counter.textContent = `${done.toLocaleString('en')} of ${TOTAL.toLocaleString('en')} stitches`;
  requestAnimationFrame(tick);
}

function start(newSeed: number): void {
  seed = newSeed;
  sweater = designSweater(seed);
  done = 0;
  unravelTo = null;
  shown = 0;
  ring.hidden = true;
  thoughtList.replaceChildren();
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  renderBands();
  const url = new URL(location.href);
  url.searchParams.set('seed', String(seed));
  history.replaceState(null, '', url);
  if (still) step(Infinity);
}

el<HTMLButtonElement>('[data-do="new"]').addEventListener('click', () => start(Math.floor(Math.random() * 1e6) + 1));
speedButton.addEventListener('click', () => {
  fast = !fast;
  speedButton.setAttribute('aria-pressed', String(fast));
});
el<HTMLButtonElement>('[data-do="save"]').addEventListener('click', () => {
  const picture = document.createElement('canvas');
  const margin = cw * 4;
  picture.width = canvas.width + 2 * margin;
  picture.height = canvas.height + 2 * margin;
  const pen = picture.getContext('2d');
  if (pen === null) return;
  pen.fillStyle = '#f4eee1';
  pen.fillRect(0, 0, picture.width, picture.height);
  pen.drawImage(canvas, margin, margin);
  const link = document.createElement('a');
  link.download = `ugly-sweater-${seed}.png`;
  link.href = picture.toDataURL('image/png');
  link.click();
});

new ResizeObserver(fit).observe(frame);
fit();
start(seed);
requestAnimationFrame(tick);
