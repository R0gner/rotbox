import type { LevelTexts } from '../types';

export const heavy: LevelTexts = {
  bat: [
    {},
    { name: 'Schlagmann', what: 'Wen du wegschlägst, der reißt den Nächsten hinter sich um, für den halben Schaden.', arena: 'Deine Schläge stoßen viel stärker weg.', sounds: { form1: 'einer trifft den anderen' } },
    { name: 'Home Run', what: 'Jeder fünfte Schlag und der erste nach kurzer Pause ist ein Home Run: 2,5-facher Schaden, und der Erste fliegt aus dem Feld.', arena: 'Jeder fünfte Schlag und der erste nach kurzer Pause ist ein Home Run mit anderthalbfachem Schaden.', sounds: { form2: 'fliegt davon', mode1: 'Home Run' } },
    { name: 'Grand Slam', what: 'Ein Home Run schlägt auch einen Ball aus Licht. Er springt zwischen bis zu fünf Gegnern und trifft jedes Mal härter.', sounds: { form3: 'Ball, erster Treffer', form4: 'Ball, zweiter Treffer', form5: 'Ball, dritter Treffer', form6: 'Ball, vierter Treffer', form7: 'Ball, fünfter Treffer' } },
  ],
  sledge: [
    {},
    { name: 'Bodenriss', what: 'Jeder Hieb reißt vor dir den Boden auf. Wer in den nächsten zwei Sekunden darauftritt, stolpert.', sounds: { form1: 'der Boden reißt' } },
    { name: 'Amboss', what: 'Wer betäubt oder in der Luft ist, nimmt 60 % mehr Schaden und bleibt an Ort und Stelle. Deine Risse bereiten das vor.', arena: 'Deine Risse bringen Gegner weiterhin ins Stolpern, und deine Hiebe treffen härter.', sounds: { form2: 'auf dem Amboss' } },
    { name: 'Meteor', what: 'Jeder Treffer heizt den Kopf auf, auf Betäubte doppelt. Nach vier davon ruft dein nächster Hieb einen Meteor dorthin, wo du hinschaust.', sounds: { form3: 'im Anflug', form4: 'Einschlag' } },
  ],
  chainsaw: [
    {},
    { name: 'Festgebissen', what: 'Sie hält bis zu drei Gegner fest, solange du sägst: Sie können weder weg noch beißen. Nur ein Boss reißt sich los.', arena: 'Sie schneidet tiefer und schiebt niemanden mehr aus ihrer Reichweite.' },
    { name: 'Roter Bereich', what: 'Jeder Sieg über einen Gegner dreht sie zwei Sekunden höher, bis zu dreimal: Sie sägt schneller und zieht dich vorwärts. Große Gegner anzusägen hilft auch.', arena: 'Sie schneidet härter als zuvor.', sounds: { form1: 'nächster Gang' } },
    { name: 'Schlachterwalzer', what: 'Im dritten Gang drehst du dich eine Sekunde im Kreis. Sie trifft alle um dich herum und hält fünf davon fest.', arena: 'Sie schneidet noch härter.', sounds: { form2: 'der Walzer beginnt', mode1: 'Walzer' } },
  ],
  ram: [
    {},
    { name: 'Schneepflug', line: 'Du schiebst eine ganze Gruppe vor dir her.', lineArena: 'Du läufst weiter und triffst härter.', what: 'Du schiebst bis zu acht Gegner vor dir her. Am Ende liegen sie auf einem Haufen.', arena: 'Du läufst weiter und triffst härter.', sounds: { form1: 'der Haufen' } },
    { name: 'Abrissbirne', line: 'Rennst du gegen eine Wand, betäubt das alle.', what: 'Rennst du gegen eine Wand, einen Brocken oder einen Boss, bebt der Boden und betäubt alle ringsum.', arena: 'Rennst du gegen eine Wand, bebt der Boden und betäubt Gegner in deiner Nähe.', sounds: { form2: 'Beben' } },
    { name: 'Zweiter Gang', line: 'Noch einmal drücken wechselt die Richtung.', what: 'Drück im Lauf noch einmal, um einmal abzubiegen und in einer anderen Richtung von vorn loszurennen.', sounds: { form3: 'biegt ab' } },
    { name: 'Dampfwalze', line: 'Du rennst länger, und am Ende knallt es.', what: 'Du rennst doppelt so lang und schiebst auch Brocken mit. Am Ende fliegt der ganze Haufen in die Luft.', arena: 'Du rennst doppelt so lang, und am Ende fliegt alles um dich herum in die Luft.', sounds: { form4: 'der Haufen explodiert' } },
  ],
  shockwave: [
    {},
    { name: 'Nachbeben', line: 'Eine zweite, kleinere folgt.', what: 'Einen Moment später folgt eine zweite, kleinere, und zwar dort, wo du dann stehst.', sounds: { form1: 'Nachbeben' } },
    { name: 'Umsturz', line: 'Wer nah steht, fliegt hoch und auf andere.', lineArena: 'Sie reicht weiter und betäubt länger.', what: 'Wer nah bei dir steht, fliegt hoch und fällt auf andere, die dadurch auch verletzt und betäubt werden.', arena: 'Sie reicht weiter und betäubt länger.', sounds: { form2: 'kommt herunter' } },
    { name: 'Verwerfung', line: 'Risse im Boden treffen noch einmal, weit weg.', what: 'Der Boden reißt nach vier Seiten auf. Wer auf einem Riss steht, wird noch einmal getroffen, weit über den Stoß hinaus.', sounds: { form3: 'der Boden reißt auf' } },
    { name: 'Tektonik', line: 'Der Boden bebt weiter, wo du läufst.', what: 'Der Boden bleibt vier Sekunden zerbrochen. Lauf darauf herum: Alle paar Schritte bebt es um dich herum.', sounds: { form4: 'der Boden bricht', form5: 'ein Schritt' } },
  ],
  dash: [
    {},
    { name: 'Windschatten', line: 'Danach triffst du kurz härter.', what: 'Danach triffst du eine halbe Sekunde härter: Schüsse fliegen schneller und durch einen mehr, Klingen reichen weiter.', sounds: { form1: 'Windschatten' } },
    { name: 'Schulter', line: 'Du stößt zur Seite, wer dir im Weg steht.', what: 'Du wirfst zur Seite, wer dir im Weg steht, und betäubst ihn kurz.', arena: 'Du stößt zur Seite, wer dir im Weg steht.', sounds: { form2: 'Rempler' } },
    { name: 'Zugabe', line: 'Ein Kill danach macht ihn sofort bereit.', what: 'Erledigst du binnen einer Sekunde danach jemanden, ist er sofort wieder bereit. Nicht zweimal hintereinander.', sounds: { form3: 'wieder bereit' } },
    { name: 'Nachbild', line: 'Ein Abbild von dir bleibt und kämpft mit.', what: 'Am Start bleibt ein Abbild von dir. Es lockt Angreifer an und wiederholt deine Angriffe mit halber Kraft.', arena: 'Am Start bleibt ein Abbild von dir. Es wiederholt deine Angriffe mit einem Viertel ihrer Kraft.', sounds: { form4: 'das Abbild greift an' } },
  ],
  grenade: [
    {},
    { name: 'Splittergranate', line: 'Splitter fliegen nach allen Seiten.', what: 'Acht Splitter fliegen aus der Explosion nach allen Seiten und treffen, wer für sie zu weit weg war.', sounds: { form1: 'Splitter' } },
    { name: 'Angebrütet', line: 'Der weiteste Wurf explodiert sofort.', what: 'Halte die Taste bis zum weitesten Wurf: Sie fliegt schneller, explodiert sofort bei der Ankunft und reicht weiter.' },
    { name: 'Tasche voll', line: 'Noch einmal tippen wirft eine zweite.', what: 'Tipp direkt nach dem Wurf noch einmal, um eine zweite, kleinere hinterherzuwerfen.', sounds: { form2: 'die zweite' } },
    { name: 'Heilige Granate', line: 'Sie zieht alle heran, bevor sie explodiert.', lineArena: 'Sie schwebt und zählt, bevor sie explodiert.', what: 'Sie schwebt eine Sekunde und zählt bis drei. Jeder Ring zieht Gegner näher heran, bevor sie explodiert.', arena: 'Sie schwebt eine Sekunde und zählt bis drei, bevor sie explodiert.', sounds: { form3: 'eins', form4: 'zwei', form5: 'drei' } },
  ],
};
