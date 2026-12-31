/** What is heard: effects (sounds.ts, voices.ts), which are drawn with synth.ts and come as files made from that (effectfiles.ts), and music (music.ts). */
import type { GameEvent } from './sim/sim';
import { Mixer, readVolumes, type Bus } from './mixer';
import { Music, type Scene } from './music';
import { EffectFiles, heardWith, nameOf } from './effectfiles';
import { EVENT_SOUNDS, UI_SOUNDS, type Say, type UiSound } from './sounds';
import { tierOf, type Holder } from './render/levels';
import { Voices } from './voices';

/** How much of the music goes away under a loud event, and for how many seconds */
const DUCKS: Partial<Record<GameEvent['t'], readonly [depth: number, hold: number]>> = { explosion: [0.4, 0.18], wave: [0.35, 0.8], cleared: [0.5, 1.1], claim: [0.45, 1], fury: [0.35, 0.6], down: [0.3, 0.5] };
const UI_DUCKS: Partial<Record<UiSound, readonly [depth: number, hold: number]>> = { fight: [0.35, 0.8], ring: [0.35, 1], won: [0.3, 0.8], lost: [0.3, 0.8] };

interface Place { x: number; y: number }
interface Heard extends Place, Holder { alive: boolean }

/** The middle between the players at this screen. Once they are all down, between the others. */
export function earsOf(players: readonly Heard[], own: readonly number[]): Place | null {
  const alive = players.filter((p) => p.alive), mine = alive.filter((p) => own.includes(players.indexOf(p))), who = mine.length ? mine : alive;
  return who.length ? { x: who.reduce((s, p) => s + p.x, 0) / who.length, y: who.reduce((s, p) => s + p.y, 0) / who.length } : null;
}

/** Distances in the world: from here on everything comes from the side, and at this one it is half as loud */
const SIDE = 800, HALF = 1000;
/** How deep everything sounds in a bullet time */
const DEEP = 0.72;
/** A menu sound that has to wait for the browser to allow sound may come so many milliseconds late, after that it is left out */
const LATE = 250;
/** What others do is quieter than what one does oneself */
const OTHERS = 0.6;
/** Only a hint of where it is: nothing ever comes from one side alone, nothing disappears */
export function placed(at: Place | undefined, ears: Place | null, own: boolean): { gain: number; pan: number } {
  const dx = at && ears ? at.x - ears.x : 0, dy = at && ears ? at.y - ears.y : 0;
  return { gain: (own ? 1 : OTHERS) / (1 + (dx * dx + dy * dy) / (HALF * HALF)), pan: 0.6 * Math.max(-1, Math.min(1, dx / SIDE)) };
}

export class Sound {
  private ctx: AudioContext | null = null;
  private mixer: Mixer | null = null;
  /** The bus for effects. Everything that is not music goes in here. */
  private sfx!: GainNode;
  private voices: Voices | null = null;
  private readonly files = new EffectFiles();
  /** See needs(). null: nobody has said yet */
  private carried: string | null = null;
  readonly tracks = new Music();
  muted = localStorage.getItem('rotbox.muted') === '1';
  /** The sound lab is open: only what it plays itself is heard */
  private solo = false;
  /** Whoever listens stands in a bullet time */
  private slowed = false;
  /** The sound output has run at least once */
  private started = false;
  /** The last menu sound that was wanted while nothing could be heard */
  private missed: { kind: UiSound; at: number } | null = null;
  private bookmarks: ReturnType<Music['bookmarks']> = new Map();
  readonly volumes = readVolumes(localStorage.getItem('rotbox.volumes'));

  /**
   * Asks the browser for sound. Most pages only get it after user input, so this is called when the page has loaded and
   * again with every input. A context that was refused stays silent and starts with the first call that is allowed.
   */
  unlock(): void {
    if (!this.ctx) {
      this.ctx = new AudioContext();
      const c = this.ctx;
      this.mixer = new Mixer(c, this.volumes, this.muted);
      this.sfx = this.mixer.sfx;
      this.voices = new Voices(c, this.sfx, this.files);
      c.addEventListener('statechange', () => this.follow());
    }
    // A refusal is no error. Some browsers never answer, others reject.
    if (this.ctx.state !== 'running') this.ctx.resume().catch(() => {});
    this.follow();
  }

  /** Nothing is decoded, rendered or lined up for a context that does not run, it would all be heard at once later */
  private follow(): void {
    if (this.ctx!.state !== 'running') return;
    if (!this.started) {
      this.started = true;
      this.tracks.attach(this.ctx!, this.mixer!.music);
      this.supply();
    }
    const { missed } = this;
    this.missed = null;
    if (missed && performance.now() - missed.at < LATE) this.ui(missed.kind);
  }

  toggle(): void {
    this.muted = !this.muted;
    localStorage.setItem('rotbox.muted', this.muted ? '1' : '0');
    this.mixer?.mute(this.muted);
    this.supply();
  }

  /** The weapons and abilities that somebody carries or is going to. Call it now and then: what they sound like is made ready. */
  needs(ids: readonly string[]): void {
    const key = [...new Set(ids)].sort().join();
    if (key === this.carried) return;
    this.carried = key;
    this.supply();
  }
  /** Fetches the files and decodes what is needed. Muted: neither. */
  private supply(): void {
    if (this.muted || this.carried === null) return;
    void this.files.load(() => !this.muted, () => this.prepare());
    this.prepare();
  }
  private prepare(): void {
    if (this.started && !this.muted) void this.voices!.want(heardWith((this.carried ?? '').split(',')));
  }

  setVolume(bus: Bus, volume: number): void {
    this.volumes[bus] = volume;
    localStorage.setItem('rotbox.volumes', JSON.stringify(this.volumes));
    this.mixer?.volume(bus, volume);
  }

  /** rate: higher or lower than usual */
  ui(kind: UiSound, rate = 1): void {
    if (this.muted || this.solo) return;
    if (this.ctx?.state !== 'running') { this.missed = { kind, at: performance.now() }; return; }
    this.voices!.play(UI_SOUNDS[kind], { rate });
    const duck = UI_DUCKS[kind];
    if (duck) this.mixer?.duck(...duck);
  }

  /** players and own (ids at this screen): from where it is heard. Without them everything is in the middle. */
  play(events: readonly GameEvent[], players: readonly Heard[] = [], own: readonly number[] = []): void {
    if (!this.voices || this.muted || this.solo || this.ctx!.state !== 'running') return;
    const ears = earsOf(players, own);
    for (const e of events) {
      const duck = DUCKS[e.t];
      if (duck) this.mixer!.duck(...duck);
      const sound = EVENT_SOUNDS[e.t] as ((e: GameEvent, say: Say, tier: number) => void) | null;
      if (!sound) continue;
      const about = 'weapon' in e ? e.weapon : e.t === 'ability' ? e.id : null, tier = about ? tierOf(players['player' in e ? e.player : -1], about) : 1;
      const player = 'player' in e ? e.player : -1, at = 'x' in e ? e : players[player];
      // The start of it goes down by itself
      const deep = this.slowed && about !== 'bullettime' ? DEEP : 1;
      const { gain, pan } = placed(at, ears, player < 0 || !own.length || own.includes(player));
      sound(e, (effect, how) => { if (effect) this.voices!.play(effect, { player, pan, gain: gain * (how?.gain ?? 1), rate: (how?.rate ?? 1) * deep }); }, tier);
    }
  }

  // ── The sound lab ────────────────────────────────────────────────

  /** While it is on the game is silent and what goes out is measured. Afterwards the music goes on where it was. */
  studio(on: boolean): void {
    if (on === this.solo) return;
    this.solo = on;
    this.mixer?.measure(on);
    if (on) this.bookmarks = this.tracks.bookmarks(); else this.tracks.recall(this.bookmarks);
  }
  /** What is played in here is heard although the game is silent, on the same way as always */
  aloud(run: () => void): void {
    const { solo } = this;
    this.solo = false;
    try { run(); } finally { this.solo = solo; }
  }
  /** dB, -Infinity for silence. Only measured in the sound lab. */
  get loudness(): number { return this.mixer?.loudness ?? -Infinity; }
  /** Effects sounding right now */
  get busy(): number { return this.voices?.busy ?? 0; }

  /** For tests */
  get effects() {
    const { drawn, lost, bytes } = this.voices?.state ?? { drawn: 0, lost: [], bytes: 0 };
    return { drawn, lost: lost.map(nameOf), bytes, complete: this.files.complete, refused: this.files.refused };
  }

  /** Call it once per frame: everything sounds deeper for whoever stands in the circle of a bullet time */
  time(slow: boolean): void {
    if (slow === this.slowed) return;
    this.slowed = slow;
    this.mixer?.muffle(slow);
  }

  /** Call it once per frame. Nobody hears it: then the music costs nothing either. */
  music(scene: Scene): void {
    this.tracks.update(this.muted || !this.volumes.music ? null : scene);
  }

  /** Everything stands still while the tab is hidden and goes on from there */
  sleep(on: boolean): void {
    if (on) { void this.ctx?.suspend(); return; }
    // A page that was loaded in the background has not asked for sound yet
    this.unlock();
  }
}
