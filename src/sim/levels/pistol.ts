/** Pistol: Last Word or Elbow Room, Tapper or Fan Fire, The Judge. See docs/levels.md. */
import { capacity, levelPower, weaponAt, type WeaponId } from '../content';
import { rungOf, tierIn } from '../rung';
import type { Player, Sim } from '../sim';
import { SOURCES } from '../tally';
import { mark, show, splash, unmark } from './toolbox';
import type { Strike, WeaponLevels } from './types';

/** Bits of Strike.mode: the Last Word, a shot of Fan Fire, the last round of The Judge */
export const LAST = 1, FAN = 4, VERDICT = 16;
/** Kinds of its form events */
export const PISTOL = { crack: 1, pass: 2, shove: 3 } as const;

/** What the Last Word does: factors on the damage and the knock, how many it goes through, and the damage in the hand of The Judge */
const WORD = { damage: 3.5, knock: 4, pierce: 3, duel: 2, late: 2.6 };
/** Elbow Room: how far it reaches, and it takes this share of the magazine to have been fired. damage: compared with a shot. */
export const ELBOW = { r: 95, spent: 0.5, damage: 0.8, knock: 420, stun: 0.45, duel: 0.5 };
/** The third hit on the same zombie, no longer than this apart: extra damage for it, and for everybody around */
const TAP = { hits: 3, seconds: 2.5, extra: 0.6, around: 0.5, r: 60 };
/** Fan Fire: from this share of the magazine on, so many bullets this far apart, each with its share of the damage, and how fast */
const FANNED = { from: 0.5, pellets: 3, apart: 0.17, share: 0.5, duel: 0.35, rate: 2, recoil: 0.5 };
/** The Judge moves on to the next one this far away, so many times, and with the last round */
const JUDGE = { range: 220, passes: 1, last: 3 };

/** Counts for whoever never has to reload: they have a last round as well, after as many shots. Both forms of level II begin with it. */
const count = ({ p, slot, def, left: n }: Strike): void => { if (!n) p.beat[slot] = (p.beat[slot] + 1) % def.capacity!; };
/** Rounds until the magazine is empty, this one included, once it has been counted */
const left = ({ p, slot, def, left: n }: Strike): number => n || (p.beat[slot] ? def.capacity! - p.beat[slot] + 1 : 1);

function shove(sim: Sim, p: Player, rung: number): void {
  const { x, y, id: by } = p, { damage } = weaponAt('pistol', rung);
  show(sim, 'pistol', rung, PISTOL.shove, { x, y, player: by, seen: true });
  splash(sim, { of: 'pistol', by, x, y, r: ELBOW.r, dmg: sim.damageOf(p, damage * levelPower('pistol', rung) * ELBOW.damage, 'ranged'), knock: ELBOW.knock, stun: ELBOW.stun, fade: 0, duel: ELBOW.duel });
}

export const weapons: Partial<Record<WeaponId, WeaponLevels>> = {
  pistol: {
    levels: [
      {},
      {
        stats: { range: 380 }, power: 1.1,
        attack(s) {
          count(s);
          if (left(s) === 1) s.mode |= LAST;
        },
        shape(s) {
          if (!(s.mode & LAST)) return;
          const damage = tierIn(s.tier) < 4 ? WORD.damage : WORD.late;
          s.boost *= s.sim.arena ? Math.min(damage, WORD.duel) : damage;
          s.def.knock *= WORD.knock;
          s.def.pierce! += WORD.pierce;
        },
        or: {
          power: 1.16,
          reloads(sim, p, slot, had) {
            const rung = rungOf(p.weapons[slot]);
            if (had <= capacity('pistol', rung) * (1 - ELBOW.spent)) shove(sim, p, rung);
          },
          attack(s) {
            count(s);
            if (!s.left && left(s) === 1) shove(s.sim, s.p, s.tier);
          },
        },
      },
      {
        stats: { range: 420 }, power: [1.17, 1.27],
        hit(sim, b, z, dead) {
          if (dead || mark(sim, z, sim.bowner[b]!, 'pistol', TAP.seconds) < TAP.hits) return false;
          const x = sim.zx[z]!, y = sim.zy[z]!, by = sim.bowner[b]!, dmg = sim.bdmg[b]! * TAP.extra;
          unmark(sim, z);
          show(sim, 'pistol', sim.blevel[b]!, PISTOL.crack, { x, y, player: by });
          sim.hurtZombie(z, dmg, 1, 0, by, false, false, sim.bsource[b]!);
          splash(sim, { of: 'pistol', by, x, y, r: TAP.r, dmg: dmg * TAP.around, skip: sim.zid[z], duel: 0 });
          return false;
        },
        or: {
          power: [0.93, 1.05],
          rate(p, slot) {
            const size = capacity('pistol', rungOf(p.weapons[slot])), now = p.stats.endless > 0 ? size - p.beat[slot] : p.ammo[slot];
            return now <= size * FANNED.from ? FANNED.rate : 1;
          },
          attack(s) { if (left(s) <= s.def.capacity! * FANNED.from) s.mode |= FAN; },
          shape(s) {
            if (!(s.mode & FAN)) return;
            s.def.pellets = FANNED.pellets; s.def.fan = FANNED.apart; s.def.recoil! *= FANNED.recoil;
            s.boost *= s.sim.arena ? FANNED.duel : FANNED.share;
          },
        },
      },
      {
        stats: { range: 460, capacity: 6, cooldown: 0.52, reload: 1.6, knock: 220, recoil: 150, speed: 1050 }, power: [2.35, 2.35, 1.95, 2.15],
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
