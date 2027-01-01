import { Room, type Link } from '../../server/room';
import { CHARACTERS, ITEMS, MAX_ABILITY_TIER, MAX_WEAPON_TIER, WEAPONS, fits, type CharacterId, type ItemId, type WeaponId } from '../../src/sim/content';
import { burning, isFiery } from '../../src/sim/benefit';
import { formsOf, takeForm } from '../../src/sim/forms';
import { Rng } from '../../src/sim/rng';

const link: Link = { backlog: 0, send: () => {} };
const cast = Object.keys(CHARACTERS) as CharacterId[], weapons = Object.keys(WEAPONS) as WeaponId[], all = (Object.keys(ITEMS) as ItemId[]).filter((id) => !isFiery(id)), fiery = (Object.keys(ITEMS) as ItemId[]).filter(isFiery);

/** A person who stands still and computer players, three unless `team` says more, all of them with weapons, levels and items as they could have them by this wave. first: everything is of level I */
export function room(seed: number, wave: number, mode: 'waves' | 'arena' = 'waves', first = false, team = 4): Room {
  const rng = new Rng(seed), r = new Room(() => seed), char = (k: number) => cast[(seed * 4 + k) % cast.length]!;
  const m = r.join(link, 'a', 1, [char(0)], []) as Room['members'][number];
  r.message(m, { t: 'settings', settings: { mode, rounds: 7, friendlyFire: seed % 2 === 0, bots: Array.from({ length: team - 1 }, (_, k) => k + 1).map((k) => ({ char: char(k), skill: 'hard' })) } } as Parameters<Room['message']>[1]);
  r.message(m, { t: 'start' });
  const sim = r.sim!;
  sim.god = true;
  sim.endless = true;
  if (mode === 'arena') return r;
  for (const p of sim.players) {
    for (let k = 0; k < Math.min(80, wave * 2); k++) sim.giveItem(p, rng.pick(all));
    for (const slot of [0, 1] as const) {
      const id = rng.pick(weapons.filter((w) => fits(p.char, slot, w))), tier = first ? 1 : rng.int(1, MAX_WEAPON_TIER);
      p.weapons[slot] = { xp: 0, ...takeForm({ id, tier }, rng.pick(formsOf(id, tier))) };
    }
    for (const a of p.abilities) a.tier = first ? 1 : rng.int(1, MAX_ABILITY_TIER);
    // By what they carry, as the shop has them
    for (let k = 0; k < Math.min(8, wave / 2) && burning(p).length; k++) sim.giveItem(p, fiery[(seed + k) % fiery.length]!);
  }
  sim.wave = wave - 1;
  sim.startWave();
  return r;
}
/** As many zombies as items can bring into one wave of six players: a good part of them lies dead, with coins where they fell */
export function crowded(seed: number, wave: number): Room {
  const r = room(seed, wave, 'waves', false, 6), sim = r.sim!;
  for (const p of sim.players) for (const id of ['megaphone', 'megaphone', 'bell', 'soup', 'hourglass', 'tooth', 'socks'] as const) sim.giveItem(p, id);
  sim.zn = 0;
  sim.wave = wave - 1;
  sim.startWave();
  return r;
}
export const go = (r: Room, ticks: number) => { for (let i = 0; i < ticks && r.sim; i++) { for (const m of r.members) m.idle = 0; r.tick(); } };
export const seed = () => 1;
