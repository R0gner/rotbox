/**
 * What looks wrong and is fine, and what is wrong and known. Every row is for one event in tools/check/happens.ts and as narrow as what
 * is really there: a limit that is wide enough for everything finds nothing. The check says so when a row is not needed any more.
 */
import type { Exception, Rule } from 'couchgames-check/check';

type Row = Omit<Extract<Exception, { on: string }>, 'kind' | 'id' | 'rule' | 'on' | 'reason'>;
const row = (rule: Rule, kinds: string, on: string, reason: string, more: Row = {}): Exception[] => kinds.split(', ').map((kind) => ({ rule, kind, on, reason, ...more }));
/** Right away, in the next pictures */
const NOW = { within: 0.05 };
/** What shakes or blinks begins with the first way back, which may be from before, and is only over when it has not done so for a while */
const CALM = { before: 0.25, within: 0.5 };
/** Pixels of a screen 1920 wide */
const upTo = (most: number): Row => ({ most });
const degrees = (mostTurn: number): Row => ({ mostTurn });

const MEANT = [
  ...row('suddenly-there', 'bullet, structure, ground, grenade, find, egg', 'is made', 'somebody has fired it, put it there or left it behind', NOW),
  ...row('suddenly-there', 'number', 'says', 'a number is read, not followed', NOW),
  ...row('suddenly-there', 'coin', 'drop', 'it falls out of whoever has died', NOW),
  ...row('suddenly-there', 'spit', 'spit', 'it comes out of a mouth', NOW),
  ...row('suddenly-there', 'zombie', 'spawn', 'it hatches out of an egg', { ...NOW, ...upTo(60) }),
  ...row('suddenly-gone', 'bullet', 'hits', 'it has hit something', NOW),
  ...row('suddenly-gone', 'bullet', 'launcher does something', 'it goes off', NOW),
  ...row('suddenly-gone', 'bullet', 'landed', 'the arrow stays in the ground', NOW),
  ...row('suddenly-gone', 'bullet, grenade', 'explosion', 'it goes off', NOW),
  ...row('suddenly-gone', 'barrel', 'is shot to pieces', 'it goes off', NOW),
  ...row('suddenly-gone', 'zombie', 'kill', 'blood and pieces take its place', NOW),
  ...row('suddenly-gone', 'spit', 'splash', 'it splashes', NOW),
  ...row('suddenly-gone', 'coin', 'coin', 'somebody has it now', NOW),
  ...row('suddenly-gone', 'find', 'reel', 'somebody has it now', NOW),
  ...row('suddenly-gone', 'crate', 'crate', 'it breaks into boards', NOW),
  ...row('suddenly-gone', 'structure, helper', 'broken', 'pieces take its place', NOW),
  ...row('suddenly-gone', 'structure', 'ability', 'whoever has put it there takes its place', NOW),
  ...row('suddenly-gone', 'ground', 'axe does something', 'whoever has thrown it has it back', NOW),
  ...row('suddenly-gone', 'own player, player, limb, weapon', 'down', 'blood takes their place', NOW),
  ...row('suddenly-gone', 'player, limb, weapon', 'hides', 'a puff of smoke, and nobody can be seen, or a flock of bats is there instead', NOW),
  ...row('suddenly-there', 'player, limb, weapon', 'hides', 'out of the smoke again, or a person and no longer bats', NOW),
  ...row('flicker', 'own player, player, limb, weapon', 'is spared', 'whoever cannot be hurt for a moment blinks', CALM),
  ...row('jump', 'limb', 'changes weapon', 'the hand is where the other weapon is held', { ...NOW, ...upTo(55) }),
  ...row('back-and-forth', 'limb, weapon', 'shot', 'the recoil', { ...CALM, ...upTo(6) }),
  ...row('back-and-forth', 'weapon', 'swing', 'a blade looks longer and shorter while it is swung', { ...CALM, ...upTo(68) }),
  ...row('back-and-forth', 'egg', 'is about to hatch', 'it shakes', { ...CALM, ...degrees(20) }),
  ...row('back-and-forth', 'helper', 'climbs out', 'it shakes itself free of the ground', { ...CALM, ...upTo(8) }),
  ...row('jump', 'helper', 'climbs out', 'it turns while it shakes itself free', degrees(180)),
];

/** Real faults that nobody has repaired yet. Whoever does takes the row out, the check asks for it. */
const KNOWN = [
  ...['minigun', 'skullstaff', 'axe', 'wand'].flatMap((weapon) => row('suddenly-gone', 'bullet', `end of ${weapon}`, 'known: at some levels it does not fade at the end of its range', NOW)),
  ...row('jump', 'zombie', 'spitter turns round', 'known: a spitter that keeps its distance looks at its prey and away from it in turn', degrees(185)),
  ...row('back-and-forth', 'zombie', 'spitter turns round', 'known: a spitter that keeps its distance looks at its prey and away from it in turn', { ...CALM, ...degrees(110) }),
  ...row('jump', 'zombie', 'other turns round', 'known: turns are those of the last step, and a quick one comes in jumps', degrees(60)),
  ...row('back-and-forth', 'zombie', 'other turns round', 'known: in a crowd the way of a zombie changes from step to step', { ...CALM, ...degrees(30) }),
  ...row('jump', 'zombie', 'lands', 'known: who is thrown into the air is on the ground again before the way down is over', { ...NOW, ...upTo(200) }),
  ...row('jump', 'helper', 'looks at another', 'known: helpers turn towards somebody else within one step', degrees(185)),
  ...row('back-and-forth', 'helper', 'starts or stops', 'known: a dog that waits takes a step and goes back again', { ...CALM, ...upTo(4) }),
  ...row('back-and-forth', 'player', 'hops', 'known: the height in the air is that of the last step, and the place is blended', upTo(3)),
  ...row('jump', 'ground', 'grows', 'known: a patch of fire is twice as large at once', upTo(160)),
];

export const EXCEPTIONS: readonly Exception[] = [...MEANT, ...KNOWN];
