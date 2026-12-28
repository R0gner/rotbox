import type { LevelTexts } from '../types';

export const springplate: LevelTexts = {
  springplate: [
    { sounds: { form1: 'throws a player', form2: 'throws opponents', form5: 'lands' } },
    { name: 'Domino Plate', line: 'Whoever lands knocks others over.', lineArena: 'Whoever lands gets hurt.', what: 'Whoever lands hits those below, and they fall over as well.', arena: 'Whoever lands gets hurt.', sounds: { form5: 'lands on others' } },
    { name: 'Quake Plate', line: 'You land with a quake that stuns.', what: 'You and your friends land with a quake that hurts and stuns everybody around.', arena: 'You land with a quake that hurts and stuns everybody around.', sounds: { form6: 'quake' } },
    { name: 'Clay Pigeons', line: 'Turrets hit those in the air much harder.', lineArena: 'Whoever it throws lies down for a moment.', what: 'Throws higher: your turrets shoot at whoever is in the air first, and hit them twice as hard.', arena: 'Whoever it throws lies on the ground for a moment, an easy target for your turrets.', sounds: { form2: 'high throw' } },
    { name: 'Launch Pad', line: 'They come down as fireworks in the crowd.', lineArena: 'They come down as fireworks.', what: 'Shoots them into the sky. They come down where most of the others stand and burst as fireworks.', arena: 'Whoever it throws comes down as fireworks.', sounds: { form2: 'launch', form7: 'fireworks' } },
  ],
};
