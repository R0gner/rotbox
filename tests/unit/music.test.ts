import { readFileSync, readdirSync, statSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { DEFAULT_VOLUMES, VOLUME_STEPS, readVolumes, stepVolume, volumeGain } from '../../src/mixer';
import {
  AHEAD, CREDITS, FADE_SECONDS, LEFTOVER, Music, OVER_SECONDS, PAUSE, PIECES, TRACKS, creditLines, equalPower, isPiece, shapeOf, trackAfter, trackFor,
  type Moment, type Scene, type Situation, type Track,
} from '../../src/music';

const at = (s: Partial<Situation>): Situation => ({ demo: false, phase: 'wave', wave: 1, fight: null, ring: null, over: 0, ...s });

describe('Which track plays', () => {
  it('menu outside of fights, wave in waves, boss in every fifth', () => {
    const cases: [Partial<Situation>, Moment | null, Moment][] = [
      [{ demo: true, phase: 'wave', wave: 5 }, 'menu', 'wave'], // the demo behind the title
      [{ wave: 1 }, 'wave', 'menu'],
      [{ wave: 4, phase: 'cleared' }, 'wave', 'menu'],
      [{ wave: 4, phase: 'shop' }, 'menu', 'boss'],
      [{ wave: 5 }, 'boss', 'menu'],
      [{ wave: 5, phase: 'cleared' }, 'boss', 'menu'],
      [{ wave: 5, phase: 'shop' }, 'menu', 'wave'],
      [{ fight: false }, 'menu', 'wave'], // the lab
      [{ fight: true, wave: 5 }, 'wave', 'menu'],
      [{ ring: false, wave: 5 }, 'wave', 'boss'], // the arena: no bosses, but a ring
      [{ ring: true, wave: 4 }, 'boss', 'menu'],
      [{ ring: true, wave: 4, phase: 'cleared' }, 'boss', 'menu'],
      [{ ring: false, wave: 4, phase: 'shop' }, 'menu', 'wave'],
      [{ ring: false, phase: 'over', over: 0.5 }, null, 'menu'],
      [{ phase: 'over', over: 0.5 }, null, 'menu'], // the closing sound
      [{ phase: 'goal', wave: 20, over: 0.5 }, null, 'menu'],
      [{ phase: 'goal', wave: 20, over: OVER_SECONDS }, 'menu', 'menu'],
      [{ phase: 'over', over: OVER_SECONDS }, 'menu', 'menu'],
    ];
    for (const [s, now, next] of cases) expect([trackFor(at(s)), trackAfter(at(s))], JSON.stringify(s)).toEqual([now, next]);
  });

  it('more zombies open the filter and raise the level, pauses muffle everything', () => {
    const [few, many] = [shapeOf('wave', 0.1, false), shapeOf('wave', 1, false)];
    expect(few.cutoff).toBeLessThan(many.cutoff / 4);
    expect(few.level).toBeLessThan(many.level);
    expect(shapeOf('wave', 7, false)).toEqual(many);
    expect(shapeOf('boss', 0, false).cutoff).toBeGreaterThan(5000);
    for (const t of ['menu', ...PIECES] as const) expect(shapeOf(t, 0, false)).toEqual(shapeOf(t, 1, false));
    expect(shapeOf('menu', 0, false).level).toBe(1);
    for (const t of TRACKS) expect(shapeOf(t, 1, true).cutoff).toBeLessThan(500);
  });

  it('a crossfade always has the same power', () => {
    expect([equalPower(-1), equalPower(0), equalPower(2)]).toEqual([0, 0, 1]);
    for (let x = 0; x <= 1; x += 0.1) expect(equalPower(x) ** 2 + equalPower(1 - x) ** 2).toBeCloseTo(1);
  });
});

describe('Volumes', () => {
  it('ignore a broken storage', () => {
    for (const s of [null, 'nonsense', '[]', '{"music":11,"effects":-1}', '{"music":"3","effects":2.5}']) expect(readVolumes(s)).toEqual(DEFAULT_VOLUMES);
    expect(readVolumes('{"music":0,"effects":10}')).toEqual({ music: 0, effects: 10 });
  });
  it('stop at both ends, a click starts over', () => {
    expect([stepVolume(0, -1), stepVolume(10, 1), stepVolume(5, 1), stepVolume(10, 1, true), stepVolume(9, 1, true)]).toEqual([0, 10, 6, 0, 10]);
  });
  it('0 is silent, every step is louder, the music stays below the effects', () => {
    for (const bus of ['music', 'effects'] as const) {
      expect(volumeGain(bus, 0)).toBe(0);
      for (let v = 1; v <= VOLUME_STEPS; v++) expect(volumeGain(bus, v)).toBeGreaterThan(volumeGain(bus, v - 1));
    }
    expect(volumeGain('music', DEFAULT_VOLUMES.music)).toBeLessThan(volumeGain('effects', DEFAULT_VOLUMES.effects) / 2);
  });
});

// ── The player, with a context that only counts ────────────────────

const [A, B, C] = PIECES as [Track, Track, Track];
type Get = (t: Track) => Promise<ArrayBuffer>;
function setup(get: Get = async () => new ArrayBuffer(8), first = 0) {
  const param = () => ({ value: 0, setTargetAtTime(v: number) { this.value = v; }, cancelScheduledValues() {} });
  const node = () => ({ connect: (n: unknown) => n, disconnect() {}, start(_: number, offset: number) { starts.push(offset); }, stop() {}, gain: param(), frequency: param() });
  const starts: number[] = [], asked: Track[] = [];
  const ctx = { currentTime: 0, createBufferSource: node, createBiquadFilter: node, createGain: node, decodeAudioData: async () => ({ length: 10, numberOfChannels: 2 }) };
  const music = new Music((t) => { asked.push(t); return get(t); }, first);
  music.attach(ctx as unknown as BaseAudioContext, node() as unknown as AudioNode);
  const seen = { decoded: 0, pieces: 0 };
  const step = async (scene: Scene | null) => {
    ctx.currentTime += 0.05;
    music.update(scene);
    await new Promise((r) => { setImmediate(r); });
    const decoded = Object.keys(music.state.decoded) as Track[];
    seen.decoded = Math.max(seen.decoded, decoded.length);
    seen.pieces = Math.max(seen.pieces, decoded.filter(isPiece).length);
  };
  const run = async (scene: Scene | null, seconds: number) => {
    for (let t = 0; t < seconds; t += 0.05) await step(scene);
    return music.state;
  };
  /** Until something else plays than before. Returns the seconds of silence and what plays then. */
  const change = async (scene: Scene): Promise<[number, string]> => {
    let quiet = 0;
    const before = Object.keys(music.state.playing).join();
    for (let i = 0; i < 400; i++) {
      await step(scene);
      const now = Object.keys(music.state.playing).join();
      if (now && (now !== before || quiet)) return [quiet, now];
      if (!now) quiet += 0.05;
    }
    return [quiet, ''];
  };
  return { run, change, starts, asked, music, seen };
}
const scene = (track: Scene['track'], next: Scene['next']): Scene => ({ track, next, intensity: 0.5, muffled: false });
const MENU = scene('menu', 'wave'), FIGHT = scene('wave', 'menu');
const playing = (s: Music['state']) => Object.keys(s.playing);
const fromEnd = (t: Track, seconds: number) => CREDITS[t].length - seconds;

describe('The player', () => {
  it('fades from one track to the next, goes on where it was, and starts a new game from the beginning', async () => {
    const { run, starts, music } = setup();
    let s = await run(MENU, 3);
    expect(playing(s)).toEqual([A]);
    s = await run(FIGHT, FADE_SECONDS / 2);
    expect(playing(s).sort()).toEqual([A, 'wave'].sort());
    s = await run(FIGHT, 4);
    expect(playing(s)).toEqual(['wave']);
    const { position } = s.playing.wave!;
    await run(MENU, 4);
    await run(FIGHT, 1);
    expect(starts.at(-1)! - CREDITS.wave.start).toBeGreaterThanOrEqual(position);
    music.rewind();
    await run(FIGHT, 1);
    expect(starts.at(-1)).toBe(CREDITS.wave.start);
  });

  it('never keeps more than two tracks decoded, and never two pieces of the menu', async () => {
    const { run, seen, music } = setup();
    for (const [a, b] of [['menu', 'wave'], ['wave', 'menu'], ['menu', 'boss'], ['boss', 'menu'], ['menu', 'wave'], ['wave', 'boss'], ['boss', 'menu'], ['wave', 'menu']] as const) {
      const files = [a, b].map((t) => (t === 'menu' ? A : t));
      expect(Object.keys((await run(scene(a, b), 6)).decoded).sort()).toEqual(files.sort());
    }
    // Quicker than anything can fade, also from piece to piece in the sound lab
    for (const t of ['menu', 'boss', 'wave', A, B, 'boss', C, 'menu', 'wave'] as const) await run(scene(t, t === 'wave' ? 'boss' : 'wave'), 0.4);
    expect(playing(await run(scene('boss', 'menu'), 6))).toEqual(['boss']);
    // And around the end of a piece
    await run(MENU, 5);
    music.seek(music.state.piece, fromEnd(music.state.piece, 1));
    await run(MENU, 6);
    expect(seen).toEqual({ decoded: 2, pieces: 1 });
    expect((await run(null, 4)).decoded).toEqual({});
  });

  it('is silent if a file is missing, and waits with the old track for a slow one', async () => {
    let arrive = () => {};
    const { run } = setup((t) => new Promise((done, fail) => {
      switch (t) {
        case 'boss': fail(new Error('gone')); break;
        case 'wave': arrive = () => done(new ArrayBuffer(8)); break;
        default: done(new ArrayBuffer(8));
      }
    }));
    await run(MENU, 3);
    expect((await run(FIGHT, 3)).playing).toMatchObject({ [A]: { fade: 1 } });
    arrive();
    expect(playing(await run(FIGHT, 3))).toEqual(['wave']);
    expect((await run(scene('boss', 'menu'), 3)).playing).toEqual({});
  });
});

describe('The pieces of the menu', () => {
  it('take turns in their order, with a short silence in between, and each starts at its beginning at full level', async () => {
    const { run, change, starts, music } = setup(undefined, 1);
    expect(playing(await run(MENU, 3))).toEqual([B]);
    for (const [now, next] of [[B, C], [C, A], [A, B], [B, C]] as const) {
      music.seek(now, fromEnd(now, 1));
      const [quiet, then] = await change(MENU);
      expect(then).toBe(next);
      expect(quiet).toBeGreaterThan(PAUSE - 0.2);
      expect(quiet).toBeLessThan(PAUSE + 0.2);
      expect(starts.at(-1)).toBe(0);
      expect(music.state.playing[next]!.fade).toBe(1);
      await run(MENU, 1);
    }
  });

  it('start with any of them', () => {
    const first = new Set(Array.from({ length: 200 }, () => new Music(async () => new ArrayBuffer(8)).state.piece));
    expect([...first].sort()).toEqual([...PIECES].sort());
  });

  it('go on after a fight, but the next one starts if only seconds are left', async () => {
    const { run, starts, music } = setup();
    await run(MENU, 5);
    const left = (await run(FIGHT, 4)).piece;
    expect(left).toBe(A);
    const { playing: back } = await run(MENU, 3);
    expect(Object.keys(back)).toEqual([A]);
    expect(starts.at(-1)).toBeGreaterThan(5);
    music.seek(A, fromEnd(A, LEFTOVER + 5));
    await run(MENU, 1);
    await run(FIGHT, 4);
    await run(MENU, 1);
    expect(starts.at(-1)).toBeGreaterThan(CREDITS[A].length - LEFTOVER - 5);
    // Now it is below the limit
    music.seek(A, fromEnd(A, LEFTOVER - 1));
    await run(MENU, 1);
    const s = await run(FIGHT, 4);
    expect(Object.keys(s.decoded).sort()).toEqual([B, 'wave'].sort()); // ready in time
    expect(playing(await run(MENU, 3))).toEqual([B]);
    expect(starts.at(-1)).toBe(0);
  });

  it('go on after a fight that began in the last moment or in the silence, without another silence', async () => {
    for (const before of [0.5, -1]) {
      const { run, music } = setup();
      await run(MENU, 3);
      music.seek(A, fromEnd(A, 0.5));
      if (before < 0) await run(MENU, 1.5);
      await run(FIGHT, 4);
      expect(playing(await run(MENU, 0.2)).sort()).toEqual([B, 'wave'].sort());
    }
  });

  it('are fetched when they are needed, the next one shortly before the end, the boss once somebody plays', async () => {
    const { run, asked, music } = setup();
    await run(MENU, 3);
    expect(asked).toEqual([A, 'wave']);
    await run(FIGHT, 3);
    expect(asked).toEqual([A, 'wave', 'boss']);
    await run(MENU, 3);
    music.seek(A, fromEnd(A, AHEAD + 1));
    await run(MENU, 0.5);
    expect(asked).toHaveLength(3);
    await run(MENU, 2);
    expect(asked).toEqual([A, 'wave', 'boss', B]);
  });

  it('leave out what is missing, and are only silent if nothing is there', async () => {
    const without = (...gone: Track[]): Get => async (t) => { if (gone.includes(t)) throw new Error('gone'); return new ArrayBuffer(8); };
    expect(playing(await setup(without(A)).run(MENU, 3))).toEqual([B]);
    for (const [gone, then] of [[[B], C], [[B, C], A]] as const) {
      const { run, change, music } = setup(without(...gone));
      await run(MENU, 3);
      music.seek(A, fromEnd(A, 5));
      await run(MENU, 4);
      const [quiet, next] = await change(MENU);
      expect(next).toBe(then);
      expect(quiet).toBeLessThan(PAUSE + 0.2);
      expect(music.place(then)).toBeLessThan(1);
    }
    const none = setup(without(A, B, C));
    expect((await none.run(MENU, 3)).playing).toEqual({});
    expect(playing(await none.run(FIGHT, 3))).toEqual(['wave']);
    expect((await none.run(MENU, 3)).playing).toEqual({});
  });

  it('stand still while the music is off', async () => {
    const { run, music } = setup();
    await run(MENU, 5);
    await run(null, 3);
    const at = music.place(A);
    await run(null, 60);
    expect(music.place(A)).toBe(at);
    expect(playing(await run(MENU, 1))).toEqual([A]);
  });

  it('end by themselves in the sound lab, and the game goes on where it was', async () => {
    const { run, music } = setup();
    await run(MENU, 5);
    const before = music.bookmarks(), at = music.place(A);
    music.halt();
    music.seek(C, 1e6);
    expect(music.isOver(C)).toBe(false);
    expect((await run(scene(C, C), 3)).playing).toEqual({});
    expect(music.isOver(C)).toBe(true);
    await run(scene(A, A), 3);
    music.recall(before);
    expect(playing(await run(MENU, 1))).toEqual([A]);
    expect(music.place(A)).toBeGreaterThanOrEqual(at);
    expect(music.place(A)).toBeLessThan(at + 1.1);
  });
});

describe('The files', () => {
  const read = (f: string) => new URL(`../../${f}`, import.meta.url);
  const size = (t: Track) => statSync(read(`src/music/${t}.ogg`)).size;
  it('are named in the credits, in the game with title, author and licence', () => {
    const credits = readFileSync(read('docs/credits.md'), 'utf8'), lines = creditLines().join('\n');
    for (const t of TRACKS) {
      const c = CREDITS[t];
      for (const text of [c.title, c.author, c.licence, c.licenceUrl, c.url]) expect(credits, `${t} in docs/credits.md`).toContain(text);
      for (const text of [c.title, c.author, c.licence]) expect(lines, t).toContain(text);
    }
    expect(PIECES).toHaveLength(3);
    expect(readdirSync(read('src/music/')).sort()).toEqual([...TRACKS.map((t) => `${t}.ogg`), 'tracks.json'].sort());
  });
  it('stay small, and short enough for the memory', () => {
    const loops = TRACKS.filter((t) => !isPiece(t));
    for (const t of loops) expect(CREDITS[t].length, t).toBeLessThanOrEqual(150);
    for (const t of PIECES) {
      expect(CREDITS[t].length, t).toBeLessThanOrEqual(210);
      expect(size(t), t).toBeLessThan(1.8e6);
    }
    // Together with a loop at most 140 MB decoded: stereo, 48 kHz, 4 bytes
    const longest = (list: readonly Track[]) => Math.max(...list.map((t) => CREDITS[t].length));
    expect((longest(PIECES) + longest(loops)) * 48000 * 2 * 4).toBeLessThan(140e6);
    // The start of the page fetches one piece and the waves. With a single loop for the menu it was 4.87 MB, the boss included.
    expect(Math.max(...PIECES.map(size)) + size('wave')).toBeLessThan(4e6);
    // Whoever plays long enough to hear everything
    expect(TRACKS.reduce((sum, t) => sum + size(t), 0)).toBeLessThan(9e6);
  });
});
