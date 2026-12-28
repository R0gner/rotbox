import type { LevelTexts } from '../types';

export const sword: LevelTexts = {
  sword: [
    {},
    { name: 'Wirbelwind', line: 'Jeder dritte Hieb trifft alle um dich herum.', what: 'Jeder dritte Hieb in Folge geht einmal ganz herum und trifft alle in deiner Nähe.', sounds: { mode1: 'Rundumhieb' },
      or: { name: 'Herzstich', line: 'Jeder dritte Hieb trifft einen viel härter.', what: 'Jeder dritte Hieb in Folge ist ein Stich. Er reicht weiter und trifft nur den Nächsten, dafür um ein Mehrfaches härter.', sounds: { mode2: 'Stich' } } },
    { name: 'Mondsichel', line: 'Jeder Hieb schickt eine Lichtwelle voraus.', what: 'Jeder Hieb schickt Licht voraus, das durch alle hindurchgeht.',
      or: { name: 'Eiserne Wacht', line: 'Dein Hieb stoppt jeden, der zuschlagen will.', what: 'Triffst du jemanden, der gerade zuschlagen will, bricht sein Angriff ab, und er steht kurz still. Das klappt bei bis zu drei auf einmal.', arena: 'Triffst du jemanden, während er angreift, stoppt ihn das kurz.', sounds: { form2: 'Abwehr' } } },
    { name: 'Morgenbringer', line: 'Jeder dritte Hieb ruft ein Schwert aus Licht.', what: 'Nach jedem dritten Hieb fällt ein Schwert aus Licht und wirft alle hoch. Der Boden dort macht Gegner langsam und heilt deinen Schild.', sounds: { form1: 'Schwert aus Licht' } },
  ],
};
