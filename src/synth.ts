/**
 * The building blocks every effect is made of. They only draw: voices.ts renders what comes out once into memory, so
 * a sound may consist of as many layers as it needs, and plays it from there.
 */
export interface ToneShape {
  /** Seconds until the pitch has arrived, by default the whole length. Short makes a blow out of a tone. */
  drop?: number;
  /** Seconds of fading in */
  attack?: number;
  /** Frequency modulation: speed as a multiple of the pitch, and how far it swings, also as a multiple. It dies away with the tone. */
  fm?: readonly [ratio: number, depth: number];
}

/** Overtones of a struck piece of steel. They are not multiples of the lowest one, that is what makes it metal. */
export const STEEL = [1, 2.76, 5.4, 8.93] as const;
export const PLATE = [1, 1.58, 2.24, 2.92, 4.16] as const;

const NOISE_SECONDS = 2;
let noise: AudioBuffer | null = null;
export function noiseOf(rate: number): AudioBuffer {
  if (noise?.sampleRate === rate) return noise;
  noise = new AudioBuffer({ length: rate * NOISE_SECONDS, sampleRate: rate });
  const d = noise.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return noise;
}

const curves = new Map<number, Float32Array<ArrayBuffer>>();
function curveOf(drive: number): Float32Array<ArrayBuffer> {
  let c = curves.get(drive);
  if (!c) {
    c = Float32Array.from({ length: 1025 }, (_, i) => Math.tanh((i / 512 - 1) * drive) / Math.tanh(drive));
    curves.set(drive, c);
  }
  return c;
}

/** A random number around 1, for the small differences between two sounds of the same kind */
export const vary = (by: number): number => 1 + (Math.random() * 2 - 1) * by;

export class Synth {
  /** start: when this sound begins, all `at` count from there */
  constructor(private readonly c: BaseAudioContext, private readonly out: AudioNode, private readonly start = 0) {}

  /** Volume: up within attack, then dying away until len */
  private envelope(vol: number, t: number, len: number, attack: number): GainNode {
    const g = this.c.createGain();
    if (attack > 0) { g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + attack); } else g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(vol * 0.001, t + len);
    g.connect(this.out);
    return g;
  }

  /** Noise through a filter that glides from f0 to f1 */
  burst(len: number, vol: number, type: BiquadFilterType, f0: number, f1: number, q = 1, at = 0, attack = 0): void {
    const c = this.c, t = this.start + at, s = c.createBufferSource(), f = c.createBiquadFilter();
    s.buffer = noiseOf(c.sampleRate);
    f.type = type; f.Q.value = q;
    f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + len);
    s.connect(f).connect(this.envelope(vol, t, len, attack));
    s.loop = true;
    s.start(t, Math.random() * NOISE_SECONDS); s.stop(t + len);
  }

  /** An oscillator that glides from f0 to f1 */
  tone(type: OscillatorType, f0: number, f1: number, len: number, vol: number, at = 0, { drop = len, attack = 0, fm }: ToneShape = {}): void {
    const c = this.c, t = this.start + at, o = c.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + drop);
    o.connect(this.envelope(vol, t, len, attack));
    o.start(t); o.stop(t + len);
    if (!fm) return;
    const m = c.createOscillator(), depth = c.createGain();
    m.frequency.value = f0 * fm[0];
    depth.gain.setValueAtTime(f0 * fm[1], t); depth.gain.exponentialRampToValueAtTime(f0 * fm[1] * 0.02, t + len);
    m.connect(depth).connect(o.frequency);
    m.start(t); m.stop(t + len);
  }

  /** Everything drawn inside goes through a soft saturation. The more drive, the denser and dirtier. */
  driven(drive: number, vol: number, draw: (s: Synth) => void): void {
    const shaper = this.c.createWaveShaper(), g = this.c.createGain();
    shaper.curve = curveOf(drive); shaper.oversample = '2x';
    g.gain.value = vol;
    shaper.connect(g).connect(this.out);
    draw(new Synth(this.c, shaper, this.start));
  }

  /** The very first moment of a bang: a few milliseconds of everything above f */
  crack(vol: number, f: number, at = 0, len = 0.012): void {
    this.burst(len, vol, 'highpass', f, f, 0.7, at);
  }

  /** The weight behind a blow: a low tone whose pitch falls within an instant */
  thump(f0: number, f1: number, len: number, vol: number, at = 0, drop = 0.045): void {
    this.tone('sine', f0, f1, len, vol * 0.5, at, { drop });
  }

  /** A short mechanical noise: catches, bolts, magazines */
  click(f: number, vol: number, at = 0): void {
    this.burst(0.055, vol, 'bandpass', f, f * 0.8, 3, at);
    this.burst(0.008, vol * 0.3, 'highpass', f, f, 0.7, at);
  }

  /** Something that rings when it is struck. The higher a partial, the sooner it is gone. */
  ring(f: number, len: number, vol: number, at = 0, partials: readonly number[] = STEEL): void {
    partials.forEach((p, i) => { if (f * p < 14_000) this.tone('sine', f * p * vary(0.006), f * p, len / (1 + i * 0.75), vol / (1 + i * 0.5), at, { attack: 0.0008 }); });
  }

  /** Something hollow or solid that is struck and does not ring: wood, bone, bricks. Noise excites a few resonances. */
  knock(modes: readonly number[], len: number, vol: number, at = 0): void {
    modes.forEach((f, i) => this.burst(len / (1 + i * 0.5), (vol * 2.2) / (1 + i * 0.4), 'bandpass', f * vary(0.03), f * 0.94, 9, at));
  }

  /** Many tiny noises after one another: crackling, splinters, coins, rubble */
  grains(n: number, span: number, vol: number, low: number, high: number, at = 0, q = 3, len = 0.025): void {
    for (let i = 0; i < n; i++) {
      const k = (i + Math.random()) / n, f = low * (high / low) ** Math.random();
      this.burst(len * vary(0.4), vol * (1 - 0.6 * k) * vary(0.35), 'bandpass', f, f * 0.8, q, at + k * span);
    }
  }

  /** Flesh: a dull smack, and a filter that gulps */
  squelch(len: number, vol: number, f: number, at = 0): void {
    this.burst(0.05, vol, 'lowpass', f * 1.6, f * 0.4, 1, at);
    this.burst(len, vol * 0.9, 'bandpass', f * 0.45, f * 1.3, 3.5, at + 0.012, 0.012);
    this.burst(len * 0.7, vol * 0.6, 'bandpass', f * 1.2, f * 0.35, 4, at + len * 0.35, 0.01);
  }

  /** Something with a throat: a buzzing source and what a mouth makes of it */
  growl(f0: number, f1: number, len: number, vol: number, formants: readonly number[], at = 0, attack = 0.02): void {
    const c = this.c, t = this.start + at;
    for (const [i, f] of formants.entries()) {
      const b = c.createBiquadFilter();
      b.type = 'bandpass'; b.Q.value = 4; b.frequency.setValueAtTime(f * 1.15, t); b.frequency.exponentialRampToValueAtTime(f * 0.8, t + len);
      b.connect(this.out);
      const throat = new Synth(c, b, this.start);
      throat.tone('sawtooth', f0, f1, len, (vol * 1.6) / (1 + i * 0.6), at, { attack, fm: [0.37, 0.12] });
      throat.burst(len, (vol * 0.5) / (1 + i * 0.6), 'lowpass', 3000, 1200, 0.7, at, attack);
    }
  }
}
