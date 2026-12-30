/** Says what happens in the rules, and to which things in the picture: whatever is there or gone, turns or lands because of it is no mistake */
import type { Happened } from 'couchgames-check/check';
import { ripeness } from '../../src/sim/bosses/brood';
import { Z_EGG, Z_SPITTER, hopping } from '../../src/sim/content';
import { climbing } from '../../src/sim/levels/undead';
import { TICK, type GameEvent, type Player, type Sim } from '../../src/sim/sim';
import { SOURCES } from '../../src/sim/tally';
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
};
/** The weapon in the hands, and whether the second one is in use as well */
const inHand = (p: Player): string => `${p.weapons[p.active].id} ${p.storm > 0} ${p.alive}`;
/** Radians. Further than that within one step is no turning any more. A spitter should never look away from its prey at all. */
const ROUND = { spitter: 0.05, other: 0.1 };
/** An event without a number is about whatever has come or gone so close to it */
const NEAR = 40;

export class Happens {
  private there = new Map<string, { x: number; y: number }>();
  private faces = new Map<string, number>();
  private hands: string[];
  private air = new Set<string>();
  private walks = new Set<object>();
  private readonly wide = new WeakMap<object, number>();
  private readonly looks = new WeakMap<object, number>();
  constructor(private readonly sim: Sim, private readonly lens: Lens, private readonly bullets: Bullets) {
    this.hands = sim.players.map(inHand);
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
      case 'form': return { name: `${e.of} does something`, of: near() };
      default: return { name: e.t, of: [...(player === undefined ? [] : body(player)), ...near()] };
    }
  }

  private people(say: (name: string, of: string[]) => void): void {
    const { players } = this.sim, now = players.map(inHand);
    for (const [name, does] of Object.entries(DOES)) say(name, players.filter((p) => p.alive && does(p)).flatMap((p) => body(p.id)));
    say('changes weapon', players.filter((_, i) => now[i] !== this.hands[i]).flatMap((p) => body(p.id)));
    this.hands = now;
  }

  private zombies(say: (name: string, of: string[]) => void): void {
    const { sim, faces } = this, air = new Set<string>(), said: Record<string, string[]> = { 'spitter turns round': [], 'other turns round': [], 'is about to hatch': [] }, now = new Map<string, number>();
    for (let i = 0; i < sim.zn; i++) {
      const id = `zombie ${sim.zid[i]!}`, type = sim.ztype[i]!, what = type === Z_SPITTER ? 'spitter' : 'other', turn = sim.zrot[i]!;
      if (sim.zair[i]! > 0) air.add(id);
      // The turn of an egg says how ripe it is
      if (type === Z_EGG) { if (ripeness(sim, i) > 0.5) said['is about to hatch']!.push(id); continue; }
      if (turned(faces.get(id), turn, ROUND[what])) said[`${what} turns round`]!.push(id);
      now.set(id, turn);
    }
    for (const name in said) say(name, said[name]!);
    say('lands', [...this.air].filter((id) => !air.has(id)));
    this.air = air;
    this.faces = now;
  }
  /** Helpers, structures, and what lies on the ground */
  private others(say: (name: string, of: string[]) => void): void {
    const { sim, lens, looks, wide } = this, called = (u: Sim['units'][number]): string => lens.idOf('units', u), walks = new Set(sim.units.filter((u) => u.x !== u.px || u.y !== u.py));
    say('climbs out', sim.units.filter((u) => climbing(u)).map(called));
    say('looks at another', sim.units.filter((u) => turned(looks.get(u), u.face, ROUND.other)).map(called));
    say('starts or stops', sim.units.filter((u) => walks.has(u) !== this.walks.has(u)).map(called));
    say('grows', sim.zones.filter((z) => z.r > (wide.get(z) ?? z.r) * 1.5).map((z) => lens.idOf('zones', z)));
    for (const u of sim.units) looks.set(u, u.face);
    for (const z of sim.zones) wide.set(z, z.r);
    this.walks = walks;
  }
}
const turned = (was: number | undefined, now: number, far: number): boolean => was !== undefined && Math.abs(Math.atan2(Math.sin(now - was), Math.cos(now - was))) > far;
