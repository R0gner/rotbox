import type { LevelTexts } from '../types';

export const livewire: LevelTexts = {
  swing: [
    { sounds: { form1: 'on to the next pole', form2: 'lets go', form3: 'turns around at a wall' } },
    { name: 'Hot Line', line: 'The wire lights everybody it sweeps over.', what: 'The wire between you and the pole glows: Whoever it sweeps over catches fire.' },
    { name: 'Grand Exit', line: 'You fly further and land with a crack.', what: 'When you let go you fly further, and the wire cracks all around you: It hurts, throws back and lights everybody close by.', sounds: { form4: 'the crack' } },
    { name: 'Wrecking Ball', line: 'You knock over whoever is in your way.', what: 'Whoever is in your way while you swing gets hit, flies aside and lies there for a moment. Bosses stay where they are.', arena: 'Whoever is in your way while you swing gets hit, flies aside and is stunned for a moment.', sounds: { form5: 'knocks somebody over' } },
    { name: 'Ring of Fire', line: 'A whole round sets the ring on fire.', what: 'Swing around a pole once all the way, and its ring burns for three seconds. It lights whoever steps into it, but never you and your friends.', arena: 'Swing around a pole once all the way, and its ring burns for three seconds. It lights whoever steps into it, but never you.', sounds: { form6: 'the ring burns' } },
  ],
  pylon: [
    {},
    { name: 'Afterglow', line: 'You stay fast for a second after the ring.', what: 'Whoever leaves a ring goes on attacking and reloading faster for a second.' },
    { name: 'Electric Fence', line: 'A hot wire joins poles that are close.', what: 'Where the rings of two of your poles touch, a hot wire runs between them: Whoever walks through it catches fire.' },
    { name: 'Half a Dozen', line: 'One more pole may stand.', what: 'Six poles may stand at once, and their rings make everybody a bit faster.', arena: 'Four poles may stand at once, and their rings make you a bit faster.' },
    { name: 'Timber', line: 'A pole that falls cracks its wire all around.', what: 'When a pole falls, its wire lashes around once: It hurts, throws back and lights everybody close by. That goes for the oldest one as well, when you put up one too many.', sounds: { form2: 'a pole falls' } },
  ],
};
