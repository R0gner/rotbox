/**
 * What the info box says about a thing. Menus only name the thing with about(), the text is put together when somebody
 * points at it, out of the same texts and values as everywhere else. No DOM in here.
 */
import { t } from './i18n';
import { categoryIcon, icon, type IconKind } from './icons';
import { comparable, rowHtml, weaponRows } from './compare';
import type { Labels } from './input';
import { chosenForms, formIcon, formName, nameOf, whatIsNew } from './levelwords';
import { key, modifiers, named, num, sign } from './markup';
import {
  BASE_STATS, CHARACTERS, ENEMIES, ITEMS, MAX_ABILITY_TIER, MAX_WEAPON_TIER, PASSIVES, STAT_FACTOR, STAT_FLAG, abilitySlot, characterStats, weapon,
  type AbilityId, type Category, type CharacterId, type ItemId, type PassiveId, type Stats, type WeaponId,
  classOf, isPrize,
} from './sim/content';
import { SCENES, type Scene, type SceneId } from './sim/scenes';
import type { Player } from './sim/sim';
import { climber, rungOf, tierIn } from './sim/rung';
import { itemEffects } from './omentext';
import { brief, given } from './sim/omens';
import { counted, explain, statLevel } from './statinfo';
import { abilityValues, cooldownValue, enemyValues, weaponValues, type Value } from './values';
import { words } from './words';

/** note: a button whose name alone does not say enough, scene: a scene of the showcase */
export type InfoKind = Exclude<IconKind, 'ammo' | 'thing' | 'flag' | 'ui'> | 'stat' | 'note' | 'scene';
export type NoteId = keyof typeof t.info.notes;

/** Marks an element. pid: whose thing it is, so that the values and the key are theirs. tier: if it is not the one they have. instead: the hand whose weapon it would replace */
export const about = (kind: InfoKind, id: string | number, pid?: number, tier?: number, instead?: number): string => ` data-info="${kind}:${id}:${pid ?? ''}:${tier ?? ''}${instead === undefined ? '' : `:${instead}`}"`;

type Gear = Pick<Player, 'char' | 'weapons' | 'abilities' | 'stats' | 'items'> & Partial<Pick<Player, 'fresh' | 'grown'>>;
/** labels: their keys, if they play at this screen. through: only in the arena, see shareOf */
export interface Owner { gear: Gear; labels?: Labels; wave: number; through?: number }
/** The texts that are true for them */
const say = (owner: Owner | null) => words(owner?.through !== undefined);

/** What a character has before the first wave */
export function starter(char: CharacterId): Gear {
  const { weapons: [w1, w2], abilities: [a1, a2] } = CHARACTERS[char], first = <T>(id: T) => ({ id, tier: 1 });
  return { char, weapons: [first(w1), first(w2)], abilities: [first(a1), first(a2)], stats: characterStats(char), items: {} };
}

/** All of it is HTML */
export interface Parts { picture?: string; name?: string; tags?: string[]; key?: string; desc?: string; news?: string; more?: string; rows?: [string, string][] }
type Describe = (id: string, owner: Owner | null, tier: number | undefined, instead?: number) => Parts;

const MOST_VALUES = 6;
const rows = (all: readonly Value[], tier: number) => all.map((v): [string, string] => [v.label, v.at(tier)]);
const mods = (m: Partial<Stats>, owner: Owner | null) => { const all = modifiers(m, say(owner)); return all.length ? `<p class="mods">${all.join('')}</p>` : ''; };
const keyOf = (owner: Owner | null, button: number) => (button >= 0 && owner?.labels ? key(owner.labels[button]!) : '');

/** What its form is called, an addition to the name */
const form = (id: WeaponId | AbilityId, tier: number) => [...new Set([formName(id, tier), ...chosenForms(id, tier)])].filter(Boolean);

const weaponInfo: Describe = (at, owner, wanted, instead) => {
  const id = at as WeaponId, d = weapon(id), hand = owner?.gear.weapons.findIndex((w) => w.id === id) ?? -1, has = owner?.gear.weapons[hand], tier = wanted ?? (has ? rungOf(has) : 1);
  const values = weaponValues(id, owner?.gear.stats, owner?.through).filter((v) => !v.minor), old = instead === undefined ? undefined : owner?.gear.weapons[instead], next = { id, ...climber(tier) };
  // What is compared does not stand there a second time
  const versus = owner && old && comparable(old, next) ? weaponRows(old, next, owner.gear.stats, owner.through) : [], compared = [t.catalogue.values.dps, t.catalogue.values.range, t.catalogue.values.move];
  return {
    picture: formIcon(id, tier), name: nameOf(id), tags: [...form(id, tier), t.shop[d.kind], isPrize(id) ? t.catalogue.finds[classOf(id)] : t.shop.level(num(tierIn(tier)), num(MAX_WEAPON_TIER))], key: keyOf(owner, hand),
    desc: say(owner).weapons[id].desc, news: whatIsNew(id, tier, owner?.through !== undefined), rows: [...versus.map((r): [string, string] => [r.label, rowHtml(r)]), ...rows(versus.length ? values.filter((v) => !compared.includes(v.label)) : values, tier)],
  };
};

const abilityInfo: Describe = (at, owner, wanted) => {
  const id = at as AbilityId, slot = abilitySlot(id), own = owner?.gear.abilities[slot], has = own?.id === id, tier = wanted ?? (has ? own.tier : 1);
  return {
    picture: formIcon(id, tier), name: nameOf(id), tags: [...form(id, tier), slot ? t.actions.ability2 : t.actions.ability1, t.shop.level(num(tier), num(MAX_ABILITY_TIER))],
    key: keyOf(owner, has ? slot + 2 : -1), desc: say(owner).abilities[id].desc, news: whatIsNew(id, tier, owner?.through !== undefined),
    rows: rows([cooldownValue(id, owner?.gear.stats.cooldown ?? 0), ...abilityValues(id, owner?.through).slice(0, MOST_VALUES)], tier),
    more: owner && Object.keys(owner.gear.items).length ? `<p class="dim">${t.info.plain}</p>` : '',
  };
};

/** What they may carry: a line for each place, or one without a name if both are the same */
export function carries(id: CharacterId): [place: string, what: string][] {
  const c = CHARACTERS[id];
  const [first, second] = (c.slots as readonly (readonly Category[])[]).map((all, n) =>
    // A tool is the only thing that ever is in its place
    all.map((k) => (k === 'tool' ? named(icon('weapon', c.weapons[n]!), t.weapons[c.weapons[n]!].name) : named(categoryIcon(k), t.categories[k]))).join(', ')) as [string, string];
  return first === second ? [['', first]] : [[t.actions.primary, first], [t.actions.secondary, second]];
}

const characterInfo: Describe = (at, owner) => {
  const id = at as CharacterId, c = CHARACTERS[id], text = say(owner).characters[id], passive = say(owner).passives[c.passive];
  const points = [...text.plus.map((s) => `<li class="pos">+ ${s}</li>`), ...text.minus.map((s) => `<li class="neg">− ${s}</li>`)];
  return {
    picture: icon('character', id), name: text.name, desc: text.desc, rows: carries(id).map(([place, what]) => [place || t.catalogue.carries, what]),
    more: `<ul>${points.join('')}</ul>${mods(c.stats, owner)}<p><b>${named(icon('passive', c.passive), passive.name)}</b> ${passive.desc}</p>`,
  };
};

/** What somebody has of a stat in the end, as on the stats page. A flag is only a picture. */
export function statTotal(k: keyof Stats, value: number): string {
  if (STAT_FLAG.has(k)) return value > 0 ? icon('ui', 'check') : '';
  const { total, limit } = counted(k, value);
  return `${limit ? `<small>${t.shop.table[limit]}</small> ` : ''}${statLevel(t, k, total)}`;
}

/** Where the value of a stat comes from */
function sources(k: keyof Stats, { char, items, fresh = {}, grown = {}, stats }: Gear, { omens }: typeof t): [string, string][] {
  const c = CHARACTERS[char], own = { items, fresh, grown };
  const value = (label: string, stat: keyof Stats, n = 0): [string, string][] => (n ? [[label, STAT_FLAG.has(stat) ? icon('ui', 'check') : sign(stat, n)]] : []);
  const changes = [
    ...value(t.characters[char].name, k, c.stats[k as keyof typeof c.stats]), ...value(t.passives[c.passive].name, k, (PASSIVES[c.passive].mods as Partial<Stats>)[k]),
    ...(Object.entries(items) as [ItemId, number][]).flatMap(([id, n]) => {
      const label = named(icon('item', id), `${t.items[id]}${n > 1 ? ` ×${n}` : ''}`);
      // Percent of the health are part of the health, and what ends with the wave stands on its own
      return [...value(label, k, given(own, id, k)), ...(k === 'maxHp' ? value(label, 'bulk', given(own, id, 'bulk')) : []), ...value(`${label} <i class="brief">${omens.brief}</i>`, k, brief(own, id, k))];
    }),
  ];
  const everybody: [string, string][] = BASE_STATS[k] || STAT_FACTOR.has(k) ? [[t.info.everybody, statLevel(t, k, BASE_STATS[k])]] : [], total = statTotal(k, stats[k]);
  return [...everybody, ...changes, ...(total ? [[t.shop.table.total, `<b>${total}</b>`] as [string, string]] : [])];
}

function sceneInfo(id: SceneId): Parts {
  const scene: Scene = SCENES[id], extra = [scene.frozen && t.info.notes.frozen, scene.patient && t.info.patient, scene.friend && t.info.friend].filter(Boolean).join(' ');
  return {
    name: t.lab.show.scenes[id], desc: `${t.info.scene} ${extra}`,
    rows: [...scene.spawn.map(([type, n]): [string, string] => [named(icon('enemy', ENEMIES[type]!), t.enemies[type]!), `× ${n}`]), ...(scene.opponent ? [[t.lab.opponents, '× 1'] as [string, string]] : [])],
  };
}

const DESCRIBE: Record<InfoKind, Describe> = {
  weapon: weaponInfo,
  ability: abilityInfo,
  character: characterInfo,
  passive: (id, owner) => {
    const text = say(owner).passives[id as PassiveId];
    return { picture: icon('passive', id as PassiveId), name: text.name, tags: [t.lab.show.passive], desc: text.desc, more: mods(PASSIVES[id as PassiveId].mods, owner) };
  },
  item: (at, owner) => {
    const id = at as ItemId, n = owner?.gear.items[id] ?? 0;
    return { picture: icon('item', id), name: t.items[id], tags: [t.rarity[ITEMS[id].rarity]!, ...(n ? [t.lab.show.have(n)] : [])], desc: say(owner).itemDescs[id], more: `<p class="mods">${itemEffects(id, say(owner), owner?.wave).join('')}</p>` };
  },
  enemy: (id) => ({ picture: icon('enemy', ENEMIES[Number(id)]!), name: t.enemies[Number(id)], desc: t.enemyDescs[Number(id)], rows: rows(enemyValues(Number(id)), 1), more: `<p class="dim">${t.catalogue.notes.enemies}</p>` }),
  stat: (id, owner) => {
    const k = id as keyof Stats;
    return { name: say(owner).stats[k], desc: owner ? explain(say(owner), k, owner.gear, owner.wave, owner.through !== undefined) : '', rows: owner ? sources(k, owner.gear, say(owner)) : [] };
  },
  note: (id) => ({ desc: t.info.notes[id as NoteId] }),
  scene: (id) => sceneInfo(id as SceneId),
};

/** What the box would say about a thing, for menus that put it together in their own way */
export const partsOf = (kind: InfoKind, id: string, owner: Owner | null): Parts => DESCRIBE[kind](id, owner, undefined);

/** The content of the box as HTML. ref: what about() has written. Names of players never appear in it. */
export function describe(ref: string, ownerOf: (pid: number) => Owner | null): string {
  const [kind, id, pid, tier, instead] = ref.split(':') as [InfoKind, string, string, string, string?];
  const { picture = '', name, tags = [], key: button = '', desc, news = '', more = '', rows: list = [] } = DESCRIBE[kind](id, pid ? ownerOf(Number(pid)) : null, tier ? Number(tier) : undefined, instead ? Number(instead) : undefined);
  const head = name ? `<header>${picture}<b>${name}</b>${tags.length ? `<small>${tags.join(' · ')}</small>` : ''}${button}</header>` : '';
  const values = list.length ? `<dl>${list.map(([label, value]) => `<dt>${label}</dt><dd>${value}</dd>`).join('')}</dl>` : '';
  return `${head}${desc ? `<p>${desc}</p>` : ''}${news ? `<p class="news">${news}</p>` : ''}${values}${more}`;
}
