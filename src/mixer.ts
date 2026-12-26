/**
 * The way every sound takes: effects and music each have a bus with a volume of its own, both meet in the master,
 * and a compressor and a limiter keep the sum below the maximum.
 */
export const VOLUME_STEPS = 10;
export type Bus = 'music' | 'effects';
export type Volumes = Record<Bus, number>;
export const DEFAULT_VOLUMES: Volumes = { music: 6, effects: 8 };

/** Loudness of a bus at full volume. The music stays clearly below the effects. */
const FULL: Volumes = { music: 1.25, effects: 1.5 };
const MASTER = 0.5;
/** Hz, above everything one can hear */
const OPEN = 20_000;

const isVolume = (v: unknown): v is number => Number.isInteger(v) && (v as number) >= 0 && (v as number) <= VOLUME_STEPS;

/** From storage. Anything unknown becomes the default. */
export function readVolumes(json: string | null): Volumes {
  let v: Partial<Volumes> | null = null;
  try { v = JSON.parse(json ?? 'null') as Partial<Volumes> | null; } catch { /* broken storage */ }
  return { music: isVolume(v?.music) ? v.music : DEFAULT_VOLUMES.music, effects: isVolume(v?.effects) ? v.effects : DEFAULT_VOLUMES.effects };
}

/** One step louder or quieter. It ends at both ends, only wrap (for the mouse, which knows one direction) starts over. */
export function stepVolume(volume: number, step: number, wrap = false): number {
  const next = volume + step;
  return wrap && next > VOLUME_STEPS ? 0 : Math.max(0, Math.min(VOLUME_STEPS, next));
}

/** Ears hear in ratios: squared, every step sounds about equally large */
export const volumeGain = (bus: Bus, volume: number): number => FULL[bus] * (volume / VOLUME_STEPS) ** 2;

export class Mixer {
  readonly sfx: GainNode;
  readonly music: GainNode;
  private readonly master: GainNode;
  private readonly ducking: GainNode;
  /** The music goes through it, wide open unless time runs slower */
  private readonly blanket: BiquadFilterNode;
  private duckedUntil = 0;
  private readonly out: AudioNode;
  private meter: { ear: AnalyserNode; first: AudioNode; wave: Float32Array<ArrayBuffer> } | null = null;

  constructor(private readonly ctx: BaseAudioContext, volumes: Volumes, muted: boolean) {
    this.master = ctx.createGain();
    this.master.gain.value = muted ? 0 : MASTER;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -16; comp.ratio.value = 8;
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -4; limiter.knee.value = 0; limiter.ratio.value = 20; limiter.attack.value = 0.001; limiter.release.value = 0.08;
    // Compressors of the browser turn up what they let through, this takes it back
    const trim = ctx.createGain();
    trim.gain.value = 0.8;
    this.master.connect(comp).connect(limiter).connect(trim).connect(ctx.destination);
    this.out = trim;
    this.sfx = ctx.createGain();
    this.sfx.gain.value = volumeGain('effects', volumes.effects);
    this.sfx.connect(this.master);
    this.music = ctx.createGain();
    this.music.gain.value = volumeGain('music', volumes.music);
    this.ducking = ctx.createGain();
    this.blanket = ctx.createBiquadFilter();
    this.blanket.type = 'lowpass'; this.blanket.frequency.value = OPEN;
    this.music.connect(this.blanket).connect(this.ducking).connect(this.master);
  }

  volume(bus: Bus, volume: number): void {
    (bus === 'music' ? this.music : this.sfx).gain.setTargetAtTime(volumeGain(bus, volume), this.ctx.currentTime, 0.02);
  }

  /** The music as if from another room */
  muffle(on: boolean): void {
    this.blanket.frequency.setTargetAtTime(on ? 520 : OPEN, this.ctx.currentTime, on ? 0.06 : 0.15);
  }

  mute(on: boolean): void {
    this.master.gain.setTargetAtTime(on ? 0 : MASTER, this.ctx.currentTime, 0.02);
  }

  /** Listens to what goes out, weighted roughly like loudness() in voices.ts. Costs something only while it is on. */
  measure(on: boolean): void {
    if (on === !!this.meter) return;
    if (this.meter) { this.out.disconnect(this.meter.first); this.meter = null; return; }
    const { ctx } = this, shelf = ctx.createBiquadFilter(), low = ctx.createBiquadFilter(), ear = ctx.createAnalyser();
    shelf.type = 'highshelf'; shelf.frequency.value = 1500; shelf.gain.value = 4;
    low.type = 'highpass'; low.frequency.value = 38; low.Q.value = -6;
    ear.fftSize = 4096; // about a tenth of a second
    this.out.connect(shelf).connect(low).connect(ear);
    this.meter = { ear, first: shelf, wave: new Float32Array(ear.fftSize) };
  }
  /** How loud it is right now in dB, 0 would be the most there can be */
  get loudness(): number {
    if (!this.meter) return -Infinity;
    const { ear, wave } = this.meter;
    ear.getFloatTimeDomainData(wave);
    return 10 * Math.log10(wave.reduce((sum, v) => sum + v * v, 0) / wave.length);
  }

  /** The music steps back for a moment. depth: how much of it goes away, 0 to 1. */
  duck(depth: number, hold: number): void {
    const now = this.ctx.currentTime, g = this.ducking.gain;
    // A series of explosions keeps it down instead of making it pump
    if (now + hold <= this.duckedUntil) return;
    this.duckedUntil = now + hold;
    g.cancelScheduledValues(now);
    g.setTargetAtTime(1 - depth, now, 0.03);
    g.setTargetAtTime(1, now + hold, 0.25);
  }
}
