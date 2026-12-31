/** The controls for the fingers above the field, and the screen on which they are arranged. */
import './look/thumbs.css';
import { Focus, direction } from './focus';
import { t } from './i18n';
import { PLAYER_CSS } from './colors';
import { icon } from './icons';
import { formIcon } from './levelwords';
import type { MenuInput } from './input';
import { byId, fill, supply, text } from './markup';
import { FEEDS, LOW_AMMO, capacity, weaponOf } from './sim/content';
import { isTool, toolWait } from './sim/tools';
import { rungOf } from './sim/rung';
import { crowding } from './sim/units';
import { LOW_GUARD, guardState } from './sim/kits/shield';
import { abilityWait, akimbo, reloadOf, type Player, type Sim } from './sim/sim';
import { XP_BAR, showXp } from './xpbar';
import type { Touch } from './touch';
import { STICK, type Finger } from './touchfingers';
import { PARTS, THUMBS, circleOf, isWalkArea, placeAt, resized, thumbRoom, unitOf, type Circle, type Frame, type PartId, type ThumbId, type TouchSettings } from './touchlayout';
import { abilityNote, abilityShare, reviveLeft, reviving, toolShare } from './ui';

const LABELS = { fire: 'primary', fire2: 'primary', weapon2: 'secondary', ability1: 'ability1', ability2: 'ability2', reload: 'reload' } as const;
const nameOf = (part: PartId): string => (part === 'stick' ? t.touch.stick : part === 'fire2' ? t.touch.secondShort : t.actions[LABELS[part]]);
/** Which weapon or ability a button is for */
const SLOT: Record<ThumbId, readonly ['weapon' | 'ability' | 'reload', 0 | 1]> = {
  fire: ['weapon', 0], fire2: ['weapon', 0], weapon2: ['weapon', 1], ability1: ['ability', 0], ability2: ['ability', 1], reload: ['reload', 0],
};

/** The window, and what the camera or the round corners of a phone take from it. probe: an element with these insets as its padding */
function frameOf(probe: HTMLElement): Frame {
  const s = getComputedStyle(probe), px = (v: string) => parseFloat(v) || 0;
  return { w: innerWidth, h: innerHeight, left: px(s.paddingLeft), right: px(s.paddingRight), top: px(s.paddingTop), bottom: px(s.paddingBottom) };
}
function put(e: HTMLElement, { x, y, r }: Circle): void {
  Object.assign(e.style, { left: `${x - r}px`, top: `${y - r}px`, width: `${r * 2}px`, height: `${r * 2}px` });
}
/** Neither zooms, selects, scrolls nor clicks. Clicks would land on the menu that has just opened. */
function calm(e: HTMLElement): void {
  for (const type of ['touchstart', 'touchmove', 'touchend'] as const) e.addEventListener(type, (event) => { if (event.cancelable) event.preventDefault(); }, { passive: false });
  e.addEventListener('contextmenu', (event) => event.preventDefault());
}

export class TouchView {
  private readonly root = byId('thumbs');
  private readonly buttons: Record<ThumbId, HTMLElement>;
  private readonly walking: HTMLElement;
  private readonly looking: HTMLElement;
  private rest: Circle = { x: 0, y: 0, r: 0 };
  private frame: Frame | null = null;
  private on = false;
  /** The panels of the lab are open */
  private panels = false;
  /** Pixels at each side for the thumbs, 0: nobody plays by touch */
  room = 0;

  constructor(private readonly touch: Touch, private readonly settings: () => TouchSettings) {
    const stick = (what: string) => `<div class="stick ${what}"><i></i></div>`;
    const thumb = (id: ThumbId) => `<div class="thumb ${id}" data-b="${id}"><em></em><i class="cd"></i><i class="dir"></i><b class="secs"></b><b class="count"></b>${XP_BAR}${id === 'weapon2' ? `<b class="mend" hidden>${icon('ui', 'heart')}<i></i></b>` : ''}</div>`;
    this.root.innerHTML = `${stick('walk')}${stick('aiming')}${THUMBS.map(thumb).join('')}<p class="turn"></p>
      <div class="tools"><button tabindex="-1" data-do="panels" data-pad="page">${icon('ui', 'sparkle')}</button><button tabindex="-1" data-do="menu" data-pad="start">${icon('ui', 'pause')}</button></div>`;
    this.buttons = Object.fromEntries(THUMBS.map((id) => [id, this.root.querySelector<HTMLElement>(`[data-b=${id}]`)!])) as Record<ThumbId, HTMLElement>;
    this.walking = this.root.querySelector('.stick.walk')!;
    this.looking = this.root.querySelector('.stick.aiming')!;
    calm(this.root);
    this.listen();
  }

  private listen(): void {
    const { root, touch: { fingers } } = this;
    // The mouse belongs to somebody else, only the two buttons at the top take its clicks
    root.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse' || !(e.target instanceof Element) || e.target.closest('.tools')) return;
      const part = e.target.closest<HTMLElement>('[data-b]')?.dataset.b as ThumbId | undefined;
      if (fingers.press(e.pointerId, part ?? (isWalkArea(e.clientX, innerWidth, this.settings().mirrored) ? 'walk' : 'look'), e.clientX, e.clientY)) root.setPointerCapture(e.pointerId);
    });
    root.addEventListener('pointermove', (e) => fingers.move(e.pointerId, e.clientX, e.clientY));
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) root.addEventListener(type, (e) => fingers.lift(e.pointerId, performance.now()));
    // A second finger never makes a click, so taps are taken as they are
    const tools = root.querySelector('.tools')!, press = (e: Event) => { const b = (e.target as Element).closest<HTMLElement>('[data-do]'); if (b) this.act(b.dataset.do!); };
    tools.addEventListener('pointerup', (e) => { if ((e as PointerEvent).pointerType === 'touch') press(e); });
    tools.addEventListener('click', press);
    addEventListener('blur', () => fingers.clear());
    document.addEventListener('visibilitychange', () => fingers.clear());
    addEventListener('resize', () => { this.frame = null; });
  }
  private act(what: string): void {
    if (what === 'menu') this.touch.openMenu(); else this.panels = !this.panels;
  }

  /** False if the panels of the lab are closed */
  closePanels(): boolean {
    const open = this.panels;
    this.panels = false;
    return open;
  }

  /** Something in the settings has changed */
  changed(): void { this.frame = null; }

  /**
   * Call once per frame. plays: somebody at this screen plays by touch. sim: null while a menu is open, then nothing
   * stays pressed. operated: a controller uses the panels of the lab
   */
  update(plays: boolean, sim: Sim | null, pid: number, operated: boolean): void {
    const p = sim?.players[pid], { body } = document, on = plays && !!p, lab = !!sim?.lab;
    if (!sim) this.panels = false;
    const open = lab && (this.panels || operated);
    body.classList.toggle('touchplay', plays);
    body.classList.toggle('panels', open);
    if (on !== this.on) { this.on = on; this.root.hidden = !on; this.frame = null; }
    if (!on || open) this.touch.fingers.clear();
    if (!plays) { this.room = 0; return; }
    if (!this.frame || !this.room) this.place();
    if (!on) return;
    this.root.classList.toggle('lab', lab);
    const toggle = this.root.querySelector<HTMLElement>('[data-do=panels]')!;
    toggle.classList.toggle('on', open);
    fill(toggle, icon('ui', open ? 'cross' : 'sparkle'));
    this.show(sim!, p!);
  }

  private place(): void {
    const s = this.settings(), f = frameOf(this.root), { root } = this;
    // Turning the phone moves everything away from below the fingers
    if (this.frame === null) this.touch.fingers.clear();
    this.frame = f;
    this.touch.fingers.unit = unitOf(s, f);
    this.room = thumbRoom(s, f);
    root.style.setProperty('--see', String(s.opacity / 100));
    for (const id of THUMBS) put(this.buttons[id], circleOf(id, s, f));
    this.buttons.fire2.hidden = !s.second;
    this.rest = circleOf('stick', s, f);
    text(root.querySelector('.turn')!, t.touch.turn);
    for (const b of root.querySelectorAll<HTMLElement>('.tools button')) b.setAttribute('aria-label', b.dataset.do === 'menu' ? t.settings.openMenu : t.hints.panels);
  }

  private show(sim: Sim, p: Player): void {
    this.root.style.setProperty('--c', PLAYER_CSS[p.id]!);
    const { fingers } = this.touch, down = new Map([...fingers.down.values()].map((f) => [f.grip, f]));
    this.stick(this.walking, down.get('walk'), this.rest);
    this.stick(this.looking, down.get('look'), null);
    for (const id of THUMBS) {
      const e = this.buttons[id], [kind, n] = SLOT[id], f = down.get(id);
      e.classList.toggle('down', !!f);
      e.classList.toggle('aims', !!f?.dir);
      if (f?.dir) e.style.setProperty('--turn', `${Math.atan2(f.dir.y, f.dir.x).toFixed(2)}rad`);
      switch (kind) {
        case 'weapon': this.weapon(e, sim, p, n); if (id === 'weapon2') reviving(sim, p, p.weapons[1].id, e); break;
        case 'ability': this.ability(e, sim, p, n); break;
        case 'reload': this.reload(e, p); break;
      }
    }
  }
  private stick(e: HTMLElement, f: Finger | undefined, rest: Circle | null): void {
    e.hidden = !f && !rest;
    e.classList.toggle('down', !!f);
    const r = STICK.radius * this.touch.fingers.unit;
    const at = f ? { ...f.from, r } : rest;
    if (at) put(e, at);
    (e.firstElementChild as HTMLElement).style.transform = f ? `translate(${f.at.x - f.from.x}px, ${f.at.y - f.from.y}px)` : '';
  }
  /** left: how much of the button is still dark, 1 to 0 */
  private state(e: HTMLElement, left: number, seconds: string, count: string): void {
    const share = left.toFixed(2);
    if (e.dataset.left !== share) { e.dataset.left = share; e.style.setProperty('--left', share); }
    e.classList.toggle('waits', left > 0);
    text(e.querySelector('.secs')!, seconds);
    text(e.querySelector('.count')!, count);
  }
  private weapon(e: HTMLElement, sim: Sim, p: Player, n: 0 | 1): void {
    showXp(e.querySelector('.xp')!, sim, p, n);
    if (isTool(p, n)) { this.tool(e, sim, p, n); return; }
    const guard = weaponOf(p.weapons[n]).kind === 'shield' && !p.aside ? guardState(p) : null;
    if (guard) { this.shield(e, p, n, guard); return; }
    // One out of a crate is on both buttons, with one supply
    const { id } = p.weapons[n], tier = rungOf(p.weapons[n]), d = weaponOf(p.weapons[n]), left = p.ammo[p.aside ? 0 : n]!, guns = !!p.aside || (!!d.feed && p.stats.endless <= 0), reload = d.feed ? reloadOf(p, n) : 0;
    fill(e.querySelector('em')!, formIcon(id, tier));
    // Single rounds fill the button in steps, everything else in one long go
    const wait = reload <= 0 ? 0 : FEEDS[d.feed!].single ? 1 - left / d.capacity! : reload / d.reload!;
    this.state(e, Math.min(1, wait), '', guns ? (d.feed ? supply(d, left) : String(left)) : '');
    e.classList.toggle('act', n === p.active || !!p.aside || akimbo(p));
    e.classList.toggle('scarce', guns && left <= d.capacity! * LOW_AMMO);
  }
  /** What is left of it, and dark until a broken one is back */
  private shield(e: HTMLElement, p: Player, n: 0 | 1, { left, max, back }: NonNullable<ReturnType<typeof guardState>>): void {
    fill(e.querySelector('em')!, formIcon(p.weapons[n].id, rungOf(p.weapons[n])));
    this.state(e, 1 - back, back < 1 ? String(Math.ceil(-p.guard)) : '', back < 1 ? '' : String(Math.ceil(left)));
    e.classList.toggle('act', n === p.active);
    e.classList.toggle('scarce', left <= max * LOW_GUARD);
  }
  /** With a supply it can be used until nothing is left, without one it recharges like an ability */
  private tool(e: HTMLElement, sim: Sim, p: Player, n: 0 | 1): void {
    const { id } = p.weapons[n], tier = rungOf(p.weapons[n]), d = weaponOf(p.weapons[n]), left = p.ammo[n]!, endless = p.stats.endless > 0, empty = !!d.feed && !endless && left <= 0;
    const seconds = empty ? reloadOf(p, n) : d.feed ? 0 : p.weaponCd[n]!, share = empty ? Math.min(1, seconds / toolWait(id, tier, p.stats.cooldown)) : toolShare(p, n);
    fill(e.querySelector('em')!, formIcon(id, tier));
    const supplied = d.feed && !endless ? supply(d, left) : '';
    this.state(e, share, seconds > 0 ? String(Math.ceil(seconds * crowding(sim, p, id))) : '', id === 'defib' ? reviveLeft(p) : supplied);
    e.classList.toggle('act', n === p.active);
    e.classList.toggle('scarce', empty);
  }
  private ability(e: HTMLElement, sim: Sim, p: Player, n: 0 | 1): void {
    const a = p.abilities[n], wait = abilityWait(p, n);
    showXp(e.querySelector('.xp')!, sim, p, (n + 2) as 2 | 3);
    fill(e.querySelector('em')!, formIcon(a.id, a.tier));
    this.state(e, abilityShare(p, n), wait > 0 ? String(Math.ceil(wait * crowding(sim, p, a.id))) : '', abilityNote(sim, p, n));
  }
  /** Only for whoever has something to reload */
  private reload(e: HTMLElement, p: Player): void {
    const guns = ([0, 1] as const).filter((n) => !p.aside && capacity(p.weapons[n].id, rungOf(p.weapons[n])) > 0 && !isTool(p, n) && p.stats.endless <= 0);
    e.hidden = !guns.length;
    fill(e.querySelector('em')!, icon('ui', 'reset'));
    e.classList.toggle('idle', guns.every((n) => p.ammo[n]! >= capacity(p.weapons[n].id, rungOf(p.weapons[n]))));
  }
}

/** What stands for a button where nobody plays */
const PICTURES: Record<PartId, () => string> = {
  fire: () => icon('weapon', 'pistol'), fire2: () => icon('weapon', 'pistol'), weapon2: () => icon('weapon', 'bat'),
  ability1: () => icon('ability', 'dash'), ability2: () => icon('ability', 'grenade'), reload: () => icon('ui', 'reset'), stick: () => '<i></i>',
};

export interface ArrangeHost {
  settings(): TouchSettings;
  change(s: Partial<TouchSettings>): void;
  /** Whether whoever clicks may do that in this menu */
  mayClick(): boolean;
  sound(k: 'move' | 'ok' | 'no'): void;
  done(): void;
}
/** Every button can be dragged to another place and resized. A controller selects them and changes their size. */
export class Arranger {
  private readonly root = byId('arrange');
  private readonly field = document.createElement('div');
  private readonly bar = document.createElement('div');
  private readonly focus = new Focus(() => [...this.root.querySelectorAll<HTMLElement>('button')].filter((e) => !e.hidden), { wrap: true });
  private chosen: PartId = 'fire';
  private drag: { id: number; part: PartId; dx: number; dy: number } | null = null;
  private built = '';

  constructor(private readonly host: ArrangeHost) {
    this.field.className = 'field';
    this.bar.className = 'bar';
    this.root.prepend(this.field, this.bar);
    calm(this.field);
    this.field.addEventListener('pointerdown', (e) => {
      const part = this.partAt(e);
      if (!part || this.drag || !this.host.mayClick()) return;
      const c = circleOf(part, this.host.settings(), this.frame());
      this.choose(part);
      this.drag = { id: e.pointerId, part, dx: c.x - e.clientX, dy: c.y - e.clientY };
      this.field.setPointerCapture(e.pointerId);
    });
    this.field.addEventListener('pointermove', (e) => {
      const { drag } = this;
      if (drag?.id !== e.pointerId) return;
      const s = this.host.settings();
      this.host.change({ places: { ...s.places, [drag.part]: placeAt(drag.part, e.clientX + drag.dx, e.clientY + drag.dy, s, this.frame()) } });
    });
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) this.field.addEventListener(type, (e) => { if (this.drag?.id === e.pointerId) { this.drag = null; this.built = ''; } });
    this.root.addEventListener('click', (e) => {
      const b = (e.target as Element).closest<HTMLElement>('button'), part = this.partAt(e);
      if (!b || !this.host.mayClick()) return;
      b.blur();
      if (part) { this.choose(part); return; }
      this.act(b.dataset.do!);
    });
  }
  private partAt(e: Event): PartId | undefined { return (e.target as Element).closest<HTMLElement>('[data-part]')?.dataset.part as PartId | undefined; }
  private frame(): Frame { return frameOf(this.field); }

  open(): void {
    this.drag = null;
    this.built = '';
    this.chosen = 'fire';
    this.update();
    this.focus.set(this.bar.querySelector('[data-do=done]'));
  }
  private choose(part: PartId): void {
    this.chosen = part;
    this.host.sound('move');
    this.focus.set(this.field.querySelector(`[data-part=${part}]`));
  }
  private act(what: string): void {
    const s = this.host.settings();
    const grow = (step: number) => this.host.change({ places: { ...s.places, [this.chosen]: resized(this.chosen, step, s) } });
    this.host.sound('ok');
    switch (what) {
      case 'smaller': grow(-1); break;
      case 'larger': grow(1); break;
      case 'reset': this.host.change({ places: {} }); break;
      case 'done': this.host.done(); break;
    }
  }
  /** Keys and controllers. True: back to the settings */
  input(m: MenuInput): boolean {
    if (m.back || (m.start && !m.enter)) return true;
    const dir = direction(m);
    if (dir && this.focus.move(dir)) this.host.sound('move');
    if (m.confirm) this.focus.current?.click();
    return false;
  }

  /** Call once per frame while it is open */
  update(): void {
    const s = this.host.settings(), key = JSON.stringify([s, innerWidth, innerHeight, t.locale, this.chosen]);
    if (key !== this.built) {
      this.built = key;
      const parts = PARTS.filter((id) => id !== 'fire2' || s.second), f = this.frame();
      if (!parts.includes(this.chosen)) this.chosen = 'fire';
      if (this.field.childElementCount !== parts.length) this.field.innerHTML = parts.map((id) => `<button tabindex="-1" class="${id === 'stick' ? 'stick' : 'thumb'}" data-part="${id}"><em>${PICTURES[id]()}</em></button>`).join('');
      for (const e of this.field.children as Iterable<HTMLElement>) {
        const part = e.dataset.part as PartId;
        put(e, circleOf(part, s, f));
        e.classList.toggle('on', part === this.chosen);
        e.setAttribute('aria-label', nameOf(part));
      }
      const size = Math.round((s.places[this.chosen]?.size ?? 1) * 100), b = (what: string, label: string) => `<button tabindex="-1" data-do="${what}">${label}</button>`;
      fill(this.bar, `<p>${t.touch.arrangeHint}</p><b>${nameOf(this.chosen)}: ${size} %</b><div>${b('smaller', t.touch.smaller)}${b('larger', t.touch.larger)}${b('reset', t.touch.reset)}${b('done', t.touch.done)}</div>`);
      this.dodge();
    }
    this.focus.update();
  }
  /** The bar gives way when a button has been put below it, otherwise nobody could take that one back */
  private dodge(): void {
    const covered = () => { const b = this.bar.getBoundingClientRect(); return [...this.field.children].filter((e) => { const r = e.getBoundingClientRect(); return r.right > b.left && r.left < b.right && r.bottom > b.top && r.top < b.bottom; }).length; };
    if (this.drag) return;
    this.bar.classList.remove('low');
    const top = covered();
    if (!top) return;
    this.bar.classList.add('low');
    if (covered() >= top) this.bar.classList.remove('low');
  }
}
