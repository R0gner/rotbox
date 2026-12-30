/**
 * The small picture of a form, as a scene: somebody with the real weapon and a few zombies, for about two seconds, again and again. Nothing is
 * drawn by hand. What a form shows follows from its purpose, `preview` of its entry in src/sim/levels changes that. No DOM and no Pixi in here,
 * the drawing is in src/previews.ts.
 */
import { BASE_STATS, DEFAULT_CHARACTER, ZOMBIES, ZONES, Z_BRUTE, Z_WALKER, levelPower, shockOf, trapPower, weapon, weaponAt, type CharacterId, type WeaponId } from './content';
import { shieldOf } from './kits/shield';
import { clearEnemies, openLab } from './lab';
import { entryOf } from './levels';
import type { Extras, Preview, Purpose } from './levels/types';
import { WORLD_H, WORLD_W } from './map';
import { Rng } from './rng';
import { climber, tierIn } from './rung';
import { BTN_PRIMARY, BTN_SECONDARY, PLAYER_RADIUS, Sim, TICK, type GameEvent, type Player } from './sim';

/** What a level of a weapon is for, in one word. null if nobody has said so. */
export const purposeOf = (id: WeaponId, rung: number): Purpose | null => entryOf(id, rung)?.purpose ?? null;

/** What shows best what a purpose means */
const USUAL: Record<Purpose, Preview> = {
  many: { who: 'crowd' }, one: { who: 'big' }, reach: { who: 'row' }, safe: { who: 'around' }, speed: { who: 'crowd' }, moment: { who: 'big' }, move: { who: 'crowd', walks: true },
};
const sceneOf = (id: WeaponId, rung: number): Required<Preview> => {
  const purpose = purposeOf(id, rung), near = ({ melee: 62, shield: 44, tool: id === 'trap' ? 48 : 110 } as Partial<Record<string, number>>)[weapon(id).kind] ?? 130;
  return { who: 'crowd', far: near, seconds: 2.4, after: 0, rounds: 0, walks: false, ahead: false, guard: 'taps', sturdy: 0, ...(purpose && USUAL[purpose]), ...entryOf(id, rung)?.preview };
};

/** Where they stand, seen from whoever holds the weapon and looks to the right. n: how far apart those in a row are */
const PLACES: Record<Extras, (far: number) => [number, number][]> = {
  crowd: (far) => [[far, 0], [far + 14, -38], [far + 14, 38], [far + 44, -18], [far + 44, 20], [far + 74, -44], [far + 76, 2], [far + 74, 44]],
  big: (far) => [[far + 12, 0]],
  row: (far) => [0, 1, 2, 3, 4].map((n) => [far + n * 42, 0]),
  around: () => Array.from({ length: 7 }, (_, n) => [Math.cos((n / 7) * Math.PI * 2) * 72, Math.sin((n / 7) * Math.PI * 2) * 72] as [number, number]),
};
/** Seconds of the weapon that one of them stands, and one that has to look big until the end */
const LASTS = { small: 0.6, big: 1.5 };
/** They come slower than in a wave, so that everything stays in the picture */
const PACE = 26;
/** What a picture that does not move waits for, the best first, and ticks from then on until it is seen best: something only this level shows, a special attack, a hit, or anything */
const MOMENTS = [['form', 7], ['mode', 5], ['hit', 7], ['any', 0]] as const;
/** No scene is narrower than this, otherwise everybody is a giant */
const NARROW = 230;
/** Shields. gap: this close to touching somebody a tap raises it. up, down: ticks of one that is let go again and again. answers: ticks after a block in which the sword strikes back, sooner it would keep everybody away. sturdy: how many cuts they last */
const GUARD = { gap: 3, up: 50, down: 26, answers: 20, sturdy: 9 };

/** One scene that starts over by itself, and goes the same way every time but for a step of a zombie. */
export class PreviewScene {
  readonly sim = new Sim(1, 1);
  readonly scene: Required<Preview>;
  /** Steps since it began, and the one that says most about the form */
  at = 0;
  readonly best: number;
  /** Bits of Strike.mode that belong to this level */
  private readonly bits: number;
  private readonly shield: boolean;
  private readonly tool: boolean;

  constructor(readonly id: WeaponId, readonly rung: number, char: CharacterId = DEFAULT_CHARACTER) {
    const { sim } = this, tier = tierIn(rung);
    this.scene = sceneOf(id, rung);
    this.bits = tier < 2 ? 0 : 3 << ((tier - 2) * 2);
    openLab(sim);
    sim.map.solid.fill(0);
    // A shield shows nothing without somebody who bites it, and only a knight can raise one
    this.shield = weapon(id).kind === 'shield';
    this.tool = weapon(id).kind === 'tool';
    sim.god = !this.shield;
    sim.players[0]!.char = this.shield ? 'knight' : id === 'trap' ? 'builder' : id === 'defib' ? 'medic' : char;
    this.begin();
    // It hardly differs from one time to the next, so once is enough to know when to look
    const seen = new Map<string, number>([['any', Math.round(this.steps / 2)]]);
    while (this.tick()) for (const e of sim.events) { const kind = this.kindOf(e); if (kind && !seen.has(kind)) seen.set(kind, this.at); }
    const [kind, later] = MOMENTS.find(([k]) => seen.has(k))!;
    this.best = Math.min(this.steps, seen.get(kind)! + later);
  }
  private get steps(): number { return Math.round(this.scene.seconds / TICK); }
  /** The best moment for a picture that does not move */
  get telling(): boolean { return this.at === this.best; }

  private get p(): Player { return this.sim.players[0]!; }

  /** Everything back to its place */
  begin(): void {
    const { sim, p, scene, id, rung } = this, dice = new Rng(7);
    sim.rng.next = () => dice.next();
    clearEnemies(sim);
    sim.lab!.frozen = false;
    sim.bn = 0; sim.units = []; sim.zones = []; sim.grenades = []; sim.coins = []; sim.due = [];
    this.held = 0;
    this.blocked = -99;
    // Its zombies must not be taken for those of the game: some looks remember them by their number. And with the same numbers they walk the same way.
    sim.internals = { ...sim.internals, nextId: 1e6 + rung * 1e4 };
    const x = scene.walks ? WORLD_W * 0.72 : WORLD_W / 2, y = WORLD_H * 0.27;
    Object.assign(p, sim.newPlayer(0, x, y, 0, p.char), { stats: { ...BASE_STATS }, abilities: p.abilities });
    p.weapons = this.shield ? [{ id: 'sword', tier: 1 }, { id, ...climber(rung) }] : [{ id, ...climber(rung) }, { id: 'bat', tier: 1 }];
    sim.fillWeapons(p);
    p.guard = shieldOf(p)?.max ?? 0;
    // One step without a button: at first all of them count as held
    this.step(0);
    if (this.shield) for (let n = 0; n < scene.after; n++) { p.raise = 1; p.invuln = 0; sim.hurtPlayer(p, 1, x + 30, y); }
    else for (let n = 0, ticks = 0; n < scene.after && ticks < 600; ticks++) if (this.step(this.trigger()).some((e) => (e.t === 'shot' || e.t === 'swing') && e.player === 0)) n++;
    for (let n = 0; n < 60 && p.weaponCd[0] > TICK; n++) this.step(0);
    if (scene.rounds) p.ammo[0] = scene.rounds;
    sim.bn = 0; sim.zones = []; sim.units = [];
    Object.assign(p, { x, y, px: x, py: y, kx: 0, ky: 0, face: 0 });
    if (this.shield) { p.raise = p.invuln = 0; p.guard = scene.rounds || shieldOf(p)!.max; }
    sim.lab!.frozen = scene.who === 'big' && !this.shield;
    this.place(x, y);
    this.at = 0;
  }

  private place(x: number, y: number): void {
    const { sim, scene, id, rung } = this, d = weaponAt(id, rung), big = scene.who === 'big';
    // Behind a shield they have to live until they have bitten a few times, although the sword of the other hand strikes back
    const hit = this.tool ? (id === 'trap' ? ZONES.spikes.damage * trapPower(rung) * 1.4 : shockOf(rung).damage) : d.damage * levelPower(id, rung) * (d.pellets ?? 1);
    const harm = this.shield ? weapon('sword').damage * GUARD.sturdy : this.tool ? hit : hit / (d.cooldown + (d.draw ?? 0));
    const hp = big ? harm * scene.seconds * LASTS.big : scene.sturdy ? hit * (scene.sturdy + 0.5) : harm * LASTS.small;
    for (const [dx, dy] of PLACES[scene.who](scene.far)) {
      sim.spawnZombie(big ? Z_BRUTE : Z_WALKER, x + dx, y + dy, 0);
      const i = sim.zn - 1;
      sim.zhp[i] = sim.zmax[i] = hp;
      sim.zspd[i] = scene.walks ? 150 : PACE;
      sim.zrot[i] = Math.atan2(-dy, -dx);
      sim.zcd[i] = 0.4 + (i % 3) * 0.3;
    }
    sim.events = [];
  }

  /** What whoever holds it does: they keep attacking, and let go of a string at the best moment */
  private trigger(): number {
    const { p, id, rung } = this;
    if (this.shield) return (this.at - this.blocked < GUARD.answers ? BTN_PRIMARY : 0) | (this.raises() ? BTN_SECONDARY : 0);
    // Tools act on a fresh press rather than a held button
    if (this.tool) return this.at % 12 === 1 ? BTN_PRIMARY : 0;
    if (!weaponAt(id, rung).draw) return BTN_PRIMARY;
    if (p.charge >= 1) this.held++; else this.held = 0;
    return this.held > 5 ? 0 : BTN_PRIMARY;
  }
  private held = 0;
  /** When something was blocked last */
  private blocked = -99;
  private raises(): boolean {
    const { sim, p, scene } = this;
    if (scene.guard === 'up') return true;
    if (scene.guard === 'lowers') return this.at % (GUARD.up + GUARD.down) < GUARD.up;
    let soon = false;
    sim.forNear(p.x, p.y, 70, (z, d) => { soon ||= d < ZOMBIES[sim.ztype[z]!]!.radius + PLAYER_RADIUS + GUARD.gap; });
    return soon && p.invuln < TICK * 4;
  }

  private step(buttons: number, walk = 0): readonly GameEvent[] {
    const { sim } = this;
    sim.events = [];
    sim.step([{ mx: walk, my: 0, ax: 1, ay: 0, buttons }]);
    if (sim.events.some((e) => e.t === 'block')) this.blocked = this.at;
    return sim.events;
  }

  /** One step of the game. What has happened is in sim.events. False: it has begun again. */
  tick(): boolean {
    if (this.at >= this.steps) { this.begin(); return false; }
    this.at++;
    // Nobody is there to pick them up
    this.sim.coins = [];
    if (this.shield) this.p.hp = this.p.stats.maxHp;
    this.step(this.trigger(), this.scene.walks ? -1 : this.scene.ahead ? 1 : 0);
    return true;
  }
  private kindOf(e: GameEvent): (typeof MOMENTS)[number][0] | null {
    if (e.t === 'form') return e.of === this.id && e.tier === this.rung ? 'form' : null;
    if (e.t === 'shot' || e.t === 'swing') return (e.mode ?? 0) & this.bits ? 'mode' : null;
    return e.t === 'hit' ? 'hit' : null;
  }
  /** The part of the world that has to be seen: from left to right, and the middle from top to bottom */
  get frame(): { left: number; right: number; y: number } {
    const { p, scene } = this, at = PLACES[scene.who](scene.far).map(([x]) => x), left = Math.min(-34, ...at.map((x) => x - 26)), right = Math.max(...at) + 30, more = Math.max(0, NARROW - right + left) / 2;
    return { left: p.x + left - more, right: p.x + right + more, y: p.y };
  }
}
