/** Says what happens in the rules, and to which things in the picture: whatever is there or gone, turns or lands because of it is no mistake */
import type { Happened } from 'couchgames-check/check';
import { ripeness } from '../../src/sim/bosses/brood';
import { SUPPLY, Z_EGG, hopping } from '../../src/sim/content';
import { levelIn } from '../../src/sim/levels';
import { climbing } from '../../src/sim/levels/undead';
import { TICK, tumbling, type GameEvent, type Player, type Sim } from '../../src/sim/sim';
import { SOURCES } from '../../src/sim/tally';
import { FIND_BLINKS } from '../../src/render/looks/crates';
import { KINDS, type Lens, type Listed } from './lens';

/** Something that has come or gone in this step, and where */
interface Changed { id: string; x: number; y: number; born: boolean }

/** Which bullet is which: the list has no numbers. Each one begins a step where it was at the end of the one before. */
export class Bullets {
  private ids: number[] = [];
  private at: { x: number; y: number; life: number; source: string }[] = [];
  private next = 0;
  constructor(private readonly sim: Sim) {}
  readonly of = (i: number): number => this.ids[i]!;
  /** After every step. ended: at the end of their range, the others have hit something */
  follow(): (Changed & { ended: string | null })[] {
    const { sim, ids, at } = this, now: number[] = [], left = new Set(ids.keys()), changed: (Changed & { ended: string | null })[] = [];
    for (let i = 0; i < sim.bn; i++) {
      const x = sim.bpx[i]!, y = sim.bpy[i]!;
      let was = -1;
      if (sim.blife[i] !== sim.bmax[i]) for (const k of left) if (at[k]!.x === x && at[k]!.y === y) { was = k; break; }
      if (was >= 0) { left.delete(was); now.push(ids[was]!); continue; }
      changed.push({ id: `bullet ${this.next}`, x, y, born: true, ended: null });
      now.push(this.next++);
    }
    for (const k of left) { const { x, y, life, source } = at[k]!; changed.push({ id: `bullet ${ids[k]!}`, x, y, born: false, ended: life > TICK * 1.01 ? null : source }); }
    this.ids = now;
    this.at = now.map((_, i) => ({ x: sim.bx[i]!, y: sim.by[i]!, life: sim.blife[i]!, source: SOURCES[sim.bsource[i]!]! }));
    return changed;
  }
}

/** The parts of a player in the picture */
const body = (n: number): string[] => ['player', 'head', 'weapon', 'second weapon', 'right hand', 'left hand'].map((part) => `${part} ${n}`);
/** What goes on for longer than one step. It is said again in each of them. */
const DOES: Readonly<Record<string, (p: Player) => boolean>> = {
  'is spared': (p) => p.invuln > 0,
  hops: hopping,
  hides: (p) => p.vanish > 0 || p.form > 0,
  // The last level of the roll
  'is a ball': (p) => tumbling(p) && levelIn(p, 'roll') >= 5,
};
/** An event without a number is about whatever has come or gone so close to it */
const NEAR = 40;

export class Happens {
  private there = new Map<string, { x: number; y: number }>();
  constructor(private readonly sim: Sim, private readonly lens: Lens, private readonly bullets: Bullets) {
    this.after();
  }

  /** What has happened in the last step */
  after(): Happened[] {
    const { sim } = this, bullets = this.bullets.follow(), changed: Changed[] = [...this.changed(), ...bullets], out: Happened[] = [];
    const say = (name: string, of: string[]): void => { if (of.length) out.push({ name, of }); };
    const ids = (of: readonly Changed[]): string[] => of.map((c) => c.id);
    say('is made', ids(changed.filter((c) => c.born)));
    say('hits', ids(bullets.filter((b) => !b.born && b.ended === null)));
    for (const b of bullets) if (b.ended !== null) say(`end of ${b.ended}`, [b.id]);
    say('is shot to pieces', ids(changed.filter((c) => !c.born && / b\d+$/.test(c.id))));
    for (const e of sim.events) out.push(this.told(e, changed));
    this.people(say);
    this.zombies(say);
    this.others(say);
    return out;
  }

  /** Everything but bullets, by what it is called in the picture */
  private changed(): Changed[] {
    const { sim, lens, there } = this, now = new Map<string, { x: number; y: number }>();
    for (const list of Object.keys(KINDS) as Listed[]) for (const o of sim[list]) now.set(lens.idOf(list, o), { x: o.x, y: o.y });
    for (let i = 0; i < sim.zn; i++) now.set(`zombie ${sim.zid[i]!}`, { x: sim.zx[i]!, y: sim.zy[i]! });
    this.there = now;
    const only = (one: ReadonlyMap<string, { x: number; y: number }>, other: ReadonlyMap<string, unknown>, born: boolean): Changed[] => [...one].filter(([id]) => !other.has(id)).map(([id, at]) => ({ id, ...at, born }));
    return [...only(now, there, true), ...only(there, now, false)];
  }

  private told(e: GameEvent, changed: readonly Changed[]): Happened {
    const { x, y, player, id } = e as Partial<Record<'x' | 'y' | 'player' | 'id', number>>, near = (): string[] => (x === undefined ? [] : changed.filter((c) => Math.hypot(c.x - x, c.y - y!) < NEAR).map((c) => c.id));
    switch (e.t) {
      case 'kill': return { name: e.t, of: id === undefined ? near() : [`zombie ${id}`] };
      case 'drop': case 'coin': return { name: e.t, of: [`coin ${id}`] };
      case 'reel': return { name: e.t, of: changed.filter((c) => c.id.startsWith('prize ')).map((c) => c.id) };
      case 'healed': return { name: e.t, of: changed.filter((c) => c.id.startsWith('heart ')).map((c) => c.id) };
      case 'form': return { name: `${e.of} does something`, of: near() };
      default: return { name: e.t, of: [...(player === undefined ? [] : body(player)), ...near()] };
    }
  }

  private people(say: (name: string, of: string[]) => void): void {
    const { players } = this.sim;
    for (const [name, does] of Object.entries(DOES)) say(name, players.filter((p) => p.alive && does(p)).flatMap((p) => body(p.id)));
  }

  private zombies(say: (name: string, of: string[]) => void): void {
    const { sim } = this, ripe: string[] = [];
    // The turn of an egg says how ripe it is
    for (let i = 0; i < sim.zn; i++) if (sim.ztype[i] === Z_EGG && ripeness(sim, i) > 0.5) ripe.push(`zombie ${sim.zid[i]!}`);
    say('is about to hatch', ripe);
  }
  /** Helpers, structures, and what lies on the ground */
  private others(say: (name: string, of: string[]) => void): void {
    if (this.sim.generator?.state === 'on') say('runs', ['generator']);
    say('is nearly gone', this.sim.units.filter((u) => u.hp / u.max < 0.15).map((u) => this.lens.idOf('units', u)));
    say('is nearly gone', [...this.sim.crates.filter((c) => c.life && c.life < SUPPLY.blink).map((c) => this.lens.idOf('crates', c)), ...this.sim.finds.filter((f) => f.life < FIND_BLINKS).map((f) => this.lens.idOf('finds', f))]);
    say('climbs out', this.sim.units.filter((u) => climbing(u)).map((u) => this.lens.idOf('units', u)));
  }
}
