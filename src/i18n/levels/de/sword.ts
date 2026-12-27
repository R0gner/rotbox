import type { LevelTexts } from '../types';

export const sword: LevelTexts = {
  sword: [
    {},
    { name: 'Wirbelklinge', what: 'Jeder dritte Hieb in Folge ist ein Wirbel, der alle rundum trifft und zurückwirft.', sounds: { mode1: 'Wirbel' },
      or: { name: 'Ausfall', what: 'Jeder dritte Hieb in Folge ist ein langer, schmaler Stich, der den Ersten in seinem Weg am härtesten trifft.', sounds: { mode2: 'Stich' } } },
    { name: 'Eidklinge', what: 'Jeder Hieb schickt eine Sichel aus Licht voraus, die durch alle hindurchgeht.',
      or: { name: 'Konter', what: 'Triff jemanden, der gerade zuschlagen will: Das stoppt ihn, und dein nächster Hieb trifft ihn viel härter.', arena: 'Triff jemanden, während er angreift: Das tut mehr weh und stoppt ihn kurz.', sounds: { form2: 'Konter' } } },
    { name: 'Morgenbringer', what: 'Nach jedem dritten Hieb fällt ein Schwert aus Licht, wirft alle hoch und weiht den Boden: Gegner sind dort langsam, und dein Schild erholt sich.', sounds: { form1: 'Schwert aus Licht' } },
  ],
};
