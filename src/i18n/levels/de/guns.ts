import type { LevelTexts } from '../types';

export const guns: LevelTexts = {
  smg: [
    {},
    { name: 'Nähmaschine', what: 'Je länger du abdrückst, desto ruhiger schießt sie: Nach zehn Schuss in Folge streut sie nur noch ein Drittel.', sounds: { mode1: 'ruhig' } },
    { name: 'Doppelmagazin', what: 'Lade nach, bevor das Magazin leer ist: Bis zu zehn der übrigen Kugeln kommen danach paarweise aus dem Lauf.', sounds: { mode2: 'paarweise', mode3: 'paarweise und ruhig' } },
    { name: 'Hornisse', what: 'Jede zehnte Kugel ist eine Hornisse: Sie schert aus, schwirrt dem Nächsten hinterher und sticht dreimal zu.', arena: 'Jede zehnte Kugel ist eine Hornisse und trifft um die Hälfte härter.', sounds: { mode4: 'Hornisse', form1: 'Stich' } },
  ],
  shotgun: [
    {},
    { name: 'Doppelschlag', what: 'Lade sie von leer bis voll: Die erste Patrone trifft dann doppelt so hart und wirft dich einen Schritt zurück.', arena: 'Lade sie von leer bis voll: Die erste Patrone trifft dann um die Hälfte härter und wirft dich einen Schritt zurück.', sounds: { mode1: 'erste Patrone' } },
    { name: 'Rammbock', what: 'Wer gegen eine Wand, ein Fass oder einen anderen Gegner fliegt, wird noch einmal verletzt und bleibt kurz liegen.', sounds: { form1: 'Aufprall' } },
    { name: 'Gewitterfront', what: 'Treffen fünf Schrotkugeln eines Schusses denselben Gegner, donnert es: Hinter ihm fliegen sechs neue weiter.', arena: 'Vier kurze Läufe aus blauem Stahl und der härteste Schuss aller Schrotflinten.', sounds: { form2: 'Donner' } },
  ],
  rifle: [
    {},
    { name: 'Späher', what: 'Wen ein Schuss zuerst trifft, der ist vier Sekunden lang markiert und nimmt von allen ein Fünftel mehr Schaden.', arena: 'Ein Zielfernrohr für weite Schüsse und mehr Wucht hinter jeder Kugel.', sounds: { form5: 'markiert' } },
    { name: 'Durchschlag', what: 'Die Kugel wird mit jedem Gegner, den sie durchschlägt, um ein Viertel stärker, bis zu viermal.', sounds: { form1: 'zweiter Gegner', form2: 'dritter Gegner', form3: 'vierter Gegner' } },
    { name: 'Longinus', what: 'Bleib kurz stehen: Der nächste Schuss ist ein Strahl über das ganze Feld, und seine Spur reißt gleich darauf noch einmal auf.', arena: 'Bleib kurz stehen, und der nächste Schuss ist ein Strahl über das ganze Feld.', sounds: { mode1: 'Strahl', form7: 'die Spur reißt auf' } },
  ],
  launcher: [
    {},
    { name: 'Abpraller', what: 'Granaten, die niemanden treffen, prallen einmal von Wänden oder vom Boden ab und fliegen noch ein Stück weiter.', sounds: { form1: 'prallt ab' } },
    { name: 'Streubomben', what: 'Jede Explosion schleudert vier kleine Granaten heraus, die kurz danach ringsum hochgehen.' },
    { name: 'Schwarzes Loch', what: 'Jede vierte Granate öffnet ein Loch, das alle ringsum zusammenzieht, bevor es explodiert.', arena: 'Jede vierte Granate öffnet ein Loch, aus dem kurz darauf eine größere Explosion kommt.', sounds: { mode4: 'vierte Granate', form2: 'Loch' } },
  ],
  minigun: [
    {},
    { name: 'Heiße Läufe', what: 'Nach anderthalb Sekunden Dauerfeuer glühen die Läufe, und ab dann setzt jede Kugel in Brand.', arena: 'Nach anderthalb Sekunden Dauerfeuer glühen die Läufe und ziehen rote Leuchtspuren.', sounds: { mode1: 'Läufe glühen' } },
    { name: 'Bollwerk aus Blei', what: 'Solange du feuerst, holst du Säure, die dir von vorn entgegenfliegt, aus der Luft.', arena: 'Panzerplatten neben den Läufen und mehr Wucht hinter jeder Kugel.', sounds: { form1: 'Säure abgeschossen' } },
    { name: 'Hurrikan', what: 'Alle fünfzig Schuss ohne Pause zerschneidet ein Wirbel aus Hülsen alle um dich herum. Nach dem ersten läufst du beim Feuern mit vollem Tempo.', sounds: { form2: 'Hülsenwirbel' } },
  ],
  storm: [
    {},
    { name: 'Hülsenregen', line: 'Sie stolpern über die Hülsen am Boden.', lineArena: 'Er dauert länger und hinterlässt Hülsen.', what: 'Der Sturm übersät den Boden mit Hülsen: Wer darüberläuft, stolpert immer wieder.', arena: 'Ein längerer Sturm, der den Boden mit Hülsen übersät.', sounds: { form1: 'stolpert über Hülsen' } },
    { name: 'Crescendo', line: 'Er feuert immer schneller.', what: 'Der Sturm feuert immer schneller, bis er vorbei ist.' },
    { name: 'Einkesselung', line: 'Er treibt sie dorthin, wohin du schaust.', lineArena: 'Er dauert länger und trifft härter.', what: 'Wer getroffen wird, wird um dich herumgetrieben, dorthin, wo du hinschaust.', arena: 'Ein längerer Sturm, und jede Kugel trifft härter.' },
    { name: 'Großes Finale', line: 'Am Ende fliegen alle Fehlschüsse zurück.', lineArena: 'Er dauert noch länger und trifft noch härter.', what: 'Kugeln, die niemanden treffen, bleiben in der Luft stehen. Nach dem Sturm ist es kurz still, dann fliegen alle zu dir zurück.', arena: 'Der längste Sturm von allen, und jede Kugel trifft härter.', sounds: { form2: 'die Kugeln kommen zurück' } },
  ],
};
