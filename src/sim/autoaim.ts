import { AUTO_AIM, Z_EGG } from './content';
import { TICK, angleDiff, type PlayerInput, type Sim } from './sim';
import { hypot } from './hypot';

/** onlyZombies: never helps against other players. sees: what is out of sight does not count, e.g. outside of the window */
export interface AimHelp { onlyZombies?: boolean; sees?: (x: number, y: number) => boolean }

/**
 * For scripted test players (tools/strategies) and as a help for those who play with their fingers, see touch.ts.
 * Everybody else aims on their own.
 * Turns a player towards the nearest visible enemy, with a delay and at a limited speed.
 * It fills in the aim of the input instead of being part of the simulation step: online, the server and the
 * prediction then see a normal aim and need to know nothing about zombies. One instance per player.
 */
export class AutoAim {
  private target = -1;
  private wait = 0;
  /** The direction it turns to */
  private goal = 0;

  constructor(private readonly how: AimHelp = {}) {}

  /** Call once per simulation step. Aiming by hand always wins, without a target the input stays as it is. */
  apply(sim: Sim, pid: number, input: PlayerInput, byHand: boolean): PlayerInput {
    const p = sim.players[pid];
    if (!p?.alive || byHand) { this.target = -1; return input; }
    let near = -1, best: number = AUTO_AIM.range, cur = -1, curDist = 0;
    let nearX = 0, nearY = 0, curX = 0, curY = 0;
    // Zombies go by their id, opponents by a negative number
    const consider = (id: number, x: number, y: number) => {
      const d = hypot(x - p.x, y - p.y), mine = id === this.target;
      if (d >= (mine ? AUTO_AIM.range : best) || this.how.sees?.(x, y) === false || !sim.map.lineOfSight(p.x, p.y, x, y)) return;
      if (mine) { cur = id; curDist = d; curX = x; curY = y; }
      if (d < best) { best = d; near = id; nearX = x; nearY = y; }
    };
    for (let i = 0; i < sim.zn; i++) if (sim.zhp[i]! > 0 && sim.zrise[i]! <= 0 && sim.ztype[i] !== Z_EGG) consider(sim.zid[i]!, sim.zx[i]!, sim.zy[i]!);
    if (!this.how.onlyZombies) for (const o of sim.players) if (o.alive && o.team !== p.team) consider(-2 - o.id, o.x, o.y);
    // A crate only when nobody else is there, or right next to it. It has no id, so its place stands for it.
    const free = near === -1;
    // The same goes for an egg, which has all the time in the world compared with whoever is already here
    for (let i = 0; i < sim.zn; i++) if (sim.ztype[i] === Z_EGG && sim.zhp[i]! > 0 && sim.zrise[i]! <= 0 && (free || hypot(sim.zx[i]! - p.x, sim.zy[i]! - p.y) < AUTO_AIM.crate)) consider(sim.zid[i]!, sim.zx[i]!, sim.zy[i]!);
    for (const c of sim.crates) if (free || hypot(c.x - p.x, c.y - p.y) < AUTO_AIM.crate) consider(-100 - Math.round(c.x + c.y * 4096), c.x, c.y);
    if (near === -1) { this.target = -1; return input; }
    // Stick with a target until another one is clearly closer, otherwise the aim jitters back and forth
    if (cur === -1 || best < curDist * 0.75 - 8) { cur = near; curX = nearX; curY = nearY; this.target = near; this.wait = AUTO_AIM.delay; }
    let face = p.face;
    this.wait -= TICK;
    this.goal = Math.atan2(curY - p.y, curX - p.x);
    if (this.wait <= 0) face = this.towards(face, 1);
    return { ...input, ax: Math.cos(face), ay: Math.sin(face) };
  }

  private towards(face: number, part: number): number {
    const max = AUTO_AIM.turn * TICK * part;
    return face + Math.max(-max, Math.min(max, angleDiff(this.goal, face)));
  }
  /** Where a player who looked there in the last step looks after this part of the next one: the picture does not have to wait for it. null: it does not help just now */
  ahead(face: number, part: number): number | null {
    if (this.target === -1) return null;
    return this.wait <= TICK ? this.towards(face, part) : face;
  }
}
