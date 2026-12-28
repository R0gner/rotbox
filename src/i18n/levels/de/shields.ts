import type { LevelTexts } from '../types';

export const shields: LevelTexts = {
  buckler: [
    {},
    { name: 'Blitzkonter', line: 'Nach perfektem Block schlägst du sofort zu.', what: 'Nach einem perfekten Block schlägt deine andere Hand sofort zu, egal wie lang ihre Pause noch wäre.', sounds: { form1: 'Blitzkonter' },
      or: { name: 'Schildkröte', line: 'Er blockt Treffer von allen Seiten.', what: 'Solange er erhoben ist, blockt er Treffer von allen Seiten, auch von hinten.', sounds: { form4: 'blockt von der Seite' } } },
    { name: 'Diskus', line: 'Loslassen wirft ihn auf Gegner vor dir.', what: 'Halte ihn kurz hoch und lass los: Er fliegt auf bis zu drei Gegner vor dir und kommt zurück. So lange hast du keinen Schild.', sounds: { form2: 'fliegt', form3: 'kommt zurück' },
      or: { name: 'Kinnhaken', line: 'Perfekt geblockt trifft er Angreifer hart.', what: 'Ein perfekter Block trifft auch den, der dich angegriffen hat, und zwar so hart, dass er zurückfliegt.', sounds: { form5: 'Schlag' } } },
    { name: 'Echo', line: 'Ein perfekter Block betäubt alle um dich.', what: 'Ein perfekter Block löst einen Klang aus, der alle um dich herum kurz betäubt. Nach zwei Sekunden klingt er wieder.', sounds: { form6: 'Klang' } },
  ],
  kite: [
    {},
    { name: 'Regenschirm', line: 'Treffer tun dir und Freunden weniger weh.', what: 'Solange er erhoben ist, tut dir alles, was noch durchkommt, ein Drittel weniger weh, auch von hinten. Freunden in der Nähe ein Fünftel weniger.', sounds: { form3: 'geht hoch' },
      or: { name: 'Federleicht', line: 'Erhoben bremst er dich nicht mehr.', what: 'Mit erhobenem Schild läufst du genauso schnell wie ohne.', sounds: { form4: 'geht leicht hoch' } } },
    { name: 'Prellbock', line: 'Stehst du still, fliegen Angreifer weit weg.', what: 'Bleib eine halbe Sekunde hinter ihm stehen: Wer hineinbeißt, fliegt mehr als doppelt so weit zurück, und nichts schiebt dich.', lineArena: 'Stehst du still, schiebt dich keiner weg.', arena: 'Bleib eine halbe Sekunde hinter ihm stehen, und nichts schiebt dich mehr weg.', sounds: { form1: 'eingerammt' },
      or: { name: 'Donnerblock', line: 'Jeder Block trifft alle vor dir.', what: 'Jeder Treffer, den du blockst, löst einen Donnerschlag aus, der allen dicht vor dir wehtut.', sounds: { form5: 'Donner' } } },
    { name: 'Löwenherz', line: 'Loslassen schickt alles Geblockte als Löwen.', what: 'Er speichert, was er abfängt. Lass los, und ein Löwe aus Licht springt voraus: je mehr gespeichert ist, desto härter trifft er.', sounds: { form2: 'Löwe' } },
  ],
  spiked: [
    {},
    { name: 'Dornröschen', line: 'Wer hineinbeißt, behält einen Stachel.', what: 'Wer hineinbeißt, behält einen Stachel, der drei Sekunden lang wehtut, bis zu drei auf einmal.', lineArena: 'Wer darauf einschlägt, verletzt sich selbst.', arena: 'Wer aus der Nähe darauf einschlägt, verletzt sich selbst.', sounds: { form1: 'ein Stachel steckt' },
      or: { name: 'Harte Nuss', line: 'Bisse nutzen ihn kaum ab.', what: 'Ein geblockter Biss kostet den Schild nicht einmal halb so viel, also hält er viel länger durch.', lineArena: 'Blocken kostet ihn weniger Kraft.', arena: 'Ein geblockter Treffer kostet den Schild ein Drittel weniger Kraft.', sounds: { form5: 'Zähne brechen' } } },
    { name: 'Igel', line: 'Alle paar Blocks fliegen Stacheln als Fächer.', what: 'Jeder sechste geblockte Treffer schießt die Stacheln als Fächer nach vorn.', sounds: { form2: 'Stacheln fliegen' },
      or: { name: 'Dampfkessel', line: 'Je länger oben, desto härter sticht er.', what: 'Solange du ihn hochhältst, laden sich die Stacheln auf, bis zu zwei Sekunden lang. Der Nächste, der ihn trifft, bekommt alles ab.', sounds: { form6: 'geladene Stacheln' } } },
    { name: 'Eiserne Jungfrau', line: 'Ein perfekter Block sperrt den Angreifer ein.', what: 'Ein perfekter Block schließt den Angreifer zwei Sekunden ein. Ein Drittel von dem, was ihm geschieht, trifft auch alle um ihn herum.', lineArena: 'Ein perfekter Block betäubt den Angreifer.', arena: 'Ein perfekter Block verletzt einen Angreifer in der Nähe und betäubt ihn kurz.', sounds: { form3: 'schließt sich', form4: 'öffnet sich' } },
  ],
  tower: [
    {},
    { name: 'Schießscharte', line: 'Erhoben bremst er deine Hiebe nicht mehr.', what: 'Hinter dem erhobenen Schild schlägt deine andere Hand so schnell zu wie ohne ihn.', sounds: { form1: 'Hieb durch die Scharte' },
      or: { name: 'Stehaufmännchen', line: 'Zerbricht er, ist er sofort wieder da.', what: 'Zerbricht er, tritt sofort ein anderer mit gut der halben Stärke an seine Stelle. Der nächste Ersatz ist nach zwanzig Sekunden bereit.', sounds: { form4: 'der Ersatz' } } },
    { name: 'Zugbrücke', line: 'Loslassen kippt ihn auf alle vor dir.', what: 'Halte ihn kurz hoch und lass los: Er kippt vor dir um, und alle, die darunter sind, liegen kurz fest.', sounds: { form2: 'die Brücke fällt' },
      or: { name: 'Räumdienst', line: 'Geh damit los und schieb alle vor dir her.', what: 'Geh mit erhobenem Schild vorwärts, und du schiebst bis zu vier Gegner vor dir her. Die Großen rühren sich nicht.', arena: 'Geh mit erhobenem Schild vorwärts, und du schiebst jeden vor dir her, der nah genug ist.', sounds: { form5: 'schiebt' } } },
    { name: 'Burg', line: 'Erhoben wachsen links und rechts Mauern.', what: 'Halte ihn zwei Sekunden erhoben, und zu beiden Seiten wachsen Mauern. Gehst du weiter, stehen sie noch sechs Sekunden.', arena: 'Halte ihn zwei Sekunden erhoben, und zu beiden Seiten wachsen Mauern. Sie stehen zwei Sekunden.', sounds: { form3: 'Mauern wachsen' } },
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
