/**
 * What everything sounds like. Characters, their weapons, abilities and structures bring their own sounds along, see
 * src/render/looks. The tables here join them, so WEAPON_SOUNDS, ABILITY_SOUNDS and the rest know every sound there is.
 */
import { UNITS, WEAPONS, ZOMBIES, Z_BROOD, Z_BRUTE, Z_DIGGER, Z_EGG, isBoss, classOf, weapon, type AbilityId, type Feed, type PrizeClass, type UnitKind, type WeaponId } from './sim/content';
import type { BroodDeed } from './sim/bosses/brood';
import type { DiggerDeed } from './sim/bosses/digger';
import type { CrateKind } from './sim/crates';
import type { GENERATOR_NEWS } from './sim/generator';
import type { GameEvent } from './sim/sim';
import { ALL_LOOKS } from './render/looks';
import { LEVELS, looksOf, ofMode } from './render/levels';
import { BLOCK_SOUNDS } from './render/looks/knight';
import type { Look, WeaponSound } from './render/looks/types';
import { PLATE, STEEL, vary, type Synth } from './synth';
import { effect, type Effect, type Where } from './voices';

// ── Parts that several sounds share ────────────────────────────────

/** A bar of wood struck with a soft mallet: warm, and never in the way */
const bar = (s: Synth, f: number, len: number, vol: number, at = 0): void => {
  s.tone('sine', f, f, len, vol, at, { attack: 0.002 });
  s.tone('sine', f * 3.93, f * 3.93, len * 0.3, vol * 0.22, at, { attack: 0.001 });
  s.burst(0.012, vol * 0.25, 'bandpass', f * 3, f * 2, 1, at);
};
/** Horns: a tone gets brighter while it swells */
const horn = (s: Synth, f: number, to: number, len: number, vol: number, at = 0, attack = 0.06): void => {
  for (const d of [0.996, 1.005]) s.tone('sine', f * d, to * d, len, vol, at, { attack, fm: [1, 2.2] });
  s.tone('triangle', f / 2, to / 2, len, vol * 0.5, at, { attack });
};
const drum = (s: Synth, vol: number, at = 0): void => {
  s.thump(150, 48, 0.42, vol, at, 0.07);
  s.burst(0.09, vol * 0.5, 'lowpass', 900, 160, 0.8, at);
};

// ── Weapons ────────────────────────────────────────────────────────

const SHARED_WEAPONS: Partial<Record<WeaponId, WeaponSound>> = {
  // Dry and snappy, the slide clacks back
  pistol: { shot: effect('gun', 0.34, (s) => {
    s.crack(0.4, 2000);
    s.driven(3, 0.8, (d) => { d.burst(0.13, 1.1, 'lowpass', 3600, 420, 0.8); d.thump(240, 92, 0.12, 1.2); });
    s.burst(0.26, 0.1, 'bandpass', 950, 380, 0.7, 0.015);
    s.click(3300, 0.13, 0.055);
  }, { room: 'near', gate: 28 }) },
  // Light and clattering, more machine than bang
  smg: { shot: effect('rapid', 0.2, (s) => {
    s.crack(0.3, 2600);
    s.driven(2.5, 0.75, (d) => { d.burst(0.085, 1.1, 'lowpass', 4200, 650, 0.9); d.thump(300, 125, 0.09, 1.2, 0, 0.03); });
    s.knock([1350, 2300], 0.03, 0.2, 0.028);
    s.burst(0.14, 0.06, 'bandpass', 1300, 600, 0.7, 0.01);
  }, { room: 'near', gate: 28 }) },
  // A wide boom that rolls away, the pellets tear the air
  shotgun: { shot: effect('heavy', 0.8, (s) => {
    s.crack(0.9, 1500, 0, 0.02);
    s.driven(4.5, 0.85, (d) => { d.burst(0.32, 1.4, 'lowpass', 4200, 220, 0.7); d.thump(170, 66, 0.22, 1, 0, 0.07); });
    s.burst(0.12, 0.22, 'bandpass', 2600, 900, 0.6, 0.008);
    s.burst(0.7, 0.13, 'lowpass', 900, 160, 0.7, 0.03);
  }, { room: 'far' }) },
  // The whip of a bullet faster than sound, then the bang, then the valley answers
  rifle: { shot: effect('heavy', 1, (s) => {
    s.crack(0.8, 2800, 0, 0.007);
    s.crack(0.25, 1600, 0.009, 0.02);
    s.driven(4, 0.8, (d) => { d.burst(0.2, 1.3, 'lowpass', 5000, 340, 0.8, 0.006); d.thump(210, 76, 0.17, 1.3, 0.006, 0.05); });
    s.burst(0.35, 0.13, 'bandpass', 1500, 420, 0.6, 0.02);
    s.burst(0.6, 0.11, 'lowpass', 1300, 220, 0.7, 0.15, 0.03);
  }, { room: 'far' }) },
  // A hollow tube coughs something heavy out
  launcher: { shot: effect('heavy', 0.55, (s) => {
    s.driven(2.2, 0.9, (d) => { d.thump(330, 74, 0.24, 1, 0, 0.1); d.burst(0.05, 0.5, 'lowpass', 1500, 300, 0.8); });
    s.knock([215, 430, 760], 0.16, 0.42);
    s.burst(0.35, 0.2, 'bandpass', 700, 1500, 0.8, 0.02, 0.03);
    s.click(1300, 0.16, 0.13);
  }, { room: 'near' }) },
  // One round is nearly nothing, twenty in a second are a wall
  minigun: { shot: effect('rapid', 0.15, (s) => {
    s.crack(0.5, 2200);
    s.driven(4, 0.8, (d) => { d.burst(0.09, 1.2, 'lowpass', 3600, 520, 0.9); d.thump(195, 96, 0.075, 0.9, 0, 0.03); });
    s.tone('sawtooth', 420, 410, 0.12, 0.035, 0, { attack: 0.02 });
  }, { room: 'near', gate: 40, trim: 0.5 }) },
  // Pressure out of a nozzle and the low flutter of a big flame. Every piece fades in, so that they flow into one another.
  flamer: { shot: effect('flame', 0.46, (s) => {
    s.driven(2, 0.8, (d) => { d.burst(0.44, 0.9, 'lowpass', 520, 260, 0.9, 0, 0.13); d.burst(0.36, 0.4, 'bandpass', 1500, 800, 0.6, 0.02, 0.1); });
    s.burst(0.3, 0.09, 'highpass', 3600, 2600, 0.7, 0.02, 0.1);
    s.grains(3, 0.3, 0.16, 900, 2600, 0.06);
  }, { gate: 90, trim: 2, variants: 5 }) },

  // Ash wood: slow through the air, a hollow tock on the skull
  bat: {
    swing: effect('swing', 0.26, (s) => s.burst(0.25, 0.5, 'bandpass', 260, 800, 1.6, 0, 0.09)),
    strike: effect('strike', 0.32, (s) => {
      s.knock([270, 560, 1180, 1850], 0.14, 1);
      s.driven(2, 0.7, (d) => { d.thump(185, 78, 0.12, 0.6); d.burst(0.06, 0.6, 'lowpass', 1500, 250, 0.8); });
      s.squelch(0.14, 0.2, 700, 0.03);
    }, { room: 'near' }),
  },
  // Thin steel: quick, a wet chop
  machete: {
    swing: effect('swing', 0.2, (s) => { s.burst(0.17, 0.5, 'bandpass', 900, 2700, 1.8, 0, 0.05); s.ring(2150, 0.16, 0.025, 0.02); }),
    strike: effect('strike', 0.26, (s) => {
      s.burst(0.035, 0.6, 'bandpass', 3600, 1500, 0.8);
      s.thump(200, 85, 0.09, 0.7, 0.006);
      s.squelch(0.15, 0.55, 950, 0.008);
      s.ring(1750, 0.12, 0.05);
    }, { trim: -1 }),
  },
  // Drawn out and singing, then a clean cut and what follows from it
  katana: {
    swing: effect('swing', 0.44, (s) => { s.burst(0.2, 0.5, 'bandpass', 1700, 5200, 2.6, 0, 0.07); s.ring(2900, 0.4, 0.06, 0.03, [1, 1.51, 2.76]); }, { trim: 1 }),
    strike: effect('strike', 0.42, (s) => {
      s.burst(0.06, 0.75, 'bandpass', 5600, 1900, 0.9);
      s.ring(2450, 0.38, 0.07, 0, [1, 1.51, 2.76]);
      s.thump(170, 72, 0.12, 0.75, 0.012);
      s.squelch(0.2, 0.6, 1050, 0.035);
    }, { room: 'near' }),
  },
  // So heavy that the ground gives way
  sledge: {
    swing: effect('swing', 0.4, (s) => { s.burst(0.38, 0.6, 'bandpass', 130, 520, 1.3, 0, 0.17); s.burst(0.25, 0.12, 'bandpass', 500, 1100, 1, 0.08, 0.1); }, { trim: 2 }),
    strike: effect('heavy', 0.75, (s) => {
      s.crack(0.4, 1300, 0, 0.015);
      s.driven(3.5, 0.9, (d) => { d.thump(150, 42, 0.38, 1.2, 0, 0.09); d.burst(0.12, 0.9, 'lowpass', 1400, 120, 0.8); });
      s.knock([165, 390, 880], 0.13, 0.4);
      s.squelch(0.24, 0.35, 620, 0.03);
      s.grains(7, 0.35, 0.1, 500, 1800, 0.1);
    }, { room: 'far', deep: true }),
  },
  // Two strokes and a chain. The pieces overlap and become an engine.
  chainsaw: {
    swing: effect('flame', 0.2, (s) => {
      s.driven(5, 0.7, (d) => { d.tone('sawtooth', 128 * vary(0.05), 122, 0.19, 0.7, 0, { attack: 0.03, fm: [0.5, 0.35] }); d.burst(0.18, 0.35, 'bandpass', 700, 600, 1.2, 0, 0.03); });
      s.burst(0.17, 0.2, 'bandpass', 3100, 2700, 1.5, 0, 0.03);
    }, { gate: 65, trim: 4, variants: 5 }),
    strike: effect('strike', 0.24, (s) => {
      s.driven(6, 0.7, (d) => { d.tone('sawtooth', 96 * vary(0.06), 84, 0.22, 0.8, 0, { attack: 0.02, fm: [0.5, 0.6] }); d.burst(0.2, 0.7, 'bandpass', 480, 330, 1, 0, 0.02); });
      s.grains(6, 0.16, 0.45, 500, 2200, 0, 2.5, 0.03);
      s.squelch(0.14, 0.35, 750, 0.04);
    }, { gate: 95, trim: -5, variants: 5 }),
  },
};

const join = <K extends string, V>(shared: Partial<Record<K, V>>, own: (l: Look) => Partial<Record<K, V>> | undefined): Partial<Record<K, V>> =>
  Object.assign({}, shared, ...ALL_LOOKS.map(own)) as Partial<Record<K, V>>;

export const WEAPON_SOUNDS = join<WeaponId, WeaponSound>(SHARED_WEAPONS, (l) => l.weaponSounds);

// ── Reloading ──────────────────────────────────────────────────────

/** Per kind of supply: taking out, one single round going in, ready to fire */
export const FEED_SOUNDS: Record<Feed, { reload: Effect; insert?: Effect; reloaded: Effect }> = {
  magazine: {
    reload: effect('load', 0.3, (s) => { s.click(2300, 0.5); s.burst(0.08, 0.2, 'bandpass', 1200, 700, 2, 0.03, 0.02); s.knock([310, 760], 0.07, 0.35, 0.13); }),
    reloaded: effect('load', 0.28, (s) => { s.knock([420, 1150], 0.05, 0.4); s.click(1900, 0.4); s.click(2700, 0.5, 0.1); s.click(1700, 0.55, 0.15); s.ring(3300, 0.06, 0.03, 0.15); }, { trim: 1 }),
  },
  shells: {
    reload: effect('load', 0.12, (s) => { s.click(950, 0.4); s.knock([400], 0.05, 0.2); }),
    insert: effect('load', 0.16, (s) => { s.knock([520, 1250], 0.045, 0.45); s.click(1700, 0.3, 0.04); }),
    // The pump: back, forth
    reloaded: effect('load', 0.36, (s) => { s.burst(0.07, 0.4, 'bandpass', 1700, 800, 1.6, 0, 0.02); s.click(1100, 0.6, 0.06); s.burst(0.06, 0.4, 'bandpass', 900, 1900, 1.6, 0.15, 0.02); s.click(1500, 0.8, 0.21); s.knock([330, 700], 0.08, 0.4, 0.21); }, { trim: 4, room: 'near' }),
  },
  rounds: {
    reload: effect('load', 0.16, (s) => { s.click(2600, 0.5); s.ring(2900, 0.12, 0.05, 0.01); }),
    insert: effect('load', 0.12, (s) => { s.click(2000, 0.5); s.knock([900], 0.03, 0.3); }),
    reloaded: effect('load', 0.3, (s) => { s.burst(0.06, 0.25, 'bandpass', 2000, 1200, 2, 0, 0.02); s.click(1300, 0.5, 0.05); s.click(2400, 0.7, 0.15); s.knock([480], 0.06, 0.4, 0.15); }, { trim: 2 }),
  },
  grenades: {
    reload: effect('load', 0.2, (s) => { s.knock([260, 640], 0.1, 0.5); s.click(1400, 0.2); }),
    insert: effect('load', 0.2, (s) => { s.thump(300, 130, 0.12, 0.6, 0, 0.05); s.knock([370, 820], 0.08, 0.4); }),
    reloaded: effect('load', 0.22, (s) => { s.click(1000, 0.6); s.knock([240, 560, 1300], 0.12, 0.6, 0.02); }, { trim: 2 }),
  },
  tank: {
    reload: effect('load', 0.55, (s) => { s.burst(0.5, 0.35, 'bandpass', 4200, 1500, 0.8, 0.02); s.click(900, 0.5); }),
    reloaded: effect('load', 0.5, (s) => { s.knock([190, 440, 910], 0.2, 0.7); s.click(1500, 0.5, 0.12); s.burst(0.22, 0.12, 'bandpass', 2000, 3600, 0.9, 0.16, 0.05); }, { trim: 1 }),
  },
  belt: {
    reload: effect('load', 0.3, (s) => { s.click(700, 0.7); s.knock([210, 520], 0.14, 0.6, 0.1); }),
    reloaded: effect('load', 0.55, (s) => { for (let i = 0; i < 5; i++) { s.click(1800 + i * 130, 0.4, i * 0.055); s.ring(3100, 0.05, 0.03, i * 0.055); } s.click(800, 0.9, 0.33); s.knock([260, 610], 0.12, 0.7, 0.33); }, { trim: 3 }),
  },
  // Steel slides out of a sheath
  blades: {
    reload: effect('load', 0.14, (s) => s.burst(0.12, 0.4, 'bandpass', 2400, 4200, 1.4, 0, 0.04), { trim: -2 }),
    insert: effect('load', 0.16, (s) => { s.burst(0.06, 0.3, 'bandpass', 3200, 4800, 1.5, 0, 0.015); s.ring(2700, 0.12, 0.09, 0.03); }, { trim: -2 }),
    reloaded: effect('load', 0.32, (s) => { s.burst(0.14, 0.35, 'bandpass', 2300, 5200, 1.6, 0, 0.05); s.ring(2400, 0.24, 0.1, 0.07); }),
  },
  bottles: {
    reload: effect('load', 0.1, (s) => s.click(1300, 0.4), { trim: -2 }),
    insert: effect('load', 0.18, (s) => { s.ring(1450, 0.15, 0.3, 0, [1, 2.32, 4.25]); s.click(2100, 0.2); }),
    reloaded: effect('load', 0.34, (s) => { s.ring(1700, 0.16, 0.3, 0, [1, 2.32, 4.25]); s.burst(0.24, 0.14, 'bandpass', 1300, 2900, 1, 0.07, 0.05); }),
  },
  // Metal on metal in the bag: heard now and then, so it stays quiet
  traps: {
    reload: effect('load', 0.1, (s) => s.click(1200, 0.3), { trim: -6 }),
    insert: effect('load', 0.2, (s) => { s.click(1700, 0.4); s.ring(1310, 0.14, 0.1, 0.03); s.click(2300, 0.3, 0.07); }, { trim: -4 }),
    reloaded: effect('load', 0.2, (s) => { s.click(1700, 0.4); s.ring(1310, 0.14, 0.1, 0.03); }, { trim: -4 }),
  },
  mana: {
    reload: effect('load', 0.26, (s) => s.tone('sine', 262, 392, 0.25, 0.4, 0, { attack: 0.05, fm: [2, 0.4] }), { trim: -3 }),
    insert: effect('load', 0.18, (s, v) => s.tone('sine', [523, 587, 659][v]!, [587, 659, 784][v]!, 0.16, 0.4, 0, { attack: 0.02, fm: [2, 0.3] }), { trim: -4 }),
    reloaded: effect('load', 0.45, (s) => { for (const [i, f] of [523, 784, 1047].entries()) s.tone('sine', f, f, 0.35, 0.3, i * 0.04, { attack: 0.015, fm: [2, 0.4] }); }, { trim: -1, room: 'near' }),
  },
};

// ── Abilities that belong to nobody in particular ──────────────────

/** null: its own event is heard instead */
const SHARED_ABILITIES: Partial<Record<AbilityId, Effect | null>> = {
  dash: null,
  // A swish of cloth, then the body hits the ground
  roll: effect('skill', 0.5, (s) => {
    s.burst(0.24, 0.24, 'bandpass', 420, 1300, 0.9, 0, 0.09);
    s.thump(140, 68, 0.15, 0.6, 0.23); s.burst(0.12, 0.45, 'lowpass', 800, 150, 0.8, 0.23);
    s.grains(5, 0.16, 0.12, 900, 2600, 0.24, 2);
  }, { trim: -2 }),
  // Heavy steps getting faster, and a roar behind them
  ram: effect('skill', 0.62, (s) => {
    for (const [i, at] of [0, 0.15, 0.28, 0.39].entries()) { s.thump(135, 62, 0.13, 0.55 + i * 0.12, at); s.burst(0.05, 0.3, 'lowpass', 1100, 250, 0.8, at); }
    s.growl(95, 150, 0.55, 0.3, [480, 1000], 0, 0.15);
    s.burst(0.55, 0.3, 'bandpass', 250, 900, 1, 0, 0.3);
  }, { trim: 2, room: 'near' }),
  // Sucked away here, popping out there
  blink: effect('skill', 0.5, (s) => {
    s.burst(0.15, 0.4, 'bandpass', 500, 3600, 2.5, 0, 0.12); s.tone('sine', 180, 900, 0.14, 0.3, 0, { attack: 0.08, fm: [1.41, 1.2] });
    s.thump(420, 95, 0.14, 0.7, 0.14, 0.05); s.crack(0.3, 2500, 0.14); s.tone('sine', 700, 350, 0.3, 0.14, 0.15, { fm: [2.76, 1.5] });
  }, { room: 'near' }),
  // The pin, a grunt of an arm, and off it goes
  grenade: effect('skill', 0.36, (s) => { s.click(2700, 0.4); s.ring(3000, 0.14, 0.08, 0.005); s.burst(0.24, 0.45, 'bandpass', 350, 1150, 1.3, 0.08, 0.08); }, { trim: -4 }),
  knives: effect('skill', 0.36, (s) => { for (let i = 0; i < 6; i++) { s.burst(0.1, 0.35, 'bandpass', 1500 + i * 260, 3900, 2, i * 0.026, 0.02); s.ring(2300 + i * 170, 0.13, 0.045, i * 0.026, [1, 2.76]); } }),
  // A stamp that bends the ground
  shockwave: effect('special', 1.1, (s) => {
    s.driven(3.5, 0.9, (d) => { d.thump(170, 42, 0.75, 1, 0, 0.16); d.burst(0.35, 1.2, 'lowpass', 1900, 130, 0.8); });
    s.burst(0.7, 0.6, 'bandpass', 1300, 170, 0.9, 0.03, 0.05);
    s.grains(12, 0.6, 0.12, 400, 1700, 0.12);
  }, { room: 'far', deep: true, trim: 2 }),
  // Pressed into the ground and armed
  mine: effect('skill', 0.42, (s) => { s.knock([230, 520, 1250], 0.12, 0.6); s.click(1500, 0.4, 0.12); s.tone('triangle', 1175, 1175, 0.09, 0.16, 0.24, { attack: 0.004 }); }, { trim: -4 }),
  // Blood in the ears: a roar over two heartbeats
  rage: effect('special', 0.95, (s) => {
    s.driven(3, 0.7, (d) => d.growl(85, 135, 0.85, 0.8, [520, 1050, 2100], 0, 0.12));
    s.thump(120, 66, 0.2, 0.9); s.thump(120, 66, 0.22, 0.8, 0.2);
  }, { trim: -1, room: 'near' }),
  // Set down, unfolded, a servo looks around
  turret: effect('skill', 0.75, (s) => {
    s.knock([185, 420, 1020], 0.16, 0.8); s.thump(150, 75, 0.12, 0.5);
    for (let i = 0; i < 4; i++) s.click(1500 + i * 180, 0.4, 0.16 + i * 0.05);
    s.tone('sawtooth', 240, 420, 0.2, 0.07, 0.4, { attack: 0.03, fm: [3, 0.2] }); s.click(1900, 0.5, 0.6);
  }),
};

export const ABILITY_SOUNDS = join<AbilityId, Effect | null>(SHARED_ABILITIES, (l) => l.sounds);

// ── Things that break ──────────────────────────────────────────────

/** Planks and stones, for everything without a sound of its own */
const RUBBLE = effect('strike', 0.6, (s) => { s.knock([190, 430, 980], 0.16, 0.6); s.burst(0.3, 0.5, 'lowpass', 1500, 160, 0.8); s.grains(9, 0.4, 0.3, 500, 2400, 0.04); }, { room: 'near', trim: -4, gate: 60 });
/** The raised dead fall back into a heap of bones */
const BONES = effect('kill', 0.5, (s) => { s.grains(10, 0.32, 0.4, 700, 2300, 0, 7, 0.04); s.knock([330, 780], 0.09, 0.4); s.burst(0.25, 0.25, 'lowpass', 700, 180, 0.8); }, { gate: 60 });
const SHARED_BROKEN: Partial<Record<UnitKind, Effect>> = {
  // Sheet metal, a spring, sparks
  turret: effect('special', 0.9, (s) => {
    s.driven(3, 0.8, (d) => { d.burst(0.25, 0.9, 'lowpass', 3200, 150, 0.8); d.thump(150, 58, 0.25, 0.9); });
    s.ring(410, 0.5, 0.2, 0.01, [1, 1.58, 2.24, 2.92, 4.16]);
    s.grains(12, 0.6, 0.22, 1200, 3800, 0.06, 5);
    s.tone('triangle', 620, 180, 0.5, 0.08, 0.1, { fm: [0.07, 0.4] });
  }, { room: 'near', trim: -2, gate: 60 }),
};
const BROKEN_SOUNDS = join<UnitKind, Effect>(SHARED_BROKEN, (l) => l.brokenSounds);
export const brokenSound = (kind: UnitKind): Effect => BROKEN_SOUNDS[kind] ?? (kind.startsWith('risen') || kind === 'colossus' || kind === 'hydra' ? BONES : RUBBLE);

/** Everything a weapon or an ability can sound like: at every level and in every form, and when something of it breaks */
export function soundsOf(id: string): Effect[] {
  const looks = LEVELS[id]?.flatMap((l) => [l, l.or]) ?? [], feed = id in WEAPONS ? weapon(id as WeaponId).feed : undefined;
  const tables: (object | null | undefined)[] = [
    WEAPON_SOUNDS[id as WeaponId], feed && FEED_SOUNDS[feed], [ABILITY_SOUNDS[id as AbilityId]],
    ...looks.flatMap((l) => [l?.sounds, l?.formSounds, ...Object.values(l?.modes ?? {})]),
    (Object.keys(UNITS) as UnitKind[]).filter((kind) => UNITS[kind].source === id).map(brokenSound),
  ];
  return tables.flatMap((all) => Object.values(all ?? {}) as (Effect | null | undefined)[]).flatMap((e) => (e ? [e, ...(e.again ? [e.again] : [])] : []));
}

// ── Hits and kills ─────────────────────────────────────────────────

/** Dull and wet, never shrill: these come by the hundred. f: how high, the bigger the lower. */
const kill = (f: number, len: number, trim: number, more: Omit<Effect, 'level' | 'len' | 'paint' | 'trim'> = {}): Effect => effect('kill', len, (s) => {
  const v = f * vary(0.16);
  s.driven(2.2, 0.8, (d) => { d.thump(v * 0.32, v * 0.15, len * 0.4, 0.55); d.burst(0.07, 0.9, 'lowpass', v * 2.6, v * 0.5, 0.8); });
  s.squelch(len * 0.8, 1.2, v * 1.7, 0.018);
  s.grains(4, 0.07, 0.35, v * 1.4, v * 3.2, 0.006, 5, 0.018);
  s.grains(3, len * 0.5, 0.16, v, v * 2, len * 0.35, 3, 0.04);
}, { trim, gate: 45, variants: 5, ...more });

const KILLS: Record<'walker' | 'runner' | 'brute' | 'boss' | 'brood' | 'egg' | 'digger', Effect> = {
  walker: kill(620, 0.34, 0),
  runner: kill(820, 0.28, -1),
  brute: kill(400, 0.55, 5, { room: 'near' }),
  // The Box comes apart: wood, metal, everything inside
  boss: effect('blast', 2.4, (s) => {
    s.driven(4, 0.9, (d) => { d.thump(135, 38, 1, 1.1, 0, 0.18); d.burst(0.5, 1, 'lowpass', 2400, 70, 0.8); });
    s.growl(120, 42, 1.5, 0.6, [380, 820, 1500], 0.05, 0.06);
    s.knock([140, 330, 710], 0.3, 0.6);
    for (const at of [0.3, 0.52, 0.85]) s.squelch(0.3, 0.45, 600, at);
    s.grains(22, 1.5, 0.22, 350, 2400, 0.15);
  }, { room: 'far', deep: true }),
  // A huge bag of water tears, and with it goes a last wail
  brood: effect('blast', 2.3, (s) => {
    s.driven(3, 0.9, (d) => { d.thump(120, 36, 0.9, 1, 0, 0.16); d.burst(0.6, 0.8, 'lowpass', 1500, 90, 0.8); });
    s.growl(330, 70, 1.6, 0.55, [620, 1250, 2300], 0.02, 0.08);
    for (const at of [0.04, 0.2, 0.42, 0.7, 1.05]) s.squelch(0.36, 0.7, 520 - at * 160, at);
    s.grains(26, 1.6, 0.2, 260, 1300, 0.2, 6, 0.05);
  }, { room: 'far', deep: true }),
  // It falls like a tree, the shovel rings, and earth trickles after it
  digger: effect('blast', 2.6, (s) => {
    s.driven(3.5, 0.9, (d) => { d.growl(150, 34, 1.5, 0.8, [300, 640, 1150], 0, 0.05); d.thump(105, 30, 1, 1.1, 0.3, 0.16); d.burst(0.8, 0.8, 'lowpass', 900, 70, 0.8, 0.3); });
    s.knock([620, 1480, 2330], 0.5, 0.45, 0.75); s.knock([590, 1390, 2210], 0.4, 0.25, 1.05);
    s.grains(40, 1.9, 0.3, 160, 900, 0.4, 5, 0.03);
  }, { room: 'far', deep: true }),
  // A wet pop with a bit of shell
  egg: effect('kill', 0.42, (s) => {
    s.driven(2, 0.8, (d) => { d.thump(260, 80, 0.14, 0.8); d.burst(0.05, 0.8, 'lowpass', 2600, 500, 0.8); });
    s.squelch(0.3, 1.1, 780, 0.015);
    s.grains(7, 0.1, 0.4, 1500, 3400, 0.004, 5, 0.014);
  }, { gate: 45, variants: 4 }),
};
/** By the type of a zombie */
export const killSound = (type: number): Effect => {
  if (type === Z_BROOD) return KILLS.brood;
  if (type === Z_EGG) return KILLS.egg;
  if (type === Z_DIGGER) return KILLS.digger;
  if (isBoss(type)) return KILLS.boss;
  if (type === Z_BRUTE) return KILLS.brute;
  return (ZOMBIES[type]?.radius ?? 0) < 13 ? KILLS.runner : KILLS.walker;
};

const HIT = effect('hit', 0.11, (s) => { s.burst(0.06, 0.8, 'lowpass', 1500, 260, 0.9); s.thump(210, 95, 0.06, 0.5); s.burst(0.07, 0.35, 'bandpass', 700, 1250, 3, 0.014, 0.01); }, { gate: 38, variants: 5 });
// A shell gives nothing away: hard and dry, with something hollow behind it
const SHELL = effect('hit', 0.12, (s) => { s.knock([640, 1480], 0.05, 0.7); s.grains(2, 0.05, 0.35, 1600, 3000, 0.006); s.thump(240, 130, 0.05, 0.4); }, { gate: 45, trim: -1, variants: 4 });
const CRIT = effect('hit', 0.2, (s) => {
  s.driven(2.5, 0.8, (d) => { d.thump(230, 85, 0.1, 0.9); d.burst(0.05, 0.8, 'lowpass', 2600, 350, 0.8); });
  s.grains(4, 0.04, 0.5, 1100, 2500, 0.004, 5, 0.02);
  s.squelch(0.13, 0.5, 1000, 0.02);
}, { gate: 38, trim: 6, variants: 4 });

// ── Explosions ─────────────────────────────────────────────────────

const explosion = (size: number, len: number, trim: number): Effect => effect('blast', len, (s) => {
  s.crack(0.8, 1200, 0, 0.018);
  s.driven(5, 0.9, (d) => {
    d.burst(len * 0.4, 1.1, 'lowpass', 3600 / size, 90, 0.7);
    d.thump(135 / size, 42 / size, len * 0.5, 1.2, 0, 0.14);
  });
  // The fireball rolls, then everything that flew up comes down again
  s.burst(len * 0.9, 0.3, 'lowpass', 750, 70, 0.8, 0.06, 0.08);
  s.burst(len * 0.5, 0.16, 'bandpass', 1600, 350, 0.6, 0.04, 0.03);
  s.grains(Math.round(12 * size), len * 0.6, 0.11, 700, 3000, 0.16);
}, { room: 'far', deep: true, gate: 50, trim });
const BLAST = explosion(1, 1.3, 0), BIG_BLAST = explosion(1.35, 1.9, 1.5);
/** A bloated belly bursts */
const ACID = effect('blast', 0.95, (s) => {
  s.driven(3, 0.9, (d) => { d.thump(165, 48, 0.32, 1.1, 0, 0.09); d.burst(0.14, 0.9, 'lowpass', 1900, 160, 0.8); });
  s.squelch(0.4, 0.7, 620, 0.02); s.squelch(0.3, 0.4, 900, 0.16);
  s.grains(14, 0.65, 0.2, 400, 1500, 0.12, 7, 0.045);
  s.burst(0.7, 0.07, 'highpass', 2600, 3600, 0.7, 0.15, 0.1);
}, { room: 'near', deep: true, gate: 50, trim: -2.5 });

const ignite = (len: number, trim: number): Effect => effect('skill', len, (s) => {
  s.driven(2.5, 0.8, (d) => { d.burst(len * 0.8, 1, 'lowpass', 420, 1900, 0.8, 0, len * 0.16); d.thump(130, 70, 0.2, 0.3, 0.02, 0.08); });
  s.burst(len * 0.9, 0.18, 'bandpass', 1700, 600, 0.6, 0.05, 0.05);
  s.grains(8, len * 0.8, 0.22, 1100, 3400, 0.08, 3, 0.015);
}, { gate: 60, trim, room: 'near' });
const IGNITE = ignite(0.55, -5), IGNITE_BIG = ignite(0.95, 1);

// ── Players ────────────────────────────────────────────────────────

const HURT = effect('body', 0.32, (s) => {
  s.driven(2.5, 0.8, (d) => { d.thump(175, 80, 0.12, 0.7); d.burst(0.1, 0.9, 'lowpass', 1700, 260, 0.8); });
  s.growl(205 * vary(0.08), 135, 0.24, 0.45, [620, 1150], 0.02);
}, { gate: 90 });
const DOWN = effect('alarm', 1.4, (s) => {
  s.growl(210, 82, 0.8, 0.5, [560, 1000, 2200], 0, 0.04);
  s.thump(130, 58, 0.3, 1.1, 0.62, 0.07); s.burst(0.16, 0.6, 'lowpass', 900, 140, 0.8, 0.62); s.grains(5, 0.2, 0.12, 700, 1900, 0.66);
  horn(s, 147, 110, 1.1, 0.16, 0.2, 0.2);
}, { room: 'near' });
const DASH = effect('skill', 0.32, (s) => { s.burst(0.3, 0.6, 'bandpass', 700, 2300, 0.9, 0, 0.07); s.burst(0.2, 0.4, 'lowpass', 500, 180, 0.8, 0, 0.02); s.thump(150, 85, 0.08, 0.35); }, { trim: -3 });
// Two boots on gravel after a hop
const TOUCHDOWN = effect('skill', 0.3, (s) => { s.thump(135, 58, 0.16, 0.9); s.thump(120, 60, 0.1, 0.5, 0.035); s.burst(0.12, 0.45, 'lowpass', 1100, 180, 0.8); s.grains(6, 0.18, 0.16, 900, 2600, 0.02, 2); }, { trim: -2, gate: 60 });
// Something passes close to the ear
const DODGE = effect('skill', 0.2, (s) => s.burst(0.19, 0.6, 'bandpass', 3000, 1000, 1.6, 0, 0.06), { gate: 90, trim: -5 });
const SAVED = effect('alarm', 1.4, (s) => {
  s.thump(120, 66, 0.25, 0.7);
  for (const [i, f] of [330, 494, 659, 988].entries()) { bar(s, f, 0.8, 0.4, i * 0.075); s.tone('sine', f, f, 1, 0.09, i * 0.075, { attack: 0.1, fm: [2, 0.5] }); }
  s.burst(0.8, 0.1, 'bandpass', 1200, 4200, 0.8, 0, 0.3);
}, { room: 'far' });
const HEALED = effect('body', 0.6, (s) => { bar(s, 587, 0.35, 0.5); bar(s, 880, 0.5, 0.5, 0.09); s.burst(0.12, 0.14, 'bandpass', 900, 1800, 0.9, 0, 0.04); }, { trim: -6 });
const REVIVED = effect('alarm', 1.3, (s) => {
  s.thump(120, 62, 0.2, 1); s.thump(120, 62, 0.22, 0.8, 0.19);
  s.burst(0.4, 0.14, 'bandpass', 500, 1900, 1, 0.22, 0.25);
  for (const [i, f] of [392, 523, 784].entries()) { bar(s, f, 0.7, 0.4, 0.36 + i * 0.09); s.tone('sine', f, f, 0.7, 0.1, 0.36 + i * 0.09, { attack: 0.08, fm: [1, 0.8] }); }
}, { room: 'far', trim: -1 });
// A long tone from the monitor, cut off by a heart that will not have it
const SPARED = effect('alarm', 1.2, (s) => {
  s.tone('sine', 880, 880, 0.3, 0.2, 0, { attack: 0.004 });
  s.driven(2.5, 0.8, (d) => { d.thump(150, 50, 0.32, 1.2, 0.27, 0.08); d.thump(150, 55, 0.3, 1, 0.45, 0.08); });
  for (const [i, f] of [587, 880, 1175].entries()) bar(s, f, 0.5, 0.35, 0.47 + i * 0.06);
  s.burst(0.4, 0.14, 'bandpass', 700, 3000, 0.9, 0.27, 0.2);
}, { room: 'near' });
const APPEAR = effect('skill', 0.4, (s) => { s.burst(0.3, 0.5, 'bandpass', 450, 1900, 1.1, 0, 0.13); s.tone('sine', 220, 440, 0.24, 0.2, 0.05, { attack: 0.08, fm: [1.41, 0.5] }); }, { trim: -5 });
// The bow creaks tight, then a small tock: it does not get any tighter
const DRAWN = effect('load', 0.16, (s) => { s.grains(4, 0.05, 0.35, 700, 1200, 0, 9, 0.02); s.knock([1150, 2100], 0.05, 0.6, 0.06); }, { trim: 2 });
const DRY = effect('load', 0.09, (s) => { s.click(1900, 0.6); s.knock([850], 0.025, 0.3, 0.004); }, { gate: 90, trim: 2 });
const LEECH = effect('hit', 0.3, (s) => { s.burst(0.28, 0.5, 'bandpass', 350, 1100, 3, 0, 0.12); s.tone('sine', 140, 210, 0.26, 0.3, 0, { attack: 0.1 }); }, { gate: 160, trim: -2 });
const STAB = effect('strike', 0.36, (s) => {
  s.burst(0.05, 0.6, 'bandpass', 4600, 1900, 1); s.ring(2100, 0.3, 0.09, 0.005);
  s.driven(2, 0.7, (d) => d.thump(190, 72, 0.13, 0.9, 0.02)); s.squelch(0.2, 0.7, 850, 0.03);
}, { gate: 70, trim: 2 });
const CHIP = effect('strike', 0.2, (s) => { s.knock([420, 930, 1900], 0.06, 0.6); s.grains(4, 0.09, 0.3, 1200, 3200, 0.01); s.thump(190, 100, 0.06, 0.4); }, { gate: 60, trim: -7 });

// ── Zombies ────────────────────────────────────────────────────────

const SPIT = effect('kill', 0.24, (s) => { s.squelch(0.14, 0.6, 850); s.burst(0.16, 0.4, 'bandpass', 1500, 500, 1.4, 0.05, 0.02); s.growl(180, 120, 0.12, 0.25, [500, 950]); }, { gate: 60, trim: -4 });
const SPLASH = effect('hit', 0.32, (s) => { s.squelch(0.12, 0.5, 900); s.burst(0.28, 0.14, 'highpass', 2600, 3400, 0.7, 0.02, 0.03); s.grains(4, 0.2, 0.25, 600, 1500, 0.05, 7, 0.03); }, { gate: 80 });
// Something big takes a breath: the warning has to be heard, but it is no blow yet
const WINDUP = effect('body', 0.75, (s) => { s.driven(2.5, 0.8, (d) => d.growl(78, 118, 0.7, 0.8, [330, 720, 1500], 0, 0.3)); s.burst(0.6, 0.12, 'bandpass', 500, 1300, 1, 0, 0.4); }, { gate: 200, trim: -2 });

/** The Brood Mother: wet and deep where The Box is wood and iron */
const BROOD_SOUNDS: Record<BroodDeed, Effect> = {
  lay: effect('body', 0.6, (s) => { s.driven(1.8, 0.8, (d) => d.thump(170, 62, 0.22, 0.8)); s.squelch(0.34, 1.1, 430, 0.02); s.squelch(0.2, 0.6, 700, 0.24); s.tone('sine', 420, 180, 0.2, 0.16, 0.06, { attack: 0.02 }); }, { gate: 120, trim: -2 }),
  // The shell cracks, then many small voices
  hatch: effect('body', 0.75, (s) => {
    s.grains(9, 0.16, 0.5, 1400, 3600, 0, 5, 0.012);
    s.squelch(0.22, 0.8, 900, 0.1);
    for (const [at, f] of [[0.2, 900], [0.29, 1120], [0.38, 820], [0.48, 1010]] as const) s.growl(f, f * 0.7, 0.16, 0.24, [1500, 2600], at, 0.02);
  }, { gate: 120 }),
  // Air is drawn in and rises: this one can be heard coming
  breath: effect('body', 0.95, (s) => { s.burst(0.85, 0.5, 'bandpass', 380, 1900, 1.4, 0, 0.7); s.driven(2, 0.6, (d) => d.growl(95, 210, 0.85, 0.6, [420, 900, 1700], 0, 0.6)); }, { gate: 200 }),
  scream: effect('heavy', 1.2, (s) => {
    s.driven(3, 0.9, (d) => { d.growl(520, 300, 0.85, 0.8, [900, 1700, 2900], 0, 0.02); d.thump(160, 52, 0.4, 0.8); });
    s.burst(0.9, 0.4, 'bandpass', 2300, 800, 0.9, 0, 0.02);
    s.burst(0.7, 0.2, 'lowpass', 800, 160, 0.7, 0.2, 0.05);
  }, { room: 'far', trim: -1 }),
  // A long crack runs through the shell
  crack: effect('body', 0.4, (s) => { s.knock([520, 1240, 2300], 0.1, 0.7); s.grains(12, 0.26, 0.5, 1300, 3400, 0.01, 5, 0.012); s.squelch(0.16, 0.5, 620, 0.12); }, { gate: 90, variants: 3 }),
  // Two short wails that rise, and a growl that stays: nobody has heard her like this before
  rage: effect('heavy', 1.4, (s) => {
    s.driven(3, 0.9, (d) => { d.growl(300, 620, 0.42, 0.7, [800, 1600, 2700], 0, 0.03); d.growl(360, 760, 0.55, 0.8, [900, 1800, 3000], 0.36, 0.03); d.growl(84, 60, 0.9, 0.7, [320, 700, 1300], 0.5, 0.1); });
    s.squelch(0.3, 0.6, 520, 0.04);
  }, { room: 'far' }),
  crouch: effect('body', 0.8, (s) => { s.driven(2.4, 0.8, (d) => d.growl(110, 260, 0.7, 0.8, [420, 900, 1700], 0, 0.4)); s.squelch(0.3, 0.7, 420, 0.05); }, { gate: 200 }),
  // All of her at once
  land: effect('heavy', 0.7, (s) => { s.driven(3, 0.9, (d) => { d.thump(125, 38, 0.4, 1); d.burst(0.18, 0.7, 'lowpass', 1400, 120, 0.8); }); s.squelch(0.4, 1, 430, 0.02); s.grains(9, 0.35, 0.25, 260, 1100, 0.05); }, { gate: 150 }),
};

/** The Gravedigger: earth, stones and iron. What is below is deep and dull, what is announced rises. */
const GRAVE_SOUNDS: Record<DiggerDeed, Effect> = {
  dig: effect('body', 0.95, (s) => { for (const at of [0, 0.24, 0.48]) { s.burst(0.2, 0.7, 'lowpass', 1700, 260, 0.9, at, 0.01); s.grains(10, 0.2, 0.35, 260, 1500, at + 0.03, 5, 0.014); } s.driven(2, 0.7, (d) => d.growl(105, 48, 0.8, 0.6, [280, 640, 1200], 0.05, 0.1)); }, { gate: 200 }),
  rumble: effect('body', 0.42, (s) => { s.driven(2, 0.8, (d) => { d.thump(62 * vary(0.1), 38, 0.3, 0.7); d.burst(0.34, 0.5, 'lowpass', 320, 90, 0.8, 0, 0.08); }); s.grains(7, 0.3, 0.22, 140, 620, 0, 5, 0.02); }, { gate: 110, variants: 5, trim: -3 }),
  // Stone tears, more and more of it: this one says get away
  crack: effect('heavy', 1.05, (s) => {
    s.driven(2.5, 0.8, (d) => { d.burst(0.95, 0.7, 'lowpass', 180, 900, 1, 0, 0.8); d.growl(52, 104, 0.95, 0.5, [210, 480, 900], 0, 0.7); });
    for (const [at, f] of [[0, 900], [0.22, 1100], [0.42, 1300], [0.58, 1500], [0.7, 1750], [0.8, 2000]] as const) { s.burst(0.05, 0.9, 'bandpass', f, f * 0.6, 1.6, at); s.grains(5, 0.07, 0.4, f * 0.6, f * 2, at, 5, 0.01); }
  }, { gate: 200 }),
  up: effect('blast', 1.5, (s) => {
    s.driven(3.5, 0.9, (d) => { d.thump(130, 32, 0.8, 1.2, 0, 0.12); d.burst(0.5, 1, 'lowpass', 1900, 80, 0.8); d.growl(110, 200, 0.7, 0.6, [380, 860, 1600], 0.06, 0.05); });
    s.grains(34, 1.1, 0.35, 200, 1500, 0.1, 5, 0.02);
  }, { room: 'far', deep: true, trim: -1 }),
  // The iron scrapes along as it is lifted
  swing: effect('body', 0.72, (s) => { s.burst(0.6, 0.35, 'bandpass', 900, 2600, 3, 0, 0.5); s.driven(2, 0.7, (d) => d.growl(88, 138, 0.62, 0.7, [320, 740, 1500], 0, 0.35)); }, { gate: 200, trim: -1 }),
  blow: effect('heavy', 0.8, (s) => { s.burst(0.16, 0.5, 'bandpass', 1500, 500, 1, 0, 0.03); s.driven(2.5, 0.8, (d) => d.thump(150, 48, 0.3, 1, 0.06)); s.knock([690, 1610, 2480], 0.4, 0.5, 0.07); s.grains(8, 0.3, 0.3, 240, 1200, 0.1, 5, 0.02); }, { gate: 120 }),
  raise: effect('alarm', 1.4, (s) => {
    for (const [at, f] of [[0, 92], [0.16, 116], [0.32, 78]] as const) s.growl(f, f * 1.5, 0.9, 0.35, [340, 720, 1300], at, 0.35);
    s.knock([311, 742, 1190], 1, 0.4); s.grains(22, 1, 0.25, 180, 800, 0.1, 5, 0.03);
  }, { room: 'far', trim: -2 }),
  // The shovel goes in, and a load of earth goes up
  toss: effect('body', 0.75, (s) => { s.burst(0.16, 0.8, 'lowpass', 1900, 300, 0.9, 0, 0.01); s.grains(9, 0.16, 0.4, 300, 1500, 0.02, 5, 0.012); s.burst(0.4, 0.4, 'bandpass', 380, 1300, 1.2, 0.2, 0.2); s.driven(2, 0.6, (d) => d.growl(96, 150, 0.4, 0.6, [300, 700, 1400], 0.14, 0.1)); }, { gate: 200 }),
  thud: effect('heavy', 0.55, (s) => { s.driven(2.6, 0.8, (d) => { d.thump(140, 46, 0.26, 0.9); d.burst(0.14, 0.7, 'lowpass', 1300, 160, 0.8); }); s.knock([410, 880], 0.08, 0.4, 0.02); s.grains(14, 0.4, 0.3, 220, 1300, 0.04, 5, 0.018); }, { gate: 60, variants: 3, trim: -2 }),
};

// ── The course of the game ─────────────────────────────────────────

const WAVE = effect('alarm', 1.9, (s) => {
  drum(s, 0.8); drum(s, 0.55, 0.22); drum(s, 0.9, 0.44);
  horn(s, 110, 110, 1.35, 0.3, 0.44, 0.09); horn(s, 164.8, 164.8, 1.3, 0.2, 0.46, 0.12);
}, { room: 'far', variants: 1 });
const BOSS = effect('alarm', 3, (s) => {
  for (const [i, at] of [0, 0.5, 1].entries()) { s.thump(115, 40, 0.6, 1 + i * 0.1, at, 0.1); s.burst(0.14, 0.5, 'lowpass', 800, 110, 0.8, at); }
  horn(s, 82.4, 82.4, 1.9, 0.34, 1, 0.12); horn(s, 116.5, 116.5, 1.8, 0.26, 1.02, 0.16);
  s.driven(3, 0.5, (d) => d.growl(62, 48, 1.7, 0.8, [260, 610, 1250], 1.15, 0.5));
}, { room: 'far', deep: true, variants: 1, trim: 3 });
const FURY = effect('alarm', 1.6, (s) => {
  s.driven(3, 0.55, (d) => { d.growl(88, 150, 1.4, 0.7, [420, 950, 1900], 0, 0.5); d.growl(121, 196, 1.3, 0.5, [500, 1100], 0.1, 0.5); });
  for (let i = 0; i < 6; i++) drum(s, 0.35 + i * 0.08, i * 0.17);
}, { room: 'far', variants: 1 });
/** The last one falls: something heavy comes to rest */
const rests = (s: Synth): void => {
  s.thump(104, 41, 0.7, 1.25, 0, 0.09); s.thump(208, 82, 0.3, 0.4, 0, 0.05);
  s.burst(0.5, 0.16, 'lowpass', 700, 90, 0.8, 0, 0.004);
};
const CLEARED = effect('alarm', 1.9, (s) => {
  rests(s);
  for (const [i, f] of [392, 523.3, 659.3, 784].entries()) { bar(s, f, 0.7, 0.3, 0.18 + i * 0.09); horn(s, f / 2, f / 2, i < 3 ? 0.3 : 1.1, 0.1, 0.18 + i * 0.09, 0.03); }
  horn(s, 130.8, 130.8, 1.3, 0.14, 0.2, 0.08); horn(s, 164.8, 164.8, 1.2, 0.08, 0.42, 0.05);
}, { room: 'far', variants: 1, deep: true });
/** Every wave survived: the sun comes up. A chord that opens slowly, with bells far above it */
const GOAL_REACHED = effect('alarm', 4, (s) => {
  s.burst(1.2, 0.12, 'bandpass', 400, 2600, 0.8, 0, 0.7);
  for (const [i, f] of [146.8, 220, 293.7, 370].entries()) horn(s, f, f, 3 - i * 0.35, 0.16, i * 0.35, 0.16);
  for (const [i, f] of [587.3, 740, 880, 1174.7].entries()) bar(s, f, 1.1, 0.34, 1.1 + i * 0.22);
  s.ring(1174.7, 1.8, 0.08, 1.8, STEEL);
  drum(s, 0.6, 1.1);
}, { room: 'far', variants: 1 });
const OVER = effect('alarm', 3.2, (s) => {
  for (const [i, f] of [220, 196, 164.8, 110].entries()) { horn(s, f, f * (i > 2 ? 0.97 : 1), i > 2 ? 1.8 : 0.5, 0.3, i * 0.36, 0.05); horn(s, f * 1.2, f * 1.2, i > 2 ? 1.6 : 0.45, 0.12, i * 0.36, 0.07); }
  drum(s, 1, 1.08);
  s.ring(196, 2, 0.12, 1.08, [1, 2, 2.4, 3, 4.5]);
}, { room: 'far', variants: 1 });

// Two coins touch. Every variant is another note of one scale, so that many of them become a little tune.
const COIN = effect('coin', 0.33, (s, v) => {
  const f = 1568 * [1, 1.125, 1.25, 1.5, 1.6875][v]!;
  s.ring(f, 0.13, 0.35, 0, [1, 2.41, 3.9]); s.ring(f * 1.335, 0.27, 0.4, 0.045, [1, 2.41, 3.9]);
  s.burst(0.008, 0.25, 'bandpass', 4200, 4200, 1); s.burst(0.008, 0.2, 'bandpass', 4600, 4600, 1, 0.045);
}, { gate: 35, variants: 5 });

/** Coins heal: soft, and every one in a row a step higher, until there is a pause */
const GATHERED = effect('coin', 0.3, (s) => { s.tone('sine', 440, 440, 0.26, 0.4, 0, { attack: 0.02 }); s.tone('sine', 660, 660, 0.2, 0.16, 0.03, { attack: 0.02 }); }, { gate: 70, variants: 1, trim: -4 });
const STEPS = [1, 1.125, 1.25, 1.5, 1.6875, 2, 2.25, 2.5];
/** By player: how many in a row, and when the last one was, in ms */
const rows = new Map<number, { n: number; at: number }>();
export function risen(player: number, now: number): number {
  const row = rows.get(player);
  if (row && now - row.at < 70) return STEPS[row.n]!;
  const n = row && now - row.at < 700 ? Math.min(STEPS.length - 1, row.n + 1) : 0;
  rows.set(player, { n, at: now });
  return STEPS[n]!;
}

// ── Menus ──────────────────────────────────────────────────────────

export const UI_SOUNDS = {
  move: effect('menu', 0.07, (s) => bar(s, 440, 0.06, 0.5), { trim: -7 }),
  ok: effect('menu', 0.4, (s) => { bar(s, 523.3, 0.2, 0.5); bar(s, 784, 0.32, 0.5, 0.07); }),
  no: effect('menu', 0.32, (s) => { s.knock([215, 450], 0.08, 0.7); s.knock([170, 360], 0.12, 0.7, 0.1); s.tone('triangle', 147, 139, 0.2, 0.3, 0.1); }, { trim: 1 }),
  // The drawer of an old till springs open
  buy: effect('menu', 0.75, (s) => {
    s.click(1500, 0.4); s.knock([330, 720], 0.07, 0.4);
    s.ring(2093, 0.55, 0.3, 0.07, [1, 1.5, 2.76]); s.ring(1568, 0.4, 0.2, 0.07, [1, 2.76]);
    for (let i = 0; i < 4; i++) s.ring(1760 * (1 + i * 0.125), 0.1, 0.09, 0.15 + i * 0.045, [1, 2.41]);
  }, { trim: 3, room: 'near' }),
  // At the end of a wave: a coin that reaches the others, played higher and higher
  gather: effect('menu', 0.4, (s) => { bar(s, 523.3, 0.22, 0.5); s.ring(2093, 0.16, 0.16, 0.004, [1, 1.5, 2.41]); s.burst(0.006, 0.2, 'bandpass', 4200, 4200, 1); }, { trim: -2, variants: 2 }),
  // Soft panels slide over a table and come to rest
  panels: effect('menu', 0.7, (s) => { s.burst(0.42, 0.4, 'bandpass', 380, 1500, 0.8, 0, 0.2); s.thump(150, 82, 0.16, 0.5, 0.38); s.knock([240, 510], 0.07, 0.3, 0.39); }, { trim: 2, variants: 1, room: 'near' }),
  start: effect('menu', 1, (s) => {
    s.burst(0.34, 0.35, 'bandpass', 300, 2200, 0.9, 0, 0.28);
    drum(s, 1, 0.3); horn(s, 146.8, 146.8, 0.6, 0.3, 0.3, 0.03); horn(s, 220, 220, 0.6, 0.24, 0.3, 0.03);
    s.ring(880, 0.3, 0.05, 0.3, STEEL);
  }, { trim: 6, room: 'far' }),
  // Something in the hands has become better: three bars climb, and a door opens
  level: effect('menu', 1, (s) => {
    s.burst(0.3, 0.2, 'bandpass', 500, 3200, 1.2, 0, 0.12);
    for (const [i, f] of [392, 523.3, 784].entries()) { bar(s, f, 0.5, 0.55, 0.1 + i * 0.075); s.tone('triangle', f, f, 0.6, 0.12, 0.1 + i * 0.075, { attack: 0.01 }); }
    s.ring(1568, 0.6, 0.07, 0.26, STEEL);
  }, { trim: 5, room: 'near' }),
  // The last level: a drum, horns that stay, and bells running up over them
  lastLevel: effect('alarm', 2.6, (s) => {
    s.burst(0.35, 0.3, 'bandpass', 300, 3600, 1.1, 0, 0.2);
    drum(s, 1, 0.3); drum(s, 0.7, 0.62);
    for (const f of [130.8, 196, 261.6, 329.6]) horn(s, f, f, 1.9, 0.15, 0.3, 0.05);
    for (const [i, f] of [523.3, 659.3, 784, 1046.5, 1318.5].entries()) bar(s, f, 0.8, 0.45, 0.34 + i * 0.09);
    s.ring(1046.5, 1.5, 0.1, 0.7, STEEL);
  }, { room: 'far', variants: 1, trim: -2 }),
  // The arena: a beat for every second before a round, then the signal
  count: effect('menu', 0.2, (s) => { s.knock([330, 720], 0.09, 0.7); bar(s, 330, 0.16, 0.4); }, { trim: 2, room: 'near' }),
  fight: effect('alarm', 1.5, (s) => { drum(s, 1); horn(s, 146.8, 146.8, 1.1, 0.3, 0.02, 0.03); horn(s, 220, 220, 1.1, 0.24, 0.04, 0.03); horn(s, 293.7, 293.7, 1, 0.14, 0.06, 0.03); }, { room: 'far', variants: 1 }),
  // Two calls from far away that sink, nothing good comes with them
  ring: effect('alarm', 2, (s) => { for (const at of [0, 0.8]) { horn(s, 174.6, 155.6, 0.8, 0.28, at, 0.1); horn(s, 247, 220, 0.75, 0.16, at + 0.02, 0.12); s.thump(115, 45, 0.4, 0.8, at, 0.08); } }, { room: 'far', variants: 1 }),
  // Own work: short and bright over the noise of the fight
  frag: effect('body', 0.55, (s) => { s.thump(150, 62, 0.16, 0.8); bar(s, 659.3, 0.3, 0.5, 0.05); bar(s, 987.8, 0.42, 0.5, 0.12); }, { room: 'near' }),
  won: CLEARED,
  lost: effect('alarm', 1.4, (s) => { drum(s, 0.7); horn(s, 164.8, 164.8, 0.4, 0.2, 0.05, 0.04); horn(s, 130.8, 127, 0.8, 0.22, 0.45, 0.05); }, { room: 'far', variants: 1, trim: -3 }),
  champion: effect('alarm', 3.2, (s) => {
    for (const [i, f] of [392, 392, 523.3, 659.3, 784].entries()) { bar(s, f, 0.7, 0.4, i * 0.14); horn(s, f / 2, f / 2, i < 4 ? 0.26 : 2, 0.16, i * 0.14, 0.03); }
    horn(s, 261.6, 261.6, 2, 0.12, 0.56, 0.05); horn(s, 196, 196, 2, 0.12, 0.56, 0.05); horn(s, 130.8, 130.8, 2, 0.14, 0.56, 0.06);
    drum(s, 0.7); drum(s, 1, 0.56); drum(s, 0.8, 1.3);
  }, { room: 'far', variants: 1 }),
  beaten: OVER,
} as const satisfies Record<string, Effect>;
export type UiSound = keyof typeof UI_SOUNDS;

// ── What is heard of an event ──────────────────────────────────────

/** Plays an effect at the place of the event, for tables without an entry nothing */
export type Say = (e: Effect | null | undefined, where?: Pick<Where, 'gain' | 'rate'>) => void;
/** tier: the level of the weapon or ability it is about */
type Heard = { [T in GameEvent['t']]: ((e: Extract<GameEvent, { t: T }>, say: Say, tier: number) => void) | null };
/** The sound of a weapon at a level. mode: see Strike.mode in src/sim/levels/types.ts */
function weaponSound(id: WeaponId, tier: number, mode = 0): WeaponSound {
  const { modes, sounds } = looksOf(id, tier);
  return { ...WEAPON_SOUNDS[id], ...sounds, ...ofMode(modes, mode, id) };
}

const feed = (step: 'reload' | 'insert' | 'reloaded') => (e: { weapon: WeaponId }, say: Say, tier: number): void => {
  const kind = weapon(e.weapon).feed;
  if (kind) say(looksOf(e.weapon, tier).sounds?.[step] ?? FEED_SOUNDS[kind][step]);
};

// ── Crates ─────────────────────────────────────────────────────────

/** Something heavy lands on planks, and a horn says so to everybody */
const CRATE_LANDS = effect('skill', 1, (s) => { s.thump(140, 52, 0.3, 0.9, 0, 0.06); s.knock([180, 420, 830], 0.14, 0.6, 0.01); horn(s, 294, 294, 0.3, 0.3, 0.1); horn(s, 440, 440, 0.5, 0.32, 0.26); }, { room: 'far' });
/** The same with two bells instead, that is how to tell them apart without looking */
const MEDCRATE_LANDS = effect('skill', 1, (s) => { s.thump(140, 52, 0.3, 0.7, 0, 0.06); s.knock([180, 420, 830], 0.14, 0.5, 0.01); bar(s, 880, 0.4, 0.5, 0.1); bar(s, 1175, 0.6, 0.5, 0.26); }, { room: 'far' });
/** Four engines from far away, over the head and off again, and the whistle of what falls out. As long as SUPPLY.fall. */
const PLANE = effect('skill', 5, (s) => {
  for (const [i, f] of [82, 85, 123, 164].entries()) { s.tone('sawtooth', f * 1.12, f, 3.7, 0.16 - i * 0.02, 0, { attack: 3.1 }); s.tone('sawtooth', f, f * 0.8, 1.2, 0.17 - i * 0.02, 3.6, { attack: 0.05 }); }
  s.burst(4.6, 0.3, 'bandpass', 260, 620, 0.8, 0, 3.2);
  s.tone('sine', 1500, 520, 1, 0.22, 3.95, { attack: 0.25 });
}, { room: 'far', trim: 2 });
/** Heavier than the other crates, with a horn of three notes */
const SUPPLY_LANDS = effect('heavy', 1.4, (s) => {
  s.driven(3, 0.9, (d) => { d.thump(150, 44, 0.45, 1.2, 0, 0.09); d.knock([150, 340, 720], 0.2, 0.9, 0.01); d.burst(0.3, 0.8, 'lowpass', 1600, 180, 0.8); });
  s.burst(0.8, 0.25, 'lowpass', 900, 200, 0.7, 0.08, 0.05);
  [294, 392, 587].forEach((f, i) => horn(s, f, f, i === 2 ? 0.5 : 0.14, 0.28, 0.3 + i * 0.13));
}, { room: 'far' });
const LANDS: Record<CrateKind, Effect> = { weapon: CRATE_LANDS, medical: MEDCRATE_LANDS, supply: SUPPLY_LANDS };
const SUPPLY_GONE = effect('skill', 0.8, (s) => { horn(s, 392, 370, 0.16, 0.3); horn(s, 294, 262, 0.4, 0.3, 0.2); s.burst(0.4, 0.25, 'lowpass', 1200, 300, 0.8, 0.1, 0.06); });
const GENERATOR_SOUNDS: Record<(typeof GENERATOR_NEWS)[number], Effect | undefined> = {
  near: undefined,
  // The rope, a cough, then it runs and the lamps snap on
  starts: effect('heavy', 1.8, (s) => {
    s.burst(0.22, 0.6, 'bandpass', 700, 2400, 2, 0, 0.1);
    s.driven(3, 0.8, (d) => { for (let i = 0, at = 0.24; i < 14; i++, at += Math.max(0.055, 0.17 - i * 0.014)) d.thump(120 + i * 4, 62 + i * 2, 0.09, 0.8, at, 0.02); });
    for (const f of [98, 147]) s.tone('sawtooth', f * 0.6, f, 1, 0.12, 0.6, { attack: 0.5 });
    s.click(2400, 0.7, 0.85); s.ring(1760, 0.6, 0.12, 0.87);
  }, { room: 'near' }),
  stopped: effect('skill', 0.5, (s) => { s.driven(3, 0.7, (d) => { d.thump(130, 50, 0.16, 0.9, 0, 0.03); d.thump(100, 40, 0.2, 0.7, 0.14, 0.03); }); s.burst(0.25, 0.4, 'bandpass', 1900, 500, 1.2, 0.03, 0.02); }, { room: 'near', trim: 2 }),
  out: effect('heavy', 1.6, (s) => {
    s.driven(3, 0.7, (d) => { for (let i = 0, at = 0; i < 7; i++, at += 0.07 + i * 0.03) d.thump(140 - i * 10, 60 - i * 4, 0.1, 0.8, at, 0.02); });
    for (const f of [98, 147]) s.tone('sawtooth', f, f * 0.35, 0.95, 0.13, 0, { attack: 0.02 });
    s.crack(0.4, 1500, 1.05, 0.02); s.burst(0.5, 0.3, 'lowpass', 1400, 200, 0.8, 1.05, 0.03);
  }, { room: 'near' }),
};
/** Frost that shoots through everything: a crack, then glass that settles */
const FREEZE = effect('blast', 1.5, (s) => {
  s.crack(0.9, 5200, 0, 0.02);
  s.driven(2, 0.7, (d) => { d.thump(170, 60, 0.25, 0.8, 0, 0.05); d.burst(0.4, 0.9, 'highpass', 6500, 2600, 0.8); });
  s.burst(1, 0.3, 'bandpass', 5200, 1300, 1.4, 0.08, 0.05);
  s.grains(26, 0.9, 0.4, 2600, 7800, 0.02, 7, 0.06);
  for (const [i, f] of [2350, 3140, 2790, 3950].entries()) s.ring(f, 0.7, 0.09, 0.1 + i * 0.09);
}, { room: 'far' });
/** The first discharge. The bolts have no sound of their own. */
const DISCHARGE = effect('blast', 1, (s) => {
  s.crack(1, 3800);
  s.driven(6, 0.7, (d) => { d.tone('sawtooth', 104, 70, 0.55, 0.8); d.burst(0.3, 0.9, 'bandpass', 4200, 1100, 1); d.thump(190, 50, 0.22, 0.9, 0, 0.05); });
  s.grains(24, 0.6, 0.5, 2400, 7000, 0.02);
  s.tone('square', 52, 49, 0.7, 0.12, 0.05);
}, { room: 'far' });
/** A shelf creaks and falls, boards and tins after it */
const TOPPLE = effect('heavy', 1.2, (s) => {
  s.driven(2, 0.6, (d) => d.growl(150, 90, 0.18, 0.5, [420, 980, 1700], 0, 0.04));
  s.driven(3, 0.8, (d) => { d.thump(120, 40, 0.35, 1, 0.15, 0.05); d.burst(0.3, 0.9, 'lowpass', 2600, 160, 0.8, 0.15); });
  s.ring(290, 0.5, 0.16, 0.16, [1, 1.58, 2.24, 2.92]);
  s.grains(26, 0.8, 0.4, 700, 3600, 0.2, 6, 0.03);
  for (const [i, f] of [1900, 2350, 1650].entries()) s.ring(f, 0.16, 0.08, 0.34 + i * 0.13);
}, { room: 'near', gate: 90 });
/** A gong in a large hall, and the rails begin to sing */
const TRAIN_COMES = effect('skill', 2.9, (s) => {
  for (const [i, f] of [659, 523, 392].entries()) { bar(s, f, 0.9, 0.6, i * 0.24); s.tone('sine', f, f, 1.1, 0.12, i * 0.24, { attack: 0.02, fm: [2, 0.3] }); }
  for (const f of [1870, 2490]) s.tone('sine', f, f * 1.12, 2.2, 0.05, 0.6, { attack: 1.8, fm: [0.01, 0.01] });
  s.burst(2.2, 0.3, 'lowpass', 90, 420, 0.8, 0.6, 1.9);
}, { room: 'far', trim: 2 });
/** Its horn, the wind in front of it, and three cars over the joints of the rails. As long as it takes from one wall to the other. */
const TRAIN_PASSES = effect('heavy', 2.7, (s) => {
  for (const f of [311, 370, 466]) horn(s, f, f * 0.94, 0.75, 0.16, 0, 0.05);
  s.driven(2.5, 0.7, (d) => { d.burst(2.6, 1, 'lowpass', 900, 260, 0.8, 0, 0.25); d.tone('sawtooth', 62, 48, 2.5, 0.5, 0, { attack: 0.2, fm: [0.5, 0.5] }); });
  s.burst(2.2, 0.3, 'bandpass', 2400, 900, 0.8, 0.05, 0.35);
  for (let i = 0; i < 6; i++) for (const d of [0, 0.075]) { const at = 0.3 + i * 0.33 + d; s.thump(130, 52, 0.12, 0.9, at, 0.03); s.ring(610, 0.12, 0.1, at, PLATE); }
}, { room: 'far' });
/** Tiptoes and a sack full of coins, then the same running off */
const LOOTER_COMES = effect('skill', 1.1, (s) => { for (const [i, f] of [392, 466, 392, 554].entries()) bar(s, f, 0.12, 0.5, i * 0.13); for (let i = 0; i < 6; i++) s.ring(3100 + (i % 3) * 420, 0.22, 0.12, 0.55 + i * 0.05); }, { room: 'near', trim: 2 });
const LOOTER_GONE = effect('skill', 0.9, (s) => { for (const [i, f] of [554, 466, 392, 277].entries()) bar(s, f, 0.11, 0.45, i * 0.085); s.burst(0.35, 0.3, 'bandpass', 700, 2600, 1.2, 0.3, 0.08); });
const CRATE_OPEN = effect('heavy', 0.5, (s) => {
  s.crack(0.5, 1200);
  s.driven(2.5, 0.8, (d) => { d.knock([230, 540, 910], 0.12, 1); d.burst(0.14, 0.8, 'lowpass', 2400, 300, 0.8); });
  for (let i = 0; i < 5; i++) s.knock([320 + i * 90, 760 + i * 130], 0.05, 0.35, 0.05 + i * 0.045);
}, { room: 'near', trim: -2 });
/** As long as CRATES.reel, clicking past everything it could be and slower towards the end */
const REEL = effect('skill', 0.66, (s) => { for (let i = 0, at = 0; i < 10; i++, at += 0.042 + i * 0.0045) { s.click(1500 + (i % 3) * 300, 0.6, at); bar(s, 520 + (i % 4) * 90, 0.06, 0.3, at); } });
const PRIZE_SOUNDS: Record<PrizeClass, Effect> = {
  great: effect('skill', 1.1, (s) => { [523, 659, 784, 1047].forEach((f, i) => horn(s, f, f, i === 3 ? 0.6 : 0.14, 0.35, i * 0.085, 0.015)); s.ring(2600, 0.7, 0.08, 0.26); }, { trim: 2 }),
  fine: effect('skill', 0.6, (s) => { bar(s, 587, 0.25, 0.6); bar(s, 880, 0.45, 0.6, 0.1); }),
  // A trombone that has no hope left
  rubbish: effect('skill', 1.1, (s) => { [311, 294, 277].forEach((f, i) => horn(s, f, f * 0.985, 0.17, 0.4, i * 0.19, 0.02)); horn(s, 262, 196, 0.5, 0.42, 0.57, 0.02); }),
};
/** Something precious falls to the ground and keeps ringing */
const TROPHY = effect('alarm', 1.2, (s) => {
  s.thump(150, 70, 0.18, 0.8);
  [1047, 1319, 1568, 2093].forEach((f, i) => s.ring(f, 0.7, 0.16, 0.05 + i * 0.07));
}, { room: 'far' });
/** The paper tears, a drum roll of a moment, and there it is */
const AWARD = effect('alarm', 1.7, (s) => {
  s.burst(0.16, 0.5, 'bandpass', 2600, 5200, 0.9);
  for (let i = 0; i < 5; i++) s.knock([240, 520], 0.05, 0.3, 0.06 + i * 0.05);
  [392, 523, 659, 784].forEach((f, i) => horn(s, f, f, i === 3 ? 0.95 : 0.15, 0.3, 0.32 + i * 0.09, 0.015));
  bar(s, 1047, 0.8, 0.4, 0.6); s.ring(3136, 0.8, 0.08, 0.62);
}, { room: 'far', trim: 1 });
/** Nobody is left, now it is about the prize: light and quick, so that it does not sound like the end of the wave */
const CLAIM = effect('alarm', 1.4, (s) => { rests(s); [659, 784, 988, 784, 988, 1319].forEach((f, i) => bar(s, f, i === 5 ? 0.5 : 0.18, 0.4, 0.3 + i * 0.085)); }, { variants: 1, deep: true });
const SPENT = effect('load', 0.4, (s) => { s.click(1500, 0.6); s.click(1200, 0.5, 0.07); s.knock([260, 590], 0.14, 0.6, 0.15); }, { trim: 3 });

/** null: can be seen but not heard, or is heard elsewhere */
export const EVENT_SOUNDS: Heard = {
  // A bow that was hardly drawn: weak and low
  shot: (e, say, tier) => say(weaponSound(e.weapon, tier, e.mode).shot, { gain: 0.35 + 0.65 * (e.draw ?? 1), rate: 0.85 + 0.15 * (e.draw ?? 1) }),
  swing(e, say, tier) {
    const sound = weaponSound(e.weapon, tier, e.mode);
    say(sound.swing);
    // Several victims at once are a little more, never much
    if (e.hits) say(sound.strike, { gain: Math.min(1.4, 0.9 + 0.1 * e.hits) });
  },
  hit: (e, say) => { if (!e.flame) say(e.crit ? CRIT : e.shell ? SHELL : HIT); },
  kill: (e, say) => say(killSound(e.type)),
  explosion: (e, say) => say(e.acid ? ACID : e.r > 120 ? BIG_BLAST : BLAST, { rate: e.r < 75 ? 1.15 : 1 }),
  spit: (_, say) => say(SPIT),
  splash: (_, say) => say(SPLASH),
  hurt: (e, say) => say(HURT, { gain: Math.min(1.3, 0.75 + e.dmg / 50) }),
  down: (_, say) => say(DOWN),
  coin: (_, say) => say(COIN),
  gathered: (e, say) => say(GATHERED, { rate: risen(e.player, performance.now()) }),
  crate: (e, say) => say(e.open ? CRATE_OPEN : LANDS[e.kind]),
  supply: (e, say) => say(e.gone ? SUPPLY_GONE : PLANE),
  // Coming near is only read
  generator: (e, say) => say(GENERATOR_SOUNDS[e.how]),
  barrel: (e, say) => say(e.kind === 'ice' ? FREEZE : DISCHARGE),
  looter: (e, say) => say(e.gone ? LOOTER_GONE : LOOTER_COMES),
  reel: (_, say) => say(REEL),
  prize: (e, say) => say(PRIZE_SOUNDS[classOf(e.weapon)]),
  spent: (_, say) => say(SPENT),
  trophy: (_, say) => say(TROPHY),
  award: (_, say) => say(AWARD),
  claim: (_, say) => say(CLAIM),
  dash: (_, say) => say(DASH),
  touchdown: (_, say) => say(TOUCHDOWN),
  tool: (e, say, tier) => say(weaponSound(e.weapon, tier).shot),
  leech: (_, say) => say(LEECH),
  broken: (e, say) => say(brokenSound(e.kind)),
  block: (e, say) => say(BLOCK_SOUNDS[e.how]),
  stab: (_, say) => say(STAB),
  dodge: (_, say) => say(DODGE),
  saved: (_, say) => say(SAVED),
  appear: (_, say) => say(APPEAR),
  revived: (_, say) => say(REVIVED),
  spared: (_, say) => say(SPARED),
  healed: (_, say) => say(HEALED),
  chip: (_, say) => say(CHIP),
  fury: (_, say) => say(FURY),
  reload: feed('reload'),
  insert: feed('insert'),
  reloaded: feed('reloaded'),
  dry: (_, say) => say(DRY),
  drawn: (_, say) => say(DRAWN),
  ability(e, say, tier) { const sound = ABILITY_SOUNDS[e.id], own = looksOf(e.id, tier).sounds?.used; say((e.strength > 0 && (own?.again ?? sound?.again)) || own || sound); },
  form: (e, say) => say(looksOf(e.of, e.tier).formSounds?.[e.kind]),
  // What burns crackles already
  catches: null,
  windup: (_, say) => say(WINDUP),
  ignite: (e, say) => say(e.big ? IGNITE_BIG : IGNITE),
  wave: (e, say) => say(e.bosses.length ? BOSS : WAVE),
  brood: (e, say) => say(BROOD_SOUNDS[e.what]),
  grave: (e, say) => say(GRAVE_SOUNDS[e.what]),
  topple: (_, say) => say(TOPPLE),
  train: (e, say) => say(e.what === 'comes' ? TRAIN_COMES : TRAIN_PASSES),
  cleared: (_, say) => say(CLEARED),
  goal: (_, say) => say(GOAL_REACHED),
  over: (_, say) => say(OVER),
  // The lightning crackles in the sound of the defibrillator
  bolt: null,
  // The heartbeat of the medic is heard for everybody it reaches
  surge: null,
  dealt: null, // only a number, the sound is that of 'hit'
  landed: null, spark: null, drop: null, spawn: null, shop: null,
  // Only for whoever sits at this screen, see main.ts
  buy: null, frag: null, bet: null,
};
/** Heard first and most often, so they are decoded before all others */
export const COMMON: readonly Effect[] = [
  ...Object.values(UI_SOUNDS), HIT, CRIT, KILLS.walker, KILLS.runner, COIN, HURT, BLAST, WAVE, SPIT, DRY, DASH, WEAPON_SOUNDS.pistol!.shot!,
];
