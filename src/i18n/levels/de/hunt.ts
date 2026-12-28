import type { LevelTexts } from '../types';

export const hunt: LevelTexts = {
  bow: [
    {},
    { name: 'Falkenauge', line: 'Loslassen beim Aufblitzen trifft viel härter.', what: 'Spann ihn ganz und lass los, sobald die Spitze aufblitzt: Dieser Pfeil trifft um die Hälfte härter.', sounds: { mode1: 'perfekter Schuss' },
      or: { name: 'Windläufer', line: 'Spannen macht dich nicht mehr langsamer.', what: 'Du läufst mit voller Geschwindigkeit, während du den Bogen spannst, und jeder Pfeil trifft härter.' } },
    { name: 'Dritter Streich', line: 'Der dritte Pfeil auf einen trifft dreifach.', lineArena: 'Jeder Pfeil trifft härter.', what: 'Pfeile bleiben stecken. Jeder dritte im selben Körper trifft dreimal so hart, auch schnelle Schüsse zählen.', arena: 'Ein dunklerer, härterer Bogen mit Dornen aus Stahl: Jeder Pfeil macht mehr Schaden.', sounds: { form1: 'dritter Pfeil' },
      or: { name: 'Splitterstern', line: 'Jeder Pfeil zerspringt in alle Richtungen.', what: 'Jeder Pfeil zerspringt, wo sein Weg endet, und seine Splitter fliegen in alle Richtungen.', sounds: { form3: 'Pfeil zerspringt' } } },
    { name: 'Wilde Jagd', line: 'Jeder dritte volle Schuss ruft einen Hirsch.', what: 'Jeder dritte voll gespannte Pfeil ruft einen weißen Hirsch. Er läuft mit dem Pfeil mit und wirft alle zur Seite.', sounds: { mode16: 'Schuss, der den Hirsch ruft', form2: 'Hufe des Hirschs' } },
  ],
  crossbow: [
    {},
    { name: 'Harpune', line: 'Reißt den Ersten mit und nagelt ihn fest.', lineArena: 'Jeder Bolzen trifft härter.', what: 'Der Bolzen nimmt den Ersten mit, den er trifft, und nagelt ihn an den Nächsten oder an eine Wand. Beide hängen dort kurz fest.', arena: 'Ein Stahlbolzen mit Widerhaken, der deutlich härter trifft.', sounds: { form1: 'festgenagelt' },
      or: { name: 'Uhrwerk', line: 'Ist viel schneller wieder gespannt.', what: 'Eine Kurbel spannt die Sehne um ein Drittel schneller nach, sodass du viel früher wieder schießt.', sounds: { mode2: 'Uhrwerk' } } },
    { name: 'Stolperdraht', line: 'Bolzen spannen einen Stolperdraht zu dir.', what: 'Jeder Bolzen spannt drei Sekunden lang einen Draht von seinem Treffer zu dir. Wer hineinläuft, stürzt und humpelt.', arena: 'Jeder Bolzen spannt einen Draht zu dir, über den Gegner einmal stolpern.', sounds: { form4: 'Draht gespannt', form2: 'stolpert über den Draht' },
      or: { name: 'Erstes Blut', line: 'Wer unverletzt ist, den trifft er doppelt.', lineArena: 'Wer unverletzt ist, den trifft er härter.', what: 'Ein glänzender Bolzen für den ersten Treffer: Wer noch bei vollem Leben ist, nimmt doppelten Schaden.', arena: 'Wer noch bei vollem Leben ist, nimmt um die Hälfte mehr Schaden.', sounds: { form5: 'Erstes Blut' } } },
    { name: 'Balliste', line: 'Riesenbolzen reißt alle mit und explodiert.', lineArena: 'Riesenbolzen, der beim Aufprall explodiert.', what: 'Für Gedränge gemacht: Ein riesiger Bolzen reißt bis zu sechs mit und explodiert am Ende. Das Spannen dauert etwas länger.', arena: 'Ein riesiger Bolzen, der am Ende explodiert. Das Spannen dauert etwas länger.', sounds: { form3: 'Bolzen explodiert' } },
  ],
  tribow: [
    {},
    { name: 'Kreuzfeuer', line: 'Alle drei Pfeile treffen dasselbe Ziel.', what: 'Die drei Pfeile fliegen nicht mehr auseinander: Sie biegen ein und treffen sich dort, wo dein Ziel steht. Auch bei schnellen Schüssen.',
      or: { name: 'Funkenflug', line: 'Treffer lassen Funken auf Nachbarn springen.', lineArena: 'Jeder Pfeil trifft härter.', what: 'Jeder Pfeiltreffer wirft einen Funken auf einen nahen Gegner weiter, bis zu zweimal pro Pfeil.', arena: 'Drei goldene Pfeile, die härter treffen.', sounds: { mode2: 'Funkenschuss', form3: 'Funke springt' } } },
    { name: 'Bodenfrost', line: 'Jeder Pfeil verlangsamt sein Ziel.', lineArena: 'Jeder Pfeil trifft härter.', what: 'Jeder Pfeil kühlt aus, wen er trifft, und bremst ihn zweieinhalb Sekunden lang.', arena: 'Frostspitzen mit mehr Wucht hinter jedem Pfeil.', sounds: { form1: 'Frosttreffer' },
      or: { name: 'Schaschlik', line: 'Pfeile fliegen durch ganze Reihen.', lineArena: 'Pfeile fliegen viel weiter.', what: 'Schwere Stahlpfeile fliegen weiter und gehen glatt durch alle Gegner in ihrer Bahn.', arena: 'Schwere Stahlpfeile, die viel weiter fliegen.', sounds: { mode8: 'Durchschuss', form4: 'Pfeil durchschlägt' } } },
    { name: 'Himmelsregen', line: 'Voller Zug lässt Pfeile vom Himmel regnen.', what: 'Jeder voll gespannte Schuss geht auch nach oben: Eine Sekunde später fallen neun Pfeile rund ums Ziel. Schnelle Schüsse bleiben, wie sie sind.', sounds: { form2: 'Pfeile von oben' } },
  ],
  leap: [
    {},
    { name: 'Widerhaken', line: 'Wer in die Krähenfüße tritt, humpelt weiter.', lineArena: 'Du lässt mehr Krähenfüße zurück.', what: 'Die Krähenfüße bleiben in den Füßen stecken: Wer hineingetreten ist, humpelt noch zwei Sekunden weiter.', arena: 'Mehr Krähenfüße dort, wo du abgesprungen bist.' },
    { name: 'Abschiedsgruß', line: 'Ein Pfeil fliegt von selbst auf den Nächsten.', what: 'Während du in der Luft bist, fliegt von selbst ein Pfeil auf den Nächsten.', sounds: { form1: 'Pfeil in der Luft' } },
    { name: 'Köder', line: 'Du lässt einen Köder fallen, der sie ablenkt.', lineArena: 'Mehr Krähenfüße und ein stärkerer Pfeil.', what: 'Du lässt ein Stück Fleisch zwischen den Krähenfüßen liegen. Zwei Sekunden lang wollen sie lieber das als dich.', arena: 'Mehr Krähenfüße an der Absprungstelle und ein Pfeil, der härter trifft.', sounds: { form2: 'Köder' } },
    { name: 'Eulenflug', line: 'Du gleitest und schießt dabei Pfeile.', what: 'Du gleitest in doppelter Zeit an dieselbe Stelle. Dreh dich in der Luft: Fünf Pfeile fliegen dorthin, wohin du zielst.' },
  ],
  sic: [
    {},
    { name: 'Braver Hund', line: 'Er holt Münzen, wenn niemand da ist.', lineArena: 'Ein stärkerer Hund.', what: 'Gibt es niemanden zu beißen, läuft der Hund zu Münzen in deiner Nähe. Sie fliegen zu dir und heilen dich, als wärst du selbst hingelaufen.', arena: 'Ein stärkerer Hund mit rotem Halstuch.', sounds: { form1: 'bringt Münzen' } },
    { name: 'Sehnenbiss', line: 'Wen er beißt, der humpelt für immer.', lineArena: 'Ein noch stärkerer Hund.', what: 'Wen der Hund einmal gebissen hat, der humpelt von da an für immer. Die Großen humpeln weniger.', arena: 'Ein stärkerer Hund mit Stachelhalsband.', sounds: { form2: 'fängt an zu humpeln' } },
    { name: 'Ruf des Rudels', line: 'Zwei Geisterwölfe kommen mit und beißen.', what: 'Zwei Geisterwölfe kommen mit und springen alle an, die neben der Beute stehen. Danach sind sie wieder fort.', arena: 'Zwei Geisterwölfe kommen mit und springen denselben Gegner an.', sounds: { form3: 'Rudel heult' } },
    { name: 'Zerberus', line: 'Drei Köpfe beißen drei auf einmal.', lineArena: 'Drei Köpfe beißen zugleich.', what: 'Drei Köpfe halten drei zugleich fest und speien Feuer auf einen vierten. Ist nur einer da, beißen alle drei zu.', arena: 'Drei Köpfe, die alle denselben Gegner beißen.', sounds: { form4: 'speit Feuer' } },
  ],
  roll: [
    {},
    { name: 'Fliegender Start', line: 'Du stehst sofort auf und läufst schneller.', what: 'Du stehst sofort wieder und läufst nach jeder Rolle eine Sekunde lang etwas schneller.', sounds: { form1: 'läuft los' } },
    { name: 'Haarscharf', line: 'Nach knappem Ausweichen triffst du kritisch.', what: 'Verfehlt dich etwas knapp, während du rollst, ist dein nächster Schuss oder Hieb in den zweieinhalb Sekunden danach kritisch.', sounds: { form2: 'knapp verfehlt' } },
    { name: 'Alle Neune', line: 'Wen du anrollst, der fällt um.', lineArena: 'Wen du anrollst, der fliegt zurück.', what: 'Wen du anrollst, der fällt um wie ein Kegel und bleibt kurz liegen.', arena: 'Rollst du in einen Gegner, fliegt er zurück und taumelt.', sounds: { form3: 'umgekegelt' } },
    { name: 'Kanonenkugel', line: 'Roll nach einem Treffer weiter zum Nächsten.', lineArena: 'Roll nach einem Treffer gleich wieder weg.', what: 'Nach einem Treffer zeigt ein Ring den Nächsten: Roll noch einmal, und du prallst dorthin, bis zu viermal und immer härter. Sonst ist Schluss.', arena: 'Nach einem Treffer zeigt ein Ring eine Stelle weg vom Gegner: Roll noch einmal, und du prallst einmal dorthin.', sounds: { form4: 'prallt weiter' } },
  ],
};
