/**
 * The moment of a level-up in the shop: the old picture turns over and the new one comes out of the light, with its name,
 * its level, what the form is called and what is new. The last level gets rays, gold and more time. It lies over the column of its player, takes no clicks
 * and no keys, and it makes way as soon as its player does anything. It only watches the levels, so it works online as well.
 */
import './look/levelup.css';
import { formIcon, formName, levelName, lineOf, purposeWord } from './levelwords';
import { byId } from './markup';
import { MAX_ABILITY_TIER, MAX_WEAPON_TIER, WEAPONS, type AbilityId, type WeaponId } from './sim/content';
import { below, rungOf, tierIn } from './sim/rung';
import type { Player } from './sim/sim';

/** Milliseconds it stays */
const STAY = 1500, STAY_LAST = 2600;
/** At least this long, and how fast it makes way after that */
const LEAST = 550, LEAVE = 160;
type Id = WeaponId | AbilityId;
/** tier: of a weapon with two forms the rung */
export interface Raised { id: Id; tier: number; last: boolean }

const carried = (p: Player) => new Map<Id, number>([...p.weapons, ...p.abilities].map((x) => [x.id, rungOf(x)]));
/** What has a higher level than before. null if there is nothing. */
export function raised(before: ReadonlyMap<Id, number>, now: ReadonlyMap<Id, number>): Raised | null {
  for (const [id, tier] of now) if (tierIn(tier) > tierIn(before.get(id) ?? tier)) return { id, tier, last: tierIn(tier) === (id in WEAPONS ? MAX_WEAPON_TIER : MAX_ABILITY_TIER) };
  return null;
}

export class LevelUps {
  private had = new Map<number, Map<Id, number>>();
  constructor(private readonly sound: (k: 'level' | 'lastLevel') => void) {}

  /** The shop opens: whatever is there now is nothing new */
  reset(): void {
    this.had.clear();
    this.stop();
  }
  /** Another screen opens over the shop: it must not begin again when that closes */
  stop(): void {
    document.querySelectorAll('.levelup').forEach((e) => e.remove());
  }
  /** Every time the column of a player is drawn */
  watch(p: Player, column: HTMLElement, arena: boolean): void {
    const now = carried(p), before = this.had.get(p.id);
    this.had.set(p.id, now);
    const up = before && raised(before, now);
    if (!up) return;
    this.sound(up.last ? 'lastLevel' : 'level');
    this.show(p.id, up, column, arena);
  }

  /** Its player has pressed something and goes on shopping: they have to see the column */
  goOn(pid: number): void {
    const e = document.querySelector<HTMLElement>(`.levelup[data-of="${pid}"]:not(.leaves)`);
    if (!e) return;
    const wait = Math.max(0, LEAST - (performance.now() - Number(e.dataset.since)));
    setTimeout(() => { e.classList.add('leaves'); setTimeout(() => e.remove(), LEAVE); }, wait);
  }

  private show(pid: number, { id, tier, last }: Raised, column: HTMLElement, arena: boolean): void {
    document.querySelector(`.levelup[data-of="${pid}"]`)?.remove();
    const e = document.createElement('div'), at = column.getBoundingClientRect(), form = formName(id, tier), what = lineOf(id, tier, arena);
    e.className = `levelup${last ? ' last' : ''}`;
    e.dataset.of = String(pid);
    e.dataset.since = String(performance.now());
    e.style.cssText = `--c:${getComputedStyle(column).getPropertyValue('--c')};left:${at.left}px;top:${at.top}px;width:${at.width}px;height:${at.height}px`;
    e.innerHTML = `<div class="burst"></div><div class="lift"><div class="turn"><em>${formIcon(id, below(tier))}</em><em>${formIcon(id, tier)}</em></div>
      <b>${levelName(id, tier)}</b>${form ? `<small>${form}</small>${purposeWord(id, tier)}` : ''}${what ? `<p>${what}</p>` : ''}</div>`;
    byId('shop').append(e);
    setTimeout(() => e.remove(), last ? STAY_LAST : STAY);
  }
}
