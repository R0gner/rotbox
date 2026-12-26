import { Z_BLOATER, Z_BRUTE, Z_EGG, isBoss, ZOMBIES, weapon, type AbilityId, type ItemId, type WeaponId } from '../../../src/sim/content';
import { WORLD_H, WORLD_W } from '../../../src/sim/map';
import { botShop } from '../../../src/sim/bot';
import { BTN_ABILITY1, BTN_ABILITY2, BTN_PRIMARY, angleDiff, type Sim } from '../../../src/sim/sim';
import type { Decision, Strategy } from '../types';

interface Skill {
  /** Distance to keep from ordinary zombies */
  keep: number;
  /** Sees charges, acid and explosions coming */
  dodges: boolean;
  /** Moves so that a zombie lines up with one of the 8 aiming directions */
  linesUp: boolean;
  aimsAuto: boolean;
}

/** Seconds a decision looks ahead: reaction plus half a decision */
const AHEAD = 0.3;
const EIGHTH = Math.PI / 4;
const offGrid = (a: number) => Math.abs(angleDiff(a, Math.round(a / EIGHTH) * EIGHTH));
/** Distance of a point from a ray, a large number behind its start or past its end */
function fromRay(px: number, py: number, x: number, y: number, a: number, length: number): number {
  const dx = px - x, dy = py - y, along = dx * Math.cos(a) + dy * Math.sin(a);
  return along < 0 || along > length ? 1e9 : Math.abs(dy * Math.cos(a) - dx * Math.sin(a));
}

function seen(sim: Sim) {
  const p = sim.players[0]!, list: { x: number; y: number; d: number; type: number; i: number; los: boolean }[] = [];
  for (let i = 0; i < sim.zn; i++) {
    if (sim.zhp[i]! <= 0) continue;
    const dx = p.x - sim.zx[i]!, dy = p.y - sim.zy[i]!, d = Math.hypot(dx, dy) || 1, step = sim.zrise[i]! > 0 || sim.zstate[i]! > 0 ? 0 : Math.min(d, sim.zspd[i]! * AHEAD);
    const x = sim.zx[i]! + (dx / d) * step, y = sim.zy[i]! + (dy / d) * step;
    list.push({ x, y, d, type: sim.ztype[i]!, i, los: d < 700 && sim.map.lineOfSight(p.x, p.y, x, y) });
  }
  return list.sort((a, b) => a.d - b.d);
}

/** How unpleasant a spot would be, lower is better */
function danger(sim: Sim, zs: ReturnType<typeof seen>, x: number, y: number, k: Skill): number {
  let bad = 0;
  for (const z of zs) {
    const d = Math.hypot(z.x - x, z.y - y) - ZOMBIES[z.type]!.radius, keep = z.type === Z_EGG ? 0 : isBoss(z.type) ? 420 : z.type === Z_BRUTE ? 300 : z.type === Z_BLOATER ? k.keep * 1.1 : k.keep;
    if (d < keep) bad += (1 - d / keep) ** 2 * (z.type >= Z_BRUTE ? 2.5 : 1);
    if (d < 45) bad += 4;
    if (k.dodges && sim.zstate[z.i]! > 0 && fromRay(x, y, z.x, z.y, sim.zrot[z.i]!, 420) < ZOMBIES[z.type]!.radius + 30) bad += 5;
  }
  if (k.dodges) {
    for (const s of sim.shots) if (fromRay(x, y, s.x, s.y, Math.atan2(s.vy, s.vx), 230) < 34) bad += 2;
    for (const f of sim.fuses) if (Math.hypot(f.x - x, f.y - y) < f.r + 25) bad += 3;
  }
  // Corners and walls are traps
  const wx = Math.min(x, WORLD_W - x), wy = Math.min(y, WORLD_H - y);
  bad += Math.max(0, 1 - wx / 330) ** 2 * 1.6 + Math.max(0, 1 - wy / 330) ** 2 * 1.6;
  return bad;
}

function walk(sim: Sim, zs: ReturnType<typeof seen>, k: Skill): { x: number; y: number; bad: number } {
  const p = sim.players[0]!, near = zs.find((z) => z.los && z.d < 520);
  let coin: { x: number; y: number } | undefined, cd = 420;
  for (const c of sim.coins) { const d = Math.hypot(c.x - p.x, c.y - p.y); if (d < cd && !c.pull) { cd = d; coin = c; } }
  let best = { x: 0, y: 0, bad: 1e9 };
  for (let n = 0; n <= 16; n++) {
    const a = (n / 16) * Math.PI * 2, go = n < 16 ? 1 : 0, ux = Math.cos(a) * go, uy = Math.sin(a) * go;
    if (go && !sim.map.lineOfSight(p.x, p.y, p.x + ux * 75, p.y + uy * 75)) continue;
    let bad = 0;
    for (const reach of [60, 130]) bad += danger(sim, zs, p.x + ux * reach, p.y + uy * reach, k);
    if (go && sim.barrels.some((b) => Math.hypot(b.x - p.x - ux * 45, b.y - p.y - uy * 45) < 35)) bad += 1;
    if (coin) bad -= 0.25 * ((coin.x - p.x) * ux + (coin.y - p.y) * uy) / cd;
    if (k.linesUp && near) bad += 0.5 * offGrid(Math.atan2(near.y - p.y - uy * 40, near.x - p.x - ux * 40));
    if (!zs.some((z) => z.d < 480) && zs[0]) bad -= 0.2 * ((zs[0].x - p.x) * ux + (zs[0].y - p.y) * uy) / zs[0].d;
    if (bad < best.bad) best = { x: ux, y: uy, bad };
  }
  return best;
}

type Want = WeaponId | AbilityId | ItemId;
const WANTS: Want[] = ['exo', 'vest', 'plate', 'heart', 'leech', 'gunpowder', 'sniper', 'energy', 'plaster', 'steak', 'scope', 'coffee', 'apbullets', 'glass', 'dice', 'watch', 'brain'];

function shop(sim: Sim, main: readonly WeaponId[]): void {
  const p = sim.players[0]!;
  for (let guard = 0; guard < 60; guard++) {
    if (p.hp < p.stats.maxHp * 0.75 && sim.buy(0, 0)) continue;
    let pick = -1, best = 1e9;
    const mine = main.indexOf(p.weapons[0].id);
    p.offers.forEach((o, i) => {
      if (o.kind === 'medkit' || o.sold || o.price > p.money) return;
      let rank = WANTS.indexOf(o.id);
      if (o.kind === 'weapon') { const at = main.indexOf(o.id); rank = at >= 0 && (mine < 0 || at <= mine) ? -1 : -9; }
      if (rank > -9 && (o.kind === 'weapon' ? rank === -1 : rank >= 0) && rank < best) { best = rank; pick = i; }
    });
    if (pick >= 0) { if (!sim.buy(0, pick, 0)) break; continue; }
    if (p.money < sim.rerollPrice(p) * 3 || !sim.reroll(0)) break;
  }
}

const player = (name: string, idea: string, k: Skill, buy: (sim: Sim) => void): Strategy => ({
  name, idea, autoAim: k.aimsAuto,
  create: () => ({
    decide(sim): Decision {
      const p = sim.players[0]!, zs = seen(sim), m = walk(sim, zs, k), def = weapon(p.weapons[0].id);
      const ax = p.x + m.x * 200 * AHEAD, ay = p.y + m.y * 200 * AHEAD, range = Math.min(def.range! * 0.95, 640);
      // The best shot: close and lined up, otherwise at least something in roughly the right direction
      let aim: number | undefined, score = 1e9;
      for (const z of zs) {
        const d = Math.hypot(z.x - ax, z.y - ay), a = Math.atan2(z.y - ay, z.x - ax), off = offGrid(a), width = Math.atan2(ZOMBIES[z.type]!.radius, d);
        if (d > range || !z.los || sim.zrise[z.i]! > 0.2) continue;
        const s = d + (off < 0.13 + width ? 0 : 400);
        if (s < score) { score = s; aim = a; }
      }
      const hit = aim !== undefined && score < 400 + range;
      let buttons = hit ? BTN_PRIMARY : 0;
      const close = zs.filter((z) => z.d < 100 && sim.zrise[z.i]! <= 0).length;
      const lined = aim === undefined ? 0 : zs.filter((z) => Math.hypot(z.x - ax - Math.cos(aim!) * 200, z.y - ay - Math.sin(aim!) * 200) < 120).length;
      p.abilities.forEach((a, i) => {
        const use = a.id === 'dash' ? m.bad > 4 || close >= 2 : a.id === 'grenade' ? lined >= 3 || (lined > 0 && zs.some((z) => z.type >= Z_BRUTE && z.d < 330)) : close >= 2;
        if (use) buttons |= i ? BTN_ABILITY2 : BTN_ABILITY1;
      });
      return { mx: m.x, my: m.y, aim: k.aimsAuto && score > 400 ? undefined : aim, buttons };
    },
    shop: buy,
  }),
});

const strategies: Strategy[] = [
  player('ref-skilled', 'Keep distance, line zombies up with the 8 aiming directions, dodge charges and acid, collect coins, buy defence first and one good gun.',
    { keep: 240, dodges: true, linesUp: true, aimsAuto: false }, (sim) => shop(sim, ['rifle'])),
  player('ref-average', 'Keep some distance and shoot what is close, without dodging or lining up, and buy like the computer player.',
    { keep: 150, dodges: false, linesUp: false, aimsAuto: false }, (sim) => botShop(sim, 0)),
];
export default strategies;
