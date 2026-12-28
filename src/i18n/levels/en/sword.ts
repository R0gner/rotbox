import type { LevelTexts } from '../types';

export const sword: LevelTexts = {
  sword: [
    {},
    { name: 'Whirlwind', line: 'Every third cut hits everybody around you.', what: 'Every third cut in a row goes all the way around and hits everybody close to you.', sounds: { mode1: 'spin' },
      or: { name: 'Heartseeker', line: 'Every third cut hits one, much harder.', what: 'Every third cut in a row is a stab. It reaches further and hits only the closest one, but several times as hard.', sounds: { mode2: 'stab' } } },
    { name: 'Crescent Moon', line: 'Every cut sends a wave of light ahead.', what: 'Every cut sends light flying ahead that goes through everybody.',
      or: { name: 'Iron Guard', line: 'Your cut stops whoever is about to strike.', what: 'If you cut somebody who is about to hit you, their attack is broken off and they stand still for a moment. That works on up to three at once.', arena: 'If you cut somebody while they attack, it stops them for a moment.', sounds: { form2: 'parry' } } },
    { name: 'Dawnbringer', line: 'Every third cut calls down a sword of light.', what: 'After every third cut a sword of light falls and throws everybody up. The ground it leaves behind slows opponents down and mends your shield.', sounds: { form1: 'sword of light' } },
  ],
};
