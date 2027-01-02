/**
 * Crates give a reason to go somewhere else for a while. Shot open, a weapon crate leaves a weapon that nobody knows until somebody
 * takes it, a medical crate leaves hearts. Some weapon crates come by plane, see supply.ts. Numbers in CRATES, PRIZES and WEAPONS in content.ts.
 *
 * Whoever holds a weapon out of a crate has it in both hands: `weapons` is that weapon twice, and everything of their own waits in
 * `aside`. It has no more than what is in it. After that, with the end of the wave and when they go down, the own weapons come back
 * as they were. Only the server swaps weapons, the prediction just fires what it finds.
 */
import { CRATES, MEDKIT_HEAL, PRIZES, PRIZE_CLASSES, capacity, hopping, medkitShare, waveSpawnSeconds, type PrizeClass, type WeaponId } from './content';
import { COLS, ROWS, TILE } from './map';
import { byPlane, callPlane, stepSupply } from './supply';
import { posts } from './generator';
import { BTN_ALL, PLAYER_RADIUS, TICK, type Player, type Sim } from './sim';
import { hypot } from './hypot';

export const CRATE_KINDS = ['weapon', 'medical', 'supply'] as const;
export type CrateKind = (typeof CRATE_KINDS)[number];
/** In the way like a barrel. life: seconds until it is gone, only for a supply drop */
export interface Crate { x: number; y: number; hp: number; kind: CrateKind; life?: number }
export const FIND_KINDS = ['prize', 'heart'] as const;
export type FindKind = (typeof FIND_KINDS)[number];
/** What a crate leaves on the ground. life: seconds until it is gone. good: a question mark that is no rubbish for sure, only the server knows */
export interface Find { x: number; y: number; kind: FindKind; life: number; good?: boolean }
/** A crate that is still to come, so many seconds from now */
export interface Arrival { kind: CrateKind; wait: number }

/** The own weapons of somebody who holds one out of a crate, and everything that belongs to them */
export type Aside = Pick<Player, 'weapons' | 'ammo' | 'reload' | 'reload2' | 'weaponCd' | 'beat' | 'active'>;
/** Where the own weapons are: usually in the hands */
export const ownArms = (p: Player): Aside => p.aside ?? p;

/** What a new wave brings. Not in the arena and not in the lab. */
export function planCrates(sim: Sim): void {
  endCrates(sim);
  if (sim.arena || sim.lab) return;
  const { rng, wave } = sim, long = waveSpawnSeconds(wave);
  sim.arrivals.push({ kind: 'weapon', wait: CRATES.first });
  if (wave >= CRATES.second.from) sim.arrivals.push({ kind: byPlane(sim) ? 'supply' : 'weapon', wait: long * CRATES.second.at });
  // Whether it really comes depends on how they are by then
  sim.arrivals.push({ kind: 'medical', wait: long * rng.range(...CRATES.medical.at) });
}

/** The wave is over: nothing stays behind, and everybody has their own weapons again */
export function endCrates(sim: Sim): void {
  sim.crates = [];
  sim.finds = [];
  sim.arrivals = [];
  sim.drop = null;
  for (const p of sim.players) {
    p.reel = 0;
    p.prize = null;
    takeBack(sim, p);
  }
}

/** Once per tick, never on a client */
export function stepCrates(sim: Sim): void {
  if (sim.phase !== 'wave') { endCrates(sim); return; }
  sim.arrivals = sim.arrivals.filter((a) => {
    if ((a.wait -= TICK) > 0) return true;
    if (a.kind === 'supply') { callPlane(sim); return false; }
    if (a.kind === 'weapon' || needed(sim)) land(sim, a.kind);
    return false;
  });
  stepSupply(sim);
  sim.crates = sim.crates.filter((c) => {
    if (c.hp > 0) return true;
    burst(sim, c);
    return false;
  });
  sim.finds = sim.finds.filter((f) => (f.life -= TICK) > 0 && !taken(sim, f));
  for (const p of sim.players) hold(sim, p);
}

/** In about every second wave, and rather when somebody is hurt */
function needed(sim: Sim): boolean {
  const worst = Math.max(0, ...sim.players.filter((p) => !p.gone && !p.team).map((p) => 1 - p.hp / p.stats.maxHp));
  return sim.rng.next() < CRATES.medical.chance + CRATES.medical.perHurt * worst;
}

function land(sim: Sim, kind: CrateKind): void {
  const at = farSpot(sim, CRATES.away);
  if (!at) return;
  sim.crates.push({ ...at, hp: CRATES.health, kind });
  sim.events.push({ t: 'crate', kind, ...at, open: false });
}
/** Whatever stands or lies on the field and needs its place for itself */
export const standing = (sim: Sim): { x: number; y: number }[] => [...sim.crates, ...sim.barrels, ...sim.finds, ...sim.units, ...posts(sim), ...(sim.drop ? [sim.drop] : [])];
/** Far from everybody. If there is no such place, a little closer. roomy: with nothing solid on any side */
export function farSpot(sim: Sim, away: number, roomy = false): { x: number; y: number } | null {
  const { rng, map } = sim, taken = standing(sim);
  const free = (c: number, r: number) => !map.solid[r * COLS + c] && !map.blocked[r * COLS + c];
  const around = (c: number, r: number) => [-1, 0, 1].every((y) => [-1, 0, 1].every((x) => free(c + x, r + y)));
  for (let tries = 0, far = away; tries < 80; tries++, far *= 0.97) {
    const c = rng.int(2, COLS - 3), r = rng.int(2, ROWS - 3), x = (c + 0.5) * TILE, y = (r + 0.5) * TILE;
    if (!(roomy ? around(c, r) : free(c, r)) || taken.some((o) => hypot(o.x - x, o.y - y) < TILE * 1.5)) continue;
    if (sim.players.some((p) => p.alive && hypot(p.x - x, p.y - y) < far) || sim.crates.some((o) => hypot(o.x - x, o.y - y) < far * 0.7)) continue;
    return { x, y };
  }
  return null;
}

function burst(sim: Sim, { x, y, kind }: Crate): void {
  sim.events.push({ t: 'crate', kind, x, y, open: true });
  if (kind !== 'medical') sim.finds.push({ x, y, kind: 'prize', life: CRATES.prizeLife, ...(kind === 'supply' && { good: true }) });
  if (kind === 'weapon') return;
  // Out of a supply drop one for everybody who is still in the run
  const a = sim.rng.range(0, Math.PI * 2), hearts = kind === 'supply' ? sim.headcount : CRATES.hearts;
  for (let n = 0; n < hearts; n++) {
    const to = a + (n / hearts) * Math.PI * 2;
    sim.map.collide(x + Math.cos(to) * CRATES.scatter, y + Math.sin(to) * CRATES.scatter, PLAYER_RADIUS);
    sim.finds.push({ x: sim.map.ox, y: sim.map.oy, kind: 'heart', life: CRATES.heartLife });
  }
}

/** Neither in the middle of a revival nor as a ghost, as bats or in the air */
export const reaching = (p: Player): boolean => p.alive && !p.team && p.mend <= 0 && p.form <= 0 && !hopping(p);

/** The closest one who can use it has it */
function taken(sim: Sim, f: Find): boolean {
  const away = (p: Player) => hypot(p.x - f.x, p.y - f.y);
  const p = sim.players.filter((o) => reaching(o) && away(o) <= CRATES.reach + PLAYER_RADIUS && (f.kind === 'heart' ? o.hp < o.stats.maxHp : o.reel <= 0)).sort((a, b) => away(a) - away(b))[0];
  if (!p) return false;
  if (f.kind === 'prize') {
    p.prize = draw(sim, p.stats.luck, !!f.good);
    p.reel = CRATES.reel;
    sim.events.push({ t: 'reel', player: p.id });
    return true;
  }
  const hp = p.hp;
  p.hp = Math.min(p.stats.maxHp, hp + p.stats.maxHp * CRATES.heal * (medkitShare(p.char) / MEDKIT_HEAL));
  p.round.medkit += p.hp - hp;
  sim.events.push({ t: 'healed', player: p.id, hp: p.hp - hp });
  return true;
}

/** Percent for every class of weapon. Luck moves a little from the bottom to the top. good: without the rubbish, the others stay as likely compared with each other */
export function prizeOdds(luck: number, good = false): Record<PrizeClass, number> {
  const { great, fine, rubbish } = CRATES.odds, more = Math.min(CRATES.luck.most, Math.max(-CRATES.luck.most, luck * CRATES.luck.share));
  const all = great + more + fine;
  return good ? { great: ((great + more) * 100) / all, fine: (fine * 100) / all, rubbish: 0 } : { great: great + more, fine, rubbish: rubbish - more };
}
function draw(sim: Sim, luck: number, good: boolean): WeaponId {
  const odds = prizeOdds(luck, good);
  let roll = sim.rng.next() * 100;
  const of = PRIZE_CLASSES.find((c) => (roll -= odds[c]) < 0) ?? 'fine';
  return sim.rng.pick(PRIZES[of]);
}

/** The reel over the head stops, or the weapon out of the crate is empty */
function hold(sim: Sim, p: Player): void {
  if (!p.alive) { p.reel = 0; p.prize = null; takeBack(sim, p); return; }
  if (p.reel > 0 && (p.reel = Math.max(0, p.reel - TICK)) === 0 && p.prize) {
    lend(sim, p, p.prize);
    p.prize = null;
  }
  stepLoan(sim, p);
}
/** Also in the lab: nothing left and the last shot is a moment ago */
export function stepLoan(sim: Sim, p: Player): void {
  if (p.aside && p.ammo[0] <= 0 && p.using < -CRATES.pause) takeBack(sim, p);
}

/** Puts a weapon out of a crate into both hands. What is in them already comes from a crate as well if there is something aside. */
export function lend(sim: Sim, p: Player, id: WeaponId): void {
  const { weapons, ammo, reload, reload2, weaponCd, beat, active } = p;
  p.aside ??= { weapons, ammo, reload, reload2, weaponCd, beat, active };
  Object.assign(p, { weapons: [{ id, tier: 1 }, { id, tier: 1 }], ammo: [capacity(id), 0], reload: 0, reload2: 0, weaponCd: [0, 0], beat: [0, 0], active: 0, charge: 0, swap: 0.1 });
  sim.events.push({ t: 'prize', player: p.id, weapon: id });
}

export function takeBack(sim: Sim, p: Player): void {
  if (!p.aside) return;
  Object.assign(p, p.aside, { aside: null, charge: 0, swap: 0.1 });
  // Whoever still holds the button down does not empty the own gun by accident
  p.buttons = BTN_ALL;
  sim.events.push({ t: 'spent', player: p.id });
}
