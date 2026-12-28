/**
 * Two levels of one way must not share what they keep: neither the same bits of p.beat, nor bits of Strike.mode that belong to
 * another level, nor the marks on a zombie. This plays a way and writes down which level changes what, so that nobody has to
 * find out by hand that the counter of one form jumps as soon as the other one is there as well.
 */
import { join, levelsOf, rulesOf } from '../../../src/sim/levels';
import type { Strike, WeaponRules } from '../../../src/sim/levels/types';
import { wayTo } from '../../../src/sim/rung';
import { Rng } from '../../../src/sim/rng';
import { weapon, type CharacterId, type WeaponId } from '../../../src/sim/content';
import { shieldOf } from '../../../src/sim/kits/shield';
import { BTN_PRIMARY, BTN_RELOAD, BTN_SECONDARY, type PlayerInput } from '../../../src/sim/sim';
import { scene } from './scene';

type Hook = (...of: unknown[]) => unknown;
/** Bits of the mode a level may set. Level I may set none. */
const MODES = [0, 1 | 2, 4 | 8, 16 | 32];

/** What the levels of a way get wrong, in words. way: something else than what the weapon has, for the test of the check itself */
export function clashes(char: CharacterId, id: WeaponId, rung: number, way: readonly WeaponRules[] = wayTo<WeaponRules>(levelsOf(id) as readonly WeaponRules[], rung), seconds = 40): string[] {
  const s = scene(char, { weapon: [id, rung] }), { sim, p } = s, rng = new Rng(9);
  // A shield does nothing without bites, and strikes back with the other hand
  const shield = weapon(id).kind === 'shield', tool = weapon(id).kind === 'tool', slot = shield ? 1 : 0;
  if (shield) { p.weapons = [{ id: 'sword', tier: 1 }, p.weapons[0]]; sim.fillWeapons(p); sim.god = false; p.guard = shieldOf(p)!.max; }
  p.stats.endless = 0;
  const beats = way.map(() => 0), modes = way.map(() => 0), marks = way.map(() => false);
  let hits = 0, blocks = 0;
  const hurt = sim.hurtZombie.bind(sim);
  sim.hurtZombie = (...of) => { hits++; return hurt(...of); };
  // What a hook inside of another one has done is not the doing of the outer one
  let inside = { beat: 0, marks: false };
  const watch = (hook: Hook, n: number): Hook => (...of) => {
    const strike = of[0] !== sim ? (of[0] as Strike) : null, beat = p.beat[slot], mode = strike?.mode ?? 0, had = sim.zmark.slice(0, sim.zn), before = inside;
    inside = { beat: 0, marks: false };
    const back = hook(...of), changed = (beat ^ p.beat[slot]) & ~inside.beat, marked = had.length === sim.zn && had.some((m, i) => m !== sim.zmark[i]);
    beats[n]! |= changed;
    if (strike) modes[n]! |= mode ^ strike.mode;
    if (marked && !inside.marks) marks[n] = true;
    inside = { beat: before.beat | changed | inside.beat, marks: before.marks || marked };
    return back;
  };
  const watched = way.map((level, n) => Object.fromEntries(Object.entries(level).map(([k, v]) => [k, typeof v === 'function' ? watch(v as Hook, n) : v])) as WeaponRules);
  const rules = rulesOf(id, rung) as Record<string, unknown>, kept = { ...rules };
  for (const k of Object.keys(rules)) delete rules[k];
  Object.assign(rules, join(watched));
  try {
    let held = 0, input: PlayerInput = { mx: 0, my: 0, ax: 1, ay: 0, buttons: 0 };
    for (let n = 0; n < seconds * 60; n++) {
      // Whoever has fallen is replaced, by one who dies at once or one who lasts, and every second all of them stand ahead again
      if (sim.zn < 6) { s.dummy(p.x + (id === 'trap' ? 20 : 60), p.y, rng.next() < 0.5 ? 30 : 700); if (rng.next() < 0.5) sim.zstun[sim.zn - 1] = 0; }
      if (n % 60 === 0) for (let i = 0; i < sim.zn; i++) { const a = rng.range(-0.15, 0.15), far = id === 'trap' ? rng.range(0, 120) : rng.range(45, 260); sim.zx[i] = sim.zpx[i] = p.x + Math.cos(a) * far; sim.zy[i] = sim.zpy[i] = p.y + Math.sin(a) * far; }
      if (held-- <= 0) { held = 10 + rng.int(0, 60); input = { mx: rng.int(-1, 1), my: 0, ax: 1, ay: 0, buttons: rng.next() < 0.8 ? BTN_PRIMARY : rng.next() < 0.4 ? BTN_RELOAD : 0 }; }
      if (tool) input = { ...input, buttons: n % 12 === 0 ? BTN_PRIMARY : 0 };
      if (shield) {
        input.buttons = (input.buttons & ~BTN_RELOAD) | (held % 40 < 28 ? BTN_SECONDARY : 0);
        p.hp = p.stats.maxHp;
        if (n % 600 === 0) p.guard = shieldOf(p)!.max;
        // Sometimes right after it went up, sometimes later
        const z = n % 17 ? -1 : rng.int(1, sim.zn - 1);
        if (z > 0) { p.invuln = 0; sim.hurtPlayer(p, 10, sim.zx[z]!, sim.zy[z]!); blocks += sim.events.filter((e) => e.t === 'block').length; }
      }
      if (p.charge >= 1 && rng.next() < 0.1) input = { ...input, buttons: 0 };
      p.x = Math.min(1100, Math.max(700, p.x));
      sim.events = [];
      sim.step([input]);
    }
  } finally {
    for (const k of Object.keys(rules)) delete rules[k];
    Object.assign(rules, kept);
  }
  const wrong: string[] = [], at = (n: number) => `level ${n + 1}`;
  way.forEach((_, n) => {
    if (modes[n]! & ~MODES[n]!) wrong.push(`${id} ${rung}: ${at(n)} sets bits ${modes[n]! & ~MODES[n]!} of the mode, which are not its own`);
    for (let k = 0; k < n; k++) {
      if (beats[n]! & beats[k]!) wrong.push(`${id} ${rung}: ${at(k)} and ${at(n)} both change bits ${beats[n]! & beats[k]!} of beat`);
      if (marks[n] && marks[k]) wrong.push(`${id} ${rung}: ${at(k)} and ${at(n)} both mark zombies`);
    }
  });
  if (shield && blocks < seconds) wrong.push(`${id} ${rung}: only ${blocks} blocks, so next to nothing was checked`);
  if (hits < seconds) wrong.push(`${id} ${rung}: only ${hits} hits, so next to nothing was checked`);
  return wrong;
}
