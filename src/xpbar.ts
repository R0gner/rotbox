/** The experience of a weapon or an ability while it is played: a thin bar below its picture, gold once the shop has its next level. */
import { gearAt, hasNext, progress, type Place } from './sim/learning';
import type { Player, Sim } from './sim/sim';

/** As the first thing in whatever stands for one of them */
export const XP_BAR = '<i class="xp" hidden></i>';
/** Nobody learns anything in the arena and in the lab, nor with a weapon out of a crate */
export function showXp(bar: HTMLElement, sim: Sim, p: Player, at: Place): void {
  const w = gearAt(p, at), far = progress(w);
  bar.hidden = !!sim.arena || !!sim.lab || (at < 2 && !!p.aside) || !hasNext(w);
  bar.classList.toggle('full', far >= 1);
  const to = far.toFixed(2);
  if (bar.dataset.far !== to) { bar.dataset.far = to; bar.style.setProperty('--far', to); }
}
