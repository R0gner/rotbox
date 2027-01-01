/**
 * What looks wrong and is fine. Every row is for one event in tools/check/happens.ts and as narrow as what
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
  ...row('suddenly-gone', 'bullet', 'end of flaregun', 'the flare bursts into flames', NOW),
  ...row('suddenly-gone', 'bullet', 'end of molotov', 'the bottle breaks, and the ground burns', NOW),
  ...row('suddenly-gone', 'bullet', 'end of dragon', 'the breath of the dragon bursts into flames', NOW),
  ...row('suddenly-gone', 'bullet', 'landed', 'the arrow stays in the ground', NOW),
  ...row('suddenly-gone', 'bullet, grenade', 'explosion', 'it goes off', NOW),
  ...row('suddenly-gone', 'barrel', 'is shot to pieces', 'it goes off', NOW),
  ...row('suddenly-gone', 'zombie', 'kill', 'blood and pieces take its place', NOW),
  ...row('suddenly-gone', 'spit', 'splash', 'it splashes', NOW),
  ...row('suddenly-gone', 'coin', 'coin', 'somebody has it now', NOW),
  ...row('suddenly-gone', 'find', 'reel', 'somebody has it now', NOW),
  ...row('suddenly-gone', 'find', 'healed', 'somebody has it now', NOW),
  ...row('suddenly-gone', 'ground', 'medpack does something', 'the first aid of level V unfolds into a tent', NOW),
  ...row('suddenly-gone', 'crate', 'crate', 'it breaks into boards', NOW),
  ...row('suddenly-gone', 'structure', 'broken', 'pieces take its place', NOW),
  ...row('suddenly-gone', 'own player, player, limb, weapon', 'down', 'blood takes their place', NOW),
  ...row('suddenly-gone', 'weapon', 'prize', 'a gun out of a crate needs both hands', NOW),
  ...row('suddenly-gone', 'player, limb, weapon', 'hides', 'a puff of smoke, and nobody can be seen, or a flock of bats is there instead', NOW),
  ...row('suddenly-there', 'own player, player, limb, weapon', 'hides', 'out of the smoke again, or a person and no longer bats', NOW),
  ...row('suddenly-gone', 'player, limb, weapon', 'is a ball', 'the roll of level V: a cannonball rolls on in their place', NOW),
  ...row('suddenly-there', 'player, limb, weapon', 'is a ball', 'out of the cannonball again', NOW),
  ...row('suddenly-there', 'weapon', 'ability', 'the bullet storm is fired with both guns, whatever was in the hands before', NOW),
  ...row('flicker', 'player, limb, weapon', 'hides', 'somebody strikes out of hiding and is hidden again at once', CALM),
  ...row('flicker', 'own player, player, limb, weapon', 'is spared', 'whoever cannot be hurt for a moment blinks', CALM),
  ...row('flicker', 'helper', 'is nearly gone', 'whoever of the dead has hardly any health left blinks', CALM),
  ...row('flicker', 'crate, find', 'is nearly gone', 'what stays for some time only blinks before it goes', CALM),
  ...row('back-and-forth', 'weapon', 'swing', 'claws strike left and right in quick turns, and each blow pulls the other hand along, and a wire strikes again before it hangs still', { ...CALM, ...degrees(17), ...upTo(4) }),
  ...row('back-and-forth', 'field', 'runs', 'the engine of the generator shakes it', { ...CALM, ...upTo(2.5) }),
  ...row('back-and-forth', 'helper', 'climbs out', 'it shakes itself free of the ground', { ...CALM, ...upTo(8) }),
];

export const EXCEPTIONS: readonly Exception[] = MEANT;
