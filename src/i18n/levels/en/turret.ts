import type { LevelTexts } from '../types';

export const turret: LevelTexts = {
  turret: [
    {},
    { name: 'Flame Tower', line: 'It sets everybody close by on fire.', what: 'Sweeps a cone of fire over everybody close by and sets them alight.', sounds: { form5: 'flames' } },
    { name: 'Rocket Tower', line: 'It fires rockets into the thickest crowd.', what: 'Fires rockets far into the thickest crowd. They explode and stun for a moment.', sounds: { form2: 'rocket' } },
    { name: 'Storm Tower', line: 'Its lightning jumps from one to the next.', what: 'Lightning jumps from one to the next and stuns. When the tower falls, it strikes one last time.', sounds: { form4: 'charges', form6: 'lightning' } },
    { name: 'Bastion', line: 'It has guns, flames and rockets at once.', what: 'A fortress with everything: twin guns for the distance, flames up close, salvos of rockets, and a shock for whoever touches it.', sounds: { form1: 'twin guns' } },
  ],
};
