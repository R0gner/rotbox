/**
 * The music: which track belongs to which moment, and a player that fades from one to the next. Fights have loops
 * without a gap. In the menus pieces take turns, each plays through once, with a short silence in between.
 */
import { isBossWave } from './sim/content';
import type { Phase } from './sim/sim';
import CREDITS from './music/tracks.json';

/** What the game asks for. For the menu the player picks the piece whose turn it is. */
export type Moment = 'menu' | 'wave' | 'boss';
/** A file in src/music/ */
export type Track = keyof typeof CREDITS;
export const TRACKS = Object.keys(CREDITS) as readonly Track[];
/** The pieces of the menu, in the order in which they take turns */
export const PIECES: readonly Track[] = TRACKS.filter((track) => CREDITS[track].slot === 'menu');
export const isPiece = (track: Track): boolean => PIECES.includes(track);
export { CREDITS };

/** The titles of all tracks with author and licence, which are named once for everything they have in common */
export function creditLines(): string[] {
  const by = new Map<string, string[]>();
  for (const { author, licence, title } of Object.values(CREDITS)) by.set(`${author} (${licence})`, [...(by.get(`${author} (${licence})`) ?? []), title]);
  return [...by].map(([who, titles]) => `${who}: ${titles.join(', ')}`);
}

// ── What to play ───────────────────────────────────────────────────

export interface Situation {
  /** Nobody plays: the demo runs behind the menus */
  demo: boolean;
  phase: Phase;
  wave: number;
  /** Lab only: whether there is or just was somebody to fight. null: not in the lab. */
  fight: boolean | null;
  /** Arena only: whether the ring has begun to close in this round. null: not in the arena. */
  ring: boolean | null;
  /** Seconds since the end of the game, or since the goal */
  over: number;
}
/** The closing sound has this long for itself */
export const OVER_SECONDS = 1.6;

const waveTrack = (wave: number): Moment => (isBossWave(wave) ? 'boss' : 'wave');
/** A round of the arena gets serious with the ring, whatever its number is */
const fightTrack = (s: Situation): Moment => (s.ring === null ? waveTrack(s.wave) : s.ring ? 'boss' : 'wave');

/** The track of a situation, null for silence */
export function trackFor(s: Situation): Moment | null {
  if (s.demo) return 'menu';
  if (s.fight !== null) return s.fight ? 'wave' : 'menu';
  switch (s.phase) {
    case 'wave': case 'cleared': return fightTrack(s);
    case 'goal': case 'over': return s.over < OVER_SECONDS ? null : 'menu';
    default: return 'menu';
  }
}
/** What probably comes after that, to have it ready in time */
export function trackAfter(s: Situation): Moment {
  if (s.demo || s.fight === false) return 'wave';
  if (s.phase === 'shop') return s.ring === null ? waveTrack(s.wave + 1) : 'wave';
  return s.phase === 'wave' && s.ring === false ? 'boss' : 'menu';
}

// ── How it sounds ──────────────────────────────────────────────────

export interface Shape { cutoff: number; level: number }
const OPEN = 18000;
/** Few zombies: quieter and dull. Many: loud and bright. */
export function shapeOf(track: Track | Moment, intensity: number, muffled: boolean): Shape {
  if (muffled) return { cutoff: 420, level: 0.5 };
  if (track !== 'wave' && track !== 'boss') return { cutoff: OPEN, level: 1 };
  // A boss is never a quiet moment
  const n = Math.max(track === 'boss' ? 0.7 : 0, Math.min(1, intensity));
  return { cutoff: 900 * (OPEN / 900) ** n, level: 0.6 + 0.4 * n };
}

export const FADE_SECONDS = 1.6;
/** Gain at a point of the fade, 0 to 1. Both sides together always have the same power. */
export const equalPower = (level: number): number => Math.sin((Math.max(0, Math.min(1, level)) * Math.PI) / 2);

/** Seconds of silence between two pieces of the menu */
export const PAUSE = 2;
/** With so many seconds left it is not worth coming back to a piece, the next one starts instead */
export const LEFTOVER = 10;
/** So many seconds before the end of a piece the file of the next one is fetched */
export const AHEAD = 40;
/** Decoded a track takes 23 MB per minute. There are never more than this one and the one that comes next. */
const DECODED = 2;

export interface Scene {
  /** The sound lab names a certain piece, the game only the menu */
  track: Track | Moment | null;
  next: Track | Moment;
  intensity: number;
  muffled: boolean;
}

/** A track that can be heard */
interface Voice {
  source: AudioBufferSourceNode; filter: BiquadFilterNode; gain: GainNode;
  /** Context time at which the track would have been at its beginning */
  origin: number;
  level: number; shape: Shape;
}

const URLS = import.meta.glob<string>('./music/*.ogg', { eager: true, query: '?url&no-inline', import: 'default' });

export class Music {
  private ctx: BaseAudioContext | null = null;
  private out!: AudioNode;
  private loading = false;
  private last = 0;
  /** The compressed files. They stay, the decoded audio is a hundred times as large and only there while it is needed. */
  private readonly files = new Map<Track, ArrayBuffer>();
  private readonly failed = new Set<Track>();
  private readonly decoding = new Set<Track>();
  private readonly buffers = new Map<Track, AudioBuffer>();
  private readonly voices = new Map<Track, Voice>();
  /** Seconds into the track where it goes on. A piece that is over stays at its end. */
  private readonly positions = new Map<Track, number>();
  /** What may be decoded right now */
  private wanted = new Set<Track>();
  /** The piece whose turn it is in the menu */
  private piece: Track;
  /** Seconds of silence left before it begins */
  private rest = 0;
  /** It begins after a silence, so it does not have to fade in */
  private rested = false;

  constructor(private readonly get: (track: Track) => Promise<ArrayBuffer> = async (track) => {
    const answer = await fetch(URLS[`./music/${track}.ogg`]!, { priority: 'low' });
    if (!answer.ok) throw new Error(`${track}: ${answer.status}`);
    return answer.arrayBuffer();
  }, first = Math.floor(Math.random() * PIECES.length)) { this.piece = PIECES[first]!; }

  attach(ctx: BaseAudioContext, out: AudioNode): void {
    this.ctx = ctx;
    this.out = out;
    this.last = ctx.currentTime;
  }

  /** A new game: its tracks start from the beginning */
  rewind(): void {
    for (const track of ['wave', 'boss'] as const) { this.stop(track); this.positions.delete(track); }
  }

  /** Seconds into the track: where it is, or where it would go on */
  place(track: Track): number {
    const v = this.voices.get(track);
    return v ? this.position(track, v) : this.positions.get(track) ?? 0;
  }
  /** A piece has played to its end and nobody has sent it anywhere else since */
  isOver(track: Track): boolean { return isPiece(track) && !this.voices.has(track) && this.place(track) >= CREDITS[track].length; }
  /** The track could not be loaded */
  isMissing(track: Track): boolean { return this.failed.has(track); }

  // For the sound lab, the game itself only knows scenes

  /** Goes on somewhere else in the track, without a fade. A loop goes round, a piece has two ends. */
  seek(track: Track, seconds: number): void {
    const v = this.voices.get(track), { length } = CREDITS[track];
    this.cut(track);
    this.positions.set(track, isPiece(track) ? Math.max(0, Math.min(length - 0.1, seconds)) : ((seconds % length) + length) % length);
    if (v) this.start(track, v.shape, v.level);
  }
  /** Silence right away. Every track goes on from here later. */
  halt(): void {
    for (const track of [...this.voices.keys()]) this.cut(track);
  }
  /** Where all tracks are, to bring them back there */
  bookmarks(): ReadonlyMap<Track, number> {
    return new Map(TRACKS.filter((t) => this.voices.has(t) || this.positions.has(t)).map((t) => [t, this.place(t)]));
  }
  recall(bookmarks: ReadonlyMap<Track, number>): void {
    this.halt();
    this.positions.clear();
    for (const [track, at] of bookmarks) this.positions.set(track, at);
  }

  /** For tests */
  get state() {
    return {
      files: [...this.files.keys()], failed: [...this.failed], piece: this.piece,
      decoded: Object.fromEntries([...this.buffers].map(([t, b]) => [t, b.length * b.numberOfChannels * 4])),
      playing: Object.fromEntries([...this.voices].map(([t, v]) => [t, { fade: v.level, position: this.position(t, v), ...v.shape }])),
    };
  }

  /** Call it once per frame. null: the music is off, nothing is loaded for it. */
  update(scene: Scene | null): void {
    if (scene?.track === 'menu' || scene?.next === 'menu') this.settle();
    const track = this.resolve(scene?.track ?? null), next = this.resolve(scene?.next ?? null);
    if (track || next) void this.load(track, next!);
    const { ctx } = this;
    if (!ctx) return;
    // After a hiccup the fade goes on instead of being over
    const dt = Math.min(0.1, Math.max(0, ctx.currentTime - this.last));
    this.last = ctx.currentTime;
    // The silence belongs to the menu. Whoever comes back from a fight does not wait for it.
    this.rest = scene?.track === 'menu' ? Math.max(0, this.rest - dt) : 0;
    const ready = !track || this.buffers.has(track) || this.failed.has(track);
    // The next one takes no room from the one that is needed now
    this.wanted = new Set([track, ready ? next : null].filter((t) => t !== null));
    for (const t of this.buffers.keys()) if (!this.voices.has(t) && !this.wanted.has(t)) this.buffers.delete(t);
    // Two pieces never overlap, not even in the sound lab
    if (track && isPiece(track)) for (const t of this.voices.keys()) if (t !== track && isPiece(t)) this.cut(t);
    for (const t of this.wanted) void this.decode(t);
    if (track && !this.rest && !this.voices.has(track) && this.buffers.has(track) && !this.isOver(track)) {
      this.start(track, shapeOf(track, scene!.intensity, scene!.muffled), this.rested && !this.voices.size ? 1 : 0);
      this.rested = false;
    }
    // While the wanted one is still on its way, the one that was heard last plays on
    const waits = track !== null && !this.voices.has(track) && !this.failed.has(track), latest = [...this.voices.keys()].at(-1);
    for (const [t, v] of this.voices) {
      if (isPiece(t) && this.position(t, v) >= CREDITS[t].length) { this.finish(t, scene?.track === 'menu'); continue; }
      if (t === track || !waits || t !== latest) v.level = Math.max(0, Math.min(1, v.level + (t === track ? dt : -dt) / FADE_SECONDS));
      if (t !== track && v.level === 0) { this.stop(t); continue; }
      this.form(v, t === track ? shapeOf(t, scene!.intensity, scene!.muffled) : v.shape, dt);
    }
  }

  private resolve(what: Track | Moment | null): Track | null { return what === 'menu' ? this.piece : what; }

  // ── The pieces of the menu ───────────────────────────────────────

  /** The piece after this one. What could not be loaded is left out, so it may be the same one again. */
  private get following(): Track {
    const at = PIECES.indexOf(this.piece), round = [...PIECES.slice(at + 1), ...PIECES.slice(0, at + 1)];
    return round.find((t) => !this.failed.has(t)) ?? this.piece;
  }
  private advance(): void {
    this.piece = this.following;
    this.positions.delete(this.piece);
  }
  /** While the piece is not heard: another one takes over if it is missing or as good as over */
  private settle(): void {
    if (this.voices.has(this.piece)) return;
    if (this.failed.has(this.piece) || this.place(this.piece) >= CREDITS[this.piece].length - LEFTOVER) this.advance();
  }
  /** A piece has played to its end. menu: right there, and not while it faded into something else */
  private finish(track: Track, menu: boolean): void {
    this.stop(track);
    if (!menu || track !== this.piece) return;
    this.advance();
    this.rest = PAUSE;
    this.rested = true;
  }

  // ── Files ────────────────────────────────────────────────────────

  /** Fetches one file after the other, the most urgent one first */
  private async load(track: Track | null, next: Track): Promise<void> {
    if (this.loading) return;
    // The boss has time until somebody plays, and the next piece until this one is nearly over
    const fights = track === 'wave' || track === 'boss', ends = this.place(this.piece) >= CREDITS[this.piece].length - AHEAD;
    const list = [track, next, 'wave' as const, fights ? 'boss' as const : null, ends ? this.following : null];
    const file = list.find((t) => t && !this.files.has(t) && !this.failed.has(t));
    if (!file) return;
    this.loading = true;
    try { this.files.set(file, await this.get(file)); } catch { this.failed.add(file); }
    this.loading = false;
  }

  private async decode(track: Track): Promise<void> {
    const file = this.files.get(track), there = new Set([...this.buffers.keys(), ...this.decoding]);
    if (!file || there.has(track) || this.failed.has(track)) return;
    // It waits until something else has faded out and is gone
    if (there.size >= DECODED || (isPiece(track) && [...there].some(isPiece))) return;
    this.decoding.add(track);
    // Decoding takes the data away, hence the copy
    try {
      const buffer = await this.ctx!.decodeAudioData(file.slice(0));
      if (this.wanted.has(track)) this.buffers.set(track, buffer);
    } catch { this.failed.add(track); }
    this.decoding.delete(track);
  }

  private start(track: Track, shape: Shape, level = 0): void {
    const c = this.ctx!, source = c.createBufferSource(), filter = c.createBiquadFilter(), gain = c.createGain(), { start, length } = CREDITS[track];
    const at = this.positions.get(track) ?? 0;
    source.buffer = this.buffers.get(track)!;
    // The file of a loop has more of it on both sides, so whatever the codec does at the ends stays outside
    if (!isPiece(track)) Object.assign(source, { loop: true, loopStart: start, loopEnd: start + length });
    filter.type = 'lowpass';
    filter.frequency.value = shape.cutoff;
    // At the very beginning of a piece there is nothing that could click, and its first note stays whole
    gain.gain.value = at ? 0 : equalPower(level) * shape.level;
    source.connect(filter).connect(gain).connect(this.out);
    source.start(0, start + at);
    this.voices.set(track, { source, filter, gain, origin: c.currentTime - at, level, shape });
  }

  private stop(track: Track): void {
    const v = this.voices.get(track);
    if (!v) return;
    this.positions.set(track, this.position(track, v));
    v.source.stop();
    v.source.disconnect();
    v.gain.disconnect();
    this.voices.delete(track);
  }

  /** Stops without a click, in a moment too short to be a fade */
  private cut(track: Track): void {
    const v = this.voices.get(track), now = this.ctx?.currentTime ?? 0;
    if (!v) return;
    this.positions.set(track, this.position(track, v));
    v.gain.gain.cancelScheduledValues(now);
    v.gain.gain.setTargetAtTime(0, now, 0.01);
    v.source.stop(now + 0.08);
    this.voices.delete(track);
  }

  private position(track: Track, v: Voice): number {
    const at = this.ctx!.currentTime - v.origin, { length } = CREDITS[track];
    return isPiece(track) ? Math.min(at, length) : at % length;
  }

  private form(v: Voice, to: Shape, dt: number): void {
    const k = 1 - Math.exp(-dt / 0.35), now = this.ctx!.currentTime;
    v.shape = { cutoff: v.shape.cutoff * (to.cutoff / v.shape.cutoff) ** k, level: v.shape.level + (to.level - v.shape.level) * k };
    v.filter.frequency.setTargetAtTime(v.shape.cutoff, now, 0.02);
    v.gain.gain.setTargetAtTime(equalPower(v.level) * v.shape.level, now, 0.02);
  }
}
