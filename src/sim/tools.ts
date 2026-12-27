/**
 * Tools: the fixed thing a character has on a weapon key instead of a weapon, whatever is in the hand. A tool is a
 * weapon of the kind 'tool' that a character starts with, see CHARACTERS. Nobody else is offered it and nothing takes
 * its place, so it can only be upgraded.
 *
 * With a feed it has a supply that fills up by itself, one after the other. Without one it has a cooldown. What it does
 * when it is tapped or held is in the kit of its character (Kit.tools). All of this is also part of the prediction.
 */
import { rungOf } from './rung';
import { cooldownFactor, weapon, weaponAt } from './content';
import { KIT_TOOLS } from './kits';
import { SOURCE } from './tally';
import { crowding } from './units';
import { BTN_PRIMARY, BTN_SECONDARY, TICK, canFire, timerOf, type Player, type Sim } from './sim';

export const isTool = (p: Player, slot: 0 | 1): boolean => weapon(p.weapons[slot].id).kind === 'tool';
export const toolSlot = (p: Player): 0 | 1 | undefined => ([0, 1] as const).find((n) => isTool(p, n));
/** Seconds until there is one more, or until it can be used again. Items that recharge abilities faster count here as well. */
export function toolWait(id: Player['weapons'][number]['id'], tier: number, cdr: number): number {
  const d = weaponAt(id, tier);
  return (d.feed ? d.reload! : d.cooldown) * cooldownFactor(cdr);
}
/** Something left and nothing to wait for */
export const toolReady = (p: Player, slot: 0 | 1): boolean =>
  p.weaponCd[slot] <= 1e-4 && (!weapon(p.weapons[slot].id).feed || p.ammo[slot] > 0 || p.stats.endless > 0);

/** Takes a share of the full cooldown off the tools that have one */
export function hastenTools(p: Player, share: number): void {
  for (const slot of [0, 1] as const) {
    const { id } = p.weapons[slot], tier = rungOf(p.weapons[slot]);
    if (isTool(p, slot) && !weapon(id).feed) p.weaponCd[slot] = Math.max(0, p.weaponCd[slot] - toolWait(id, tier, p.stats.cooldown) * share);
  }
}

/** One more is ready after a while, without a button and without anything in the way of it */
function refill(sim: Sim, p: Player, slot: 0 | 1): void {
  const { id } = p.weapons[slot], tier = rungOf(p.weapons[slot]), size = weapon(id).capacity, timer = timerOf(p, slot);
  if (!size) return;
  if (p.ammo[slot] >= size) { p[timer] = 0; return; }
  if (p[timer] <= 0) p[timer] = toolWait(id, tier, p.stats.cooldown);
  const step = TICK / crowding(sim, p, id);
  p[timer] -= step;
  // Half a tick of slack, so that the rounded numbers of a snapshot end in the same tick
  if (p[timer] > step / 2) return;
  p.ammo[slot]++;
  p[timer] = p.ammo[slot] < size ? toolWait(id, tier, p.stats.cooldown) : 0;
  sim.events.push({ t: 'insert', player: p.id, weapon: id });
}

function tap(sim: Sim, p: Player, slot: 0 | 1): void {
  const { id } = p.weapons[slot], tier = rungOf(p.weapons[slot]), d = weaponAt(id, tier), { x, y } = p;
  // Nothing left, or nothing to use it for: that costs nothing
  if (!toolReady(p, slot) || !KIT_TOOLS[id]?.tap?.(sim, p, tier)) {
    if (d.feed && p.weaponCd[slot] <= 1e-4) sim.events.push({ t: 'dry', player: p.id, weapon: id });
    return;
  }
  p.weaponCd[slot] = d.feed ? d.cooldown : toolWait(id, tier, p.stats.cooldown);
  if (d.feed && p.stats.endless <= 0) p.ammo[slot]--;
  sim.countUse(p, SOURCE[id]);
  sim.events.push({ t: 'tool', player: p.id, weapon: id, x, y });
}

/** buttons: what is held, 0 while the character cannot use their hands. pressed: what went down just now */
export function stepTools(sim: Sim, p: Player, buttons: number, pressed: number): void {
  for (const slot of [0, 1] as const) {
    if (!isTool(p, slot)) continue;
    refill(sim, p, slot);
    const { id } = p.weapons[slot], tier = rungOf(p.weapons[slot]), button = slot ? BTN_SECONDARY : BTN_PRIMARY;
    // Holding it may be a use of its own. It is asked in every tick, so that it notices when the button is let go.
    if (KIT_TOOLS[id]?.hold?.(sim, p, tier, !!(buttons & button))) continue;
    if (pressed & button && canFire(p)) tap(sim, p, slot);
  }
}
