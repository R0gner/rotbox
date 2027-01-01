/** Weapons and abilities as lists of labelled values. Shop, showcase and catalogue pick from the same lists. */
import { t } from './i18n';
import { mostPoles } from './sim/levels/livewire';
import { CALM } from './sim/levels/bullettime';
import { icon } from './icons';
import { coins, feedText, num } from './markup';
import { abilityEffect, meleeRange, shotRange, walkingSpeed, weaponDps, type Effect } from './measure';
import {
  ARENA, BASE_STATS, BURN, DUEL, LOOTER, Z_LOOTER, lootPurse, MAX_ABILITY_TIER, MAX_WEAPON_TIER, RECOIL, PACK, CROWDING, ZOMBIES, ZONES, abilityCooldown, bossesOf, firstWave, isBoss, stockOf, raiseMost, ringRate, reviveCooldown, reviveHealth, reviveSeconds, shockOf, throwDistance, trapPower, weapon, weaponAt, levelPower, stormPower,
  damageBoost, isPrize, type AbilityId, type Stats, type WeaponDef, type WeaponId, type ZoneDef,
} from './sim/content';
import { shieldStrength } from './sim/kits/shield';
import { toolWait } from './sim/tools';
import { percent, weaponPower } from './statinfo';
import { words } from './words';

/** A value for every tier. minor: only for lists with a lot of room */
/** raw: the plain number, where more or less of it is better. A new form can be worse in something. less: less is better */
export interface Value { label: string; at: (tier: number) => string; minor?: true; raw?: (tier: number) => number; less?: true }

export const seconds = (v: number) => t.shop.seconds(num(v, v < 1 ? 2 : 1));
export const degrees = (rad: number) => `${num((rad * 180) / Math.PI, 0)}°`;
const share = (v: number) => percent(t, v * 100);
/** Where one thing has a value and the other has none */
export const NONE = '–';
const change = (v: number) => `<span class="${v < 0 ? 'neg' : 'pos'}">${v > 0 ? '+' : ''}${share(v)}</span>`;
/** Damage at every tier with a decimal place if it starts small, otherwise as a whole number */
const amount = (first: number) => (v: number) => num(v, first < 10 ? 1 : 0);
const times = (n: number) => (n > 1 ? ` × ${n}` : '');
const list = (all: readonly (Value | false | undefined | 0 | '')[]): Value[] => all.filter((v): v is Value => !!v);

const TRAITS = ['seek', 'ricochet', 'returns', 'lob', 'pull', 'trail'] as const;
const traits = (d: WeaponDef, arena: boolean) => [...TRAITS.filter((k) => d[k]).map((k) => words(arena).catalogue.traits[k]), ...((d.recoil ?? 0) >= RECOIL.heavy ? [t.shop.kicks] : [])].join(', ');

function shieldValues(id: WeaponId, d: WeaponDef, stats: Stats, arena: boolean): Value[] {
  const v = t.catalogue.values;
  return list([
    { label: v.block, at: (n) => num(shieldStrength(id, n), 0), raw: (n) => shieldStrength(id, n) },
    d.spikes && !arena && { label: v.biters, at: (n) => num(weaponPower(id, n, stats).hit, 0), raw: (n) => weaponPower(id, n, stats).hit },
    { label: t.stats.knock, at: (n) => num(weaponAt(id, n).knock, 0), raw: (n) => weaponAt(id, n).knock, minor: true },
    { label: v.guard, at: (n) => degrees(weaponAt(id, n).arc!) },
    { label: v.raised, at: (n) => change(weaponAt(id, n).move - 1) },
  ]);
}

/** Damage per second of a spike trap to everybody on it */
export const trapDamage = (tier: number, stats: Stats): number => ZONES.spikes.damage * trapPower(tier) * damageBoost(stats.damage);

/** What only this tool has. Its supply or its cooldown comes by itself. through: in the arena, see shareOf */
const TOOL_VALUES: Partial<Record<WeaponId, (stats: Stats, through?: number) => Value[]>> = {
  trap: (stats, through) => {
    const v = t.catalogue.values, spikes = ZONES.spikes;
    return [
      { label: v.dps, at: (n) => num(trapDamage(n, stats) * (through ?? 1), 0), raw: (n) => trapDamage(n, stats) },
      { label: v.slow, at: () => share(spikes.slow * (through === undefined ? 1 : DUEL.slow)) },
      { label: v.crowding, at: () => `+${share(CROWDING.trap)}` },
      { label: v.radius, at: () => num(spikes.radius), minor: true },
    ];
  },
  // Nobody has friends to revive in the arena
  defib: (stats, through) => {
    const v = t.catalogue.values, part = through === undefined ? 1 : through * (ARENA.share.defib ?? 1);
    const stun = (n: number) => (through === undefined ? shockOf(n).stun : ARENA.shock * DUEL.stun);
    return [
      { label: t.stats.damage, at: (n) => num(shockOf(n).damage * damageBoost(stats.damage) * part, 0), raw: (n) => shockOf(n).damage },
      { label: v.targets, at: (n) => num(shockOf(n).targets), raw: (n) => shockOf(n).targets },
      { label: v.stun, at: (n) => seconds(stun(n)), raw: stun },
      { label: v.range, at: (n) => num(shockOf(n).reach), raw: (n) => shockOf(n).reach, minor: true },
      ...(through === undefined ? [
        { label: v.revive, at: (n: number) => seconds(reviveSeconds(n)), raw: reviveSeconds, less: true as const },
        { label: v.revived, at: (n: number) => share(reviveHealth(n)), raw: reviveHealth },
        { label: v.again, at: (n: number) => seconds(reviveCooldown(n, stats.cooldown)), raw: (n: number) => reviveCooldown(n, stats.cooldown), less: true as const },
      ] : []),
    ];
  },
};
function toolValues(id: WeaponId, d: WeaponDef, stats: Stats, through?: number): Value[] {
  const v = t.catalogue.values, wait = (n: number) => toolWait(id, n, stats.cooldown), waits = { at: (n: number) => seconds(wait(n)), raw: wait, less: true } as const;
  return list([
    !d.feed && { label: t.shop.cooldownName, ...waits },
    ...(TOOL_VALUES[id]?.(stats, through) ?? []),
    d.feed && { label: v.hoard, at: () => `${icon('ammo', d.feed!)}&nbsp;${t.feeds[d.feed!].amount(num(d.capacity!))}` },
    d.feed && { label: v.another, ...waits },
  ]);
}

/** Measured from the middle of the character */
export const rangeOf = (id: WeaponId, tier: number) => (weapon(id).kind === 'ranged' ? Math.round(shotRange(id, tier) / 10) * 10 : meleeRange(id, tier));

/** stats: those of whoever holds it. Without them the values are without items and critical hits. through: in the arena, see shareOf */
export function weaponValues(id: WeaponId, stats?: Stats, through?: number): Value[] {
  const d = weapon(id), v = t.catalogue.values, burn = BURN[id], ground = d.burst && (ZONES[d.burst] as ZoneDef), part = through ?? 1;
  if (d.kind === 'shield') return shieldValues(id, d, stats ?? BASE_STATS, through !== undefined);
  if (d.kind === 'tool') return toolValues(id, d, stats ?? BASE_STATS, through);
  const power = (n: number) => weaponPower(id, n, stats ?? BASE_STATS, part);
  const held = isPrize(id) ? BASE_STATS : stats ?? BASE_STATS, hot = part * damageBoost(held.damage) * damageBoost(held.fire);
  // A level can change any of the numbers, not only the damage
  const own = (n: number) => weaponAt(id, n), special = (n: number) => traits(own(n), through !== undefined);
  return list([
    { label: t.stats.damage, at: (n) => `${amount(d.damage * part)(power(n).hit)}${times(power(n).pellets)}`, raw: (n) => power(n).hit * power(n).pellets },
    { label: v.dps, at: (n) => num(stats ? power(n).dps : part * weaponDps(id, n), 0), raw: (n) => power(n).dps },
    d.feed && d.reload && { label: v.dpsReloading, at: (n) => num(part * weaponDps(id, n, true), 0), raw: (n) => weaponDps(id, n, true), minor: true },
    burn && { label: v.burning, at: (n) => num(hot * burn.dps * levelPower(id, n), 0), raw: (n) => levelPower(id, n) },
    ground && { label: v.ground, at: (n) => num(hot * ground.damage * levelPower(id, n), 0), raw: (n) => levelPower(id, n) },
    { label: v.rate, at: (n) => num(power(n).rate), raw: (n) => power(n).rate },
    d.draw && { label: v.draw, at: (n) => seconds(own(n).draw!) },
    { label: t.stats.knock, at: (n) => num(weaponAt(id, n).knock, 0), raw: (n) => weaponAt(id, n).knock, minor: true },
    d.feed ? { label: v.supply, at: (n) => feedText(own(n)) } : d.capacity && { label: v.supply, at: (n) => num(own(n).capacity!) },
    { label: v.range, at: (n) => num(rangeOf(id, n), 0), raw: (n) => rangeOf(id, n) },
    d.spread && { label: v.spread, at: (n) => `±${degrees(own(n).spread!)}`, minor: true },
    d.arc && { label: v.arc, at: (n) => degrees(own(n).arc!), minor: true },
    d.pierce && { label: t.stats.pierce, at: (n) => (own(n).pierce! >= 99 ? t.catalogue.all : num(own(n).pierce!)) },
    d.blast && { label: v.blast, at: (n) => num(own(n).blast!) },
    burn && { label: v.burns, at: () => seconds(burn.seconds), minor: true },
    ground && { label: v.groundTime, at: () => seconds(ground.life), minor: true },
    ground && ground.slow > 0 && { label: v.slow, at: () => share(ground.slow), minor: true },
    // Without a color: it says nothing about whether another weapon is better
    d.move !== 1 && { label: v.move, at: (n) => share(own(n).move) },
    special(MAX_WEAPON_TIER) && { label: v.special, at: (n) => special(n) || NONE },
  ]);
}

export const cooldownText = (id: AbilityId, tier: number, recharge = 0) => seconds(abilityCooldown(id, tier, recharge));
/** The waiting time as a value like the others, but with the recharge speed of whoever has it */
export const cooldownValue = (id: AbilityId, recharge: number): Value =>
  ({ label: stockOf(id, MAX_ABILITY_TIER) > 1 ? t.info.refill : t.shop.cooldownName, at: (n) => cooldownText(id, n, recharge), raw: (n) => abilityCooldown(id, n, recharge), less: true });

/** The same effect on other players. through: see shareOf */
function amongPlayers(id: AbilityId, tier: number, through: number): Effect {
  const e = abilityEffect(id, tier), part = through * (ARENA.share[id] ?? 1);
  const own: Partial<Effect> = {
    raise: { radius: 0, count: Math.min(raiseMost(tier), ARENA.graves[tier - 1]!.reduce((n, [, many]) => n + many, 0)) },
    taunt: { slow: DUEL.challenge },
    medpack: { mends: e.mends * PACK.self },
    sic: { seconds: Math.min(e.seconds, DUEL.hold), stun: DUEL.pounce },
    adrenaline: { radius: 0, seconds: ARENA.rush, lifeline: e.lifeline && ARENA.lifeline.health },
    bullettime: { seconds: CALM.duel.seconds, slow: CALM.duel.slow },
    storm: { weapons: stormPower(tier, true) * (ARENA.share.storm ?? 1) },
    pylon: { attackSpeed: ringRate(tier, true), reload: ringRate(tier, true), count: mostPoles(tier, true) },
    // What the barrel does is the same for everybody
    mine: { damage: 0 },
  }[id as string] ?? {};
  return { ...e, damage: e.damage * part, dps: e.dps * part, weapons: e.weapons * (ARENA.share[id] ?? 1), stun: Math.min(DUEL.stunMost, e.stun * DUEL.stun), slow: e.slow * DUEL.slow, window: 0, ...own };
}

/** Measured, without items and without the cooldown. The most important ones first. through: in the arena, see shareOf */
export function abilityValues(id: AbilityId, through?: number): Value[] {
  const effect = (n: number) => (through === undefined ? abilityEffect(id, n) : amongPlayers(id, n, through)), v = t.catalogue.values, first = effect(1);
  const shown = (key: keyof Effect, label: string, format: (x: number) => string, less?: true): Value | false => first[key] > 0 && { label, at: (n) => format(effect(n)[key]), raw: (n) => effect(n)[key], ...(less && { less }) };
  const whole = (x: number) => num(x, 0), more = (x: number) => change(x);
  return list([
    shown('mends', v.mends, whole),
    shown('stock', v.stock, whole),
    shown('throws', v.throws, whole),
    shown('builds', v.builds, seconds, true),
    first.damage > 0 && { label: t.stats.damage, at: (n) => `${amount(first.damage)(effect(n).damage)}${times(first.health ? 1 : effect(n).count)}`, raw: (n) => effect(n).damage * (first.health ? 1 : effect(n).count) },
    shown('weapons', v.weapons, share),
    shown('dps', v.dps, whole),
    first.health > 0 && effect(MAX_ABILITY_TIER).count > 1 && { label: v.count, at: (n) => whole(effect(n).count), raw: (n) => effect(n).count },
    shown('health', v.health, whole),
    Object.hasOwn(CROWDING, id) && { label: v.crowding, at: () => `+${share(CROWDING[id as keyof typeof CROWDING])}` },
    shown('seconds', v.duration, seconds),
    shown('window', v.window, seconds),
    shown('heal', v.heal, share),
    // The upper levels of adrenaline
    effect(MAX_ABILITY_TIER).lifeline > 0 && { label: v.lifeline, at: (n) => { const left = effect(n).lifeline; return left ? share(left) : t.catalogue.never; }, raw: (n) => effect(n).lifeline },
    shown('stun', v.stun, seconds),
    shown('radius', v.radius, whole),
    shown('distance', v.distance, whole),
    shown('range', v.range, whole),
    shown('slow', v.slow, share),
    shown('speed', t.stats.speed, more),
    shown('attackSpeed', t.stats.attackSpeed, more),
    shown('reload', v.reload, more),
    shown('armor', t.stats.armor, (x) => `+${whole(x)}`),
    shown('invulnerable', v.invulnerable, seconds),
    id === 'grenade' && { label: v.throwing, at: () => `${whole(throwDistance(0))}–${whole(throwDistance(1))}` },
  ]);
}

/** How many values say the most important: of adrenaline both what it does and the saved life, of the wall also how long it takes */
const MOST: Partial<Record<AbilityId, number>> = { adrenaline: 5, wall: 3 };
/** What a better tier improves besides the cooldown, just the most important */
export const growing = (id: AbilityId, through?: number, most = MOST[id] ?? 2): Value[] => abilityValues(id, through).filter((v) => v.at(1) !== v.at(MAX_ABILITY_TIER)).slice(0, most);

/** Of an enemy in the first wave, by its place in ZOMBIES */
export function enemyValues(i: number): Value[] {
  const v = t.catalogue.values, d = ZOMBIES[i]!;
  // Bosses have their own waves instead of a first one
  const waves = Array.from({ length: 50 }, (_, w) => w + 1).filter((w) => bossesOf(w).includes(i)).slice(0, 3);
  return [
    { label: v.health, at: () => num(d.hp, 0) },
    { label: t.stats.damage, at: () => num(d.damage) },
    { label: t.stats.speed, at: () => t.catalogue.ofYours(share(d.speed / walkingSpeed())) },
    { label: v.coins, at: () => coins(i === Z_LOOTER ? lootPurse(LOOTER.from) : d.coins) },
    { label: v.knocked, at: () => share(d.push) },
    { label: isBoss(i) ? v.waves : v.from, at: () => (isBoss(i) ? `${waves.join(', ')} …` : num(i === Z_LOOTER ? LOOTER.from : firstWave(i))) },
  ];
}
