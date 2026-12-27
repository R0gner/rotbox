/**
 * The panel of the lab at the right side of the screen. Operated with the mouse while the game keeps running.
 * Its buttons never take the keyboard focus, so Space, Enter and the arrow keys stay with the game.
 */
import { t } from './i18n';
import { icon } from './icons';
import { formIcon, formLabel, fullName, whatIsNew } from './levelwords';
import { about, type NoteId } from './info';
import { fill, named, num as decimal, playerName, roman, text } from './markup';
import type { BotSkill } from './sim/bot';
import {
  ABILITIES, abilitySlot, BOT_SKILLS, CHARACTERS, ENEMIES, fits, ITEMS, MAX_ABILITY_TIER, MAX_WEAPON_TIER, WEAPONS,
  type AbilityId, type CharacterId, type ItemId, type WeaponId,
} from './sim/content';
import {
  MAX_OPPONENTS, addItem, addOpponent, clearEnemies, giveAbility, giveWeapon, labDps, opponents, refill, removeItem, removeOpponent, resetLab, setCharacter,
  setEndless, setFrozen, setWave, spawnGroup, type Lab,
} from './sim/lab';
import { choices } from './sim/forms';
import { rungOf } from './sim/rung';
import type { Player, Sim } from './sim/sim';
import type { LocalPlayer } from './ui';

const num = (v: number, digits = 0) => decimal(v, digits);
const AMOUNTS = [1, 5, 20, 100];
const button = (action: string, label: string, value: string | number = '', slot: number | '' = '', info = '') =>
  `<button tabindex="-1" data-a="${action}" data-v="${value}" data-s="${slot}"${info}>${label}</button>`;
/** A button that needs a word about what it does */
const explained = (note: NoteId, action: string, label: string, value: string | number = '') => button(action, label, value, '', about('note', note));

/** What a button refers to: its value as text and as a number, and the slot of the weapon or ability */
interface Target { sim: Sim; lab: Lab; pid: number; p: Player; slot: 0 | 1; id: string; n: number }
interface Action {
  run: (c: Target) => void;
  /** Whether the button is shown as selected */
  on?: (c: Target) => boolean;
}

export class LabPanel {
  /** One entry per kind of button, the key is its data-a */
  private readonly actions: Record<string, Action> = {
    player: { run: (c) => { this.pid = c.n; }, on: (c) => c.n === this.pid },
    character: { run: (c) => setCharacter(c.sim, c.pid, c.id as CharacterId), on: (c) => c.p.char === c.id },
    amount: { run: (c) => { this.amount = c.n; }, on: (c) => c.n === this.amount },
    skill: { run: (c) => { this.skill = c.id as BotSkill; }, on: (c) => c.id === this.skill },
    addOpponent: { run: (c) => { addOpponent(c.sim, this.skill); } },
    // The selected one, otherwise the newest
    removeOpponent: { run: (c) => removeOpponent(c.sim, c.p.team ? c.pid : (opponents(c.sim).at(-1)?.id ?? -1)) },
    spawn: { run: (c) => spawnGroup(c.sim, c.pid, c.n, this.amount) },
    wave: { run: (c) => setWave(c.sim, c.sim.wave + c.n) },
    weapon: { run: (c) => giveWeapon(c.sim, c.pid, c.slot, c.id as WeaponId, c.p.weapons[c.slot].tier), on: (c) => c.p.weapons[c.slot].id === c.id },
    weaponTier: { run: (c) => giveWeapon(c.sim, c.pid, c.slot, c.p.weapons[c.slot].id, rungOf({ tier: c.n, forms: c.p.weapons[c.slot].forms })), on: (c) => c.p.weapons[c.slot].tier === c.n },
    weaponForm: { run: (c) => giveWeapon(c.sim, c.pid, c.slot, c.p.weapons[c.slot].id, c.n), on: (c) => rungOf(c.p.weapons[c.slot]) === c.n },
    ability: { run: (c) => giveAbility(c.sim, c.pid, c.id as AbilityId, c.p.abilities[c.slot].tier), on: (c) => c.p.abilities[c.slot].id === c.id },
    abilityTier: { run: (c) => giveAbility(c.sim, c.pid, c.p.abilities[c.slot].id, c.n), on: (c) => c.p.abilities[c.slot].tier === c.n },
    items: { run: () => { this.itemsOpen = !this.itemsOpen; } },
    allWeapons: { run: () => { this.allWeapons = !this.allWeapons; }, on: () => this.allWeapons },
    more: { run: (c) => addItem(c.sim, c.pid, c.id as ItemId) },
    less: { run: (c) => removeItem(c.sim, c.pid, c.id as ItemId) },
    invulnerable: { run: (c) => { c.sim.god = !c.sim.god; }, on: (c) => c.sim.god },
    frozen: { run: (c) => setFrozen(c.sim, !c.lab.frozen), on: (c) => c.lab.frozen },
    endless: { run: (c) => setEndless(c.sim, !c.lab.endless), on: (c) => c.lab.endless },
    unlimited: { run: (c) => { c.lab.unlimited = !c.lab.unlimited; }, on: (c) => c.lab.unlimited },
    refill: { run: (c) => refill(c.sim, c.pid) },
    clear: { run: (c) => clearEnemies(c.sim) },
    reset: { run: (c) => resetLab(c.sim) },
    pads: { run: () => this.open.pads() },
    soundlab: { run: () => this.open.soundlab() },
  };
  private sim: Sim | null = null;
  private pid = 0;
  private amount = 5;
  private skill: BotSkill = 'normal';
  private itemsOpen = false;
  /** Also the weapons the character could never buy */
  private allWeapons = false;
  /** What the buttons were built for, they are only rebuilt when this changes */
  private built = '';
  private updated = 0;

  constructor(private readonly root: HTMLElement, private readonly clicked: () => void, private readonly open: { pads: () => void; soundlab: () => void }) {
    // Without this a click would move the focus to the button
    root.addEventListener('mousedown', (e) => { if ((e.target as Element).closest('button')) e.preventDefault(); });
    root.addEventListener('click', (e) => this.click(e.target as Element));
  }

  /** Call once per frame. Without a lab simulation the panel is hidden. */
  update(sim: Sim | null, locals: readonly LocalPlayer[], now: number): void {
    this.sim = sim;
    this.root.hidden = !sim?.lab;
    if (!sim?.lab) return;
    const foes = opponents(sim).map((p) => p.id);
    if (!locals.some((l) => l.pid === this.pid) && !foes.includes(this.pid)) this.pid = locals[0]?.pid ?? 0;
    // Which weapons are offered depends on the character and on what is in the hands
    const p = sim.players[this.pid]!;
    const key = `${t.locale} ${this.pid} ${locals.map((l) => l.pid + playerName(l.pid, true))} ${foes} ${this.itemsOpen} ${this.allWeapons} ${p.char} ${p.weapons.map((w) => w.id)}`;
    const rebuild = key !== this.built;
    if (!rebuild && now - this.updated < 100) return;
    if (rebuild) {
      this.built = key;
      this.root.innerHTML = this.html(sim, locals);
    }
    this.updated = now;
    this.show(sim, sim.players[this.pid]!);
  }

  private html(sim: Sim, locals: readonly LocalPlayer[]): string {
    const foes = opponents(sim).map((p, i) => button('player', t.lab.opponent(i + 1), p.id));
    const players = [...locals.map((l) => button('player', playerName(l.pid, true), l.pid)), ...foes];
    const tiers = (action: string, max: number, slot: number) =>
      `<div class="tiers">${Array.from({ length: max }, (_, i) => button(action, roman(i + 1), i + 1, slot)).join('')}</div>`;
    const stat = (id: string, label: string) => `<span>${label}</span><b data-n="${id}"></b>`;
    const slots = [0, 1];
    return `<div class="numbers">${stat('dps', t.lab.dps)}${stat('total', t.lab.total)}${stat('kills', t.lab.kills)}${stat('killTime', t.lab.killTime)}${stat('alive', t.lab.alive)}</div>
      <small>${t.lab.note}</small>
      ${players.length > 1 ? `<h3>${t.lab.player}</h3><div class="tiers">${players.join('')}</div>` : ''}
      <h3>${t.lab.character}</h3>
      <div class="grid">${(Object.keys(CHARACTERS) as CharacterId[]).map((id) => button('character', named(icon('character', id), t.characters[id].name), id, '', about('character', id))).join('')}</div>
      <h3>${t.lab.opponents}</h3>
      <div class="tiers">${Object.keys(BOT_SKILLS).map((id) => explained('skill', 'skill', t.setup.skills[id as BotSkill], id)).join('')}</div>
      <div class="grid">${foes.length < MAX_OPPONENTS ? button('addOpponent', t.lab.addOpponent) : ''}${foes.length ? button('removeOpponent', t.lab.removeOpponent) : ''}</div>
      <div class="numbers">${stat('score', t.lab.score)}${stat('foeDamage', t.lab.opponentDamage)}</div>
      <h3>${t.lab.enemies}</h3>
      <div class="tiers">${AMOUNTS.map((n) => explained('amount', 'amount', `×${n}`, n)).join('')}</div>
      <div class="grid">${ENEMIES.map((id, i) => button('spawn', named(icon('enemy', id), t.enemies[i]!), i, '', about('enemy', i))).join('')}</div>
      <h3>${t.lab.wave}</h3>
      <div class="tiers">${explained('wave', 'wave', '−5', -5)}${explained('wave', 'wave', '−1', -1)}<b data-n="wave"${about('note', 'wave')}></b>${explained('wave', 'wave', '+1', 1)}${explained('wave', 'wave', '+5', 5)}</div>
      <div class="grid">${button('invulnerable', t.lab.invulnerable)}${explained('frozen', 'frozen', t.lab.frozen)}${explained('endless', 'endless', t.lab.endless)}${explained('unlimited', 'unlimited', t.lab.unlimited)}${explained('refill', 'refill', t.lab.refill)}${button('clear', t.lab.clear)}${explained('resetLab', 'reset', t.lab.reset)}${button('pads', t.pads.title)}${button('soundlab', t.soundlab.title)}</div>
      <div class="grid">${explained('allWeapons', 'allWeapons', t.lab.allWeapons)}</div>
      ${slots.map((s) => `<h3>${t.lab.weapon(s + 1)}</h3>${tiers('weaponTier', MAX_WEAPON_TIER, s)}<div class="grid" data-forms="${s}"></div><p class="form" data-form="weapons ${s}"></p><div class="grid">${
        this.weaponsFor(sim.players[this.pid]!, s as 0 | 1).map((id) => button('weapon', named(icon('weapon', id), t.weapons[id].name), id, s, about('weapon', id, this.pid))).join('')}</div>`).join('')}
      ${slots.map((s) => `<h3>${t.lab.ability(s + 1)}</h3>${tiers('abilityTier', MAX_ABILITY_TIER, s)}<p class="form" data-form="abilities ${s}"></p><div class="grid">${
        (Object.keys(ABILITIES) as AbilityId[]).filter((id) => abilitySlot(id) === s).map((id) => button('ability', named(icon('ability', id), t.abilities[id].name), id, s, about('ability', id, this.pid))).join('')}</div>`).join('')}
      <h3>${button('items', named(icon('ui', this.itemsOpen ? 'open' : 'closed'), t.lab.items))}</h3>
      ${this.itemsOpen ? (Object.keys(ITEMS) as ItemId[]).map((id) =>
        `<div class="item">${named(icon('item', id), t.items[id], about('item', id, this.pid))}${button('less', '−', id)}<b data-item="${id}"></b>${button('more', '+', id)}</div>`).join('') : ''}`;
  }

  /** What fits into this hand, and what is in it now */
  private weaponsFor(p: Player, slot: 0 | 1): WeaponId[] {
    return (Object.keys(WEAPONS) as WeaponId[]).filter((id) => this.allWeapons || fits(p.char, slot, id) || p.weapons[slot].id === id);
  }

  /** Writes the current state into the existing elements. */
  private show(sim: Sim, p: Player): void {
    const lab = sim.lab!;
    const numbers: Record<string, string> = {
      dps: num(labDps(lab)), total: num(lab.damage), kills: num(lab.kills), alive: num(sim.zn), wave: num(sim.wave),
      score: `${lab.duel[0]} : ${lab.duel[1]}`, foeDamage: num(lab.duelDamage),
      killTime: lab.killTime === null ? '–' : t.lab.seconds(num(lab.killTime, 2)),
    };
    for (const e of this.root.querySelectorAll<HTMLElement>('[data-n]')) text(e, numbers[e.dataset.n!]!);
    // The form of the level in use, and what is new about it
    for (const e of this.root.querySelectorAll<HTMLElement>('[data-form]')) {
      const [list, slot] = e.dataset.form!.split(' ') as ['weapons' | 'abilities', string], { id } = p[list][Number(slot)]!, tier = rungOf(p[list][Number(slot)]!), news = whatIsNew(id, tier, false);
      e.hidden = !news;
      fill(e, news ? `${formIcon(id, tier)}<span><b>${fullName(id, tier)}</b> ${news}</span>` : '');
    }
    // Where there are two forms to choose from, both of every level so far
    for (const e of this.root.querySelectorAll<HTMLElement>('[data-forms]')) {
      const slot = Number(e.dataset.forms), w = p.weapons[slot as 0 | 1], all = choices(w.id, rungOf(w)).flat();
      e.hidden = !all.length;
      fill(e, all.map(({ at, rung }) => button('weaponForm', formLabel(w.id, at), rung, slot)).join(''));
    }
    for (const e of this.root.querySelectorAll<HTMLElement>('[data-item]')) text(e, String(p.items[e.dataset.item as ItemId] ?? 0));
    for (const e of this.root.querySelectorAll<HTMLElement>('button')) {
      const { a, v, s } = e.dataset;
      e.classList.toggle('on', this.actions[a!]?.on?.({ sim, lab, pid: this.pid, p, slot: Number(s) as 0 | 1, id: v!, n: Number(v) }) ?? false);
    }
  }

  private click(target: Element): void {
    const b = target.closest<HTMLElement>('button'), sim = this.sim;
    if (!b || !sim?.lab) return;
    b.blur();
    const { a, v, s } = b.dataset, pid = this.pid;
    this.actions[a!]?.run({ sim, lab: sim.lab, pid, p: sim.players[pid]!, slot: Number(s) as 0 | 1, id: v!, n: Number(v) });
    this.updated = -Infinity; // show the change in the next frame
    this.clicked();
  }
}
