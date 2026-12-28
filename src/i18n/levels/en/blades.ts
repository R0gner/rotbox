import type { LevelTexts } from '../types';

export const blades: LevelTexts = {
  machete: [
    {},
    { name: 'Path Cutter', what: 'Every cut that hits while you walk ahead makes you 5 % faster, up to 20 %.' },
    { name: 'Lopper', what: 'Whoever falls below half their health loses an arm, and from then on their bites hurt only half as much.', arena: 'Your cuts are heavier, and every one that hits still makes you faster.', sounds: { form1: 'an arm comes off' } },
    { name: 'Jungle King', what: 'At full speed you leap ahead with every cut, and it reaches further. Stand still or walk back, and you stay where you are.', sounds: { mode1: 'leap' } },
  ],
  katana: [
    {},
    { name: 'Clean Cut', what: 'Whoever you cut stands still for a moment. Then the cut opens and hurts them once more.', arena: 'The blade is sharper: every cut does more damage.', sounds: { form1: 'the cut opens' } },
    { name: 'Sheath', what: 'Wait 1.5 seconds, and the next cut is drawn: it reaches three times as far. Walk ahead, and it carries you to the other end.', sounds: { form2: 'drawn' } },
    { name: 'Thousand Petals', what: 'The blade is ready after one second. Everyone hit by a drawn cut is cut again for every other one it hit, up to six times.', arena: 'The blade is ready to be drawn after one second.', sounds: { form3: 'petals fall' } },
  ],
  shuriken: [
    {},
    { name: 'Return to Sender', what: 'A star that has hit two enemies flies back into your hand and can be thrown again.', sounds: { form1: 'back in the hand' } },
    { name: 'Star Chart', what: 'Stars that come to an end stay there for five seconds. Throw past them, and they fly at the same target.', sounds: { form2: 'comes loose' } },
    { name: 'Constellation', what: 'Every fifth throw joins the last places your stars have hit with lines of light that cut everyone on them.', sounds: { mode1: 'fifth throw', form3: 'a line' } },
  ],
  kunai: [
    {},
    { name: 'Pinned', what: 'The second kunai in the same body pins it to the ground for almost a second.', sounds: { form1: 'pinned' } },
    { name: 'Paper Seals', what: 'Every kunai carries a seal. The third one in a body sets them off, and so does any blade, even harder.', sounds: { form2: 'a seal goes off' } },
    { name: 'Flying Thunder', what: 'Your first ability sets off all seals in a row. Vanish while looking at a sealed enemy, and you come out behind them.', sounds: { form4: 'comes out behind' } },
  ],
  axe: [
    {},
    { name: 'Splitting Axe', what: 'It stays where it lands. Walk over it, and it is back in your hand at once.', sounds: { form1: 'picked up' } },
    { name: 'Berserk', what: 'Every axe that is missing in your hand makes the next throw 15 % harder.', sounds: { mode1: 'one is missing', mode2: 'two are missing' } },
    { name: 'Ragnarok', what: 'Your last axe is a giant that rolls through four enemies. Where it ends, it calls all axes back into your hand.', sounds: { mode3: 'the giant axe', form2: 'flies home' } },
  ],
  fuma: [
    {},
    { name: 'Hover', what: 'It stands still at its farthest point for a moment and cuts everyone around it.', sounds: { form1: 'hovers' } },
    { name: 'Dance', what: 'It follows your steps: walk sideways to bend its way, and lead it around while it hovers.' },
    { name: 'Black Moon', what: 'While it is out, its shadow circles you and cuts whoever comes close. Catch it, and both strike all around you.', sounds: { form3: 'caught' } },
  ],
  vanish: [
    {},
    { name: 'Smoke Bomb', line: 'Your smoke stuns everybody close by.', lineArena: 'You stay hidden for longer.', what: 'You vanish in a cloud of smoke that stuns everyone close to you.', arena: 'You stay hidden for longer.', sounds: { form1: 'smoke' } },
    { name: 'Footsteps', line: 'Walk past them hidden, then hit them all.', lineArena: 'You stay hidden for even longer.', what: 'Walk past up to three enemies while hidden. Your first blow out of hiding strikes all of them, wherever they are.', arena: 'You stay hidden for even longer.', sounds: { form2: 'footsteps', form3: 'struck from afar' } },
    { name: 'Borrowed Time', line: 'A kill out of hiding keeps you hidden.', lineArena: 'Longer hidden, and ready again sooner.', what: 'Kill out of hiding, and you are hidden for another second, twice at most. Attack again to come out sooner.', arena: 'You stay hidden for even longer, and it is ready again sooner.', sounds: { form4: 'borrowed' } },
    { name: 'Night Falls', line: 'Night falls, and your blades hit harder.', what: 'Where you vanish it is night: nobody in there sees you or your friends, and your blades always hit as if from behind.', arena: 'Where you vanish it is night: in there your blades always hit as if from behind.', sounds: { form5: 'night falls' } },
  ],
  clone: [
    {},
    { name: 'Shadow Boxing', line: 'Your clone strikes whenever you attack.', what: 'Whenever you attack, your clone strikes too, with a quarter of your damage.', sounds: { form1: 'strikes too' } },
    { name: 'Parting Gift', line: 'Throwing stars fly out when it bursts.', what: 'When it bursts, six throwing stars fly out in all directions.', sounds: { form2: 'stars fly out' } },
    { name: 'Two Places', line: 'You can swap places with it twice.', what: 'You can swap places with it twice. A thread shows where it stands and how many swaps are left.' },
    { name: 'Three Shadows', line: 'Three clones at once instead of one.', lineArena: 'It bursts harder.', what: 'Three clones at once, each with a fifth of your damage. You swap with the one you look at.', arena: 'Your clone bursts harder, and you can still swap places with it twice.' },
  ],
};
