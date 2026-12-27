/** The experience of a weapon while it is played: a thin bar below its picture, gold once the shop has its next level. */
import { hasNext, progress } from './sim/learning';
import type { Player, Sim } from './sim/sim';

/** As the first thing in whatever stands for a weapon */
export const XP_BAR = '<i class="xp" hidden></i>';
/** Nobody learns anything in the arena and in the lab, nor with something out of a crate */
export function showXp(bar: HTMLElement, sim: Sim, p: Player, n: 0 | 1): void {
  const w = p.weapons[n], far = progress(w);
  bar.hidden = !!sim.arena || !!sim.lab || !!p.aside || !hasNext(w);
  bar.classList.toggle('full', far >= 1);
  const to = far.toFixed(2);
  if (bar.dataset.far !== to) { bar.dataset.far = to; bar.style.setProperty('--far', to); }
}
