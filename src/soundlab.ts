/**
 * The sound lab: listening to every track and every effect the way the game plays them, and judging them. While it is
 * open the game is silent. Which effects there are is worked out in soundlablist.ts, the fight comes from soundlabfight.ts.
 */
import './look/soundlab.css';
import type { Sound } from './audio';
import { Focus, SCROLLERS, direction, isShown } from './focus';
import { t } from './i18n';
import { icon } from './icons';
import { SCROLL_SPEED, type Device, type MenuInput } from './input';
import { clock, fill, named, num, text } from './markup';
import { stepVolume, VOLUME_STEPS, type Bus } from './mixer';
import { CREDITS, TRACKS, isPiece, type Moment, type Scene, type Track } from './music';
import { copyText } from './showcase/clipboard';
import { NOTE_LENGTH, judgeKey, readJudgements, report, vote, write, type Judgements } from './showcase/judge';
import { FIGHTS, FIGHT_SECONDS, Fight, type FightId } from './soundlabfight';
import { GROUPS, held, samples, type At, type Group, type Sample } from './soundlablist';

type Section = 'music' | 'fight' | Group;
const SECTIONS: readonly Section[] = ['music', 'fight', ...GROUPS];
const STORAGE = 'rotbox.soundlab.judgements';
/** The listener is player 0 in the middle, whatever is not near is done by somebody else */
type PlaceId = keyof typeof t.soundlab.places;
const PLACES: Record<PlaceId, At> = { near: { x: 0, y: 0, player: 0 }, far: { x: 0, y: -1100, player: 1 }, left: { x: -800, y: 0, player: 1 }, right: { x: 800, y: 0, player: 1 } };
/** Seconds: how far before the end of the loop, one step in the loop, and how long the loudest moment stays */
const SEAM = 5, STEP = 5, HOLD = 3;
/** The display goes from here to 0 dB. Whatever is quieter counts as silence. */
const FLOOR = -60;
/** A series that is so many milliseconds late does not catch up */
const LATE = 200;

const button = (action: string, label: string, value = '', more = '') => `<button tabindex="-1" data-a="${action}" data-v="${value}"${more}>${label}</button>`;
const slider = (id: string) => `<button tabindex="-1" class="slide" data-slide="${id}"><i></i><span></span><b></b></button>`;
const db = (v: number) => (v > FLOOR ? t.soundlab.decibel(num(v, 0)) : t.soundlab.silent);

/** Something that left and right change. value: 0 to 1. late: only when the finger or the mouse lets go */
interface Slider { label: () => string; value: () => number; shown: (value: number) => string; set: (value: number) => void; step: (by: 1 | -1) => void; late?: boolean }

export interface Host {
  sound: Sound;
  toast: (message: string) => void;
  close: () => void;
  /** Lets a device type into the note. Controllers get a keyboard on the screen, which is put after the field. */
  type: (d: Device, field: HTMLInputElement, change: (note: string) => void) => void;
  stopTyping: () => void;
}

export class SoundLab {
  private section: Section = 'music';
  private picked: { kind: Section; id: string } | null = null;
  private place: PlaceId = 'near';
  /** Whether effects are repeated, and when the next one is due. null: nothing is being repeated right now */
  private repeats = false;
  private due: number | null = null;
  private track: Track | null = null;
  /** The track to have ready while nothing plays */
  private latest: Track | Moment = 'menu';
  private fight: Fight | null = null;
  /** null: as in the fight */
  private intensity: number | null = 1;
  private muffled = false;
  private last = 0;
  /** What was loud lately, and since when: for the loudest moment */
  private heard: { at: number; db: number }[] = [];
  /** Something was played since the screen was opened. What still rings from the game before that does not count. */
  private played = false;
  private drag: { id: string; value: number } | null = null;
  private judged: Judgements = readJudgements(localStorage.getItem(STORAGE));
  private readonly focus: Focus;
  private readonly sliders: Record<string, Slider>;

  constructor(private readonly root: HTMLElement, private readonly host: Host) {
    this.focus = new Focus(() => [...root.querySelectorAll<HTMLElement>('button, input')].filter(isShown), { instead: () => root.querySelector('nav .on') });
    const { sound } = host, percent = (v: number) => `${Math.round(v * 100)} %`;
    const volume = (bus: Bus): Slider => ({
      label: () => t.sound[bus], value: () => sound.volumes[bus] / VOLUME_STEPS, shown: percent,
      set: (v) => sound.setVolume(bus, Math.round(v * VOLUME_STEPS)), step: (by) => sound.setVolume(bus, stepVolume(sound.volumes[bus], by)),
    });
    const place = (track: Track): Slider => {
      const { length } = CREDITS[track], go = (seconds: number) => { sound.tracks.seek(track, seconds); this.pick('music', track); };
      return { label: () => '', value: () => sound.tracks.place(track) / length, shown: (v) => `${clock(v * length)} / ${clock(length)}`, set: (v) => go(Math.min(v * length, length - 0.1)), step: (by) => go(sound.tracks.place(track) + by * STEP), late: true };
    };
    this.sliders = {
      music: volume('music'), effects: volume('effects'),
      intensity: { label: () => t.soundlab.intensity, value: () => this.liveliness, shown: percent, set: (v) => { this.intensity = v; }, step: (by) => { this.intensity = Math.max(0, Math.min(1, Math.round(this.liveliness * 10 + by) / 10)); } },
      ...Object.fromEntries(TRACKS.map((track) => [track, place(track)])),
    };
    root.addEventListener('mousedown', (e) => { if (!(e.target as Element).closest('input')) { e.preventDefault(); (document.activeElement as HTMLElement | null)?.blur(); } });
    root.addEventListener('click', (e) => this.click(e.target as Element));
    root.addEventListener('input', (e) => { if (e.target === this.note) this.write(this.note.dataset.k!, this.note.value); });
    root.addEventListener('keydown', (e) => { if (e.target === this.note && (e.key === 'Enter' || e.key === 'Escape')) this.note.blur(); });
    this.followPointer();
  }

  private get note(): HTMLInputElement { return this.root.querySelector('input')!; }
  /** Of the music, 0 to 1 */
  private get liveliness(): number { return this.intensity ?? this.fight?.intensity ?? 1; }

  // ── Opening and closing ──────────────────────────────────────────

  /** Call it after the screen has become visible. now: the track the game plays */
  open(now: Scene['track']): void {
    const text = t.soundlab;
    this.host.sound.studio(true);
    this.latest = now ?? 'menu';
    this.last = performance.now();
    this.heard = [];
    this.played = false;
    this.root.innerHTML = `<header><h2>${text.title}</h2><nav>${SECTIONS.map((s) => button('section', text.sections[s], s)).join('')}</nav></header>
      <div class="both"><div class="entries"></div><aside class="cards">
        <section class="picked"><h3></h3><div class="verdict">${button('up', named(icon('ui', 'thumb-up'), text.up))}${button('down', named(icon('ui', 'thumb-down'), text.down))}</div>
          <input type="text" maxlength="${NOTE_LENGTH}" autocomplete="off" placeholder="${t.lab.show.note}"></section>
        <section class="how"><h4>${text.where}</h4><div class="row4">${(Object.keys(PLACES) as PlaceId[]).map((id) => button('place', text.places[id], id)).join('')}</div>
          <div class="row2">${button('again', named(icon('ui', 'play'), text.again))}${button('series', `${named(icon('ui', 'reset'), text.series)} <small></small>`)}</div></section>
        <section class="levels"><h4>${text.volume}</h4>${slider('music')}${slider('effects')}${button('sound', '')}<p class="bad"></p>
          <div class="meter"><i></i><u></u></div><p class="numbers"></p></section>
        ${button('copy', '')}</aside></div>`;
    this.build();
    this.showPicked();
    this.show();
    this.focus.set(this.root.querySelector('.entries button'));
  }
  close(): void {
    this.stop();
    this.muffled = this.played = false;
    this.intensity = 1;
    this.drag = null;
    this.heard = [];
    this.host.sound.studio(false);
    this.root.replaceChildren();
  }
  /** The window has another size: what is selected stays in sight */
  resized(): void { this.focus.current?.scrollIntoView({ block: 'nearest' }); }
  private stop(): void {
    this.track = this.fight = this.due = null;
    this.host.sound.tracks.halt();
  }

  // ── Every frame ──────────────────────────────────────────────────

  /** What the music has to do, instead of what the game would want */
  get scene(): Scene {
    const track = this.fight?.id ?? this.track;
    return { track, next: track ?? this.latest, intensity: this.liveliness, muffled: this.muffled };
  }

  update(now: number): void {
    const { sound } = this.host, dt = Math.min(0.1, Math.max(0, (now - this.last) / 1000)), { fight } = this;
    this.last = now;
    // A piece of the menu ends by itself and is back at its beginning
    if (this.track && sound.tracks.isOver(this.track)) { sound.tracks.seek(this.track, 0); this.track = null; }
    if (fight) { const events = fight.step(dt); sound.aloud(() => sound.play(events, fight.sim.players, [0])); }
    const s = this.sample;
    while (s && this.due !== null && this.due <= now) {
      this.sing(s);
      this.due = now - this.due > LATE ? now + s.every : this.due + s.every;
    }
    const loud = sound.loudness;
    if (this.played && loud > FLOOR) {
      this.heard = this.heard.filter((h) => now - h.at < HOLD * 1000);
      this.heard.push({ at: now, db: loud });
    }
    this.show();
    this.focus.update();
  }

  /** For tests */
  get state() {
    return { section: this.section, picked: this.picked && judgeKey(this.picked.kind, this.picked.id), track: this.track, fight: this.fight?.id ?? null, series: this.due !== null, loudest: this.loudest, busy: this.host.sound.busy };
  }
  /** Of the last seconds in which something was heard */
  private get loudest(): number { return Math.max(-Infinity, ...this.heard.map((h) => h.db)); }

  // ── Input ────────────────────────────────────────────────────────

  /** The selected thing is changed with left and right */
  get slides(): boolean { return !!this.focus.current?.dataset.slide; }
  /** There is something the thumbs would count for */
  get judges(): boolean { return !!(this.pointed ?? this.picked); }
  /** The effect the cursor is on */
  private get pointed(): { kind: Section; id: string } | null {
    const at = this.focus.current;
    return at?.dataset.a === 'effect' ? { kind: this.section, id: at.dataset.v! } : null;
  }

  /** Reacts to a device. True: it wants to leave. */
  input(d: Device, m: MenuInput): boolean {
    if (m.back || (m.start && !m.enter)) return true;
    const { focus } = this, at = focus.current, dir = direction(m), by = m.right ? 1 : m.left ? -1 : 0;
    if (m.scroll) (at?.closest(SCROLLERS) ?? this.root.querySelector('.entries')!).scrollBy(0, m.scroll * SCROLL_SPEED);
    if (m.prev || m.next) { this.turn(SECTIONS[(SECTIONS.indexOf(this.section) + (m.next ? 1 : SECTIONS.length - 1)) % SECTIONS.length]!); return false; }
    if (m.alt || m.extra) { this.judge(m.alt ? 1 : -1); return false; }
    const slide = at?.dataset.slide;
    if (by && slide) this.sliders[slide]!.step(by); else this.go(dir);
    if (m.confirm || m.enter) this.press(d, at);
    return false;
  }
  private go(dir: ReturnType<typeof direction>): void { if (dir) this.focus.move(dir); }
  private press(d: Device, at: HTMLElement | null): void {
    if (at === this.note) { this.host.type(d, this.note, this.writer()); return; }
    if (at && !at.dataset.slide) this.click(at);
  }
  /** Writes the note of what is picked right now, also if something else is picked later */
  private writer(): (note: string) => void {
    const k = this.note.dataset.k!;
    return (note) => this.write(k, note);
  }

  /** The mouse or a finger on a slider. A finger may also want to scroll, so it counts only once it moves sideways or lets go. */
  private followPointer(): void {
    const at = (e: PointerEvent) => (e.target as Element).closest<HTMLElement>('[data-slide]');
    const move = (e: PointerEvent, b: HTMLElement) => {
      const r = b.getBoundingClientRect(), id = b.dataset.slide!, value = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width));
      this.drag = { id, value };
      if (!this.sliders[id]!.late) this.sliders[id]!.set(value);
    };
    this.root.addEventListener('pointerdown', (e) => {
      const b = at(e);
      if (!b || e.button) return;
      b.setPointerCapture(e.pointerId);
      this.focus.set(b);
      if (e.pointerType !== 'touch') move(e, b);
    });
    this.root.addEventListener('pointermove', (e) => { const b = at(e); if (b?.hasPointerCapture(e.pointerId)) move(e, b); });
    this.root.addEventListener('pointerup', (e) => {
      const b = at(e);
      if (!b?.hasPointerCapture(e.pointerId)) return;
      move(e, b);
      const { id, value } = this.drag!;
      if (this.sliders[id]!.late) this.sliders[id]!.set(value);
      this.drag = null;
    });
    this.root.addEventListener('pointercancel', () => { this.drag = null; });
  }

  private click(target: Element): void {
    const b = target.closest<HTMLElement>('[data-a]'), { sound } = this.host;
    if (!b) return;
    this.focus.set(b);
    const { a, v = '' } = b.dataset;
    const run: Record<string, () => void> = {
      section: () => this.turn(v as Section, false),
      track: () => this.playTrack(v as Track, this.track !== v),
      seam: () => { sound.tracks.seek(v as Track, CREDITS[v as Track].length - SEAM); this.playTrack(v as Track, true); },
      fight: () => this.playFight(v as FightId),
      muffled: () => { this.muffled = !this.muffled; },
      effect: () => this.playEffect(v),
      place: () => { this.place = v as PlaceId; if (this.due === null) this.again(); },
      again: () => this.again(),
      series: () => { this.repeats = !this.repeats; this.due = this.repeats && this.sample ? this.last : null; },
      up: () => this.judge(1), down: () => this.judge(-1),
      sound: () => sound.toggle(),
      copy: () => this.copy(),
    };
    run[a!]!();
  }

  /** Another section. first: the cursor goes to its first entry */
  private turn(to: Section, first = true): void {
    this.section = to;
    this.build();
    if (first) this.focus.set(this.root.querySelector('.entries button'));
  }

  // ── Playing ──────────────────────────────────────────────────────

  private get sample(): Sample | null {
    const { picked } = this;
    return picked ? samples().find((s) => s.group === picked.kind && s.id === picked.id) ?? null : null;
  }

  private playTrack(track: Track, on: boolean): void {
    this.fight = null;
    this.intensity ??= 1;
    this.track = on ? track : null;
    this.played = true;
    this.latest = track;
    if (!on) this.host.sound.tracks.halt();
    this.pick('music', track);
  }
  private playFight(id: FightId): void {
    const on = this.fight?.id !== id;
    this.stop();
    this.fight = on ? new Fight(id) : null;
    this.played = true;
    this.intensity = on ? null : 1;
    this.heard = [];
    this.pick('fight', id);
  }
  /** With the series switched on it is repeated until it is clicked again */
  private playEffect(id: string): void {
    const running = this.due !== null && this.picked?.id === id && this.picked.kind === this.section;
    this.pick(this.section, id);
    this.heard = [];
    if (this.repeats) this.due = running ? null : this.last; else this.again();
  }
  private again(): void { if (this.sample) this.sing(this.sample); }
  /** The way of the game: an event, or a sound of the menu */
  private sing(s: Sample): void {
    const { play } = s, { sound } = this.host, me = PLACES.near, other = PLACES[this.place];
    this.played = true;
    sound.aloud(() => ('ui' in play ? sound.ui(play.ui) : sound.play([play.event(other)], [{ ...me, alive: true }, { ...other, alive: true, ...held(s) }], [0])));
  }

  // ── Judging ──────────────────────────────────────────────────────

  private pick(kind: Section, id: string): void {
    if (this.picked?.kind === kind && this.picked.id === id) return;
    this.host.stopTyping();
    this.note.blur();
    this.picked = { kind, id };
    // The series was that of another effect
    this.due = null;
    this.showPicked();
  }
  private keep(next: Judgements): void {
    this.judged = next;
    try { localStorage.setItem(STORAGE, JSON.stringify(next)); } catch { /* storage is full, the verdicts stay until the page is left */ }
  }
  private write(k: string, note: string): void { this.keep(write(this.judged, k, note)); }
  private judge(v: 1 | -1): void {
    const to = this.pointed ?? this.picked;
    if (!to) return;
    this.pick(to.kind, to.id);
    this.keep(vote(this.judged, judgeKey(to.kind, to.id), v));
  }
  private copy(): void {
    const { music, effects } = this.host.sound.volumes, share = (v: number) => (v * 100) / VOLUME_STEPS;
    const all = report(this.judged, t.soundlab.heading(share(music), share(effects)), t.soundlab.sections, labelOf);
    void copyText(all).then((ok) => this.host.toast(ok ? t.lab.show.copied : t.lab.show.notCopied));
  }

  // ── Drawing ──────────────────────────────────────────────────────

  private build(): void {
    const list = this.root.querySelector<HTMLElement>('.entries')!, words = t.soundlab;
    const changes = `<section class="changes"><h3>${words.changes}</h3>${slider('intensity')}${button('muffled', words.muffled)}<p class="note">${words.menuSame}</p></section>`;
    const kinds: Partial<Record<Section, () => string>> = {
      music: () => `${TRACKS.map((id) => `<article data-track="${id}"><header><b>${CREDITS[id].title}</b><span class="mark"></span><span>${CREDITS[id].author}</span><small>${words.tracks[CREDITS[id].slot as Moment]}</small></header>
        ${slider(id)}<div class="row2">${button('track', '', id)}${isPiece(id) ? '' : button('seam', words.seam(SEAM), id)}</div><p class="bad" hidden>${words.missing}</p></article>`).join('')}${changes}`,
      fight: () => `<p class="note">${words.fightHint(FIGHT_SECONDS)}</p><div class="tiles">${FIGHTS.map((id) => tile('fight', id, icon('enemy', id === 'boss' ? 'boss' : 'walker'), words.fights[id])).join('')}</div>${changes}`,
    };
    list.innerHTML = (kinds[this.section] ?? (() => tiles(this.section as Group)))();
    list.scrollTop = 0;
  }

  private showPicked(): void {
    const { picked, root, note } = this, k = picked && judgeKey(picked.kind, picked.id);
    root.querySelector('.picked h3')!.innerHTML = picked ? `${pictureOf(picked.kind, picked.id)}<span>${labelOf(picked.kind, picked.id)}</span>` : `<span class="dim">${t.soundlab.nothing}</span>`;
    note.dataset.k = k ?? '';
    note.value = (k && this.judged[k]?.note) || '';
    note.hidden = root.querySelector<HTMLElement>('.verdict')!.hidden = !picked;
  }

  /** Writes what is going on into the existing elements */
  private show(): void {
    const { root, host: { sound }, picked, sample } = this, words = t.soundlab, one = <E extends HTMLElement>(what: string) => root.querySelector<E>(what)!;
    const mine = picked && this.judged[judgeKey(picked.kind, picked.id)]?.vote;
    const on: Record<string, (v: string) => boolean> = {
      section: (v) => v === this.section, track: (v) => v === this.track, fight: (v) => v === this.fight?.id, muffled: () => this.muffled,
      effect: (v) => picked?.kind === this.section && picked.id === v, place: (v) => v === this.place, series: () => this.repeats, up: () => mine === 1, down: () => mine === -1, sound: () => !sound.muted,
    };
    for (const b of root.querySelectorAll<HTMLElement>('[data-a]')) b.classList.toggle('on', on[b.dataset.a!]?.(b.dataset.v!) ?? false);
    for (const b of root.querySelectorAll<HTMLElement>('.tiles button')) {
      b.classList.toggle('runs', b.classList.contains('on') && (this.due !== null || b.dataset.a === 'fight'));
      fill(b.querySelector<HTMLElement>('.mark')!, this.mark(this.section, b.dataset.v!));
    }
    for (const e of root.querySelectorAll<HTMLElement>('article')) {
      const id = e.dataset.track as Track, plays = this.track === id;
      fill(e.querySelector<HTMLElement>('.mark')!, this.mark('music', id));
      fill(e.querySelector<HTMLElement>('[data-a=track]')!, named(icon('ui', plays ? 'pause' : 'play'), plays ? words.pause : words.play));
      e.querySelector<HTMLElement>('.bad')!.hidden = !sound.tracks.isMissing(id);
    }
    for (const b of root.querySelectorAll<HTMLElement>('[data-slide]')) {
      const id = b.dataset.slide!, s = this.sliders[id]!, value = this.drag?.id === id && s.late ? this.drag.value : s.value();
      b.querySelector<HTMLElement>('i')!.style.transform = `scaleX(${value.toFixed(4)})`;
      text(b.querySelector('span')!, s.label());
      text(b.querySelector('b')!, s.shown(value));
    }
    // Only effects have a place and a rate
    one('.how').hidden = !(GROUPS as readonly Section[]).includes(this.section) && !sample;
    text(one('.how small'), sample ? words.perSecond(num(1000 / sample.every, 1)) : '');
    text(one('.how h4'), sample && 'ui' in sample.play ? words.placeless : words.where);
    fill(one('[data-a=sound]'), `${t.sound.all}: ${sound.muted ? t.menu.off : t.menu.on}`);
    const silent = sound.muted ? [words.off] : [...(sound.volumes.music ? [] : [words.noMusic]), ...(sound.volumes.effects ? [] : [words.noEffects])];
    text(one('.levels .bad'), silent.join(' '));
    const share = (v: number) => Math.max(0, Math.min(1, 1 - v / FLOOR)), loud = sound.loudness, { loudest } = this;
    one('.meter i').style.transform = `scaleX(${share(loud).toFixed(3)})`;
    one('.meter u').style.left = `${(share(loudest) * 100).toFixed(1)}%`;
    fill(one('.numbers'), `<span>${words.loudness}</span><span>${words.now} <b>${db(loud)}</b></span><span>${words.loudest} <b>${db(loudest)}</b></span>`);
    fill(one('[data-a=copy]'), named(icon('ui', 'copy'), t.lab.show.copy(Object.keys(this.judged).length)));
  }
  private mark(kind: Section, id: string): string {
    const j = this.judged[judgeKey(kind, id)];
    return j?.vote ? icon('ui', j.vote > 0 ? 'thumb-up' : 'thumb-down') : '';
  }
}

const tile = (action: string, id: string, picture: string, name: string, what = '') =>
  button(action, `<em>${picture}</em><span><b>${name}</b>${what && `<small>${what}</small>`}</span><span class="mark"></span>`, id);
/** The effects of a group below their headlines */
function tiles(group: Group): string {
  const parts = new Map<string, Sample[]>();
  for (const s of samples()) if (s.group === group) { const head = s.head?.() ?? ''; parts.set(head, [...(parts.get(head) ?? []), s]); }
  return [...parts].map(([head, all]) => `${head && `<h3>${head}</h3>`}<div class="tiles">${all.map((s) => tile('effect', s.id, s.icon, s.name(), s.what?.())).join('')}</div>`).join('');
}

const find = (kind: Section, id: string) => samples().find((s) => s.group === kind && s.id === id);
function pictureOf(kind: Section, id: string): string {
  switch (kind) {
    case 'music': return '';
    case 'fight': return icon('enemy', id === 'boss' ? 'boss' : 'walker');
    default: return find(kind, id)?.icon ?? '';
  }
}
/** The name in the report and above the thumbs. What does not exist any more is called by its id. */
export function labelOf(kind: Section, id: string): string {
  switch (kind) {
    case 'music': return CREDITS[id as Track]?.title ?? id;
    case 'fight': return t.soundlab.fights[id as FightId] ?? id;
    default: { const s = find(kind, id); return s ? [s.name(), s.what?.()].filter(Boolean).join(', ') : id; }
  }
}
