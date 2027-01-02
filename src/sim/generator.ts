/**
 * The generator: whoever stands next to it for a moment starts it, and the floodlight tower beside it shoots at everything around for
 * a while. Then it is burnt out for this wave. It takes the place of two barrels. A place worth holding, and a way out when it gets
 * tight. Zombies do not care about it. Numbers in GENERATOR in content.ts.
 */
// First, so that whoever imports this file does not turn the order of all the others around
import { TICK, type Player, type Sim } from './sim';
import { GENERATOR, ZOMBIES, cratePower } from './content';
import { barrelCount } from './barrels';
import { reaching } from './crates';
import { COLS, ROWS, TILE } from './map';
import { SOURCE } from './tally';
import { hypot } from './hypot';

export const GENERATOR_STATES = ['idle', 'on', 'out'] as const;
/** What the event is about: somebody comes near one for the first time, starting it was interrupted, it runs, it is burnt out */
export const GENERATOR_NEWS = ['near', 'stopped', 'starts', 'out'] as const;
export interface Generator {
  x: number; y: number;
  state: (typeof GENERATOR_STATES)[number];
  /** Idle: seconds somebody has stood there. Running: seconds left. */
  t: number;
  /** Who is starting it, or has done so, -1: nobody */
  by: number;
  /** The tower: where it looks, and seconds until its next shot */
  face: number;
  cd: number;
}
type Point = { x: number; y: number };

/** The tower stands right beside it, without a gap that somebody could get stuck in */
export const towerOf = (g: Point): Point => ({ x: g.x + GENERATOR.apart, y: g.y });
const NONE: readonly Point[] = [];
/** Both are in the way like a crate */
export const posts = (sim: Sim): readonly Point[] => (sim.generator ? [sim.generator, towerOf(sim.generator)] : NONE);

/** Whether there is one in this wave, and where. Before the barrels, and only where no supply drop comes. */
export function planGenerator(sim: Sim): void {
  sim.generator = null;
  if (sim.arena || sim.lab || sim.wave < GENERATOR.from || sim.arrivals.some((a) => a.kind === 'supply') || sim.rng.next() >= GENERATOR.chance) return;
  const at = openPlace(sim);
  if (!at) return;
  sim.generator = { x: at.x - GENERATOR.apart / 2, y: at.y, state: 'idle', t: 0, by: -1, face: Math.PI / 2, cd: 0 };
  // Barrels of the wave before may still be there: those next to it have to go, and as many as it takes the place of
  const away = (b: Point) => hypot(b.x - at.x, b.y - at.y);
  sim.barrels = sim.barrels.filter((b) => b.keg || away(b) > GENERATOR.room);
  const old = sim.barrels.filter((b) => !b.keg).sort((a, b) => away(a) - away(b)), tooMany = sim.barrels.length - barrelsBeside(sim);
  const gone = new Set(old.slice(0, Math.max(0, tooMany)));
  if (gone.size) sim.barrels = sim.barrels.filter((b) => !gone.has(b));
}
/** How many barrels there are at the start of this wave */
export const barrelsBeside = (sim: Sim): number => (sim.arena ? barrelCount(sim.wave) : barrelCount(sim.wave) - (sim.generator ? GENERATOR.barrels : 0));

/** The middle of a place as open as there is one, neither at the edge nor right where everybody stands */
function openPlace(sim: Sim): Point | null {
  const { solid, blocked } = sim.map, wide: Point[][] = [[], []];
  const open = (c: number, r: number, k: number) => {
    for (let y = r - k; y <= r + k; y++) for (let x = c - k; x <= c + k; x++) if (solid[y * COLS + x] || blocked[y * COLS + x]) return false;
    return true;
  };
  const inTheWay = [...sim.units, ...sim.barrels.filter((b) => b.keg)];
  for (let r = GENERATOR.edge; r < ROWS - GENERATOR.edge; r++) for (let c = GENERATOR.edge; c < COLS - GENERATOR.edge; c++) {
    if (!open(c, r, 2)) continue;
    const at = { x: (c + 0.5) * TILE, y: (r + 0.5) * TILE };
    if (!inTheWay.some((o) => hypot(o.x - at.x, o.y - at.y) < GENERATOR.room)) wide[open(c, r, 3) ? 0 : 1]!.push(at);
  }
  const far = (at: Point) => sim.players.every((p) => !p.alive || hypot(p.x - at.x, p.y - at.y) >= GENERATOR.away);
  const places = wide.map((all) => all.filter(far)).find((all) => all.length);
  return places ? sim.rng.pick(places) : null;
}

/** Once per tick, never on a client */
export function stepGenerator(sim: Sim): void {
  const g = sim.generator;
  if (!g || g.state === 'out') return;
  if (sim.phase !== 'wave') { if (g.state === 'on') g.state = 'out'; g.t = 0; return; }
  if (g.state === 'idle') { warmUp(sim, g); return; }
  g.t = Math.max(0, g.t - TICK);
  if (g.t > 0) { fire(sim, g); return; }
  g.state = 'out';
  tell(sim, g, 'out');
}
const tell = (sim: Sim, { x, y }: Point, how: (typeof GENERATOR_NEWS)[number]) => { sim.events.push({ t: 'generator', x, y, how }); };

/** Everybody next to it counts once. Whoever has begun it goes on, and if they leave, somebody else can. */
function warmUp(sim: Sim, g: Generator): void {
  const away = (p: Player) => hypot(p.x - g.x, p.y - g.y);
  if (!sim.told && sim.players.some((p) => p.alive && !p.team && away(p) < GENERATOR.hint)) { sim.told = true; tell(sim, g, 'near'); }
  const beside = sim.players.filter((p) => reaching(p) && away(p) <= GENERATOR.reach), who = beside.find((p) => p.id === g.by) ?? beside[0];
  if (!who) {
    g.t = Math.max(0, g.t - TICK);
    if (!g.t) g.by = -1;
    return;
  }
  g.by = who.id;
  g.t += TICK;
  if (g.t < GENERATOR.start - 1e-6) return;
  g.state = 'on';
  g.t = GENERATOR.seconds;
  g.cd = GENERATOR.wait;
  tell(sim, g, 'starts');
}

/** Whoever is hurt while starting it has to begin again */
export function interrupt(sim: Sim, p: Player): void {
  const g = sim.generator;
  if (!g || g.state !== 'idle' || g.by !== p.id || g.t <= 0) return;
  // Nobody has to hear about it when it had hardly begun
  if (g.t > GENERATOR.heard) tell(sim, g, 'stopped');
  g.t = 0;
}

/** The tower aims at whoever is closest. Kills count for whoever has started it. */
function fire(sim: Sim, g: Generator): void {
  g.cd -= TICK;
  if (g.cd > 0) return;
  const { x, y } = towerOf(g);
  let best: number = GENERATOR.range, prey = -1;
  // Not with forNear(): the dead of this tick are gone already, and its grid does not know that
  for (let i = 0; i < sim.zn; i++) {
    if (sim.zhp[i]! <= 0 || sim.zrise[i]! > 0) continue;
    const d = hypot(sim.zx[i]! - x, sim.zy[i]! - y) - ZOMBIES[sim.ztype[i]!]!.radius;
    if (d < best && sim.map.lineOfSight(x, y, sim.zx[i]!, sim.zy[i]!)) { best = d; prey = i; }
  }
  if (prey < 0) return;
  g.cd = GENERATOR.every;
  g.face = Math.atan2(sim.zy[prey]! - y, sim.zx[prey]! - x);
  const mx = x + Math.cos(g.face) * GENERATOR.muzzle, my = y + Math.sin(g.face) * GENERATOR.muzzle, a = g.face + sim.rng.range(-GENERATOR.spread, GENERATOR.spread);
  sim.spawnBullet(mx, my, a, GENERATOR.speed, GENERATOR.range / GENERATOR.speed, GENERATOR.damage * cratePower(sim.wave), GENERATOR.knock, GENERATOR.pierce, 0, g.by, false, false, SOURCE.generator);
  sim.events.push({ t: 'shot', x: mx, y: my, a, weapon: 'smg', player: -1 });
}
