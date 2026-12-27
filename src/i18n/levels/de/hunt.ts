import type { LevelTexts } from '../types';

export const hunt: LevelTexts = {
  bow: [
    {},
    { name: 'Volltreffer', what: 'Spann ihn ganz und lass los, sobald die Spitze aufblitzt: Der Schuss trifft um ein Viertel härter und geht durch alle hindurch.', sounds: { mode1: 'perfekter Schuss' },
      or: { name: 'Leichtfuß', what: 'Spannen macht dich nicht mehr langsamer, und nach ein paar Schritten fliegt der Pfeil schneller und weiter und trifft härter.', sounds: { mode2: 'Schuss im Lauf' } } },
    { name: 'Nadelkissen', what: 'Pfeile bleiben stecken, auch die schneller Schüsse. Der dritte oder ein Biss des Hundes reißt alle heraus, und jeder tut noch einmal weh.', arena: 'Ein dunklerer, härterer Bogen mit Dornen aus Stahl: Jeder Pfeil macht mehr Schaden, ob schnell oder voll gespannt.', sounds: { form1: 'Pfeile herausgerissen' },
      or: { name: 'Splitterholz', what: 'Ein voll gespannter Pfeil zerbirst, wo sein Weg endet, und seine Splitter fliegen in alle Richtungen.', sounds: { form3: 'Pfeil zerbirst' } } },
    { name: 'Wilde Jagd', what: 'Ein perfekter Schuss, mit Leichtfuß jeder dritte voll gespannte, ruft einen weißen Hirsch. Er läuft mit dem Pfeil mit und wirft alle zur Seite.', ways: ['Ein perfekter Schuss, losgelassen beim Aufblitzen, ruft einen weißen Hirsch. Er läuft mit dem Pfeil mit und wirft alle zur Seite.', 'Jeder dritte voll gespannte Schuss ruft einen weißen Hirsch. Er läuft mit dem Pfeil mit und wirft alle zur Seite.'], sounds: { mode16: 'Schuss, der den Hirsch ruft', form2: 'Hufe des Hirschs' } },
  ],
  crossbow: [
    {},
    { name: 'Harpune', what: 'Der Bolzen nimmt den Ersten mit, den er trifft, und nagelt ihn an den Nächsten oder an eine Wand. Beide hängen dort kurz fest.', arena: 'Ein Stahlbolzen mit Widerhaken, der deutlich härter trifft.', sounds: { form1: 'festgenagelt' } },
    { name: 'Stolperdraht', what: 'Drei Sekunden lang spannt sich ein Draht vom Festgenagelten zu dir, wohin du auch gehst. Wer hineinläuft, stürzt und humpelt.', arena: 'Ein Bolzen, der noch härter trifft, aufgezogen mit Stahldraht.', sounds: { form4: 'Draht gespannt', form2: 'stolpert über den Draht' } },
    { name: 'Balliste', what: 'Für Gedränge gemacht: Ein riesiger Bolzen reißt bis zu sechs mit und explodiert am Ende. Das Spannen dauert etwas länger.', arena: 'Ein riesiger Bolzen, der am Ende explodiert und einen Stolperdraht zurücklässt. Das Spannen dauert etwas länger.', sounds: { form3: 'Bolzen explodiert' } },
  ],
  tribow: [
    {},
    { name: 'Kreuzfeuer', what: 'Die drei Pfeile fliegen nicht mehr auseinander: Sie treffen sich genau dort, wo dein Ziel steht. Das gilt auch für schnelle Schüsse.' },
    { name: 'Elemente', what: 'Ein Pfeil friert, einer brennt, einer ist ein Funke. Zwei verschiedene im selben Körper machen fast ein Drittel mehr Schaden.', arena: 'Frost, Feuer und Funken an den Pfeilspitzen und mehr Wucht hinter jedem Pfeil.', sounds: { form1: 'zwei Elemente' } },
    { name: 'Himmelsregen', what: 'Jeder voll gespannte Schuss geht auch nach oben: Eine Sekunde später fallen neun Pfeile rund ums Ziel. Schnelle Schüsse bleiben, wie sie sind.', sounds: { form2: 'Pfeile von oben' } },
  ],
  leap: [
    {},
    { name: 'Widerhaken', what: 'Die Krähenfüße bleiben in den Füßen stecken: Wer hineingetreten ist, humpelt noch zwei Sekunden weiter.', arena: 'Mehr Krähenfüße dort, wo du abgesprungen bist.' },
    { name: 'Abschiedsgruß', what: 'Während du in der Luft bist, fliegt von selbst ein Pfeil auf den Nächsten.', sounds: { form1: 'Pfeil in der Luft' } },
    { name: 'Köder', what: 'Du lässt ein Stück Fleisch zwischen den Krähenfüßen liegen. Zwei Sekunden lang wollen sie lieber das als dich.', arena: 'Mehr Krähenfüße an der Absprungstelle und ein Pfeil, der härter trifft.', sounds: { form2: 'Köder' } },
    { name: 'Eulenflug', what: 'Du gleitest in doppelter Zeit an dieselbe Stelle. Dreh dich in der Luft: Fünf Pfeile fliegen dorthin, wohin du zielst.' },
  ],
  sic: [
    {},
    { name: 'Braver Hund', what: 'Gibt es niemanden zu beißen, läuft der Hund zu Münzen in deiner Nähe. Sie fliegen zu dir und heilen dich, als wärst du selbst hingelaufen.', arena: 'Ein stärkerer Hund mit rotem Halstuch.', sounds: { form1: 'bringt Münzen' } },
    { name: 'Sehnenbiss', what: 'Wen der Hund einmal gebissen hat, der humpelt von da an für immer. Die Großen humpeln weniger.', arena: 'Ein stärkerer Hund mit Stachelhalsband.', sounds: { form2: 'fängt an zu humpeln' } },
    { name: 'Ruf des Rudels', what: 'Zwei Geisterwölfe kommen mit und springen alle an, die neben der Beute stehen. Danach sind sie wieder fort.', arena: 'Zwei Geisterwölfe kommen mit und springen denselben Gegner an.', sounds: { form3: 'Rudel heult' } },
    { name: 'Zerberus', what: 'Drei Köpfe halten drei zugleich fest und speien Feuer auf einen vierten. Ist nur einer da, beißen alle drei zu.', arena: 'Drei Köpfe, die alle denselben Gegner beißen.', sounds: { form4: 'speit Feuer' } },
  ],
  roll: [
    {},
    { name: 'Fliegender Start', what: 'Du stehst sofort wieder und läufst nach jeder Rolle eine Sekunde lang etwas schneller.', sounds: { form1: 'läuft los' } },
    { name: 'Haarscharf', what: 'Verfehlt dich etwas knapp, während du rollst, ist dein nächster Schuss oder Hieb in den zweieinhalb Sekunden danach kritisch.', sounds: { form2: 'knapp verfehlt' } },
    { name: 'Alle Neune', what: 'Wen du anrollst, der fällt um wie ein Kegel und bleibt kurz liegen.', arena: 'Rollst du in einen Gegner, fliegt er zurück und taumelt.', sounds: { form3: 'umgekegelt' } },
    { name: 'Kanonenkugel', what: 'Nach einem Treffer zeigt ein Ring den Nächsten: Roll noch einmal, und du prallst dorthin, bis zu viermal und immer härter. Sonst ist Schluss.', arena: 'Nach einem Treffer zeigt ein Ring eine Stelle weg vom Gegner: Roll noch einmal, und du prallst einmal dorthin.', sounds: { form4: 'prallt weiter' } },
  ],
};
