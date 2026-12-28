import type { LevelTexts } from '../types';

export const support: LevelTexts = {
  hammer: [
    {},
    { name: 'Nagler', line: 'Fehlschläge setzen Nägel, die festhalten.', what: 'Ein Schlag ins Leere treibt einen Nagel in den Boden. Er hält den Ersten, der drauftritt, 1,2 Sekunden fest. Höchstens drei Nägel.', sounds: { form1: 'ein Nagel sitzt', form2: 'tritt in den Nagel' },
      or: { name: 'Nagelkopf', line: 'Triffst du nur einen, trifft er viel härter.', what: 'Trifft dein Schlag nur einen einzigen Gegner, landet die ganze Wucht viel härter auf ihm.', sounds: { form7: 'Wuchtschlag' } } },
    { name: 'Vorarbeiter', line: 'Schläge wirken hinter Zielen und Mauern.', what: 'Deine Schläge wirken hinter jedem weiter, den sie treffen, und durch eigene Mauern hindurch, ohne sie zu beschädigen.', sounds: { form3: 'kommt dahinter heraus' },
      or: { name: 'Presslufthammer', line: 'Jeder Schlag fällt viel schneller als zuvor.', what: 'Der Hammer schlägt in schneller Folge zu, deutlich flotter als zuvor.', sounds: { mode8: 'Pressluftschlag' } } },
    { name: 'Baumeister', line: 'Jeder fünfte Kill bringt ein goldenes Brett.', lineArena: 'Jeder fünfte Treffer wird zum Goldschlag.', what: 'Jeder fünfte Kill, von dir oder an deinen Mauern, bringt ein Brett. Heb es auf: Es flickt eine Mauer, und dein nächster Schlag schleudert golden eine ganze Reihe weg.', arena: 'Jeder fünfte Treffer macht deinen nächsten Schlag golden: Er reicht viel weiter und schleudert jeden Getroffenen weg.', sounds: { form4: 'ein Brett fällt', form5: 'aufgehoben', form6: 'der goldene Schlag' } },
  ],
  trap: [
    {},
    { name: 'Sprungfeder', line: 'Schleudert den Ersten auf andere dahinter.', lineArena: 'Betäubt den Ersten, der drauftritt.', what: 'Der Erste darauf fliegt in die Luft und landet auf anderen. Nach fünf Sekunden ist sie wieder gespannt.', arena: 'Der Erste darauf kann sich kurz nicht bewegen. Nach fünf Sekunden ist sie wieder gespannt.', sounds: { form1: 'wirft jemanden', form2: 'kommt herunter' },
      or: { name: 'Fangeisen', line: 'Stahlkiefer schnappen hart nach dem Ersten.', what: 'Schwere Stahlkiefer schnappen beim ersten Opfer hart zu, verletzen es schwer und halten es fest. Nach vier Sekunden wieder bereit.', arena: 'Stahlkiefer schnappen nach dem ersten Gegner darauf für Extraschaden und kurzen Halt.', sounds: { form5: 'Kiefer schnappen zu' } } },
    { name: 'Wäscheleine', line: 'Zwei Fallen spannen einen scharfen Draht.', what: 'Jede Falle ist mit der nächsten in der Nähe durch einen Draht verbunden, der jeden schneidet, der ihn überquert.', sounds: { form4: 'der Draht summt' },
      or: { name: 'Selbstschuss', line: 'Schießt Stacheln auf Gegner in der Nähe.', what: 'Die Falle feuert spitze Stahlstacheln auf den nächsten Gegner in der Nähe.', sounds: { form6: 'Stachel fliegt' } } },
    { name: 'Fließband', line: 'Schickt ein Sägeblatt über Draht oder Rand.', what: 'Jede Falle schickt ein Sägeblatt den Draht entlang und zurück, oder um ihren eigenen Rand.', sounds: { form3: 'die Säge beißt' } },
  ],
  defib: [
    {},
    { name: 'Unter Strom', line: 'Geschockte geben Funken an Nachbarn weiter.', lineArena: 'Jeder Schock trifft mit extra Stromstoß.', what: 'Wer einen Schlag bekommen hat, gibt ihn an den Nächsten weiter, den er berührt.', arena: 'Jeder Schock trifft härter mit einem zusätzlichen Stromstoß.', sounds: { form1: 'gibt ihn weiter' },
      or: { name: 'Herzstillstand', line: 'Das erste Ziel bekommt eine volle Ladung.', what: 'Das erste Ziel des Blitzes bekommt eine gewaltige Zusatzladung und bleibt länger betäubt.', arena: 'Der getroffene Gegner bekommt eine harte Zusatzladung.', sounds: { form6: 'volle Ladung' } } },
    { name: 'Alle weg!', line: 'Jeder Schock wirft alle in deiner Nähe weg.', what: 'Jeder Schock wirft zurück, wer nah bei dir steht. Holst du einen Freund zurück, steht er in einem viel größeren.', arena: 'Jeder Schock wirft auch zurück, wer nah bei dir steht.', sounds: { form2: 'wirft zurück' },
      or: { name: 'Schrittmacher', line: 'Der Defibrillator lädt viel schneller auf.', what: 'Dein Defibrillator ist zwischen zwei Schocks viel schneller wieder bereit.', sounds: { form7: 'schnell geladen' } } },
    { name: 'Lazarus-Maschine', line: 'Hinterlässt ein schlagendes, rettendes Herz.', lineArena: 'Hinterlässt ein Herz, das weiterschockt.', what: 'Der Schock hinterlässt 5 Sekunden lang ein Herz, das schlägt und schockt. Alle 30 Sekunden lässt es dir oder einem Freund daneben 1 Leben, statt zu fallen.', arena: 'Der Schock hinterlässt 5 Sekunden lang ein Herz, und jeder Schlag schockt, wer in der Nähe ist.', sounds: { form3: 'das Herz springt an', form4: 'es schlägt', form5: 'es hält jemanden' } },
  ],
  hop: [
    {},
    { name: 'Schutzhelm', line: 'Auf wem du landest, der liegt kurz flach.', lineArena: 'Auf wem du landest, der kann kurz nicht weg.', what: 'Auf wem du landest, der nimmt Schaden und liegt kurz flach.', arena: 'Auf wem du landest, der nimmt Schaden und kann sich kurz nicht bewegen.', sounds: { form1: 'Helm auf Kopf' } },
    { name: 'Gerüst', line: 'Neben deiner Mauer springst du weiter.', what: 'Spring direkt neben deiner eigenen Mauer ab: Du kommst halb so weit mehr und flickst sie ein wenig.', sounds: { form2: 'von der Mauer ab' } },
    { name: 'Doppelsprung', line: 'In der Luft kannst du noch einmal springen.', what: 'Drück in der Luft noch einmal, und du springst ein zweites Mal, in jede Richtung.', sounds: { form3: 'der zweite Sprung' } },
    { name: 'Kranladung', line: 'Der zweite Sprung landet mit Ziegelladung.', what: 'Den zweiten Sprung landest du mit einer Ladung Ziegel. Sie trifft alle um dich und lässt 4 Sekunden lang ein Stück Mauer hinter dir stehen.', sounds: { form4: 'die Ladung kracht herunter' } },
  ],
  wall: [
    {},
    { name: 'Stacheldraht', line: 'Wer daran nagt, verletzt sich.', lineArena: 'Wer sie berührt, verletzt sich.', what: 'Wer daran nagt, verletzt sich, bis die Hälfte seiner Lebenspunkte weg ist.', arena: 'Gegner, die sie berühren, verletzen sich.', sounds: { form1: 'kratzt', form3: 'eine neue Stufe' } },
    { name: 'Verstärkt', line: 'Stücke, die sich berühren, halten zusammen.', what: 'Stücke, die sich berühren, teilen, was sie einstecken. Ein einzelnes fällt früher, eine Reihe hält zusammen.', sounds: { form2: 'ein Balken setzt sich' } },
    { name: 'Tor', line: 'Du und deine Freunde gehen hindurch.', what: 'Du und deine Freunde geht einfach hindurch. Sonst niemand.', sounds: { form5: 'Scharniere' } },
    { name: 'Festung', line: 'Vier Stücke zusammen bekommen einen Schützen.', what: 'Vier Stücke in einer Reihe oder einem Block bekommen einen kleinen Turm mit einem Schützen, der von selbst schießt.', sounds: { form4: 'ein Pfeil' } },
  ],
  medpack: [
    {},
    { name: 'Guter Wurf', line: 'Es fliegt zu Verletzten, heilt aber weniger.', lineArena: 'Es hilft sofort, heilt aber weniger.', what: 'Es fliegt direkt zu einem verletzten Freund vor dir, oder zu dir, wenn es niemand braucht und du unter der Hälfte bist. Es ist etwas weniger drin.', arena: 'Unter der Hälfte deiner Lebenspunkte hilft es sofort, ohne dass du drauftreten musst. Es ist etwas weniger drin.', sounds: { form1: 'geworfen und haftet' } },
    { name: 'Zweite Dosis', line: 'Was zu viel ist, wird zum Schild.', what: 'Was jemand nicht mehr braucht, wird zu einem Schild, der innerhalb von 5 Sekunden verblasst.', sounds: { form2: 'ein Schild' } },
    { name: 'Hausbesuch', line: 'Es rennt zu dem, der es am nötigsten hat.', lineArena: 'Es rennt dir nach, wenn du verletzt bist.', what: 'Ein Päckchen am Boden bekommt Füße und rennt zu dem, der am schwersten verletzt ist.', arena: 'Ein Päckchen am Boden bekommt Füße und rennt dir nach, wenn du verletzt bist.', sounds: { form5: 'kleine Schritte' } },
    { name: 'Feldlazarett', line: 'Ein Zelt heilt alle, die darin stehen.', lineArena: 'Ein Zelt heilt dich und löscht Flammen.', what: 'Es wird 8 Sekunden zum Zelt: Wer drin ist, teilt sich die Heilung und hört auf zu brennen, und Angreifer darin schlafen immer wieder ein.', arena: 'Es wird 8 Sekunden lang zu einem Zelt, das dich heilt, halb so viel, und Flammen löscht.', sounds: { form3: 'klappt auf', form4: 'ruhiger Atem' } },
  ],
  adrenaline: [
    {},
    { name: 'Geteilte Spritze', line: 'Freunde, die du berührst, bekommen es auch.', lineArena: 'Es macht dich noch schneller.', what: 'Freunde, die du dabei berührst, bekommen es für die halbe Zeit. Bist du allein, hält es ein Viertel länger.', arena: 'Es macht dich etwas schneller als vorher.', sounds: { form1: 'ein Freund bekommt es' } },
    { name: 'Überdosis', line: 'Am Ende ist dein Defibrillator bereit.', what: 'Lässt es nach, ist dein Defibrillator wieder bereit und bei jedem Freund, der es hatte, die erste Fähigkeit.', arena: 'Lässt es nach, ist dein Defibrillator wieder bereit.', sounds: { form2: 'tiefes Einatmen' } },
    { name: 'Zweites Leben', line: 'Es hält einen tödlichen Treffer auf.', what: 'Es hält für jeden von euch einen tödlichen Treffer auf und wirft alle ringsum zurück.', sounds: { form3: 'wirft alle zurück' } },
    { name: 'Alarmstufe Rot', line: 'Jeder Kill verlängert es.', lineArena: 'Dein zweites Leben stößt sie härter zurück.', what: 'Jeder Kill von jemandem unter seiner Wirkung verlängert sie für euch alle, um höchstens 3 Sekunden.', arena: 'Das zweite Leben wirft alle um dich noch härter zurück.', sounds: { form4: 'der Monitor piept' } },
  ],
};
