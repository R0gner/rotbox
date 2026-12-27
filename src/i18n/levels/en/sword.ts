import type { LevelTexts } from '../types';

export const sword: LevelTexts = {
  sword: [
    {},
    { name: 'Whirling Blade', what: 'Every third cut in a row is a whirl that hits everybody around you and throws them back.', sounds: { mode1: 'whirl' },
      or: { name: 'Lunge', what: 'Every third cut in a row is a long, narrow thrust that hits the first one in its way hardest.', sounds: { mode2: 'thrust' } } },
    { name: 'Oathblade', what: 'Every cut sends a crescent of light ahead that goes through everybody.',
      or: { name: 'Counter', what: 'Cut somebody who is about to hit you: it stops them, and your next cut into them hits much harder.', arena: 'Cut somebody while they attack: it hurts more and stops them for a moment.', sounds: { form2: 'counter' } } },
    { name: 'Dawnbringer', what: 'After every third cut a sword of light falls, throws everybody up and hallows the ground: opponents are slow on it, and your shield mends.', sounds: { form1: 'sword of light' } },
  ],
};
