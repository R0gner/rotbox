import type { LevelTexts } from '../types';

export const pistol: LevelTexts = {
  pistol: [
    {},
    { name: 'Letzte Kugel', line: 'Die letzte Kugel trifft viel härter.', what: 'Die letzte Kugel jedes Magazins trifft um ein Mehrfaches härter als die anderen.', arena: 'Die letzte Kugel jedes Magazins trifft doppelt so hart wie die anderen.', sounds: { mode1: 'letzte Kugel' },
      or: { name: 'Ladestoß', line: 'Nachladen stößt alle in der Nähe weg.', what: 'Immer wenn du nachlädst, werden alle in deiner Nähe weggestoßen und stolpern.', sounds: { form3: 'Stoß' } } },
    { name: 'Doppelschuss', line: 'Jeder Schuss sind zwei Kugeln nacheinander.', what: 'Jeder Schuss besteht aus zwei Kugeln, eine direkt hinter der anderen. Gegen einen einzelnen Gegner treffen beide.',
      or: { name: 'Fächerschuss', line: 'Jeder Schuss ist ein Fächer aus drei Kugeln.', what: 'Jeder Schuss besteht aus drei Kugeln nebeneinander. Sie fliegen auseinander, und jede ist schwächer als eine einzelne.', sounds: { mode8: 'Fächer', mode9: 'letzte Kugel' } } },
    { name: 'Der Richter', line: 'Tötet eine Kugel, fliegt sie zum Nächsten.', lineArena: 'Ein schwerer Revolver mit viel Wucht.', what: 'Ein schwerer Revolver mit sechs Schuss: Tötet eine Kugel, fliegt sie weiter zum Nächsten. Die letzte tut das mehrmals.', arena: 'Ein schwerer Revolver mit sechs Schuss. Jeder ist ein Urteil.', sounds: { mode16: 'letzte Kugel', form2: 'fliegt weiter' } },
  ],
};
