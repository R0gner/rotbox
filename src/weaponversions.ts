/**
 * Further versions of four weapons, side by side, until one of each is chosen by ear. The game does not load this file:
 * they are no part of EFFECTS, so there is no file of them in src/effects/ and none of them is in the sound lab.
 * To take one: move its paint and settings to SHARED_WEAPONS in sounds.ts, `npm run effects`, delete this file and what
 * nobody uses any more in synth.ts.
 */
import { vary, type Synth } from './synth';
import type { Effect } from './voices';

/** Several cracks within a few milliseconds: [when, how loud, above which pitch, how long]. One alone is a click, together they tear. */
const snaps = (s: Synth, vol: number, all: readonly (readonly [at: number, vol: number, f: number, len: number])[]): void => {
  for (const [at, v, f, len] of all) s.crack(vol * v, f, at * vary(0.12), len);
};
/** A bolt or a slide that arrives: a short scrape, then steel with a little weight. */
const latch = (s: Synth, f: number, vol: number, at: number): void => {
  s.burst(0.04, vol * 0.3, 'bandpass', f * 2, f * 3, 1.5, at - 0.026, 0.02);
  s.driven(2.5, 0.8, (d) => { d.knock([f, f * 1.7, f * 2.9], 0.06, vol, at); d.crack(vol * 0.5, 2400, at, 0.005); });
};
/** The hand on a pump: it scrapes back and hits its stop, and the same forward again a bit higher */
const pump = (s: Synth, vol: number, at: number, gap: number): void => {
  [0, gap].forEach((later, i) => {
    s.burst(0.06, 0.28 * vol, 'bandpass', 1300 + 500 * i, 2300 + 500 * i, 1.6, at + later - 0.035, 0.03);
    s.driven(2.5, 0.75 * vol, (d) => { d.knock([430 + 90 * i, 780 + 160 * i, 1450 + 260 * i, 2600], 0.075, 0.7, at + later); d.crack(0.25, 2600, at + later, 0.006); });
  });
};

export const VERSIONS: Record<string, Effect> = {
  // ── Pistol ──
  // Today's idea made harder: an open snap, a short bark, and only a breath of the slide
  'pistol-1': { level: 'gun', len: 0.3, room: 'none', gate: 28, paint: (s) => {
    snaps(s, 1.9, [[0, 1, 2000, 0.007], [0.004, 0.8, 3000, 0.008], [0.01, 0.6, 2000, 0.012]]);
    s.held(0.045, 0.13, 0.85, (h) => {
      h.through('lowpass', 2600, 0.6, (l) => l.driven(5, 1, (d) => { d.burst(0.25, 2.4, 'bandpass', 1500, 650, 0.35); d.tone('sawtooth', 340 * vary(0.04), 110, 0.2, 0.5, 0, { drop: 0.06, fm: [0.37, 0.9] }); }));
      h.driven(4, 0.75, (d) => { d.thump(250, 105, 0.2, 2, 0, 0.05); d.burst(0.2, 0.9, 'lowpass', 380, 220, 0.7); });
    });
    s.click(2900, 0.16, 0.075);
  } },
  // Round and heavy, a big calibre from an old console
  'pistol-2': { level: 'gun', len: 0.32, room: 'none', gate: 28, paint: (s) => {
    snaps(s, 2.2, [[0, 1, 1700, 0.008], [0.005, 0.8, 2600, 0.009], [0.012, 0.5, 2000, 0.012]]);
    s.held(0.062, 0.165, 0.85, (h) => {
      h.through('lowpass', 3200, 0.6, (l) => l.driven(6, 0.8, (d) => { d.grit(7000, 1000, 0.3, 1, 0, 0, 0.13); d.burst(0.25, 1.8, 'bandpass', 1200, 500, 0.35); }));
      h.driven(4, 0.95, (d) => { d.thump(220, 80, 0.25, 2, 0, 0.055); d.burst(0.2, 1, 'lowpass', 340, 200, 0.7); });
    });
  } },
  // A tone that falls like a stone: more game than gun
  'pistol-3': { level: 'gun', len: 0.26, room: 'none', gate: 28, paint: (s) => {
    snaps(s, 1.2, [[0, 1, 2600, 0.007], [0.005, 0.6, 2200, 0.01]]);
    s.held(0.055, 0.145, 0.85, (h) => {
      h.through('lowpass', 3300, 0.6, (l) => l.driven(4, 0.9, (d) => { d.tone('sawtooth', 2600 * vary(0.04), 170, 0.2, 0.7, 0, { drop: 0.075, fm: [0.76, 1.1] }); d.grit(12000, 2600, 0.2, 0.7); d.burst(0.2, 1.6, 'bandpass', 1300, 650, 0.35); }));
      h.driven(4, 0.9, (d) => { d.thump(260, 98, 0.25, 2.2, 0, 0.055); d.burst(0.2, 0.7, 'lowpass', 420, 240, 0.7); });
    });
  } },
  // Small and full of mechanics: a dry knock, and one hears the slide throw the case out and shut again
  'pistol-4': { level: 'gun', len: 0.3, room: 'none', gate: 28, paint: (s) => {
    snaps(s, 2.4, [[0, 1, 1500, 0.006], [0.004, 0.8, 2600, 0.007], [0.01, 0.6, 1500, 0.01]]);
    s.held(0.042, 0.12, 0.95, (h) => {
      h.through('lowpass', 3000, 0.6, (l) => l.driven(6, 1, (d) => { d.burst(0.2, 2.2, 'bandpass', 1500, 700, 0.45); d.tone('sawtooth', 420 * vary(0.04), 140, 0.2, 0.7, 0, { drop: 0.05, fm: [0.5, 0.6] }); }));
      h.driven(5, 0.95, (d) => { d.thump(240, 98, 0.2, 2.4, 0, 0.05); d.burst(0.2, 1, 'lowpass', 400, 230, 0.7); });
    });
    latch(s, 520, 0.15, 0.08); latch(s, 660, 0.18, 0.124);
  } },

  // ── Rifle ──
  // The whip, then the bolt by hand, and the bullet goes away in a line
  'rifle-1': { level: 'heavy', len: 0.75, room: 'near', paint: (s) => {
    snaps(s, 2.4, [[0, 1, 1800, 0.007], [0.005, 0.9, 3600, 0.007], [0.012, 0.6, 2000, 0.012]]);
    s.held(0.08, 0.2, 1, (h) => {
      h.driven(4, 0.4, (d) => d.burst(0.075, 2, 'bandpass', 7500, 1200, 1.4));
      h.through('lowpass', 3300, 0.6, (l) => l.driven(7, 1, (d) => { d.burst(0.4, 2.6, 'bandpass', 2100, 850, 0.5); d.tone('sawtooth', 520 * vary(0.03), 105, 0.4, 0.9, 0, { drop: 0.09, fm: [0.5, 0.7] }); }));
      h.driven(5, 0.85, (d) => d.thump(270, 84, 0.4, 2.8, 0, 0.07));
    });
    s.burst(0.36, 0.3, 'bandpass', 2300, 520, 3, 0.07);
    latch(s, 560, 0.2, 0.185); latch(s, 730, 0.24, 0.25);
  } },
  // Everything narrow: a pitched line shoots away out of the crack
  'rifle-2': { level: 'heavy', len: 0.6, room: 'near', paint: (s) => {
    snaps(s, 1.3, [[0, 1, 2600, 0.006], [0.006, 0.8, 2000, 0.01]]);
    s.held(0.085, 0.24, 0.9, (h) => {
      h.through('lowpass', 2800, 0.7, (l) => l.driven(4, 0.8, (d) => { d.tone('sawtooth', 2100 * vary(0.03), 150, 0.4, 1, 0, { drop: 0.13, fm: [0.51, 0.8] }); d.grit(9000, 1500, 0.4, 0.8, 0, 0, 0.18); d.burst(0.4, 1.2, 'bandpass', 1500, 650, 0.35); }));
      h.driven(4, 0.9, (d) => d.thump(250, 84, 0.35, 2.2, 0, 0.06));
    });
    s.through('lowpass', 2600, 0.7, (l) => l.tone('sawtooth', 900, 210, 0.42, 0.055, 0.1, { drop: 0.34, attack: 0.03, fm: [0.51, 0.8] }));
    s.burst(0.4, 0.18, 'bandpass', 2000, 480, 2, 0.09);
    latch(s, 610, 0.22, 0.2);
  } },
  // The roughest: a barrel that roars, near walls that answer, and the bolt clear in the answer
  'rifle-3': { level: 'heavy', len: 0.8, room: 'near', paint: (s) => {
    s.bounced([[0.058, 0.2, 2600], [0.097, 0.13, 1900], [0.139, 0.08, 1300]], (b) => {
      snaps(b, 1.8, [[0, 1, 2400, 0.007], [0.005, 0.8, 3600, 0.007], [0.012, 0.7, 1500, 0.014]]);
      b.held(0.085, 0.2, 0.95, (h) => {
        h.through('lowpass', 3600, 0.6, (l) => l.driven(7, 0.8, (d) => { d.grit(7500, 1300, 0.4, 1.2, 0, 0, 0.17); d.tone('sawtooth', 330 * vary(0.03), 88, 0.4, 0.8, 0, { drop: 0.12, fm: [0.5, 0.7] }); }));
        h.driven(4, 0.7, (d) => d.thump(260, 84, 0.35, 2.2, 0, 0.06));
      }, 0.003);
    });
    latch(s, 640, 0.42, 0.19); latch(s, 860, 0.5, 0.25);
  } },

  // ── Shotgun ──
  // Wide and rough, then the pump
  'shotgun-1': { level: 'heavy', len: 0.8, room: 'near', paint: (s) => {
    snaps(s, 1.7, [[0, 1, 1500, 0.009], [0.006, 0.9, 2300, 0.009], [0.014, 0.7, 1500, 0.013], [0.025, 0.4, 2600, 0.012]]);
    s.held(0.13, 0.26, 1, (h) => {
      h.through('lowpass', 3700, 0.6, (l) => l.driven(7, 0.9, (d) => { d.burst(0.6, 1.8, 'bandpass', 1300, 750, 0.5); d.tone('sawtooth', 300 * vary(0.04), 74, 0.5, 0.8, 0, { drop: 0.16, fm: [0.37, 0.9] }); }));
      h.driven(3, 0.6, (d) => d.thump(190, 66, 0.4, 2, 0, 0.09));
    });
    pump(s, 0.2, 0.255, 0.08);
  } },
  // A shredder from a console with sixteen bits: noise with a pitch that falls, and a growl below it
  'shotgun-2': { level: 'heavy', len: 0.6, room: 'near', paint: (s) => {
    snaps(s, 1.7, [[0, 1, 1800, 0.009], [0.01, 0.8, 2600, 0.009], [0.021, 0.5, 1800, 0.009]]);
    s.held(0.15, 0.27, 0.95, (h) => {
      h.through('lowpass', 3600, 0.6, (l) => l.driven(7, 0.85, (d) => { d.grit(9000, 1200, 0.7, 1, 0, 0, 0.26); d.tone('sawtooth', 420 * vary(0.04), 82, 0.5, 1, 0, { drop: 0.24, fm: [0.5, 0.8] }); }));
      h.driven(3, 0.7, (d) => d.thump(200, 66, 0.4, 2, 0, 0.09));
    });
  } },
  // The biggest one: both barrels, one just after the other, and the shells that fall out
  'shotgun-3': { level: 'heavy', len: 0.8, room: 'near', paint: (s) => {
    snaps(s, 1.7, [[0, 1, 1300, 0.01], [0.006, 0.7, 2600, 0.008], [0.042, 1, 1500, 0.012], [0.049, 0.7, 2800, 0.01]]);
    const barrel = (at: number, hold: number, vol: number, f: number): void => s.held(hold, hold + 0.12, vol, (h) => {
      h.through('lowpass', 3400, 0.6, (l) => l.driven(6, 0.85, (d) => { d.burst(0.5, 1.6, 'bandpass', 1500 * f, 800 * f, 0.5); d.grit(5000 * f, 1200, 0.4, 0.8, 0, 0, 0.2); }));
      h.driven(4, 0.7, (d) => d.thump(250 * f, 70, 0.4, 2.2, 0, 0.07));
    }, at);
    barrel(0, 0.034, 0.9, 1.25); barrel(0.042, 0.11, 1, 0.9);
    for (const [at, f] of [[0.3, 2100], [0.352, 2500]] as const) { s.knock([f * vary(0.05), f * 1.5], 0.035, 0.12, at * vary(0.03)); s.ring(f, 0.06, 0.03, at, [1, 1.6]); }
  } },

  // ── Sledgehammer, only the blow ──
  // Wood and iron on something hard: a bite, then mass, and it crumbles
  'sledge-1': { level: 'heavy', len: 0.7, room: 'near', deep: true, paint: (s) => {
    snaps(s, 1.7, [[0, 1, 1300, 0.006], [0.005, 0.8, 2400, 0.007], [0.013, 0.5, 1300, 0.01]]);
    s.driven(4, 1.1, (d) => { d.knock([1150, 1930, 2840, 4100], 0.055, 3.4); d.knock([225, 390], 0.07, 1.1); });
    s.held(0.11, 0.26, 0.85, (h) => h.through('lowpass', 1100, 0.6, (l) => l.driven(5, 1, (d) => { d.thump(185, 54, 0.7, 2.2, 0, 0.05); d.knock([150, 270], 0.35, 0.7); })));
    s.held(0.13, 0.27, 0.15, (h) => h.through('lowpass', 2800, 0.6, (l) => l.driven(5, 1, (d) => { d.grit(7000, 1500, 0.5, 0.9, 0, 0, 0.25); d.burst(0.5, 1, 'bandpass', 900, 450, 0.5); })), 0.003);
    s.driven(4, 0.8, (d) => d.grains(12, 0.17, 1.6, 600, 3400, 0.03, 2, 0.035));
  } },
  // All iron: the head rings low and is choked by the ground at once
  'sledge-2': { level: 'heavy', len: 0.7, room: 'near', deep: true, paint: (s) => {
    snaps(s, 1.9, [[0, 1, 1800, 0.005], [0.004, 0.7, 3200, 0.006]]);
    s.held(0.05, 0.19, 0.5, (h) => h.driven(3, 1, (d) => { d.ring(238 * vary(0.03), 0.4, 0.9, 0, [1, 1.58, 2.24, 2.92, 4.16, 6.3]); }));
    s.driven(4, 0.9, (d) => d.knock([620, 1350, 2400, 3900], 0.065, 2.8));
    s.held(0.12, 0.26, 0.15, (h) => h.through('lowpass', 2600, 0.6, (l) => l.driven(5, 1.2, (d) => d.burst(0.5, 2, 'bandpass', 1500, 700, 0.4))), 0.004);
    s.held(0.12, 0.28, 0.85, (h) => h.driven(4, 1, (d) => { d.thump(160, 48, 0.7, 2.2, 0, 0.06); d.burst(0.3, 0.6, 'lowpass', 420, 160, 0.8); }));
    s.driven(4, 0.7, (d) => d.grains(9, 0.2, 1.3, 450, 2600, 0.05, 3, 0.04));
  } },
};
