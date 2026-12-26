import type { LevelTexts } from '../types';

export const support: LevelTexts = {
  hammer: [
    {},
    { name: 'Nagler', what: 'Ein Schlag ins Leere treibt einen Nagel in den Boden. Er hält den Ersten, der drauftritt, 1,2 Sekunden fest. Höchstens drei Nägel.', sounds: { form1: 'ein Nagel sitzt', form2: 'tritt in den Nagel' } },
    { name: 'Vorarbeiter', what: 'Deine Schläge wirken hinter jedem weiter, den sie treffen, und durch eigene Mauern hindurch, ohne sie zu beschädigen.', sounds: { form3: 'kommt dahinter heraus' } },
    { name: 'Baumeister', what: 'Jeder zehnte Kill, von dir oder an deinen Mauern, bringt ein Brett. Heb es auf: Es flickt eine Mauer, und dein nächster Schlag schleudert golden eine ganze Reihe weg.', arena: 'Jeder fünfte Treffer macht deinen nächsten Schlag golden: Er reicht viel weiter und schleudert jeden Getroffenen weg.', sounds: { form4: 'ein Brett fällt', form5: 'aufgehoben', form6: 'der goldene Schlag' } },
  ],
  trap: [
    {},
    { name: 'Sprungfeder', what: 'Der Erste darauf fliegt in die Luft und landet auf anderen. Nach fünf Sekunden ist sie wieder gespannt.', arena: 'Der Erste darauf kann sich kurz nicht bewegen. Nach fünf Sekunden ist sie wieder gespannt.', sounds: { form1: 'wirft jemanden', form2: 'kommt herunter' } },
    { name: 'Verdrahtet', what: 'Jede Falle ist mit der nächsten in der Nähe durch einen Draht verbunden, der jeden schneidet, der ihn überquert.', sounds: { form4: 'der Draht summt' } },
    { name: 'Fließband', what: 'Jede Falle schickt ein Sägeblatt den Draht entlang und zurück. Bei einer einzelnen läuft es um ihren Rand.', sounds: { form3: 'die Säge beißt' } },
  ],
  defib: [
    {},
    { name: 'Unter Strom', what: 'Wer einen Schlag bekommen hat, gibt ihn an den Nächsten weiter, den er berührt.', arena: 'Der Blitz ist stärker und reicht weiter.', sounds: { form1: 'gibt ihn weiter' } },
    { name: 'Nachbeben', what: 'Jeder Schock wirft zurück, wer nah bei dir steht. Holst du einen Freund zurück, steht er in einem viel größeren.', arena: 'Jeder Schock wirft auch zurück, wer nah bei dir steht.', sounds: { form2: 'wirft zurück' } },
    { name: 'Lazarus-Maschine', what: 'Der Schock hinterlässt 5 Sekunden lang ein Herz, das schlägt und schockt. Alle 30 Sekunden lässt es dir oder einem Freund daneben 1 Leben, statt zu fallen.', arena: 'Der Schock hinterlässt 5 Sekunden lang ein Herz, und jeder Schlag schockt, wer in der Nähe ist.', sounds: { form3: 'das Herz springt an', form4: 'es schlägt', form5: 'es hält jemanden' } },
  ],
  hop: [
    {},
    { name: 'Schutzhelm', what: 'Auf wem du landest, der nimmt Schaden und liegt kurz flach.', arena: 'Auf wem du landest, der nimmt Schaden und kann sich kurz nicht bewegen.', sounds: { form1: 'Helm auf Kopf' } },
    { name: 'Gerüst', what: 'Spring direkt neben deiner eigenen Mauer ab: Du kommst halb so weit mehr und flickst sie ein wenig.', sounds: { form2: 'von der Mauer ab' } },
    { name: 'Doppelsprung', what: 'Drück in der Luft noch einmal, und du springst ein zweites Mal, in jede Richtung.', sounds: { form3: 'der zweite Sprung' } },
    { name: 'Kranladung', what: 'Den zweiten Sprung landest du mit einer Ladung Ziegel. Sie trifft alle um dich und lässt 4 Sekunden lang ein Stück Mauer hinter dir stehen.', sounds: { form4: 'die Ladung kracht herunter' } },
  ],
  wall: [
    {},
    { name: 'Stacheldraht', what: 'Wer daran nagt, verletzt sich, bis die Hälfte seiner Lebenspunkte weg ist.', arena: 'Gegner, die sie berühren, verletzen sich.', sounds: { form1: 'kratzt', form3: 'eine neue Stufe' } },
    { name: 'Verstärkt', what: 'Stücke, die sich berühren, teilen, was sie einstecken. Ein einzelnes fällt früher, eine Reihe hält zusammen.', sounds: { form2: 'ein Balken setzt sich' } },
    { name: 'Tor', what: 'Du und deine Freunde geht einfach hindurch. Sonst niemand.', sounds: { form5: 'Scharniere' } },
    { name: 'Festung', what: 'Vier Stücke in einer Reihe oder einem Block bekommen einen kleinen Turm mit einem Schützen, der von selbst schießt.', sounds: { form4: 'ein Pfeil' } },
  ],
  medpack: [
    {},
    { name: 'Guter Wurf', what: 'Es fliegt direkt zu einem verletzten Freund vor dir, oder zu dir, wenn es niemand braucht und du unter der Hälfte bist. Es ist etwas weniger drin.', arena: 'Unter der Hälfte deiner Lebenspunkte hilft es sofort, ohne dass du drauftreten musst. Es ist etwas weniger drin.', sounds: { form1: 'geworfen und haftet' } },
    { name: 'Zweite Dosis', what: 'Was jemand nicht mehr braucht, wird zu einem Schild, der innerhalb von 5 Sekunden verblasst.', sounds: { form2: 'ein Schild' } },
    { name: 'Hausbesuch', what: 'Ein Päckchen am Boden bekommt Füße und rennt zu dem, der am schwersten verletzt ist.', arena: 'Ein Päckchen am Boden bekommt Füße und rennt dir nach, wenn du verletzt bist.', sounds: { form5: 'kleine Schritte' } },
    { name: 'Feldlazarett', what: 'Es wird 8 Sekunden zum Zelt: Wer drin ist, teilt sich die Heilung und hört auf zu brennen, und Angreifer darin schlafen immer wieder ein.', arena: 'Es wird 8 Sekunden lang zu einem Zelt, das dich heilt, halb so viel, und Flammen löscht.', sounds: { form3: 'klappt auf', form4: 'ruhiger Atem' } },
  ],
  adrenaline: [
    {},
    { name: 'Geteilte Spritze', what: 'Freunde, die du dabei berührst, bekommen es für die halbe Zeit. Bist du allein, hält es ein Viertel länger.', arena: 'Es macht dich etwas schneller als vorher.', sounds: { form1: 'ein Freund bekommt es' } },
    { name: 'Überdosis', what: 'Lässt es nach, ist dein Defibrillator wieder bereit und bei jedem Freund, der es hatte, die erste Fähigkeit.', arena: 'Lässt es nach, ist dein Defibrillator wieder bereit.', sounds: { form2: 'tiefes Einatmen' } },
    { name: 'Zweites Leben', what: 'Es hält für jeden von euch einen tödlichen Treffer auf und wirft alle ringsum zurück.', sounds: { form3: 'wirft alle zurück' } },
    { name: 'Alarmstufe Rot', what: 'Jeder Kill von jemandem unter seiner Wirkung verlängert sie für euch alle, um höchstens 3 Sekunden.', arena: 'Das zweite Leben wirft alle um dich noch härter zurück.', sounds: { form4: 'der Monitor piept' } },
  ],
};
