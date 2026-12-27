import type { LevelTexts } from '../types';

export const pistol: LevelTexts = {
  pistol: [
    {},
    { name: 'Letztes Wort', what: 'Die letzte Kugel jedes Magazins trifft um ein Mehrfaches härter, wirft zurück und durchschlägt drei Gegner mehr.', arena: 'Die letzte Kugel jedes Magazins trifft doppelt so hart und wirft zurück.', sounds: { mode1: 'letzte Kugel' },
      or: { name: 'Ellbogenfreiheit', what: 'Nachladen nach einem halben Magazin stößt alle in der Nähe weg und bringt sie ins Stolpern.', sounds: { form3: 'Stoß' } } },
    { name: 'Dreischlag', what: 'Der dritte Treffer in Folge auf denselben Gegner kracht und verletzt auch alle, die nah bei ihm stehen.', sounds: { form1: 'dritter Treffer' },
      or: { name: 'Fächerfeuer', what: 'Die zweite Hälfte jedes Magazins geht doppelt so schnell hinaus, je drei Kugeln in einem Fächer.', sounds: { mode4: 'Fächer', mode5: 'letzte Kugel' } } },
    { name: 'Der Richter', what: 'Ein schwerer Revolver mit sechs Schuss: Tötet eine Kugel, fliegt sie weiter zum Nächsten.', arena: 'Ein schwerer Revolver mit sechs Schuss. Jeder ist ein Urteil.', sounds: { mode16: 'letzte Kugel', form2: 'fliegt weiter' } },
  ],
};
