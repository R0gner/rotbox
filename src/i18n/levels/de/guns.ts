import type { LevelTexts } from '../types';

export const guns: LevelTexts = {
  smg: [
    {},
    { name: 'Nähmaschine', line: 'Je länger du feuerst, desto genauer.', what: 'Je länger du abdrückst, desto ruhiger schießt sie: Nach zehn Schuss in Folge streut sie nur noch ein Drittel.', sounds: { mode1: 'ruhig' },
      or: { name: 'Heiße Sohlen', line: 'Im Laufen feuert sie schneller.', what: 'Solange du beim Feuern läufst, schießt sie um ein Drittel schneller. Wer stehen bleibt, hat nichts davon.', sounds: { mode2: 'im Laufen' } } },
    { name: 'B-Seite', line: 'Jedes zweite Nachladen geht sofort.', what: 'Zwei Magazine, mit Klebeband verbunden: Umdrehen geht sofort, nur jedes zweite Nachladen dauert so lange wie sonst.', sounds: { form2: 'umgedreht' },
      or: { name: 'Rasensprenger', line: 'Sie schwenkt von selbst hin und her.', what: 'Beim Feuern schwenkt sie von selbst hin und her und bestreicht einen breiten Streifen vor dir.', sounds: { mode4: 'nach links', mode8: 'nahe der Mitte' } } },
    { name: 'Hornisse', line: 'Jede zehnte Kugel jagt und sticht von selbst.', lineArena: 'Jede zehnte Kugel trifft viel härter.', what: 'Jede zehnte Kugel ist eine Hornisse: Sie schert aus, schwirrt dem Nächsten hinterher und sticht dreimal zu.', arena: 'Jede zehnte Kugel ist eine Hornisse und trifft um die Hälfte härter.', sounds: { mode16: 'Hornisse', form1: 'Stich' } },
  ],
  shotgun: [
    {},
    { name: 'Paukenschlag', line: 'Frisch geladen trifft die erste viel härter.', what: 'Lade sie von leer bis voll: Die erste Patrone trifft dann doppelt so hart.', arena: 'Lade sie von leer bis voll: Die erste Patrone trifft dann um die Hälfte härter.', sounds: { mode1: 'erste Patrone' },
      or: { name: 'Scheunentor', line: 'Der Schrot fliegt viel weiter auseinander.', what: 'Der Lauf ist abgesägt: Der Schrot fliegt viel weiter auseinander und trifft auch, wer danebensteht.' } },
    { name: 'Bananenschale', line: 'Wer getroffen wird, fällt um.', what: 'Wen eine Schrotkugel trifft, der fällt um und bleibt kurz liegen. Bosse beeindruckt das kaum.', sounds: { form1: 'fällt um' },
      or: { name: 'Fernweh', line: 'Jeder Schuss fliegt viel weiter.', what: 'Der Schrot fliegt um zwei Drittel weiter als vorher.' } },
    { name: 'Gewitterfront', line: 'Ein voller Treffer fliegt hinten weiter.', lineArena: 'Vier Läufe mit einem sehr harten Schuss.', what: 'Trifft der meiste Schrot eines Schusses denselben Gegner, donnert es: Hinter ihm fliegen sechs neue Kugeln weiter.', arena: 'Vier kurze Läufe aus blauem Stahl und der härteste Schuss aller Schrotflinten.', sounds: { form2: 'Donner' } },
  ],
  rifle: [
    {},
    { name: 'Freiwild', line: 'Wen du triffst, den trifft alles härter.', lineArena: 'Jeder Schuss trifft härter.', what: 'Wen ein Schuss zuerst trifft, der ist vier Sekunden lang markiert und nimmt von allen ein Fünftel mehr Schaden.', arena: 'Ein Zielfernrohr für weite Schüsse und mehr Wucht hinter jeder Kugel.', sounds: { form5: 'markiert' },
      or: { name: 'Nächster, bitte', line: 'Nach einem Abschuss schießt du schneller.', lineArena: 'Nach einem Treffer schießt du schneller.', what: 'Tötet ein Schuss, wartest du nicht einmal halb so lange auf den nächsten.', arena: 'Trifft ein Schuss, wartest du ein Drittel kürzer auf den nächsten.', sounds: { form8: 'früher bereit' } } },
    { name: 'Lawine', line: 'Mit jedem Durchschlag trifft sie härter.', lineArena: 'Mit Kupferspulen trifft jeder Schuss härter.', what: 'Die Kugel wird mit jedem Gegner, den sie durchschlägt, um ein Viertel stärker, bis zu viermal.', arena: 'Kupferspulen am Lauf: Jeder Schuss trifft deutlich härter als zuvor.', sounds: { form1: 'zweiter Gegner', form2: 'dritter Gegner', form3: 'vierter Gegner' },
      or: { name: 'Ruhepuls', line: 'Kurz warten, dann trifft sie viel härter.', what: 'Ist sie eine halbe Sekunde lang schussbereit, zeigt das ein Licht an der Mündung: Der nächste Schuss trifft doppelt so hart.', arena: 'Ist sie eine halbe Sekunde lang schussbereit, trifft der nächste Schuss um die Hälfte härter.', sounds: { mode4: 'gezielt' } } },
    { name: 'Longinus', line: 'Steh still für einen Strahl übers ganze Feld.', what: 'Bleib kurz stehen: Der nächste Schuss ist ein Strahl über das ganze Feld, und seine Spur reißt gleich darauf noch einmal auf.', arena: 'Bleib kurz stehen, und der nächste Schuss ist ein Strahl über das ganze Feld.', sounds: { mode16: 'Strahl', form7: 'die Spur reißt auf' } },
  ],
  launcher: [
    {},
    { name: 'Flummi', line: 'Granaten ohne Treffer springen weiter.', what: 'Granaten, die niemanden treffen, prallen einmal von Wänden oder vom Boden ab und fliegen noch ein Stück weiter.', sounds: { form1: 'prallt ab' },
      or: { name: 'Kopfnuss', line: 'Wen die Granate berührt, den trifft sie mehr.', what: 'Wen die Granate selbst trifft, der bekommt zur Explosion noch mehr als die Hälfte dazu.', arena: 'Wen die Granate selbst trifft, der bekommt zur Explosion noch fast die Hälfte dazu.', sounds: { form3: 'Volltreffer' } } },
    { name: 'Knallerbsen', line: 'Jede Explosion schleudert vier kleine heraus.', what: 'Jede Explosion schleudert vier kleine Granaten heraus, die kurz danach ringsum hochgehen.',
      or: { name: 'Luftsprung', line: 'Jede Explosion wirft sie in die Luft.', lineArena: 'Jede Explosion betäubt kurz.', what: 'Jede Explosion wirft sie in die Luft, und dort oben können sie nichts tun. Große bleiben am Boden, halten aber an.', arena: 'Jede Explosion betäubt kurz, wer darin steht.', sounds: { form4: 'in die Luft' } } },
    { name: 'Schwarzes Loch', line: 'Jede vierte Granate zieht alle zusammen.', lineArena: 'Jede vierte Explosion ist größer.', what: 'Jede vierte Granate öffnet ein Loch, das alle ringsum zusammenzieht, bevor es explodiert.', arena: 'Jede vierte Granate öffnet ein Loch, aus dem kurz darauf eine größere Explosion kommt.', sounds: { mode16: 'vierte Granate', form2: 'Loch' } },
  ],
  minigun: [
    {},
    { name: 'Scharfe Sache', line: 'Jede Kugel setzt in Brand.', what: 'Jede Kugel setzt den, den sie trifft, für eine Sekunde in Brand.', sounds: { mode1: 'Brandmunition' },
      or: { name: 'Rückwärtsgang', line: 'Feuernd läufst du rückwärts viel schneller.', what: 'Läufst du beim Feuern rückwärts, trägt dich der Rückstoß mit, fast so schnell wie ohne Minigun.', sounds: { mode2: 'rückwärts' } } },
    { name: 'Türsteher', line: 'Jede Kugel schiebt sie zurück.', what: 'Jede Kugel schiebt viel stärker als vorher, also kommt kaum jemand nah heran. Große spüren davon wenig.', arena: 'Jede Kugel schiebt viel stärker als vorher.', sounds: { mode4: 'schwere Kugeln' },
      or: { name: 'Riesentöter', line: 'Je größer der Gegner, desto härter.', what: 'Je größer jemand ist, desto härter trifft jede Kugel, bis fast doppelt so hart.', arena: 'Je mehr Leben jemand höchstens hat, desto härter trifft jede Kugel.', sounds: { mode8: 'Kugeln für Große', form1: 'Großer getroffen' } } },
    { name: 'Hurrikan', line: 'Immer wieder schneidet ein Wirbel ringsum.', what: 'Alle fünfzig Schuss ohne Pause zerschneidet ein Wirbel aus Hülsen alle um dich herum. Nach dem ersten läufst du beim Feuern mit vollem Tempo.', sounds: { mode4: 'schwere Kugeln', mode8: 'Kugeln für Große', form2: 'Hülsenwirbel' } },
  ],
  storm: [
    {},
    { name: 'Hülsenregen', line: 'Sie stolpern über die Hülsen am Boden.', lineArena: 'Er dauert länger und hinterlässt Hülsen.', what: 'Der Sturm übersät den Boden mit Hülsen: Wer darüberläuft, stolpert immer wieder.', arena: 'Ein längerer Sturm, der den Boden mit Hülsen übersät.', sounds: { form1: 'stolpert über Hülsen' } },
    { name: 'Crescendo', line: 'Er feuert immer schneller.', what: 'Der Sturm feuert immer schneller, bis er vorbei ist.' },
    { name: 'Einkesselung', line: 'Er treibt sie dorthin, wohin du schaust.', lineArena: 'Er dauert länger und trifft härter.', what: 'Wer getroffen wird, wird um dich herumgetrieben, dorthin, wo du hinschaust.', arena: 'Ein längerer Sturm, und jede Kugel trifft härter.' },
    { name: 'Großes Finale', line: 'Am Ende fliegen alle Fehlschüsse zurück.', lineArena: 'Er dauert noch länger und trifft noch härter.', what: 'Kugeln, die niemanden treffen, bleiben in der Luft stehen. Nach dem Sturm ist es kurz still, dann fliegen alle zu dir zurück.', arena: 'Der längste Sturm von allen, und jede Kugel trifft härter.', sounds: { form2: 'die Kugeln kommen zurück' } },
  ],
};
