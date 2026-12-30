/**
 * The showcase of the lab at the left side of the screen: characters, weapons, abilities and items as cards with
 * pictures, one click to try them, scenes with enemies, a demo and the owner's verdicts. Everything comes from the
 * tables in content.ts, so new things show up by themselves.
 *
 * Like the panel of the lab, its buttons never take the keyboard focus, so all keys stay with the game. Only the
 * note field takes it, and typing there moves nobody.
 */
import { t } from '../i18n';
import { categoryIcon, icon } from '../icons';
import { formIcon, formLabel, fullName, whatIsNew } from '../levelwords';
import { about } from '../info';
import { keyLabel } from '../input';
import { byId, coins, escape, fill, key, keys, named, num, roman, supply } from '../markup';
import { itemEffects } from '../omentext';
import { PLAYER_CSS } from '../colors';
import type { Renderer } from '../render/renderer';
import { createBot, type Bot } from '../sim/bot';
import { helps } from '../sim/benefit';
import {
  ABILITIES, CATEGORIES, CHARACTERS, ITEMS, MAX_ABILITY_TIER, MAX_WEAPON_TIER, RECOIL, WEAPONS, abilitySlot, weapon, weaponAt, levelPower,
  type AbilityId, type Category, type CharacterId, type ItemId, type WeaponId,
} from '../sim/content';
import { addItem, giveAbility, giveWeapon, opponents, removeItem, setCharacter } from '../sim/lab';
import { SCENES, abilityScene, characterScene, playScene, weaponScene, type SceneId } from '../sim/scenes';
import { shieldStrength } from '../sim/kits/shield';
import { choices } from '../sim/forms';
import { rungOf, tierIn } from '../sim/rung';
import type { Player, PlayerInput, Sim } from '../sim/sim';
import { percent, weaponPower } from '../statinfo';
import type { LocalPlayer } from '../ui';
import { abilityValues, cooldownText, rangeOf, weaponValues } from '../values';
import { carriers, characterIds, hands, isNew, isReworked, itemOffer, slotFor, usefulFor, type Kind } from './catalog';
import { copyText } from './clipboard';
import { judgeKey, readJudgements, report, vote, write, NOTE_LENGTH, type Judgements } from './judge';
import { paintCharacter, paintCloseUp, paintWeapon } from './portrait';

const TABS: readonly Kind[] = ['character', 'weapon', 'ability', 'item'];
const STORAGE = 'rotbox.lab.judgements';
/** Key that opens and closes the showcase */
export const SHOWCASE_KEY = 'KeyB';
/** Previous and next thing. The arrow keys aim. */
export const BROWSE_KEYS = ['PageUp', 'PageDown'] as const;
/** Pictures are redrawn this often, in milliseconds */
const PAINT_EVERY = 33;

/** What the level in the hand is called and what is new about it */
const form = (id: WeaponId | AbilityId, tier: number) => (whatIsNew(id, tier, false) ? `<p class="news"><b>${fullName(id, tier)}</b> ${whatIsNew(id, tier, false)}</p>` : '');
/** Those out of crates stay a surprise, the panel of the lab has them */
const weaponIds = () => CATEGORIES.filter((c) => c !== 'crate').flatMap((c) => (Object.keys(WEAPONS) as WeaponId[]).filter((id) => weapon(id).cat === c));
const abilityIds = () => (Object.keys(ABILITIES) as AbilityId[]).sort((a, b) => abilitySlot(a) - abilitySlot(b));
const IDS: Record<Kind, () => readonly string[]> = { character: characterIds, weapon: weaponIds, ability: abilityIds, item: () => Object.keys(ITEMS) };

const button = (action: string, label: string, value: string | number = '', on = false, extra = '') =>
  `<button tabindex="-1" data-a="${action}" data-v="${value}" class="${on ? 'on' : ''}" ${extra}>${label}</button>`;

const tryLabel = (scene: SceneId) => named(icon('ui', 'play'), t.lab.show.tryIt(t.lab.show.scenes[scene]));

export const thingName = (kind: Kind, id: string): string => {
  const names: Record<Kind, () => string | undefined> = {
    character: () => t.characters[id as CharacterId]?.name,
    weapon: () => t.weapons[id as WeaponId]?.name,
    ability: () => t.abilities[id as AbilityId]?.name,
    item: () => t.items[id as ItemId],
  };
  return names[kind]() ?? id;
};

/** What the player is doing with the showcase, between two frames */
interface View { sim: Sim; pid: number; p: Player; labels: readonly string[]; keys: boolean }

export class Showcase {
  private open = true;
  private tab: Kind = 'character';
  /** What is selected per tab. The character is always the one being played. */
  private selected: Partial<Record<Kind, string>> = {};
  private demo: Bot | null = null;
  /** Scenes start like this, until the switch is used: nobody wants to die while reading a card */
  private god = true;
  /** The card that was selected at the last rebuild, to scroll to another one */
  private shown = '';
  private view: View | null = null;
  private sim: Sim | null = null;
  private built = '';
  private painted = 0;
  /** Scrolls the selected card into view after the next rebuild */
  private reveal: ScrollLogicalPosition | null = null;
  private judged: Judgements = readJudgements(localStorage.getItem(STORAGE));
  /** Counts the thumbs, to rebuild the cards */
  private votes = 0;
  private readonly root = document.createElement('aside');
  private readonly opener = document.createElement('button');

  constructor(private readonly renderer: Renderer, private readonly clicked: () => void, private readonly toast: (message: string) => void) {
    this.root.id = 'showcase';
    this.opener.id = 'showcaseOpen';
    this.opener.tabIndex = -1;
    this.root.hidden = this.opener.hidden = true;
    this.root.innerHTML = '<header></header><nav></nav><div class="cards"></div><footer></footer>';
    byId('lab').before(this.root, this.opener);
    for (const e of [this.root, this.opener]) {
      // Without this a click would move the focus to the button
      e.addEventListener('mousedown', (event) => {
        if ((event.target as Element).closest('input')) return;
        event.preventDefault();
        (document.activeElement as HTMLElement | null)?.blur();
      });
    }
    this.root.addEventListener('click', (e) => this.click(e.target as Element));
    this.opener.addEventListener('click', () => { this.toggle(); this.clicked(); });
    this.root.addEventListener('input', (e) => {
      const input = e.target as HTMLInputElement;
      this.keep(write(this.judged, input.dataset.k!, input.value));
    });
    this.root.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === 'Escape') (e.target as HTMLElement).blur(); });
    // Any key takes over again from the demo
    addEventListener('keydown', (e) => {
      if (e.code !== SHOWCASE_KEY && !e.repeat && !(e.target instanceof HTMLInputElement)) this.demo = null;
    });
  }

  toggle(): void {
    this.open = !this.open;
    this.built = '';
  }

  /** The window has another size: the selected card stays in sight */
  resized(): void {
    this.reveal = 'start';
    this.built = '';
  }

  /** The previous or next thing of the tab, and try it right away */
  browse(step: number): void {
    const v = this.view;
    if (!v || !this.open) return;
    const ids = IDS[this.tab](), at = ids.indexOf(this.current(v, this.tab));
    this.pick(v, ids[(at + step + ids.length) % ids.length]!);
    this.reveal = 'start';
    this.clicked();
  }

  /** The computer plays for the first player just now */
  drives(sim: Sim): boolean { return !!this.demo && sim === this.sim; }
  /** What the player of the lab does in this step: what they press, or what the computer does during the demo */
  drive(sim: Sim, own: PlayerInput): PlayerInput {
    if (!this.demo || sim !== this.sim) return own;
    if (!own.buttons && !own.mx && !own.my) return this.demo.input(sim);
    this.demo = null;
    return own;
  }

  /** Call once per frame, right after the renderer. Without a lab simulation everything is hidden. */
  update(sim: Sim | null, locals: readonly LocalPlayer[], now: number): void {
    const local = locals[0];
    this.view = null;
    this.root.hidden = this.opener.hidden = true;
    if (!sim?.lab || !local) return;
    if (sim !== this.sim) {
      this.sim = sim;
      this.open = true;
      this.demo = null;
      this.built = '';
      this.selected = {};
      this.shown = '';
      this.god = true;
    }
    this.view = { sim, pid: local.pid, p: sim.players[local.pid]!, labels: local.device.labels, keys: local.device.kind === 'keyboard' };
    this.root.hidden = !this.open;
    this.opener.hidden = this.open;
    fill(this.opener, `${named(icon('ui', 'sparkle'), t.lab.show.open)}${this.view.keys ? ` ${key(keyLabel(SHOWCASE_KEY))}` : ''}`);
    if (!this.open) return;
    this.build(this.view);
    if (now - this.painted >= PAINT_EVERY) { this.painted = now; this.paint(this.view, now / 1000); }
  }

  private current(v: View, kind: Kind): string {
    if (kind === 'character') return v.p.char;
    const fallback: Record<Exclude<Kind, 'character'>, string> = { weapon: v.p.weapons[0].id, ability: v.p.abilities[1].id, item: Object.keys(ITEMS)[0]! };
    return this.selected[kind] ?? fallback[kind];
  }

  private suggested(v: View): SceneId {
    const id = this.current(v, this.tab);
    const by: Record<Kind, () => SceneId> = {
      character: () => characterScene(id as CharacterId), weapon: () => weaponScene(id as WeaponId), ability: () => abilityScene(id as AbilityId), item: () => 'crowd',
    };
    return by[this.tab]();
  }

  /** One click equips: the thing is selected and in the player's hands */
  private pick(v: View, id: string): void {
    const { sim, pid, p } = v;
    const equip: Record<Kind, () => void> = {
      character: () => { if (p.char !== id) setCharacter(sim, pid, id as CharacterId); },
      weapon: () => {
        if (p.weapons.some((w) => w.id === id)) return;
        giveWeapon(sim, pid, slotFor(p.char, id as WeaponId), id as WeaponId, 1);
      },
      ability: () => {
        const slot = abilitySlot(id as AbilityId);
        if (p.abilities[slot].id !== id) giveAbility(sim, pid, id as AbilityId, 1);
      },
      item: () => { if (!p.items[id as ItemId]) addItem(sim, pid, id as ItemId); },
    };
    equip[this.tab]();
    this.selected[this.tab] = id;
    this.reveal = 'nearest';
    this.built = '';
  }

  private click(target: Element): void {
    const v = this.view, b = target.closest<HTMLElement>('[data-a]');
    if (!v || !b || target.closest('input')) return;
    const { a, v: value = '' } = b.dataset, { sim, pid, p } = v, n = Number(value);
    const run: Record<string, () => void> = {
      tab: () => { this.tab = value as Kind; this.reveal = 'start'; },
      close: () => this.toggle(),
      pick: () => this.pick(v, value),
      step: () => this.browse(n),
      scene: () => this.play(v, value as SceneId),
      demo: () => this.toggleDemo(v),
      god: () => { this.god = sim.god = !sim.god; },
      reset: () => { this.demo = null; this.play(v, this.suggested(v)); },
      hand: () => giveWeapon(sim, pid, n as 0 | 1, this.current(v, 'weapon') as WeaponId, 1),
      weaponTier: () => {
        const slot = p.weapons.findIndex((w) => w.id === this.current(v, 'weapon'));
        if (slot >= 0) giveWeapon(sim, pid, slot as 0 | 1, p.weapons[slot]!.id, a === 'weaponForm' ? n : rungOf({ tier: n, forms: p.weapons[slot]!.forms }));
      },
      abilityTier: () => giveAbility(sim, pid, this.current(v, 'ability') as AbilityId, n),
      more: () => addItem(sim, pid, value as ItemId),
      less: () => removeItem(sim, pid, value as ItemId),
      noItems: () => { for (const id of Object.keys(p.items) as ItemId[]) while (p.items[id]) removeItem(sim, pid, id); },
      up: () => this.judge(value, 1),
      down: () => this.judge(value, -1),
      copy: () => this.copy(),
    };
    run[a === 'weaponForm' ? 'weaponTier' : a!]?.();
    this.built = '';
    this.clicked();
  }

  private play(v: View, scene: SceneId): void {
    playScene(v.sim, v.pid, scene);
    v.sim.god = this.god;
  }

  private toggleDemo(v: View): void {
    if (this.demo) { this.demo = null; return; }
    // Without anything to do there is nothing to watch
    if (!v.sim.zn && !opponents(v.sim).length) this.play(v, this.suggested(v));
    this.demo = createBot(v.pid, 'hard', v.sim.tick);
  }

  /** Changes a note from outside: the keyboard on the screen */
  note(k: string, text: string): void {
    this.keep(write(this.judged, k, text));
    const field = this.root.querySelector<HTMLInputElement>(`input[data-k="${k}"]`);
    if (field) field.value = text;
  }
  /** The tab before or after */
  turn(step: 1 | -1): string {
    this.tab = TABS[(TABS.indexOf(this.tab) + step + TABS.length) % TABS.length]!;
    this.reveal = 'start';
    this.built = '';
    this.clicked();
    return this.tab;
  }

  private judge(k: string, v: 1 | -1): void {
    this.keep(vote(this.judged, k, v));
    this.votes++;
  }
  private keep(next: Judgements): void {
    this.judged = next;
    try { localStorage.setItem(STORAGE, JSON.stringify(next)); } catch { /* storage is full, the verdicts stay until the page is left */ }
  }
  private copy(): void {
    const all = report(this.judged, t.lab.show.heading, t.lab.show.tabs, thingName);
    void copyText(all).then((ok) => this.toast(ok ? t.lab.show.copied : t.lab.show.notCopied));
  }

  // ── Building ─────────────────────────────────────────────────────

  private build(v: View): void {
    const { sim, p } = v, show = t.lab.show;
    const [header, nav, list, footer] = this.root.children as unknown as HTMLElement[];
    const state = [
      t.locale, this.tab, this.current(v, this.tab), p.char, v.labels, p.weapons.map((w) => w.id + rungOf(w)), p.abilities.map((a) => a.id + a.tier),
      JSON.stringify(p.items), sim.god, !!this.demo, this.votes,
    ].join('|');
    const count = Object.keys(this.judged).length;
    fill(footer!, button('copy', named(icon('ui', 'copy'), show.copy(count)), '', false, about('note', 'copy')));
    if (state === this.built) return;
    this.built = state;
    const scene = this.suggested(v);
    header!.innerHTML = TABS.map((k) => button('tab', show.tabs[k], k, k === this.tab)).join('') + button('close', icon('ui', 'cross'), '', false, `aria-label="${show.close}" title="${show.close} (${keyLabel(SHOWCASE_KEY)})"`);
    nav!.innerHTML = `${button('scene', tryLabel(scene), scene, false, `data-try${about('scene', scene)}`)}
      <div class="chips">${(Object.keys(SCENES) as SceneId[]).map((id) => button('scene', show.scenes[id], id, false, about('scene', id))).join('')}</div>
      <div class="chips">${button('demo', named(icon('ui', 'demo'), show.demo), '', !!this.demo, about('note', 'demo'))}${button('god', named(icon('ui', 'shield'), show.invulnerable), '', sim.god)}${button('reset', named(icon('ui', 'reset'), show.reset), '', false, about('note', 'resetScene'))}</div>
      ${this.demo ? `<p class="hint">${show.demoHint}</p>` : ''}`;
    const focus = document.activeElement as HTMLInputElement | null, typing = focus && list!.contains(focus) ? { k: focus.dataset.k, at: focus.selectionStart } : null;
    const top = list!.scrollTop, now = `${this.tab} ${this.current(v, this.tab)}`;
    // Also when it was changed elsewhere, e.g. by the panel at the right
    if (now !== this.shown) this.reveal ??= 'start';
    this.shown = now;
    const cards: Record<Kind, () => string> = {
      character: () => `${v.keys ? `<p class="hint">${show.browse(keys(BROWSE_KEYS))}</p>` : ''}${characterIds().map((id) => this.characterCard(v, id)).join('')}`,
      weapon: () => CATEGORIES.map((c) => {
        const ids = weaponIds().filter((id) => weapon(id).cat === c);
        return ids.length ? `<h3>${named(categoryIcon(c), t.categories[c])}</h3>${ids.map((id) => this.weaponCard(v, id)).join('')}` : '';
      }).join(''),
      ability: () => ([0, 1] as const).map((slot) =>
        `<h3>${slot ? t.actions.ability2 : t.actions.ability1}</h3>${abilityIds().filter((id) => abilitySlot(id) === slot).map((id) => this.abilityCard(v, id)).join('')}`).join(''),
      item: () => `<div class="chips">${button('noItems', show.clearItems)}</div>${(Object.keys(ITEMS) as ItemId[]).map((id) => this.itemCard(v, id)).join('')}`,
    };
    list!.innerHTML = cards[this.tab]();
    list!.scrollTop = top;
    if (this.reveal) list!.querySelector('.card.sel')?.scrollIntoView({ block: this.reveal });
    this.reveal = null;
    if (!typing) return;
    const again = list!.querySelector<HTMLInputElement>(`input[data-k="${typing.k}"]`);
    again?.focus();
    again?.setSelectionRange(typing.at, typing.at);
  }

  private badges(kind: Kind, id: string): string {
    const show = t.lab.show, j = this.judged[judgeKey(kind, id)];
    const tag = isNew(kind, id) ? `<i class="new">${show.isNew}</i>` : kind === 'character' && isReworked(id as CharacterId) ? `<i class="new re">${show.reworked}</i>` : '';
    return `${tag}${j?.vote ? `<span class="mark">${icon('ui', j.vote > 0 ? 'thumb-up' : 'thumb-down')}</span>` : ''}`;
  }

  private verdict(kind: Kind, id: string): string {
    const k = judgeKey(kind, id), j = this.judged[k];
    return `<div class="verdict">${button('up', icon('ui', 'thumb-up'), k, j?.vote === 1, about('note', 'vote'))}${button('down', icon('ui', 'thumb-down'), k, j?.vote === -1, about('note', 'vote'))}
      <input data-k="${k}" type="text" maxlength="${NOTE_LENGTH}" autocomplete="off" placeholder="${t.lab.show.note}" value="${escape(j?.note ?? '')}"></div>`;
  }

  /** A card: picture, name and one line, and everything else when it is selected */
  private card(v: View, kind: Kind, id: string, picture: string, sub: string, details: () => string, extra = ''): string {
    const sel = this.current(v, this.tab) === id;
    return `<div class="card ${kind} ${extra}${sel ? ' sel' : ''}" data-a="pick" data-v="${id}">
      <div class="top"${sel ? '' : about(kind, id, v.pid)}>${picture}<div><h4>${thingName(kind, id)}${this.badges(kind, id)}</h4><p>${sub}</p></div></div>
      ${sel ? details() + this.verdict(kind, id) : ''}</div>`;
  }

  private characterCard(v: View, id: CharacterId): string {
    const c = CHARACTERS[id], words = t.characters[id], show = t.lab.show, sel = v.p.char === id;
    const live = sel ? `<figure><canvas class="live"></canvas><figcaption>${show.live}</figcaption></figure>` : '';
    return this.card(v, 'character', id, `<canvas class="pic" data-char="${id}"></canvas>${live}`, words.desc, () => {
      const passive = t.passives[c.passive];
      const abilities = c.abilities.map((a, n) => `<div class="skill"><em>${icon('ability', a)}</em><div><b>${key(v.labels[n + 2]!)} ${t.abilities[a].name}</b><p>${t.abilities[a].desc}</p></div></div>`);
      const slots = c.slots.map((cats, n) => `<dt>${show.hand(n + 1)} ${key(v.labels[n]!)}</dt><dd>${(cats as readonly Category[]).map((cat) => named(categoryIcon(cat), t.categories[cat])).join('')}
        <small${about('weapon', c.weapons[n]!, v.pid)}>${t.weapons[c.weapons[n]!].name}</small></dd>`);
      return `<ul>${words.plus.map((s) => `<li class="pos">+ ${s}</li>`).join('')}${words.minus.map((s) => `<li class="neg">− ${s}</li>`).join('')}</ul>
        <div class="skill"><em>${icon('passive', c.passive)}</em><div><b>${show.passive}: ${passive.name}</b><p>${passive.desc}</p></div></div>
        ${abilities.join('')}<dl class="hands">${slots.join('')}</dl>
        <div class="row2">${button('step', icon('ui', 'left'), -1)}${button('scene', tryLabel(characterScene(id)), characterScene(id), false, about('scene', characterScene(id)))}${button('step', icon('ui', 'right'), 1)}</div>`;
    });
  }

  private weaponCard(v: View, id: WeaponId): string {
    const { p } = v, show = t.lab.show, d = weapon(id), held = p.weapons.findIndex((w) => w.id === id), tier = held >= 0 ? rungOf(p.weapons[held]!) : 1;
    const sub = `<span class="r${d.rarity}">${t.rarity[d.rarity]}</span>${held >= 0 ? ` · ${show.hand(held + 1)} ${key(v.labels[held]!)}` : ''}`;
    return this.card(v, 'weapon', id, `<canvas class="pic wide" data-weapon="${id}" data-tier="${tier}"></canvas>`, sub, () => {
      const def = weaponAt(id, tier), s = t.shop.seconds, rows: [string, string][] = [];
      if (def.kind === 'shield') rows.push([show.block, num(shieldStrength(id, tier), 0)], [show.damage, num(def.damage * levelPower(id, tier), 0)]);
      if (def.kind === 'tool') rows.push(...weaponValues(id, p.stats).map((x): [string, string] => [x.label, x.at(tier)]));
      if (def.kind === 'ranged' || def.kind === 'melee') {
        const power = weaponPower(id, tier, p.stats);
        rows.push([show.damage, `${num(power.hit, 0)}${power.pellets > 1 ? ` × ${power.pellets}` : ''}`], [show.rate, num(power.rate)], [show.dps, num(power.dps, 0)]);
      }
      if (def.feed && def.kind !== 'tool') rows.push([show.ammo, t.feeds[def.feed].amount(supply(def, def.capacity!))], [show.reload, s(num(def.reload!, 2))]);
      if (def.kind === 'ranged') rows.push([show.range, num(rangeOf(id, tier), 0)]);
      if (def.kind === 'melee') rows.push([show.range, num(rangeOf(id, tier), 0)], [show.arc, `${num((def.arc! * 180) / Math.PI, 0)}°`]);
      if (def.blast) rows.push([show.blast, num(def.blast)]);
      if (def.pierce && def.pierce < 99) rows.push([show.pierce, num(def.pierce)]);
      rows.push([show.move, percent(t, def.move * 100)]);
      if (def.recoil) rows.push([show.recoil, show.recoils[def.recoil >= RECOIL.heavy ? 'heavy' : 'light']]);
      rows.push([show.price, coins(d.price)]);
      const who = carriers(id).map((c) => `<span class="${c === p.char ? 'own' : ''}">${named(icon('character', c), t.characters[c].name, about('character', c))} <small>${hands(c, id).join('+')}</small></span>`);
      return `<p>${t.weapons[id].desc}</p>${form(id, tier)}<dl>${rows.map(([k, value]) => `<dt>${k}</dt><dd>${value}</dd>`).join('')}</dl>
        <div class="row2">${button('hand', show.hand(1), 0, held === 0)}${button('hand', show.hand(2), 1, held === 1)}</div>
        ${held >= 0 ? this.tiers('weaponTier', MAX_WEAPON_TIER, tierIn(tier)) : ''}
        ${held >= 0 ? choices(id, tier).map((all) => `<div class="row2">${all.map((o) => button('weaponForm', formLabel(id, o.at), o.rung, o.rung === tier)).join('')}</div>`).join('') : ''}
        <b class="sub">${show.carriers}</b><div class="who">${who.join('') || show.nobody}</div>
        ${hands(p.char, id).length ? '' : `<p class="neg">${show.notForYou}</p>`}${this.tryIt(weaponScene(id))}`;
    });
  }

  private abilityCard(v: View, id: AbilityId): string {
    const { p } = v, show = t.lab.show, a = ABILITIES[id], slot = abilitySlot(id), have = p.abilities[slot].id === id, tier = have ? p.abilities[slot].tier : 1;
    const sub = `<span class="r${a.rarity}">${t.rarity[a.rarity]}</span>${have ? ` · ${key(v.labels[slot + 2]!)}` : ''}`;
    return this.card(v, 'ability', id, `<em class="picture">${formIcon(id, tier)}</em>`, sub, () => {
      // One value where all tiers are the same
      const tiers = (at: (n: number) => string) => [...new Set(Array.from({ length: MAX_ABILITY_TIER }, (_, i) => at(i + 1)))].join(' / ');
      const rows = [{ label: show.cooldown, at: (n: number) => cooldownText(id, n, p.stats.cooldown) }, ...abilityValues(id)].map((x) => `<dt>${x.label}</dt><dd>${tiers(x.at)}</dd>`);
      const owners = characterIds().filter((c) => (CHARACTERS[c].abilities as readonly AbilityId[]).includes(id)).map((c) => `<span class="${c === p.char ? 'own' : ''}">${named(icon('character', c), t.characters[c].name, about('character', c))}</span>`);
      return `<p>${t.abilities[id].desc}</p>${form(id, tier)}<dl>${rows.join('')}<dt>${show.price}</dt><dd>${coins(a.price)}</dd></dl>
        ${have ? this.tiers('abilityTier', MAX_ABILITY_TIER, tier) : ''}
        <b class="sub">${show.owners}</b><div class="who">${owners.join('') || show.nobody}</div>${this.tryIt(abilityScene(id))}`;
    });
  }

  private itemCard(v: View, id: ItemId): string {
    const { p } = v, show = t.lab.show, def = ITEMS[id], count = p.items[id] ?? 0, useless = !helps(p, itemOffer(id));
    const sub = `${itemEffects(id).join(' · ')}${count ? ` <b class="count">×${count}</b>` : ''}`;
    return this.card(v, 'item', id, `<em class="picture">${icon('item', id)}</em>`, sub, () => {
      const good = usefulFor(id);
      const who = characterIds().map((c) => `<span class="${good.includes(c) ? '' : 'no'}${c === p.char ? ' own' : ''}">${named(icon('character', c), t.characters[c].name, about('character', c))}</span>`);
      return `<dl><dt>${show.price}</dt><dd><span class="r${def.rarity}">${t.rarity[def.rarity]}</span> · ${coins(def.price)}</dd></dl>
        ${useless ? `<p class="neg">${show.useless}</p>` : ''}
        <div class="row2">${button('less', '−', id)}<b>${show.have(count)}</b>${button('more', '+', id)}</div>
        <b class="sub">${show.usefulFor}</b><div class="who">${who.join('')}</div>${this.tryIt('crowd')}`;
    }, useless ? 'useless' : '');
  }

  private tiers(action: string, max: number, now: number): string {
    return `<div class="row2"><span>${t.lab.show.tier}</span>${Array.from({ length: max }, (_, i) => button(action, roman(i + 1), i + 1, i + 1 === now)).join('')}</div>`;
  }
  private tryIt(scene: SceneId): string {
    return `<div class="row2">${button('scene', tryLabel(scene), scene, false, about('scene', scene))}</div>`;
  }

  // ── Pictures ─────────────────────────────────────────────────────

  /** Redraws the pictures that are in view */
  private paint(v: View, time: number): void {
    const list = this.root.children[2] as HTMLElement, frame = list.getBoundingClientRect(), atlas = this.renderer.atlas;
    for (const c of list.querySelectorAll('canvas')) {
      const r = c.getBoundingClientRect();
      if (r.bottom < frame.top || r.top > frame.bottom) continue;
      const { char, weapon: w, tier } = c.dataset;
      if (char) { paintCharacter(c, atlas, char as CharacterId, PLAYER_CSS[v.pid]!, time); continue; }
      if (w) { paintWeapon(c, atlas, w as WeaponId, time, Number(tier)); continue; }
      const at = this.renderer.onScreen(v.pid);
      if (at) paintCloseUp(c, this.renderer.app.canvas, at);
    }
  }
}
