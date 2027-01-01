/** What the levels of weapons and abilities change in the rules. The idea of every level is in docs/levels.md. */
import { abilityPower, setLevels, unit, type AbilityId, type WeaponId } from '../content';
import { rungOf, tierIn, wayTo } from '../rung';
import type { Source } from '../tally';
import type { Player, Sim } from '../sim';
import type { Unit } from '../units';
import * as blades from './blades';
import * as crates from './crates';
import * as bullettime from './bullettime';
import * as fire from './fire';
import * as guns from './guns';
import * as heavy from './heavy';
import * as hunt from './hunt';
import * as pistol from './pistol';
import * as shields from './shields';
import * as springplate from './springplate';
import * as support from './support';
import * as sword from './sword';
import * as shadows from './shadows';
import * as thrown from './thrown';
import * as turret from './turret';
import * as undead from './undead';
import * as wires from './wires';
import * as livewire from './livewire';
import { show } from './toolbox';
import { BUILT, type AbilityLevels, type AbilityRules, type WeaponForm, type WeaponLevels, type WeaponRules } from './types';

export interface Family { weapons?: Partial<Record<WeaponId, WeaponLevels>>; abilities?: Partial<Record<AbilityId, AbilityLevels>> }

type Rules = WeaponRules & AbilityRules;
type Hook = (...of: unknown[]) => unknown;
/**
 * Weapons with two forms have the hooks of every level on their way, one after the other: no form replaces what another one
 * does. What comes out of it depends on what the answer means, both() is for those without one.
 */
const both = (a: Hook, b: Hook): Hook => (...of) => { a(...of); b(...of); };
const either = (a: Hook, b: Hook): Hook => (...of) => { const one = a(...of), two = b(...of); return !!one || !!two; };
const times = (a: Hook, b: Hook): Hook => (...of) => (a(...of) as number) * (b(...of) as number);
const JOIN: Partial<Record<keyof WeaponRules, (a: Hook, b: Hook) => Hook>> = {
  hit: either, clears: either, dry: either, brisk: either, lies: either,
  // As soon as one lets it go on, its way is not over for the others
  stops: (a, b) => (...of) => a(...of) || b(...of),
  cut: times, wounds: times, stride: times, rate: times, repels: times, shelters: times,
  bulk: (a, b) => (...of) => Math.max(a(...of) as number, b(...of) as number),
  advice: (a, b) => (...of) => a(...of) ?? b(...of),
};
/** null still switches off what came before. Only the check of the forms needs it outside, tests/unit/levels/clash.ts. */
export function join(way: readonly WeaponRules[]): Rules {
  const all: Record<string, unknown> = {};
  for (const level of way) for (const [k, now] of Object.entries(level)) {
    const had = all[k];
    all[k] = typeof had === 'function' && typeof now === 'function' ? (JOIN[k as keyof WeaponRules] ?? both)(had as Hook, now as Hook) : now;
  }
  return all as Rules;
}
interface Book { weapons: Partial<Record<string, WeaponLevels>>; abilities: Partial<Record<string, AbilityLevels>>; rules: Map<string, Rules[]> }
let book: Book | null = null;
/** Put together when it is needed for the first time: these files import each other in a circle */
function open(): Book {
  if (book) return book;
  const all: Family[] = [pistol, sword, turret, guns, heavy, shields, blades, thrown, shadows, fire, undead, hunt, support, springplate, bullettime, crates, wires, livewire];
  return (book = { weapons: Object.assign({}, ...all.map((f) => f.weapons)), abilities: Object.assign({}, ...all.map((f) => f.abilities)), rules: new Map() });
}
setLevels((id) => open().weapons[id]?.levels ?? []);

const NONE: Rules = {};
/** The rules of a weapon or an ability at a level or a rung, those of the levels before included */
export function rulesOf(id: Source | WeaponId | AbilityId, tier: number): Rules {
  const { weapons, abilities, rules } = open(), levels = (weapons[id] ?? abilities[id])?.levels as readonly Rules[] | undefined;
  if (!levels) return NONE;
  const known = rules.get(id) ?? rules.set(id, []).get(id)!;
  return (known[tier] ??= hasForms(id) ? join(wayTo(levels, tier)) : Object.assign({}, ...levels.slice(0, tier)) as Rules);
}
/** One can choose between two forms at some level of it */
export const hasForms = (id: string): boolean => !!open().weapons[id]?.levels.some((l) => l.or);
export const replayOf = (id: Source) => (open().weapons[id] ?? open().abilities[id])?.replay;
/** A new wave: what still stands gets the level its owner has bought in the meantime */
export function renew(sim: Sim, u: Unit): void {
  const { source } = unit(u.kind), tier = sim.players[u.owner]?.abilities.find((a) => a.id === source)?.tier ?? 0;
  if (tier <= unitLevel(sim, u, source) || !rulesOf(source, tier).act) return;
  u.state = (u.state ?? 0) & ~LEVEL | tier;
  u.power = abilityPower(tier) * (rulesOf(source, tier).sturdy ?? 1);
  show(sim, source, tier, BUILT, u);
}
/**
 * The level of something at whoever carries it, 0 if they do not. Of a weapon with two forms it is the rung.
 * With a gun out of a crate in both hands the own weapons lie aside, and what they have left on the ground keeps its level.
 */
export const levelIn = (p: Player | undefined, id: Source): number => { const own = (p?.aside ?? p)?.weapons.find((w) => w.id === id) ?? p?.abilities.find((a) => a.id === id); return own ? rungOf(own) : 0; };
/** The entries as they are written down, nothing for whatever has no levels of its own */
export const levelsOf = (id: WeaponId | AbilityId): readonly { or?: object }[] => ((open().weapons[id] ?? open().abilities[id])?.levels ?? []) as readonly { or?: object }[];

/** The entry of a rung alone, without what the levels before it do. undefined for whatever has no levels of its own */
export const entryOf = (id: WeaponId, rung: number): WeaponForm | undefined => { const levels = open().weapons[id]?.levels; return levels && wayTo<WeaponForm>(levels, rung)[tierIn(rung) - 1]; };

/** Every tick for every living player: what weapons and abilities do just by being carried */
export function stepCarried(sim: Sim, p: Player): void {
  for (const slot of [0, 1] as const) {
    const w = p.weapons[slot], a = p.abilities[slot];
    rulesOf(w.id, rungOf(w)).carried?.(sim, p, slot);
    rulesOf(a.id, a.tier).carried?.(sim, p, slot);
  }
}

/** A zombie has died, by the hand of a player or -1: whoever listens for that with what they carry */
export function mourn(sim: Sim, z: number, by: number): void {
  for (const p of sim.players) if (p.alive) for (const slot of [0, 1] as const) {
    const w = p.weapons[slot], a = p.abilities[slot];
    rulesOf(w.id, rungOf(w)).reaped?.(sim, p, slot, z, by);
    rulesOf(a.id, a.tier).reaped?.(sim, p, slot, z, by);
  }
}

/** Bits of a unit's state that hold its level, the others are free for what it is doing */
const LEVEL = 7;
/** The level of something that was built or called. In state, which clients know. Older saves do not have it, there it is the level of the owner. A dog needs all of its state for itself. */
export const unitLevel = (sim: Sim, u: Unit, id: AbilityId | 'flaregun'): number => (id === 'sic' ? 0 : (u.state ?? 0) & LEVEL) || (sim.players[u.owner]?.abilities.find((a) => a.id === id)?.tier ?? 1);
