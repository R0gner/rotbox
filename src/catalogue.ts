/**
 * The catalogue: every character, weapon, ability, item and enemy in one long list with icon, texts and values.
 * It is built from content.ts and the values of values.ts, so anything new shows up by itself.
 */
import './catalogue.css';
import { t } from './i18n';
import { icon, type IconKind } from './icons';
import { formIcon, formName, whatIsNew } from './levelwords';
import { about } from './info';
import { SCROLL_SPEED, type MenuInput } from './input';
import { coins, modifiers, named, num, roman } from './markup';
import { itemEffects } from './omentext';
import {
  ABILITIES, BASE_STATS, CATEGORIES, CHARACTERS, ENEMIES, ITEMS, MAX_ABILITY_TIER, MAX_WEAPON_TIER, WEAPONS, Z_BROOD, ZOMBIES, abilitySlot, classOf, firstWave, isBoss, isPrize, weapon,
  type AbilityId, type Category, type CharacterId, type ItemId, type Rarity, type WeaponId,
} from './sim/content';
import { PLAYER_RADIUS } from './sim/sim';
import { formsAt } from './sim/forms';
import { tierIn } from './sim/rung';
import { NONE, abilityValues, cooldownText, enemyValues, weaponValues, type Value } from './values';

// ── Rows ───────────────────────────────────────────────────────────

const keysOf = <K extends string>(o: Record<K, unknown>) => Object.keys(o) as K[];

/** Letters in a cell of the table at most */
const WORDS = 14;
/** What is the same at every tier becomes a list, the rest a table with one column per tier */
function values(all: readonly Value[], tiers: number): { facts: string; table: string } {
  const list = Array.from({ length: tiers }, (_, i) => i + 1);
  const rows = all.map(({ label, at }) => ({ label, cells: list.map(at) }));
  // Words do not fit into a column. They say from which tier on they are true.
  const fixed = rows.filter((r) => new Set(r.cells).size === 1 || r.cells.some((c) => c.replace(/<[^>]*>|&\w+;/g, '').length > WORDS)), growing = rows.filter((r) => !fixed.includes(r));
  const said = (cells: string[]) => cells.flatMap((c, i) => (c === (i ? cells[i - 1] : NONE) ? [] : [i ? `<b>${roman(i + 1)}</b> ${c}` : c])).join('<br>');
  return {
    facts: `<dl>${fixed.map((r) => `<div><dt>${r.label}</dt><dd>${said(r.cells)}</dd></div>`).join('')}</dl>`,
    table: growing.length ? `<table><tr><th>${t.catalogue.tier}</th>${list.map((n) => `<th>${roman(n)}</th>`).join('')}</tr>${
      growing.map((r) => `<tr><td>${r.label}</td>${r.cells.map((c) => `<td>${c}</td>`).join('')}</tr>`).join('')}</table>` : '',
  };
}

/** group: heading of the entries that belong together, in sections that have them */
interface Entry { kind: IconKind; id: string; html: string; group?: string }
interface Section { id: keyof typeof t.catalogue.sections; note: string; entries: Entry[] }
interface Parts { name: string; tag?: string; rarity?: Rarity; price?: number; desc: string; below?: string; beside: string }

/** Looks like an offer in the shop, only larger */
const entry = (kind: IconKind, id: string, picture: string, p: Parts): Entry => ({
  kind, id,
  html: `<article class="row r${p.rarity ?? 0}" data-kind="${kind}" data-id="${id}"><em>${picture}</em><div><b>${p.name}</b>${p.tag ? `<small>${p.tag}</small>` : ''}<p>${p.desc}</p>${p.below ?? ''}</div><div>${p.beside}</div>${
    p.price === undefined ? '' : `<strong>${coins(p.price)}</strong>`}</article>`,
});

function characterEntry(id: CharacterId): Entry {
  const c = CHARACTERS[id], text = t.characters[id], passive = t.passives[c.passive];
  const points = [...text.plus.map((s) => `<li class="pos">+ ${s}</li>`), ...text.minus.map((s) => `<li class="neg">− ${s}</li>`)];
  // One line per button: what it starts with, and what else fits there
  const hands = c.weapons.map((w, n) => `<div><dt>${n ? t.actions.secondary : t.actions.primary}</dt><dd>${named(icon('weapon', w), t.weapons[w].name, about('weapon', w))}</dd></div>
    <div><dt>${t.catalogue.carries}</dt><dd>${weapon(w).kind === 'tool' ? t.catalogue.nothingElse : (c.slots[n] as readonly Category[]).map((k) => t.categories[k]).join(', ')}</dd></div>`);
  const abilities = c.abilities.map((a) => `<div><dt>${groupOf(a)}</dt><dd>${named(icon('ability', a), t.abilities[a].name, about('ability', a))}</dd></div>`);
  return entry('character', id, icon('character', id), {
    name: text.name, desc: text.desc,
    below: `<p class="passive"><b>${named(icon('passive', c.passive), passive.name)}</b> ${passive.desc}</p><dl class="gear">${hands.join('')}${abilities.join('')}</dl>`,
    beside: `<div class="profile"><ul>${points.join('')}</ul><div class="mods">${modifiers(c.stats).join('') || `<span class="dim">${t.catalogue.plain}</span>`}</div></div>`,
  });
}

/** What becomes of it: a line for every level that has a form of its own, and one more where there are two to choose from */
function forms(id: WeaponId | AbilityId, most: number): string {
  const all = Array.from({ length: most }, (_, i) => i + 1).flatMap((n) => (id in WEAPONS ? formsAt(id as WeaponId, n) : [n])).filter((n) => whatIsNew(id, n, false, true));
  return all.length ? `<ol class="forms">${all.map((n) => `<li><em>${formIcon(id, n)}</em><p><b>${[roman(tierIn(n)), formName(id, n)].filter(Boolean).join(' · ')}</b> ${whatIsNew(id, n, false, true)}</p></li>`).join('')}</ol>` : '';
}
const groupOf = (id: AbilityId) => (abilitySlot(id) ? t.actions.ability2 : t.actions.ability1);

function weaponEntry(id: WeaponId): Entry {
  const d = weapon(id), group = t.categories[d.cat];
  // Neither for sale nor with levels: it is what it is
  if (isPrize(id)) return { ...entry('weapon', id, icon('weapon', id), { name: t.weapons[id].name, tag: `${t.shop[d.kind]} · ${t.catalogue.finds[classOf(id)]}`, rarity: d.rarity, desc: t.weapons[id].desc, below: values(weaponValues(id), 1).facts, beside: '' }), group };
  const { facts, table } = values(weaponValues(id), MAX_WEAPON_TIER);
  return {
    ...entry('weapon', id, icon('weapon', id), {
      name: t.weapons[id].name, tag: `${t.shop[d.kind]} · ${t.rarity[d.rarity]}`, rarity: d.rarity, price: d.price, desc: t.weapons[id].desc, below: facts + forms(id, MAX_WEAPON_TIER), beside: table,
    }),
    group,
  };
}

function abilityEntry(id: AbilityId): Entry {
  const d = ABILITIES[id], { facts, table } = values([{ label: t.shop.cooldownName, at: (n) => cooldownText(id, n) }, ...abilityValues(id)], MAX_ABILITY_TIER);
  return {
    ...entry('ability', id, icon('ability', id), {
      name: t.abilities[id].name, tag: t.rarity[d.rarity], rarity: d.rarity, price: d.price, desc: t.abilities[id].desc, below: facts + forms(id, MAX_ABILITY_TIER), beside: table,
    }),
    group: t.catalogue.groups[d.kind],
  };
}

function itemEntry(id: ItemId): Entry {
  const d = ITEMS[id];
  return entry('item', id, icon('item', id), {
    name: t.items[id], tag: t.rarity[d.rarity], rarity: d.rarity, price: d.price, desc: t.itemDescs[id], beside: `<div class="mods">${itemEffects(id).map((e) => `<div>${e}</div>`).join('')}</div>`,
  });
}

function enemyEntry(i: number): Entry {
  const id = ENEMIES[i]!;
  return entry('enemy', id, icon('enemy', id), { name: t.enemies[i] ?? `#${i}`, desc: t.enemyDescs[i] ?? '', beside: values(enemyValues(i), 1).facts });
}

/** Everything that comes, and the bosses at the end, each with what it brings along */
const rank = (type: number): number => (isBoss(type) || type >= Z_BROOD ? firstWave(type) : 0);
const bossLast = [...ZOMBIES.keys()].sort((a, b) => rank(a) - rank(b));

/** Common things first, otherwise in the order of content.ts */
const byRarity = <K extends string>(all: Record<K, { rarity: Rarity }>) => keysOf(all).sort((a, b) => all[a].rarity - all[b].rarity);

/** The whole content in the current language */
export function sections(): Section[] {
  const n = t.catalogue.notes, weapons = byRarity(WEAPONS), abilities = byRarity(ABILITIES);
  return [
    { id: 'characters', note: n.characters(num(BASE_STATS.maxHp), num(BASE_STATS.crit)), entries: keysOf(CHARACTERS).map(characterEntry) },
    { id: 'weapons', note: n.weapons(num(PLAYER_RADIUS * 2)), entries: CATEGORIES.flatMap((c) => weapons.filter((id) => weapon(id).cat === c)).map(weaponEntry) },
    { id: 'abilities', note: n.abilities, entries: ([0, 1] as const).flatMap((slot) => abilities.filter((id) => abilitySlot(id) === slot)).map(abilityEntry) },
    { id: 'items', note: n.items, entries: byRarity(ITEMS).map(itemEntry) },
    { id: 'enemies', note: n.enemies, entries: bossLast.map(enemyEntry) },
  ];
}

/** The entries of a section, with a heading wherever another group begins */
const grouped = (entries: readonly Entry[]) => entries.map((e, i) => (e.group && e.group !== entries[i - 1]?.group ? `<h4>${e.group}</h4>${e.html}` : e.html)).join('');

// ── Screen ─────────────────────────────────────────────────────────

/** Part of the list that stays visible above and below the selected row */
const MARGIN = 90;

export class Catalogue {
  sound: (k: 'move' | 'ok') => void = () => {};
  private list!: HTMLElement;
  private rows: HTMLElement[] = [];
  private tabs: HTMLElement[] = [];
  private heads: HTMLElement[] = [];
  /** Section of each row */
  private of: number[] = [];
  private cursor = 0;
  /** Where the list is gliding to, null while it stands still or is moved by the mouse */
  private target: number | null = null;
  /** Position of the list after the last frame. If it differs, somebody has used the mouse. */
  private seen = 0;
  private last = 0;

  constructor(private readonly root: HTMLElement, close: () => void) {
    root.addEventListener('wheel', () => { this.target = null; }, { passive: true });
    root.addEventListener('click', (e) => {
      const b = (e.target as Element).closest<HTMLElement>('button');
      if (!b) return;
      b.blur(); // the keys belong to the list
      this.sound('ok');
      if (b.dataset.tab === undefined) close(); else this.jump(Number(b.dataset.tab));
    });
  }

  /** Call it after the screen has become visible */
  open(): void {
    const all = sections(), text = t.catalogue;
    this.root.innerHTML = `<header><h2>${text.title}</h2><nav>${all.map((s, i) => `<button tabindex="-1" data-tab="${i}">${text.sections[s.id]}</button>`).join('')}</nav></header>
      <div class="entries" tabindex="-1">${all.map((s) => `<section><h3>${text.sections[s.id]}</h3><p class="note">${s.note}</p>${grouped(s.entries)}</section>`).join('')}</div>
      <p class="note keys-only">${text.hint}</p>`;
    const find = (what: string) => [...this.root.querySelectorAll<HTMLElement>(what)];
    this.list = this.root.querySelector<HTMLElement>('.entries')!;
    this.rows = find('.row');
    this.tabs = find('nav button');
    this.heads = find('section');
    this.of = all.flatMap((s, i) => s.entries.map(() => i));
    this.list.focus({ preventScroll: true }); // for the keys the browser scrolls with, like Page down
    this.list.scrollTop = this.seen = 0;
    this.target = null;
    this.select(0, true);
  }

  /** Reacts to a device. True: it wants to leave. */
  input(m: MenuInput): boolean {
    if (m.back || (m.start && !m.enter)) return true;
    if (m.scroll) { this.target = null; this.list.scrollBy(0, m.scroll * SCROLL_SPEED); }
    if (this.move(m)) this.sound('move');
    return false;
  }
  /** Sideways to the next section, up and down to the next row. True if a direction was pressed. */
  private move(m: MenuInput): boolean {
    const n = this.tabs.length, by = m.down ? 1 : m.up ? -1 : 0;
    if (m.left || m.right || m.prev || m.next) { this.jump((this.of[this.cursor]! + (m.right || m.next ? 1 : n - 1)) % n); return true; }
    if (!by) return false;
    const next = Math.min(this.rows.length - 1, Math.max(0, this.cursor + by));
    this.select(next, true);
    this.reveal(this.rows[next]!);
    return true;
  }

  /** The window has another size: the selected row stays in sight */
  resized(): void {
    if (this.rows[this.cursor]?.classList.contains('cur')) this.reveal(this.rows[this.cursor]!);
  }

  /** Call once per frame while the screen is open */
  update(now: number): void {
    const { list } = this, dt = Math.min(0.1, (now - this.last) / 1000);
    this.last = now;
    if (this.target !== null) {
      const left = this.target - list.scrollTop, calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (calm || Math.abs(left) < 2) { list.scrollTop = this.target; this.target = null; }
      else list.scrollTop += Math.sign(left) * Math.max(1, Math.abs(left) * (1 - Math.exp(-14 * dt)));
      this.seen = list.scrollTop;
      return;
    }
    if (Math.abs(list.scrollTop - this.seen) > 1) {
      this.seen = list.scrollTop;
      this.select(this.inView(), false);
    }
  }

  private get end(): number { return this.list.scrollHeight - this.list.clientHeight; }

  /** keys: the selection is only shown to those who move it, for the mouse it would just get in the way */
  private select(i: number, keys: boolean): void {
    this.cursor = i;
    this.rows.forEach((r, n) => r.classList.toggle('cur', keys && n === i));
    this.tabs.forEach((b, n) => b.classList.toggle('cur', n === this.of[i]));
  }
  private jump(section: number): void {
    this.select(this.of.indexOf(section), true);
    this.target = Math.min(this.end, section ? this.heads[section]!.offsetTop - 8 : 0);
  }
  /** Scrolls just as far as necessary */
  private reveal(row: HTMLElement): void {
    const from = this.target ?? this.list.scrollTop, top = row.offsetTop - MARGIN, bottom = row.offsetTop + row.offsetHeight + MARGIN - this.list.clientHeight;
    this.target = Math.max(0, Math.min(this.end, Math.max(bottom, Math.min(top, from))));
  }
  /** The row somebody is reading: at the top of the window in the beginning, at the bottom in the end, so that every section gets its turn. */
  private inView(): number {
    const line = this.list.scrollTop + this.list.clientHeight * (this.list.scrollTop / Math.max(1, this.end));
    return Math.max(0, this.rows.filter((r) => r.offsetTop <= line).length - 1);
  }
}
