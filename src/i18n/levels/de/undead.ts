import type { LevelTexts } from '../types';

export const undead: LevelTexts = {
  wand: [
    {},
    { name: 'Fernblitz', line: 'Je weiter er fliegt, desto härter trifft er.', what: 'Ein Blitz wächst auf seinem Weg. Am Ende seiner Reichweite trifft er fast doppelt so hart wie direkt vor dir.',
      or: { name: 'Angstblitz', line: 'Jeder vierte Blitz jagt einen in die Flucht.', lineArena: 'Jeder vierte Blitz trifft härter und stößt.', what: 'Jeder vierte Blitz jagt dem, den er trifft, Angst ein, und er läuft für einen Moment vor dir davon.', arena: 'Jeder vierte Blitz trifft härter und wirft zurück.', sounds: { mode2: 'Angstblitz', form4: 'Schrei' } } },
    { name: 'Wachsender Fluch', line: 'Jeder Treffer auf denselben tut mehr weh.', lineArena: 'Jeder Blitz trifft härter.', what: 'Jeder Treffer macht den Fluch auf seinem Ziel stärker, bis zu dreimal, und damit alle weiteren Treffer. Nach ein paar Sekunden ohne Treffer vergeht er.', arena: 'Dunkle Blitze, die härter treffen als zuvor.', sounds: { form2: 'Fluch ist vollständig' },
      or: { name: 'Spaltblitz', line: 'Nach einem Treffer teilt sich der Blitz.', what: 'Ein Blitz, der jemanden trifft, teilt sich in zwei schwächere, die sich andere suchen.', sounds: { form5: 'teilt sich' } } },
    { name: 'Knochendirigent', line: 'Jeder sechste Blitz spielt eine Salve Noten.', what: 'Jeder Blitz hinterlässt eine Note in der Luft. Der sechste spielt sie alle, und jede fliegt auf den nächsten Gegner.', sounds: { mode16: 'der sechste Blitz', form10: 'erste Note', form11: 'zweite Note', form12: 'dritte Note', form13: 'vierte Note', form14: 'fünfte Note' } },
  ],
  skullstaff: [
    {},
    { name: 'Klapperer', what: 'Der Schädel beißt alle, an denen er vorbeikommt, ein zweites Mal.', sounds: { form1: 'zweiter Biss' } },
    { name: 'Gefolge', what: 'Wen der Schädel tötet, der schließt sich an: Bis zu drei weitere Schädel fliegen mit.', arena: 'Der Schädel beißt ein zweites Mal, und härter als zuvor.', sounds: { form2: 'schließt sich an' } },
    { name: 'Lichfürst', what: 'Deine Schädel kommen zurück und umkreisen dich, bis zu sechs. Sie beißen, wer zu nah kommt, und dein nächster Schuss schickt alle los.', sounds: { mode3: 'schickt alle los', form3: 'kommt zurück', form5: 'beißt' } },
  ],
  soulstorm: [
    {},
    { name: 'Sog', what: 'Seelen, die niemanden treffen, kommen zurück und umkreisen dich, bis jemand nah genug ist.', sounds: { form1: 'kommt zurück', form2: 'fliegt wieder los' } },
    { name: 'Wehklage', what: 'Vier Seelen im selben Körper bringen ihn zum Schreien. Das verletzt und betäubt alle um ihn herum.', arena: 'Die Seelen treffen härter. Was nicht trifft, kommt weiterhin zu dir zurück.', sounds: { form3: 'Schrei' } },
    { name: 'Auge des Sturms', what: 'Bleib am Abzug, und jeder fünfte Schuss öffnet ein Auge: einen Wirbel, der vorauszieht, Gegner ansaugt und Seelen spuckt.', sounds: { form4: 'das Auge öffnet sich' } },
  ],
  raise: [
    {},
    { name: 'Sargträger', line: 'Dicht beieinander halten sie mehr aus.', what: 'Deine Toten tragen gemeinsam: Jeder, der dicht daneben steht, nimmt jedem Treffer ein Fünftel, bis zu drei.' },
    { name: 'Alte Gewohnheit', line: 'Sie springen, stürmen und spucken wie früher.', what: 'Sie wissen noch, was sie waren: Läufer springen, Brocken stürmen los, Spucker hinterlassen Säurepfützen.', sounds: { form2: 'Läufer springt', form3: 'Brocken stürmt los' } },
    { name: 'Noch einmal', line: 'Wer fällt, steht noch einmal auf.', what: 'Wer fällt, steht noch einmal auf, mit halbem Leben. Platzer platzen beide Male.', sounds: { form1: 'steht wieder auf' } },
    { name: 'König der Gräber', line: 'Noch einmal drücken macht sechs zur Hydra.', what: 'Drück noch einmal, wenn sechs von ihnen stehen: Sie werden zu einer Hydra aus Knochen, die mit sechs Köpfen zugleich beißt.', sounds: { form5: 'wird zur Hydra', form6: 'Hydra beißt' } },
  ],
  claws: [
    {},
    { name: 'Offene Wunden', what: 'Jeder Treffer reißt eine Wunde, die weiterblutet, bis zu fünf je Gegner. Nach zwei Sekunden ohne Treffer schließen sie sich.', arena: 'Gegner bluten nicht, aber jeder Treffer ist härter.' },
    { name: 'Festmahl', what: 'Tötest du jemanden mit fünf Wunden, sind deine nächsten drei Treffer sicher kritisch.', arena: 'Gegner bluten nicht, aber jeder Treffer ist härter.', sounds: { mode1: 'nach dem Festmahl', form1: 'Schluck' } },
    { name: 'Altes Blut', what: 'Nach jedem Treffer wird vergossenes Blut zu einer dritten Kralle, die kurz darauf zuschlägt und doppelt so weit reicht.', sounds: { form2: 'Kralle aus Blut' } },
  ],
  scythe: [
    {},
    { name: 'Ernte', what: 'Jeder Getroffene macht deinen nächsten Schwung um 8 % stärker, höchstens sechs zählen. Am besten gegen viele.' },
    { name: 'Fällig', what: 'Wer nach deinem Schwung weniger als 15 % Leben hat, stirbt. Nur die Großen bleiben verschont.', arena: 'Jeder Treffer ist härter. Gegner werden nicht sofort getötet.', sounds: { form2: 'jemand ist fällig' } },
    { name: 'Letzte Ernte', what: 'Die Seelen der Fälligen bleiben bei dir. Mit acht davon schickt dein nächster Schwung eine Klinge aus Mondlicht um dich herum.', arena: 'Jeder Treffer ist härter. Seelen gibt dir hier niemand.', sounds: { mode1: 'Schwung der letzten Ernte', form3: 'Klinge aus Mondlicht' } },
  ],
  wraith: [
    {},
    { name: 'Kalte Berührung', line: 'Wen du durchquerst, der wird langsamer.', lineArena: 'Du bleibst länger Geist.', what: 'Wen du durchquerst, der ist zwei Sekunden lang um ein Drittel langsamer.', arena: 'Du bleibst länger Geist. Gegner spüren die Kälte nicht.', sounds: { form1: 'kalte Berührung' } },
    { name: 'Sammler', line: 'Wen du durchquerst, der gibt dir Seelen.', lineArena: 'Du bleibst noch länger Geist.', what: 'Durchquerst du Lebende, nimmst du jedem Vierten eine Seele ab. Sie macht deine Erweckten stärker.', arena: 'Du bleibst länger Geist. Gegner behalten ihre Seele.', sounds: { form2: 'Seele genommen' } },
    { name: 'Besessen', line: 'Endet es in einem Gegner, kämpft er für dich.', lineArena: 'Du bleibst noch einmal länger Geist.', what: 'Endet es in einem Gegner, nimmst du ihn mit: Er kämpft fünf Sekunden lang für dich. Klappt nicht bei Bossen.', arena: 'Du bleibst länger Geist. Gegner kannst du nicht mitnehmen.', sounds: { form3: 'besessen' } },
    { name: 'Banshee', line: 'Dein Schrei am Ende jagt sie davon.', lineArena: 'Dein Schrei am Ende betäubt sie kurz.', what: 'Es endet mit einem Schrei: Alle Durchquerten fliehen zwei Sekunden lang. Wer dabei stirbt, gibt eine zweite Seele.', arena: 'Es endet mit einem Schrei, der nahe Gegner kurz betäubt.', sounds: { form4: 'Schrei' } },
  ],
  bats: [
    {},
    { name: 'Blutspur', line: 'Die Fledermäuse beißen alle unter dir.', what: 'Die Fledermäuse beißen alle, über die sie fliegen.', sounds: { form1: 'Biss im Flug' } },
    { name: 'Zerstreut', line: 'Du fliegst als drei Schwärme, die beißen.', what: 'Du fliegst als drei Schwärme nebeneinander, und alle beißen. Nochmal drücken landet beim Schwarm auf der Seite, zu der du schaust.' },
    { name: 'Schlafplatz', line: 'Zwei Fledermäuse bleiben eine Weile bei dir.', what: 'Zwei Fledermäuse bleiben nach der Landung sechs Sekunden bei dir und beißen, wer dir nahe kommt.', sounds: { form2: 'Biss der Begleiter' } },
    { name: 'Hof der Nacht', line: 'Die Fledermäuse bleiben, Kills rufen mehr.', lineArena: 'Zwei Fledermäuse bleiben die ganze Runde.', what: 'Die Fledermäuse bleiben, bis der Kampf vorbei ist. Jeder zehnte Kill ruft eine weitere, bis zu sechs.', arena: 'Zwei Fledermäuse bleiben bei dir, bis die Runde vorbei ist.' },
  ],
  bloodnova: [
    {},
    { name: 'Gerinnsel', line: 'Übriges Leben fängt ganze Treffer ab.', what: 'Leben, für das du keinen Platz hast, gerinnt: bis zu zwei Tropfen, die je einen Treffer ganz abfangen.', arena: 'Leben, für das du keinen Platz hast, gerinnt zu einem Tropfen, der einen Treffer ganz abfängt.', sounds: { form1: 'gerinnt', form2: 'fängt einen Treffer ab' } },
    { name: 'Rote Flut', line: 'In der Blutlache bist du schneller als sie.', what: 'Fünf Sekunden lang bleibt eine Blutlache: Du bist darin um ein Viertel schneller, Gegner um ein Viertel langsamer.' },
    { name: 'Transfusion', line: 'Sie trifft alle ein zweites Mal.', what: 'Ein zweiter Herzschlag zieht und verletzt alle noch einmal. Leben, für das du keinen Platz hast, geht zuerst an Freunde in Reichweite.', sounds: { form3: 'zweiter Herzschlag', form4: 'Leben für einen Freund' } },
    { name: 'Blutmond', line: 'Das Blut der Toten trifft den Nächsten.', lineArena: 'Beide Herzschläge treffen härter.', what: 'Sechs Sekunden lang trifft das Blut aller, die in deiner Nähe sterben, den nächsten Gegner.', arena: 'Beide Herzschläge treffen härter. Blut findet der Mond hier keines.', sounds: { form5: 'der Mond geht auf', form6: 'Blut schlägt zu' } },
  ],
};
