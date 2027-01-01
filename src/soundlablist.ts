/**
 * Every effect that can be heard, as the sound lab lists it. Weapons, abilities, reloading, enemies, things that break and
 * menus come from the tables in sounds.ts, so a new one shows up by itself. Any other new event has to be given an example
 * in EXAMPLES, and tests/unit/soundlab.test.ts fails if an effect is missing. No DOM in here.
 */
import { climber, formsIn } from './sim/rung';
import { t } from './i18n';
import { icon } from './icons';
import { ABILITIES, CATEGORIES, ENEMIES, UNITS, WEAPONS, Z_BOSS, abilitySlot, isBoss, weapon, weaponAt, type AbilityId, type Feed, type UnitKind, type WeaponId } from './sim/content';
import { LEVELS } from './render/levels';
import { formIcon, formName, levelName, soundName } from './levelwords';
import type { BlockKind, GameEvent } from './sim/sim';
import { ABILITY_SOUNDS, EVENT_SOUNDS, FEED_SOUNDS, UI_SOUNDS, WEAPON_SOUNDS, brokenSound, killSound, type Say, type UiSound } from './sounds';
import type { WeaponSound } from './render/looks/types';
import type { Effect } from './voices';

export type Group = 'weapon' | 'ability' | 'enemy' | 'player' | 'arena' | 'menu';
export const GROUPS: readonly Group[] = ['weapon', 'ability', 'enemy', 'player', 'arena', 'menu'];

/** Where it happens and who does it */
export interface At { x: number; y: number; player: number }
export interface Sample {
  group: Group;
  /** Belongs to one group only. The verdicts are kept under it, so it never changes. */
  id: string;
  /** Those with the same headline stand together */
  head?: () => string;
  icon: string;
  name: () => string;
  /** What of it is heard */
  what?: () => string;
  /** Milliseconds between two of them in a series */
  every: number;
  /** An event of the game, or a sound that belongs to this screen and no place */
  play: { event: (at: At) => GameEvent } | { ui: UiSound };
  /** The level of the weapon or ability it is about, I if left out. Whoever does it has to hold it, see held(). */
  level?: { of: WeaponId | AbilityId; tier: number };
}

/** The effects behind an event */
function behind(e: GameEvent, tier = 1): Effect[] {
  const all: Effect[] = [];
  (EVENT_SOUNDS[e.t] as ((e: GameEvent, say: Say, tier: number) => void) | null)?.(e, (x) => { if (x) all.push(x); }, tier);
  return all;
}
export const effectsOf = ({ play, level }: Pick<Sample, 'play' | 'level'>): Effect[] => ('ui' in play ? [UI_SOUNDS[play.ui]] : behind(play.event({ x: 0, y: 0, player: 0 }), level?.tier));
/** What whoever plays it has to carry, see tierOf() */
export const held = ({ level }: Pick<Sample, 'level'>) => ({ weapons: level ? [{ id: level.of, ...climber(level.tier) }] : [] });

/** A pause after it, for whatever has no rate of its own */
const GAP = 250;
const calm = (d: Pick<Sample, 'play' | 'level'>) => Math.max(...effectsOf(d).map((e) => e.len)) * 1000 + GAP;
type Draft = Omit<Sample, 'every'> & { every?: number };
const sample = (d: Draft): Sample => ({ ...d, every: d.every ?? calm(d) });
const idsOf = <K extends string>(table: Partial<Record<K, unknown>>) => Object.keys(table) as K[];

// ── From the tables ────────────────────────────────────────────────

/** Milliseconds from one attack to the next with a new weapon, bows with a full draw */
const rate = (id: WeaponId) => { const d = weaponAt(id, 1); return (d.cooldown + (d.draw ?? 0)) * 1000; };

function weapons(): Sample[] {
  const ids = idsOf(WEAPON_SOUNDS).sort((a, b) => CATEGORIES.indexOf(weapon(a).cat) - CATEGORIES.indexOf(weapon(b).cat));
  return ids.flatMap((id) => {
    const sound = WEAPON_SOUNDS[id]!;
    const one = (part: 'shot' | 'swing' | 'strike', event: (at: At) => GameEvent) => (sound[part] ? [sample({
      group: 'weapon', id: `${part}:${id}`, head: () => t.categories[weapon(id).cat], icon: icon('weapon', id), name: () => t.weapons[id].name, what: () => t.soundlab.parts[weapon(id).kind === 'tool' ? 'used' : part], every: weapon(id).kind === 'tool' ? undefined : rate(id), play: { event },
    })] : []);
    return [
      ...one('shot', (at) => ({ t: 'shot', ...at, a: 0, weapon: id })),
      ...one('swing', ({ player }) => ({ t: 'swing', player, weapon: id, hits: 0 })),
      ...one('strike', ({ player }) => ({ t: 'swing', player, weapon: id, hits: 1 })),
    ];
  });
}

function reloading(): Sample[] {
  return idsOf(FEED_SOUNDS).flatMap((feed: Feed) => {
    const id = idsOf(WEAPONS).find((w) => weapon(w).feed === feed)!;
    return (['reload', 'insert', 'reloaded'] as const).filter((step) => FEED_SOUNDS[feed][step]).map((step) => sample({
      group: 'weapon', id: `${step}:${feed}`, head: () => t.actions.reload, icon: icon('ammo', feed), name: () => t.feeds[feed].reloading, what: () => t.soundlab.parts[step],
      every: weapon(id).kind === 'tool' ? undefined : weapon(id).reload! * 1000, play: { event: ({ player }) => ({ t: step, player, weapon: id }) },
    }));
  });
}

function abilities(): Sample[] {
  return idsOf(ABILITIES).sort((a, b) => abilitySlot(a) - abilitySlot(b)).flatMap((id: AbilityId) => {
    const sound = ABILITY_SOUNDS[id];
    const one = (name: string, event: (at: At) => GameEvent, what?: () => string) => sample({
      group: 'ability', id: name, head: () => (abilitySlot(id) ? t.actions.ability2 : t.actions.ability1), icon: icon('ability', id), name: () => t.abilities[id].name, what, play: { event },
    });
    // Without a sound of its own it is an event that is heard, see ABILITY_SOUNDS
    if (sound === null) return [one(id, ({ player }) => ({ t: 'dash', player }))];
    return [
      one(id, (at) => ({ t: 'ability', ...at, id, strength: 0 })),
      ...(sound?.again ? [one(`${id}:again`, (at) => ({ t: 'ability', ...at, id, strength: 1 }), () => t.soundlab.parts.again)] : []),
    ];
  });
}

/** Sounds that only a level has, see src/render/levels. Its name comes from src/i18n/levels. */
function levels(): Sample[] {
  // The second form of a level is an entry of its own, with its rung
  return Object.entries(LEVELS).flatMap(([at, all]) => all!.flatMap((l, i) => [{ look: l, tier: i + 1 }, ...(l.or ? [{ look: l.or, tier: (i + 1) | (1 << (i + 2)) }] : [])]).flatMap(({ look, tier }) => {
    const id = at as WeaponId | AbilityId, armed = id in WEAPONS, wid = id as WeaponId, own = (key: string) => soundName(id, tier, key);
    const one = (key: string, what: () => string, event: (at: At) => GameEvent) => sample({
      group: armed ? 'weapon' : 'ability', id: `${key}:${id}:${tier}`, head: () => t.soundlab.heads.levels, icon: formIcon(id, tier), name: () => (formsIn(tier) ? `${levelName(id, tier)} ${formName(id, tier)}` : levelName(id, tier)), what, level: { of: id, tier }, play: { event },
    });
    const attacks = (sound: WeaponSound, mode: number) => (['shot', 'swing', 'strike'] as const).filter((part) => sound[part]).map((part) => one(
      mode ? `${part}${mode}` : part, () => [t.soundlab.parts[part], mode ? own(`mode${mode}`) : ''].filter(Boolean).join(', '),
      (at) => (part === 'shot' ? { t: 'shot', ...at, a: 0, weapon: wid, mode } : { t: 'swing', player: at.player, weapon: wid, hits: part === 'strike' ? 1 : 0, mode })));
    return [
      ...attacks(look.sounds ?? {}, 0),
      ...Object.entries(look.modes ?? {}).flatMap(([mode, sound]) => attacks(sound, Number(mode))),
      ...(['reload', 'insert', 'reloaded'] as const).filter((step) => look.sounds?.[step]).map((step) => one(step, () => `${t.actions.reload}, ${t.soundlab.parts[step]}`, ({ player }) => ({ t: step, player, weapon: wid }))),
      ...(look.sounds?.used ? [one('used', () => t.soundlab.parts.used, (at) => ({ t: 'ability', ...at, id: id as AbilityId, strength: 0 }))] : []),
      ...(look.sounds?.used?.again ? [one('again', () => t.soundlab.parts.again, (at) => ({ t: 'ability', ...at, id: id as AbilityId, strength: 1 }))] : []),
      ...Object.keys(look.formSounds ?? {}).map((kind) => one(`form${kind}`, () => own(`form${kind}`), (at) => ({ t: 'form', ...at, of: id, tier, kind: Number(kind), a: 0, n: 0, seen: false }))),
    ];
  }));
}

/** Things with the same effect are one entry with all their names */
function byEffect<K>(all: readonly K[], effect: (k: K) => Effect): K[][] {
  const found = new Map<Effect, K[]>();
  for (const k of all) found.set(effect(k), [...(found.get(effect(k)) ?? []), k]);
  return [...found.values()];
}
const together = (words: string[]) => [...new Set(words)].join(', ');

const broken = (): Sample[] => byEffect(idsOf(UNITS), brokenSound).map((kinds: UnitKind[]) => {
  const { source } = UNITS[kinds[0]!], nameOf = (id: (typeof UNITS)[UnitKind]['source']) => (id === 'flaregun' ? t.weapons[id].name : t.abilities[id].name);
  return sample({
    group: 'ability', id: `broken:${kinds[0]}`, head: () => t.soundlab.heads.broken, icon: icon(source === 'flaregun' ? 'weapon' : 'ability', source), name: () => together(kinds.map((k) => nameOf(UNITS[k].source))),
    what: () => (kinds.includes('site') ? t.soundlab.parts.unfinished : t.soundlab.parts.broken), play: { event: ({ x, y }) => ({ t: 'broken', kind: kinds[0]!, x, y }) },
  });
});

/** Zombies die by the dozen */
const KILL_EVERY = 220;
const kills = (): Sample[] => byEffect(ENEMIES.map((_, i) => i), killSound).map((types) => sample({
  group: 'enemy', id: `kill:${ENEMIES[types[0]!]}`, icon: icon('enemy', ENEMIES[types[0]!]!), name: () => together(types.map((i) => t.enemies[i]!)), what: () => t.soundlab.parts.kill,
  every: isBoss(types[0]!) ? undefined : KILL_EVERY, play: { event: (at) => ({ t: 'kill', ...at, a: 0, type: types[0]!, force: 100 }) },
}));

const UI_ICONS: Record<UiSound, string> = {
  move: icon('ui', 'down'), ok: icon('ui', 'check'), no: icon('ui', 'cross'), buy: icon('thing', 'coin'), gather: icon('thing', 'coin'), panels: icon('ui', 'down'), level: icon('ui', 'up'), lastLevel: icon('ui', 'sparkle'), start: icon('ui', 'play'), count: icon('ui', 'pause'), fight: icon('ui', 'swords'), ring: icon('ui', 'reset'),
  frag: icon('ui', 'dead'), won: icon('ui', 'check'), lost: icon('ui', 'cross'), champion: icon('ui', 'crown'), beaten: icon('ui', 'dead'),
};
/** Everything else is about a match in the arena */
const IN_MENUS: readonly UiSound[] = ['move', 'ok', 'no', 'buy', 'gather', 'panels', 'level', 'lastLevel', 'start'];
const ui = (): Sample[] => idsOf(UI_SOUNDS).map((id) => sample({
  group: IN_MENUS.includes(id) ? 'menu' : 'arena', id: `ui:${id}`, head: IN_MENUS.includes(id) ? undefined : () => t.arena.modes.arena, icon: UI_ICONS[id], name: () => t.soundlab.ui[id], play: { ui: id },
}));

// ── Everything else ────────────────────────────────────────────────

type Name = keyof typeof t.soundlab.effects;
interface Example { group: Group; id: Name; head?: Sample['head']; icon: string; every?: number; event: (at: At) => GameEvent }
/** For every event what of it stands in the list. null: silent, or it comes from the tables above */
const EXAMPLES: Record<GameEvent['t'], readonly Example[] | null> = (() => {
  const waves = () => t.arena.modes.waves, fire = () => t.soundlab.heads.blasts;
  const blast = (id: Name, picture: string, r: number): Example => ({ group: 'weapon', id, head: fire, icon: picture, event: ({ x, y }) => ({ t: 'explosion', x, y, r, acid: false }) });
  const own = (id: 'down' | 'dodge' | 'saved' | 'appear' | 'revived' | 'drawn' | 'touchdown' | 'spared', picture: string): Example => ({ group: 'player', id, icon: picture, event: ({ player }) => ({ t: id, player }) });
  const block = (id: Name, picture: string, how: BlockKind): Example => ({ group: 'player', id, icon: picture, event: ({ player }) => ({ t: 'block', player, how }) });
  return {
    hit: [
      { group: 'enemy', id: 'hit', icon: icon('weapon', 'pistol'), every: 85, event: (at) => ({ t: 'hit', ...at, a: 0, dmg: 5, crit: false, flame: false }) },
      { group: 'enemy', id: 'crit', icon: icon('weapon', 'rifle'), every: 250, event: (at) => ({ t: 'hit', ...at, a: 0, dmg: 10, crit: true, flame: false }) },
      { group: 'enemy', id: 'shell', icon: icon('enemy', 'egg'), every: 120, event: (at) => ({ t: 'hit', ...at, a: 0, dmg: 5, crit: false, flame: false, shell: true }) },
    ],
    stab: [{ group: 'enemy', id: 'stab', icon: icon('passive', 'ambusher'), every: 300, event: (at) => ({ t: 'stab', ...at, a: 0, dmg: 9 }) }],
    spit: [{ group: 'enemy', id: 'spit', icon: icon('enemy', 'spitter'), every: 350, event: ({ x, y }) => ({ t: 'spit', x, y }) }],
    splash: [{ group: 'enemy', id: 'splash', icon: icon('enemy', 'spitter'), every: 350, event: ({ x, y }) => ({ t: 'splash', x, y }) }],
    windup: [{ group: 'enemy', id: 'windup', icon: icon('enemy', 'brute'), event: ({ x, y }) => ({ t: 'windup', x, y, r: 22 }) }],
    brood: ([['broodLay', 'egg', 'lay'], ['broodHatch', 'hatchling', 'hatch'], ['broodCrack', 'egg', 'crack'], ['broodBreath', 'brood', 'breath'], ['broodScream', 'brood', 'scream'], ['broodRage', 'brood', 'rage'], ['broodCrouch', 'brood', 'crouch'], ['broodLand', 'brood', 'land']] as const).map(([id, picture, what]): Example => ({ group: 'enemy', id, icon: icon('enemy', picture), event: ({ x, y }) => ({ t: 'brood', what, x, y }) })),
    train: ([['trainComes', 'comes'], ['trainPasses', 'passes']] as const).map(([id, what]): Example => ({ group: 'arena', id, icon: icon('ui', 'right'), event: ({ x, y }) => ({ t: 'train', what, x, y }) })),
    topple: [{ group: 'arena', id: 'topple', icon: icon('thing', 'crate'), event: ({ x, y }) => ({ t: 'topple', n: 0, x, y }) }],
    grave: ([['graveDig', 'dig'], ['graveRumble', 'rumble'], ['graveCrack', 'crack'], ['graveUp', 'up'], ['graveSwing', 'swing'], ['graveBlow', 'blow'], ['graveRaise', 'raise'], ['graveToss', 'toss'], ['graveThud', 'thud']] as const).map(([id, what]): Example => ({ group: 'enemy', id, icon: icon('enemy', 'digger'), event: ({ x, y }) => ({ t: 'grave', what, x, y, a: 0 }) })),
    explosion: [
      blast('smallBlast', icon('weapon', 'flaregun'), 60), blast('blast', icon('weapon', 'launcher'), 95), blast('bigBlast', icon('thing', 'barrel'), 150),
      { group: 'enemy', id: 'acid', icon: icon('enemy', 'bloater'), event: ({ x, y }) => ({ t: 'explosion', x, y, r: 95, acid: true }) },
    ],
    ignite: [false, true].map((big): Example => ({ group: 'weapon', id: big ? 'bigFire' : 'fire', head: fire, icon: icon('weapon', big ? 'molotov' : 'torch'), event: ({ x, y }) => ({ t: 'ignite', x, y, r: big ? 80 : 40, big }) })),
    dry: [{ group: 'weapon', id: 'dry', head: () => t.actions.reload, icon: icon('weapon', 'pistol'), event: ({ player }) => ({ t: 'dry', player, weapon: 'pistol' }) }],
    drawn: [{ ...own('drawn', icon('weapon', 'bow')), group: 'weapon', head: () => t.categories.bow }],
    chip: [{ group: 'ability', id: 'chip', head: () => t.soundlab.heads.broken, icon: icon('ability', 'wall'), every: 300, event: ({ x, y }) => ({ t: 'chip', x, y }) }],
    hurt: [{ group: 'player', id: 'hurt', icon: icon('enemy', 'walker'), every: 500, event: ({ player }) => ({ t: 'hurt', player, dmg: 10 }) }],
    down: [own('down', icon('ui', 'dead'))],
    revived: [own('revived', icon('weapon', 'defib'))],
    healed: [{ group: 'player', id: 'healed', icon: icon('thing', 'medkit'), event: ({ player }) => ({ t: 'healed', player, hp: 20 }) }],
    spared: [own('spared', icon('ability', 'adrenaline'))],
    touchdown: [own('touchdown', icon('ability', 'hop'))],
    saved: [own('saved', icon('item', 'phoenix'))],
    dodge: [own('dodge', icon('item', 'feather'))],
    appear: [own('appear', icon('ability', 'vanish'))],
    leech: [{ group: 'player', id: 'leech', icon: icon('passive', 'thirst'), event: (at) => ({ t: 'leech', ...at }) }],
    block: [block('block', icon('weapon', 'buckler'), 0), block('perfect', icon('weapon', 'kite'), 1), block('shieldBroken', icon('weapon', 'tower'), 2), block('shieldBack', icon('weapon', 'spiked'), 3)],
    gathered: [{ group: 'player', id: 'gathered', icon: icon('thing', 'coin'), every: 150, event: ({ player }) => ({ t: 'gathered', player, hp: 1 }) }],
    coin: [{ group: 'player', id: 'coin', icon: icon('thing', 'coin'), every: 120, event: ({ x, y }) => ({ t: 'coin', id: 1, x, y, value: 1 }) }],
    wave: [false, true].map((boss): Example => ({ group: 'arena', id: boss ? 'bossWave' : 'wave', head: waves, icon: icon('enemy', boss ? 'boss' : 'walker'), event: () => ({ t: 'wave', n: 1, bosses: boss ? [Z_BOSS] : [] }) })),
    fury: [{ group: 'arena', id: 'fury', head: waves, icon: icon('enemy', 'runner'), event: () => ({ t: 'fury' }) }],
    cleared: [{ group: 'arena', id: 'cleared', head: waves, icon: icon('ui', 'check'), event: () => ({ t: 'cleared', n: 1, lost: 0 }) }],
    trophy: [{ group: 'arena', id: 'trophy', head: waves, icon: icon('enemy', 'boss'), event: ({ x, y }) => ({ t: 'trophy', x, y }) }],
    claim: [{ group: 'arena', id: 'claim', head: waves, icon: icon('thing', 'coin'), event: () => ({ t: 'claim' }) }],
    award: [{ group: 'arena', id: 'award', head: waves, icon: icon('item', 'exo'), event: (at) => ({ t: 'award', id: 'exo', ...at }) }],
    goal: [{ group: 'arena', id: 'goal', head: waves, icon: icon('ui', 'crown'), event: () => ({ t: 'goal' }) }],
    over: [{ group: 'arena', id: 'over', head: waves, icon: icon('ui', 'dead'), event: () => ({ t: 'over' }) }],
    crate: [
      { group: 'arena', id: 'crate', head: () => t.categories.crate, icon: icon('thing', 'crate'), event: ({ x, y }) => ({ t: 'crate', kind: 'weapon', x, y, open: false }) },
      { group: 'arena', id: 'medical', head: () => t.categories.crate, icon: icon('thing', 'medcrate'), event: ({ x, y }) => ({ t: 'crate', kind: 'medical', x, y, open: false }) },
      { group: 'arena', id: 'supply', head: () => t.categories.crate, icon: icon('thing', 'supply'), event: ({ x, y }) => ({ t: 'crate', kind: 'supply', x, y, open: false }) },
      { group: 'arena', id: 'crateOpen', head: () => t.categories.crate, icon: icon('thing', 'crate'), event: ({ x, y }) => ({ t: 'crate', kind: 'weapon', x, y, open: true }) },
    ],
    supply: [false, true].map((gone): Example => ({ group: 'arena', id: gone ? 'supplyGone' : 'plane', head: () => t.categories.crate, icon: icon('thing', 'supply'), event: ({ x, y }) => ({ t: 'supply', x, y, gone }) })),
    generator: ([['generatorStarts', 'starts'], ['generatorStopped', 'stopped'], ['generatorOut', 'out']] as const).map(([id, how]): Example => ({ group: 'arena', id, head: waves, icon: icon('thing', 'generator'), event: ({ x, y }) => ({ t: 'generator', x, y, how }) })),
    barrel: ([['freeze', 'icebarrel', 'ice'], ['discharge', 'voltbarrel', 'volt']] as const).map(([id, picture, kind]): Example => ({ group: 'weapon', id, head: fire, icon: icon('thing', picture), event: ({ x, y }) => ({ t: 'barrel', kind, x, y, r: 150 }) })),
    looter: [false, true].map((gone): Example => ({ group: 'enemy', id: gone ? 'looterGone' : 'looterComes', icon: icon('enemy', 'looter'), event: ({ x, y }) => ({ t: 'looter', x, y, gone }) })),
    reel: [{ group: 'arena', id: 'reel', head: () => t.categories.crate, icon: icon('thing', 'crate'), event: ({ player }) => ({ t: 'reel', player }) }],
    prize: ([['prizeGreat', 'bazooka'], ['prizeFine', 'tesla'], ['prizeRubbish', 'chicken']] as const).map(([id, weapon]): Example => ({ group: 'arena', id, head: () => t.categories.crate, icon: icon('weapon', weapon), event: ({ player }) => ({ t: 'prize', player, weapon }) })),
    spent: [{ group: 'arena', id: 'spent', head: () => t.categories.crate, icon: icon('thing', 'crate'), event: ({ player }) => ({ t: 'spent', player }) }],
    // From the tables
    shot: null, swing: null, reload: null, insert: null, reloaded: null, tool: null, ability: null, dash: null, broken: null, kill: null,
    // Silent, or a sound of the screen
    landed: null, spark: null, catches: null, drop: null, bolt: null, spawn: null, shop: null, buy: null, frag: null, bet: null, surge: null, dealt: null,
    // Its sounds stand with the level they belong to, see levels()
    form: null,
  };
})();
const examples = (): Sample[] => Object.values(EXAMPLES).flatMap((all) => all ?? []).map(({ id, event, ...rest }) => sample({ ...rest, id, name: () => t.soundlab.effects[id], play: { event } }));

let made: readonly Sample[] | null = null;
/** All of them, in the order of the screen. Put together when they are needed for the first time. */
export function samples(): readonly Sample[] {
  if (made) return made;
  const all = [...weapons(), ...reloading(), ...levels(), ...examples(), ...kills(), ...abilities(), ...broken(), ...ui()], rank = new Map<string, number>();
  // The same headline stands there once: whatever comes later joins the first one
  const place = (s: Sample) => `${s.group} ${s.head?.() ?? ''}`;
  for (const s of all) if (!rank.has(place(s))) rank.set(place(s), rank.size);
  return made = [...all].sort((a, b) => GROUPS.indexOf(a.group) - GROUPS.indexOf(b.group) || rank.get(place(a))! - rank.get(place(b))!);
}
