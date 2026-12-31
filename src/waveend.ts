/**
 * The end of a wave as one movement: a band comes by, the coins fly into the middle and turn there, and when the shop opens they stream to
 * whoever they belong to while its panels come in from the edges. Only how it looks: the rules have done all of it already, and nobody
 * waits for it. The ring of light is in render/looks/waveend.ts, where the coins are at which moment in whirl.ts, how the panels move in look/waveend.css.
 */
import { Fade, type Spot } from './behind';
import { purse } from './purse';
import type { Coin } from './sim/coins';
import type { Sim } from './sim/sim';
import { comesAlong } from './render/looks/coins';
import { GATHER, MOST, STREAM, gathering, risesAt, streaming, type Point } from './whirl';

/** Seconds until the panels stand, and the shop listens. The same as in waveend.css. */
const STANDS = 0.5;
/** So long they take to leave */
const LEAVES = 400;
/** Of a scale without wrong notes, in half tones. The coins climb it. */
const SCALE = [0, 2, 4, 7, 9, 12, 14, 16, 19];
/** Two of them within so many seconds are one */
const NOTE = 0.045;

/** What each of them draws behind it: seconds ago, and how much of it is still seen */
const TAIL = [[0.1, 0.1], [0.075, 0.18], [0.05, 0.28], [0.025, 0.42]] as const;
/** The same on the way out, in parts of the way */
const STREAK = [[0.09, 0.2], [0.045, 0.4]] as const;
/** So many pictures of coins at once, tails and all: a phone has a millisecond for them. Many coins look full with short tails as well. */
const PICTURES = 130;
const tailsFor = (many: number): number => Math.max(1, Math.min(TAIL.length, Math.floor(PICTURES / Math.max(1, many)) - 1));

/** Whoever is closer to the band than this, as a part of the window, would soon be behind it */
const NEAR = 0.035;
/** Where the low one ends, as a part of the window: above the blocks of the players */
const LOW = 0.82;

interface Flying { from: Point; seed: number; rises: number; there: boolean }
interface Stream { from: Point; to: Point | null; pid: number; starts: number; there: boolean }
/** What it needs of the page */
export interface Around {
  /** A place of the field in the window, r: how large something of this size is there */
  spot: (x: number, y: number, r: number) => Point & { r: number };
  /** Whoever is played here, in the window */
  people: () => readonly Spot[];
  coinSound: (rate: number) => void;
  panelSound: (rate: number) => void;
}

const canvasOf = (w: number, h: number): readonly [HTMLCanvasElement, CanvasRenderingContext2D] => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')!]; };
/** Like the one on the field, see atlas.ts, larger so that it stays sharp */
function coinPicture(): HTMLCanvasElement {
  const [c, g] = canvasOf(64, 64), light = g.createLinearGradient(0, 6, 0, 58);
  light.addColorStop(0, '#ffe98a'); light.addColorStop(1, '#d9971f');
  g.beginPath(); g.arc(32, 32, 26, 0, 7); g.fillStyle = light; g.fill(); g.lineWidth = 6; g.strokeStyle = '#14101a'; g.stroke();
  g.fillStyle = '#a86c10'; g.beginPath(); g.roundRect(27, 19, 10, 26, 3); g.fill();
  return c;
}
function glowPicture(): HTMLCanvasElement {
  const [c, g] = canvasOf(128, 128), light = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  light.addColorStop(0, 'rgba(255,240,190,1)'); light.addColorStop(0.25, 'rgba(255,205,90,.55)'); light.addColorStop(1, 'rgba(255,180,40,0)');
  g.fillStyle = light; g.fillRect(0, 0, 128, 128);
  return c;
}

export class WaveEnd {
  private readonly canvas = document.getElementById('whirl') as HTMLCanvasElement;
  private readonly band = document.getElementById('band')!;
  private readonly g = this.canvas.getContext('2d')!;
  private pictures: { coin: HTMLCanvasElement; glow: HTMLCanvasElement } | null = null;
  private readonly calm = matchMedia('(prefers-reduced-motion: reduce)');
  private step: 'off' | 'gather' | 'stream' = 'off';
  /** A wave was over, and the shop has not been open since */
  private fresh = false;
  private t = 0;
  private known = new Set<Coin>();
  private flying: Flying[] = [];
  private streams: Stream[] = [];
  private noted = -1;
  /** Since when the shop is open, in ms, and whether its columns have been told where to come from */
  private openedAt = -Infinity;
  private leavesAt = 0;
  private area = { l: 0, t: 0, r: 0, b: 0 };
  private readonly fade = new Fade();

  constructor(private readonly around: Around) {}

  /** The coins are drawn here and not on the field */
  get gathers(): boolean { return this.step === 'gather'; }
  /** The panels stand still, so whoever presses something means it */
  stands(now: number): boolean { return now - this.openedAt >= STANDS * 1000; }

  /** Words across the whole picture. sub: smaller, below it. large: after a boss and after the last wave */
  say(title: string, sub: string, large: boolean): void {
    this.band.className = '';
    this.band.innerHTML = `<div><b>${title}</b>${sub && `<span>${sub}</span>`}</div>`;
    this.band.className = large ? 'go large' : 'go';
    this.place(large);
  }
  /** The large one comes while everybody still walks around: high up, or low if somebody is there and nobody below */
  private place(large: boolean): void {
    const { band } = this, h = band.offsetHeight, people = this.around.people();
    const room = (top: number) => Math.min(...people.map((p) => Math.max(top - p.y, p.y - top - h) - p.r));
    if (large && room(band.offsetTop) < innerHeight * NEAR && room(innerHeight * LOW - h) > room(band.offsetTop)) band.classList.add('low');
    this.area = { l: 0, r: innerWidth, t: band.offsetTop, b: band.offsetTop + h };
  }
  /** Once per picture: whoever walks behind it is seen through it. ms: since the last one */
  letThrough(spots: readonly Spot[], ms: number): void {
    if (this.band.classList.contains('go')) this.band.classList.toggle('behind', this.fade.step(this.area, spots, ms));
  }

  /** The band has been, otherwise it would come once more with the field */
  private hush(): void { this.band.className = ''; }

  /** The wave is over: whatever comes along flies into the middle */
  begin(sim: Sim, own: readonly number[]): void {
    this.stop();
    this.fresh = true;
    if (sim.arena || this.calm.matches) return;
    this.step = 'gather';
    for (const id of own) purse.hold(id, sim.players[id]!.money);
  }

  /** The shop has just opened. Its columns are there, but nothing is in them yet. */
  opened(own: readonly number[], now: number): void {
    this.hush();
    if (!this.fresh) return;
    this.fresh = false;
    if (this.calm.matches) return;
    this.openedAt = now;
    document.body.classList.remove('shop-out');
    document.body.classList.add('shop-in');
    const cols = [...document.querySelectorAll<HTMLElement>('#shopCols > .col')];
    cols.forEach((c, i) => {
      const left = i < cols.length / 2, edge = left ? i : cols.length - 1 - i;
      c.style.setProperty('--from', left ? '-100vw' : '100vw');
      c.style.setProperty('--late', `${edge * 45}ms`);
    });
    this.around.panelSound(1);
    this.scatter(own);
  }
  /** And closes: its panels leave the way they have come */
  closed(now: number): void {
    this.stop();
    if (this.calm.matches) return;
    this.leavesAt = now + LEAVES;
    document.body.classList.add('shop-out');
    this.around.panelSound(1.25);
  }
  /** Every wave is over, and there is no shop: they fly away over the edges */
  finished(): void {
    // The last one may have fallen before the panels were gone
    if (this.leavesAt) this.left();
    if (this.step === 'gather') this.scatter([]);
    this.fresh = false;
  }
  private left(): void { this.leavesAt = 0; document.body.classList.remove('shop-out'); }

  /** Nothing of it is left */
  stop(): void {
    this.step = 'off';
    this.fresh = false;
    this.known.clear();
    this.flying = [];
    this.streams = [];
    this.t = 0;
    this.noted = -1;
    this.openedAt = -Infinity;
    purse.release();
    this.canvas.hidden = true;
    this.leavesAt = 0;
    document.body.classList.remove('shop-in', 'shop-out');
  }

  private get middle(): Point { return { x: innerWidth / 2, y: innerHeight * 0.52 }; }
  private unit(): number { return Math.max(0.75, this.around.spot(0, 0, 1).r); }

  /** Everything that turns in the middle becomes one stream for everybody. Whoever has a few gets some more pictures of them, so that it is a stream. */
  private scatter(own: readonly number[]): void {
    const { flying, middle } = this, unit = this.unit(), many = flying.length;
    if (!many || this.step !== 'gather') { this.step = 'off'; purse.release(); this.canvas.hidden = true; return; }
    const all = own.length ? Math.max(many, Math.min(own.length * 6, many * own.length)) : many;
    this.streams = Array.from({ length: all }, (_, i) => {
      const f = flying[i % many]!;
      return { from: gathering(this.now(f.from), middle, this.t - f.rises, (f.seed + i / all) % 1, many, unit), to: null, pid: own[i % Math.max(1, own.length)] ?? -1, starts: (i / all) * STREAM.spread, there: false };
    });
    this.flying = [];
    this.step = 'stream';
    this.t = 0;
    this.noted = -1;
  }
  private now(p: Point): Point { return this.around.spot(p.x, p.y, 0); }

  /** Where the coins of somebody stand in the shop once everything is in its place: offsets do not know that the panels are still moving */
  private counter(pid: number): Point | null {
    const e = document.querySelector<HTMLElement>(`#shopCols > .col[data-p="${pid}"] > header .coins`);
    if (!e) return null;
    let x = e.offsetWidth - e.offsetHeight / 2, y = e.offsetHeight / 2;
    for (let a: HTMLElement | null = e; a; a = a.offsetParent as HTMLElement | null) { x += a.offsetLeft; y += a.offsetTop; }
    return { x, y };
  }

  /** Once per picture. dt: 0 while everything stands still. shows: neither a menu nor something else lies over it */
  update(sim: Sim, dt: number, now: number, shows: boolean): void {
    if (this.leavesAt && now >= this.leavesAt) this.left();
    if (this.openedAt > 0 && now - this.openedAt > 900) document.body.classList.remove('shop-in');
    if (this.step === 'off') return;
    this.t += dt;
    this.canvas.hidden = !shows;
    if (this.step === 'gather') this.adopt(sim);
    const { g, canvas } = this, k = Math.min(1.5, devicePixelRatio), w = Math.round(innerWidth * k), h = Math.round(innerHeight * k);
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, w, h);
    g.setTransform(k, 0, 0, k, 0, 0);
    this.pictures ??= { coin: coinPicture(), glow: glowPicture() };
    if (this.step === 'gather') this.gather(); else this.stream();
  }

  /** The nearest rise first, so the whirl begins at once */
  private adopt(sim: Sim): void {
    const fresh = sim.coins.filter((c) => comesAlong(sim, c) && !this.known.has(c));
    if (!fresh.length) return;
    for (const c of fresh) this.known.add(c);
    const { middle } = this, far = (c: Coin) => { const s = this.now(c); return Math.hypot(s.x - middle.x, s.y - middle.y); };
    const all = fresh.map((c) => ({ c, d: far(c) })).sort((a, b) => a.d - b.d).slice(0, Math.max(0, MOST - this.flying.length));
    all.forEach(({ c }, i) => this.flying.push({ from: { x: c.px, y: c.py }, seed: (c.id * 0.61803) % 1, rises: this.t + risesAt(i, all.length), there: false }));
  }

  private gather(): void {
    const { flying, middle, t } = this, unit = this.unit(), many = flying.length, tail = TAIL.slice(-tailsFor(many));
    let there = 0;
    for (const f of flying) if (t - f.rises >= GATHER.fly * 0.9) { there++; if (!f.there) { f.there = true; this.note(there, many); } }
    if (there) this.shine(middle, unit * (70 + 16 * Math.sqrt(there)) * 1.6, 0.35 + 0.5 * (there / many));
    for (const f of flying) {
      const from = this.now(f.from), at = (late: number) => gathering(from, middle, t - f.rises - late, f.seed, many, unit), up = Math.min(1, Math.max(0, (t - f.rises) / 0.2));
      if (up === 1) for (const [late, alpha] of tail) this.coin(at(late), unit * (1.3 - late * 5), alpha, f.seed);
      this.coin(at(0), unit * (1 + 0.45 * up), 1, f.seed);
    }
  }

  private stream(): void {
    const { streams, middle, t } = this, unit = this.unit(), flash = 1 - t / 0.28, behind = streams.length > PICTURES / 3 ? STREAK.slice(1) : STREAK;
    if (flash > 0) this.shine(middle, unit * 260 * (1.5 - flash * 0.5), flash);
    const arrived = new Map<number, number>(), of = new Map<number, number>();
    let left = 0;
    for (const s of streams) {
      of.set(s.pid, (of.get(s.pid) ?? 0) + 1);
      if (s.pid >= 0) s.to ??= this.counter(s.pid);
      else s.to ??= { x: middle.x + (s.from.x - middle.x) * 40, y: middle.y + (s.from.y - middle.y) * 40 };
      const u = (t - s.starts) / STREAM.fly;
      if (u >= 1) {
        arrived.set(s.pid, (arrived.get(s.pid) ?? 0) + 1);
        if (!s.there) { s.there = true; if (s.pid >= 0) this.land(s.pid); }
        continue;
      }
      left++;
      const to = s.to ?? middle;
      for (const [late, alpha] of behind) if (u > late) this.coin(streaming(s.from, middle, to, u - late, unit), unit * 1.45, alpha, s.starts * 3);
      this.coin(streaming(s.from, middle, to, u, unit), unit * 1.45, 1, s.starts * 3);
    }
    for (const [pid, n] of arrived) purse.arrive(pid, n / of.get(pid)!);
    if (left) return;
    this.step = 'off';
    this.canvas.hidden = true;
    purse.release();
  }
  /** One has arrived: the number jumps a little */
  private land(pid: number): void {
    if (this.t - this.noted < NOTE * 1.6 && this.noted >= 0) return;
    this.noted = this.t;
    this.around.coinSound(2 ** ((SCALE[SCALE.length - 1 - (Math.floor(this.t * 20) % 3)]!) / 12));
    document.querySelector(`#shopCols > .col[data-p="${pid}"] > header .coins`)?.animate([{ transform: 'scale(1.18)' }, { transform: 'none' }], 130);
  }
  private note(n: number, many: number): void {
    if (this.t - this.noted < NOTE && this.noted >= 0) return;
    this.noted = this.t;
    this.around.coinSound(2 ** (SCALE[Math.round((Math.min(many - 1, SCALE.length - 1) * (n - 1)) / Math.max(1, many - 1))]! / 12));
  }

  private coin({ x, y }: Point, unit: number, alpha: number, seed: number): void {
    if (alpha <= 0) return;
    const { g } = this, r = 7 * unit, turn = Math.abs(Math.cos(this.t * 9 + seed * 6)) * 0.7 + 0.3;
    g.globalAlpha = alpha;
    g.drawImage(this.pictures!.coin, x - r * turn, y - r, r * 2 * turn, r * 2);
  }
  private shine({ x, y }: Point, r: number, alpha: number): void {
    const { g } = this;
    g.globalCompositeOperation = 'lighter';
    g.globalAlpha = Math.max(0, Math.min(1, alpha));
    g.drawImage(this.pictures!.glow, x - r, y - r, r * 2, r * 2);
    g.globalCompositeOperation = 'source-over';
  }
}
