import type { LevelTexts } from '../types';

export const shields: LevelTexts = {
  buckler: [
    {},
    { name: 'Flinke Hand', what: 'Nach einem perfekten Block schlägt deine andere Hand sofort zu, und nach der halben Pause gleich noch einmal.', sounds: { form1: 'flinke Hand' } },
    { name: 'Diskus', what: 'Lass direkt nach einem perfekten Block los, um ihn zu werfen: Er trifft bis zu drei Gegner und kommt zurück.', sounds: { form2: 'fliegt', form3: 'kommt zurück' } },
    { name: 'Echo', what: 'Perfekte Blocks werden gespeichert, bis zu drei. Jeder verstärkt die betäubenden Klänge, die ein Wurf bei jedem Treffer auslöst.', sounds: { form4: 'ein gespeicherter Block', form5: 'zwei gespeicherte Blocks', form6: 'drei gespeicherte Blocks' } },
  ],
  kite: [
    {},
    { name: 'Standarte', what: 'Solange er erhoben ist, nehmt ihr, du und alle Freunde hinter dir, von allen Seiten ein Fünftel weniger Schaden.', sounds: { form3: 'geht hoch' } },
    { name: 'Phalanx', what: 'Bleib eine Sekunde hinter ihm stehen, um ihn einzurammen: Nichts schiebt dich, und wer hineinbeißt, fliegt doppelt so weit zurück.', arena: 'Bleib eine Sekunde hinter ihm stehen, um ihn einzurammen: Nichts schiebt dich mehr weg.', sounds: { form1: 'eingerammt' } },
    { name: 'Löwenherz', what: 'Eingerammt speichert er, was er abfängt. Lass los oder geh weiter, und ein Löwe aus Licht springt los: je voller, desto härter.', sounds: { form2: 'Löwe' } },
  ],
  spiked: [
    {},
    { name: 'Widerhaken', what: 'Wer hineinbeißt, behält einen Stachel, der drei Sekunden lang wehtut, bis zu drei auf einmal.', arena: 'Wer aus der Nähe darauf einschlägt, verletzt sich selbst.', sounds: { form1: 'ein Stachel steckt' } },
    { name: 'Stachelschwein', what: 'Jeder achte geblockte Treffer schießt die Stacheln als Fächer nach vorn.', sounds: { form2: 'Stacheln fliegen' } },
    { name: 'Eiserne Jungfrau', what: 'Dein Schildstoß schließt den nächsten Gegner zwei Sekunden ein. Ein Drittel von dem, was ihm geschieht, trifft auch alle um ihn herum.', arena: 'Dein Schildstoß trifft härter, und die Stacheln fliegen weiterhin nach jedem achten geblockten Treffer.', sounds: { form3: 'schließt sich', form4: 'öffnet sich' } },
  ],
  tower: [
    {},
    { name: 'Schießscharte', what: 'Hinter dem erhobenen Schild schlägst du schneller zu, und Schüsse von Freunden, die hindurchgehen, treffen härter.', sounds: { form1: 'Schuss durch die Scharte' } },
    { name: 'Zugbrücke', what: 'Am Ende eines Schildstoßes kippt er vor dir um wie ein Tor und hält alle fest, die darunter liegen.', sounds: { form2: 'die Brücke fällt' } },
    { name: 'Burg', what: 'Halte ihn zwei Sekunden erhoben, und zu beiden Seiten wachsen Mauern. Gehst du weiter, stehen sie noch sechs Sekunden.', arena: 'Halte ihn zwei Sekunden erhoben, und zu beiden Seiten wachsen Mauern. Sie stehen zwei Sekunden.', sounds: { form3: 'Mauern wachsen' } },
  ],
  bash: [
    {},
    { name: 'Nachsetzen', line: 'Dein erster Hieb danach geht rundherum.', what: 'Dein erster Hieb innerhalb einer Sekunde nach dem Stoß geht einmal ganz herum und trifft härter.', sounds: { form1: 'setzt nach' } },
    { name: 'Domino', line: 'Wen du triffst, der reißt andere mit um.', lineArena: 'Er lädt schneller auf und trifft härter.', what: 'Wen du triffst, der fällt gegen die Hinteren, und die reißen die Nächsten um, bis zu drei Reihen tief.', arena: 'Der Stoß ist schneller wieder bereit und trifft härter.', sounds: { form2: 'fällt um' } },
    { name: 'Rückprall', line: 'Noch einmal drücken springt zurück.', what: 'Drück innerhalb einer Sekunde noch einmal, und du springst zum Start zurück. Triffst du eine Wand oder etwas Großes, ist dein Schild wieder ganz.', sounds: { form3: 'springt zurück', form4: 'Schild wieder ganz' } },
    { name: 'Rammbock', line: 'Ein Rammbock aus Licht stürmt weiter.', what: 'Wo dein Stoß endet, stürmt ein Rammbock aus Licht weiter und betäubt alle auf seinem Weg. Auf seiner Bahn lauft ihr schneller.', sounds: { form5: 'das Tor bricht' } },
  ],
  taunt: [
    {},
    { name: 'Beleidigung', line: 'Vor Wut beißen sie sich gegenseitig.', lineArena: 'Sie reicht weiter und hält länger.', what: 'Wer die Herausforderung annimmt, ist so wütend, dass er im Vorbeigehen auch die anderen beißt.', arena: 'Die Herausforderung reicht weiter und hält länger.', sounds: { form1: 'beißen einander' } },
    { name: 'Duell', line: 'Fällt der Stärkste, ist dein Schild ganz.', what: 'Der Stärkste wird zum Duell gefordert. Fällt er, ist dein Schild wieder ganz.', sounds: { form2: 'Duell', form3: 'Duell gewonnen' } },
    { name: 'Haltet die Linie', line: 'Je mehr kommen, desto mehr hältst du aus.', lineArena: 'Sie reicht noch weiter und hält länger.', what: 'Je mehr Gegner die Herausforderung annehmen, desto mehr Rüstung hast du: ein Punkt für jeden, bis zu zehn.', arena: 'Die Herausforderung reicht weiter und hält länger als zuvor.' },
    { name: 'Ruf des Königs', line: 'Nahe deinem Banner trefft ihr alle härter.', what: 'Dein Banner bleibt stehen, wo du rufst. In seiner Nähe trefft ihr alle härter, und Freunde teilen die Rüstung deiner Herausforderung.', sounds: { form4: 'das Banner steht' } },
  ],
};
