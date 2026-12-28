import type { LevelTexts } from '../types';

export const heavy: LevelTexts = {
  bat: [
    {},
    { name: 'Billard', line: 'Wen du triffst, der reißt den Nächsten um.', lineArena: 'Jeder Schlag schleudert sie weit zurück.', what: 'Bis zu vier Getroffene fliegen gegen die Nächsten hinter ihnen und reißen sie um, für den halben Schaden.', arena: 'Jeder Schlag stößt fast doppelt so stark weg.', sounds: { form1: 'einer trifft den anderen' },
      or: { name: 'Zahnlücke', line: 'Wen du triffst, der kann kurz nicht beißen.', lineArena: 'Jeder Treffer hält sie kurz auf.', what: 'Dein Schlag kostet Zähne: Wer getroffen wird, kann zwei Sekunden lang nicht beißen. Bossen wachsen sie viel schneller nach.', arena: 'Jeder Treffer tut etwas mehr weh und hält sie kurz auf.', sounds: { form8: 'ein Zahn fällt' } } },
    { name: 'Home Run', line: 'Jeder fünfte Schlag trifft viel härter.', what: 'Jeder fünfte Schlag ist ein Home Run: viel mehr Schaden, und der Erste fliegt aus dem Feld.', arena: 'Jeder fünfte Schlag ist ein Home Run mit anderthalbfachem Schaden.', sounds: { form2: 'fliegt davon', mode4: 'Home Run' },
      or: { name: 'Stoßzeit', line: 'Je mehr du triffst, desto eher der nächste.', lineArena: 'Triffst du, kommt der nächste Schlag eher.', what: 'Jeder Getroffene lässt deinen nächsten Schlag früher kommen, im Gedränge bis zu anderthalbmal so schnell.', arena: 'Triffst du, kommt dein nächster Schlag um ein Viertel schneller.', sounds: { form9: 'schon der nächste' } } },
    { name: 'Grand Slam', line: 'Jeder fünfte Schlag schickt einen Ball los.', what: 'Jeder fünfte Schlag schickt auch einen Ball aus Licht los. Er springt zwischen bis zu fünf Gegnern und trifft jedes Mal härter.', sounds: { mode16: 'Ball aus Licht', form3: 'Ball, erster Treffer', form4: 'Ball, zweiter Treffer', form5: 'Ball, dritter Treffer', form6: 'Ball, vierter Treffer', form7: 'Ball, fünfter Treffer' } },
  ],
  sledge: [
    {},
    { name: 'Schlagloch', line: 'Jeder Hieb macht eine Stolperfalle.', what: 'Jeder Hieb reißt vor dir den Boden auf. Wer in den nächsten zwei Sekunden darauftritt, stolpert.', sounds: { form1: 'der Boden reißt' },
      or: { name: 'Abschlag', line: 'Jeder Hieb schlägt einen Stein nach vorn.', what: 'Jeder Hieb schlägt auch einen Stein aus dem Boden. Er fliegt geradeaus und durch bis zu vier hindurch.' } },
    { name: 'Nussknacker', line: 'Den Nächsten trifft es viel härter.', lineArena: 'Jeder Hieb trifft härter.', what: 'Wer dir am nächsten steht, nimmt von jedem Hieb 60 % mehr Schaden.', arena: 'Jeder Hieb trifft um ein Viertel härter.', sounds: { form2: 'die Nuss knackt' },
      or: { name: 'Tomatenschlacht', line: 'Wer daran stirbt, zerplatzt über die anderen.', lineArena: 'Jeder Hieb reicht weiter.', what: 'Wer an einem Hieb stirbt, zerplatzt und verletzt alle um sich herum, bis zu viermal pro Hieb.', arena: 'Jeder Hieb reicht um ein Viertel weiter.', sounds: { form5: 'zerplatzt' } } },
    { name: 'Meteor', line: 'Jeder fünfte Hieb ruft einen Meteor.', what: 'Jeder Hieb heizt den Kopf auf. Der fünfte ruft einen Meteor dorthin, wo du hinschaust, und wirft dort alle in die Luft.', arena: 'Jeder Hieb heizt den Kopf auf. Der fünfte ruft einen Meteor dorthin, wo du hinschaust.', sounds: { form3: 'im Anflug', form4: 'Einschlag' } },
  ],
  chainsaw: [
    {},
    { name: 'Festgebissen', line: 'Sie hält fest, wen du ansägst.', lineArena: 'Sie schiebt niemanden mehr weg.', what: 'Sie hält bis zu drei Gegner fest, solange du sägst: Sie können weder weg noch beißen. Nur ein Boss reißt sich los.', arena: 'Sie schneidet tiefer und schiebt niemanden mehr aus ihrer Reichweite.',
      or: { name: 'Langer Lulatsch', line: 'Das Sägeblatt reicht viel weiter.', what: 'Das Blatt ist mehr als anderthalbmal so lang: Du sägst sie an, bevor sie bei dir sind.' } },
    { name: 'Vollgas', line: 'Jeder Sieg lässt sie kurz schneller sägen.', lineArena: 'Jeder Treffer lässt sie kurz schneller sägen.', what: 'Jeder Sieg über einen Gegner lässt sie zwei Sekunden lang fast ein Drittel schneller sägen.', arena: 'Jeder Treffer lässt sie zwei Sekunden lang fast ein Drittel schneller sägen.', sounds: { form1: 'Vollgas' },
      or: { name: 'Kuschelkurs', line: 'Je näher dran, desto tiefer schneidet sie.', what: 'Je näher dir jemand ist, desto mehr Schaden macht sie. An der Spitze des Blatts kommt nichts dazu.', arena: 'Wer nah bei dir ist, nimmt deutlich mehr Schaden als an der Spitze des Blatts.' } },
    { name: 'Schlachterwalzer', line: 'Bei jedem dritten Toten kreist sie um dich.', lineArena: 'Sie schneidet noch tiefer.', what: 'Nach jedem dritten Sieg über einen Gegner kreist sie eine Sekunde um dich und sägt auf allen Seiten.', arena: 'Zwei Blätter, die noch tiefer schneiden.', sounds: { form2: 'der Walzer beginnt', mode16: 'Walzer' } },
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
