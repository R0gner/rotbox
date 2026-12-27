import type { LevelTexts } from '../types';

export const pistol: LevelTexts = {
  pistol: [
    {},
    { name: 'Last Shot', line: 'The last round hits far harder.', what: 'The last round of every magazine hits several times as hard as the others.', arena: 'The last round of every magazine hits twice as hard as the others.', sounds: { mode1: 'last round' },
      or: { name: 'Reload Shove', line: 'Reloading shoves away everybody close by.', what: 'Whenever you reload, everybody close by is shoved away and stumbles.', sounds: { form3: 'shove' } } },
    { name: 'Double Shot', line: 'Every shot is two bullets in a row.', what: 'Every shot is two bullets, one right behind the other. Against a single opponent both of them hit.',
      or: { name: 'Fan Shot', line: 'Every shot is a fan of three bullets.', what: 'Every shot is three bullets side by side. They fly apart, each of them is weaker than one alone.', sounds: { mode8: 'fan', mode9: 'last round' } } },
    { name: 'The Judge', line: 'When a shot kills, it flies on to the next.', lineArena: 'A heavy revolver that hits very hard.', what: 'A heavy revolver with six rounds: when a shot kills, the bullet flies on to the next one. The last round does that several times.', arena: 'A heavy revolver with six rounds. Every shot is a verdict.', sounds: { mode16: 'last round', form2: 'flies on' } },
  ],
};
