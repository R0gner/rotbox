/** Pistol: Last Word or Elbow Room, Twin Fangs or Peacock, The Judge. See docs/levels.md. */
import { levelPower, weaponAt, type WeaponId } from '../content';
import { rungOf, tierIn } from '../rung';
import type { Player, Sim } from '../sim';
import { SOURCES } from '../tally';
import { SHAKEN } from './limits';
import { show, splash } from './toolbox';
import type { Strike, WeaponLevels } from './types';

/** Bits of Strike.mode: the last round, two bullets in a row, a fan, the last round of The Judge */
export const LAST = 1, DOUBLE = 4, FAN = 8, VERDICT = 16;
/** Kinds of its form events */
export const PISTOL = { pass: 2, shove: 3 } as const;

/** The last round: factor on the damage, in the arena, and in the hand of The Judge */
export const FINAL = { damage: 5, duel: 2, late: 2.6 };
/** Elbow Room: how far it reaches. damage: compared with a shot. */
export const SHOVE = { r: 95, damage: 0.8, knock: 420, stun: 0.45, duel: 0.5 };
/** Twin Fangs: how far the second bullet is behind the first one, and the share of the damage that each of them has */
export const TWICE = { behind: 26, share: 0.65 };
/** Peacock: so many bullets this far apart, each with its share of the damage */
export const FANNED = { pellets: 3, apart: 0.17, share: 0.5, duel: 0.4 };
/** The Judge moves on to the next one this far away, so many times, and with the last round */
const JUDGE = { range: 220, passes: 1, last: 3 };

/** Counts for whoever never has to reload: they have a last round as well, after as many shots. Both forms of level II begin with it. */
const count = ({ p, slot, def, left: n }: Strike): void => { if (!n) p.beat[slot] = (p.beat[slot] + 1) % def.capacity!; };
/** Rounds until the magazine is empty, this one included, once it has been counted */
const left = ({ p, slot, def, left: n }: Strike): number => n || (p.beat[slot] ? def.capacity! - p.beat[slot] + 1 : 1);

function shove(sim: Sim, p: Player, rung: number): void {
  const { x, y, id: by } = p, { damage } = weaponAt('pistol', rung);
  show(sim, 'pistol', rung, PISTOL.shove, { x, y, player: by, seen: true });
  splash(sim, { of: 'pistol', by, x, y, r: SHOVE.r, dmg: sim.damageOf(p, damage * levelPower('pistol', rung) * SHOVE.damage, 'ranged'), knock: SHOVE.knock, stun: SHOVE.stun, fade: 0, duel: SHOVE.duel });
}

export const weapons: Partial<Record<WeaponId, WeaponLevels>> = {
  pistol: {
    levels: [
      {},
      {
        purpose: 'one', preview: { rounds: 3 },
        facts: { often: 'last', hit: FINAL.damage }, duel: { hit: FINAL.duel },
        stats: { range: 380 }, power: 1.36,
        attack(s) {
          count(s);
          if (left(s) === 1) s.mode |= LAST;
        },
        shape(s) {
          if (!(s.mode & LAST)) return;
          const damage = tierIn(s.tier) < 4 ? FINAL.damage : FINAL.late;
          s.boost *= s.sim.arena ? Math.min(damage, FINAL.duel) : damage;
        },
        or: {
          purpose: 'safe', preview: { rounds: 2 },
          facts: { often: 'reload', extra: [1, SHOVE.damage], radius: SHOVE.r, stun: SHOVE.stun, bosses: SHOVE.stun * SHAKEN.boss }, duel: { extra: [1, SHOVE.damage * SHOVE.duel] },
          power: 1.16,
          reloads(sim, p, slot) { shove(sim, p, rungOf(p.weapons[slot])); },
          attack(s) {
            count(s);
            if (!s.left && left(s) === 1) shove(s.sim, s.p, s.tier);
          },
        },
      },
      {
        purpose: 'one', facts: { often: 1, shots: 2, hit: TWICE.share },
        stats: { range: 420 }, power: [1.08, 1.2],
        attack(s) { s.mode |= DOUBLE; },
        shape(s) {
          if (!(s.mode & DOUBLE)) return;
          s.def.pellets = 2; s.def.behind = TWICE.behind;
          s.boost *= TWICE.share;
        },
        or: {
          purpose: 'many', facts: { often: 1, shots: FANNED.pellets, hit: FANNED.share }, duel: { hit: FANNED.duel },
          power: [1.05, 1.05],
          attack(s) { s.mode |= FAN; },
          shape(s) {
            if (!(s.mode & FAN)) return;
            s.def.pellets = FANNED.pellets; s.def.fan = FANNED.apart;
            s.boost *= s.sim.arena ? FANNED.duel : FANNED.share;
          },
        },
      },
      {
        purpose: 'many', facts: { often: 'kill', passes: JUDGE.passes, passesLast: JUDGE.last, reach: JUDGE.range }, duel: { often: null, passes: null, passesLast: null, reach: null },
        stats: { range: 460, capacity: 6, cooldown: 0.52, reload: 1.6, knock: 220, recoil: 150, speed: 1050 }, power: [2.1, 2.3, 1.85, 2.05],
        attack(s) { if (left(s) === 1) s.mode |= VERDICT; },
        // Whoever dies to it passes the bullet on
        hit(sim, b, z, dead) {
          const most = sim.bmode[b]! & VERDICT ? JUDGE.last : JUDGE.passes;
          if (!dead || sim.arena || sim.bcount[b]! >= most || !sim.ricochet(b, sim.bx[b]!, sim.by[b]!, JUDGE.range)) return false;
          sim.bcount[b]!++;
          show(sim, 'pistol', sim.blevel[b]!, PISTOL.pass, { x: sim.zx[z]!, y: sim.zy[z]!, a: Math.atan2(sim.bvy[b]!, sim.bvx[b]!), n: sim.bcount[b]!, player: sim.bowner[b]! });
          return true;
        },
      },
    ],
    // Clients cannot know who dies, so the way after a kill is a bullet of its own there
    replay(sim, e) {
      if (e.kind === PISTOL.pass) sim.spawnBullet(e.x, e.y, e.a, 1050, 0.2, 0, 0, 0, 0, Math.max(0, e.player), false, false, SOURCES.indexOf('pistol'), e.tier, VERDICT);
    },
  },
};
