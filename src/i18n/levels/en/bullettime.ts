import type { LevelTexts } from '../types';

export const bullettime: LevelTexts = {
  bullettime: [
    {},
    { name: 'Light Feet', what: 'While it lasts, neither shooting nor walking sideways slows you down.' },
    { name: 'Cut', what: 'It begins with a cut: charges break off, and acid and shots around you drop to the ground.', arena: 'It begins with a cut: the shots of opponents around you drop to the ground.', sounds: { form1: 'cut' } },
    { name: 'Freeze Frame', what: 'It ends with a photograph: everybody around you stands still for a moment.', sounds: { form2: 'photograph' } },
    { name: 'High Noon', what: 'At the stroke of noon, when it ends, old wounds open: everybody around you loses a quarter of what they have lost so far once more.', arena: 'At the stroke of noon, when it ends, old wounds open: opponents around you lose an eighth of what they have lost so far once more.', sounds: { form4: 'stroke of noon' } },
  ],
};
