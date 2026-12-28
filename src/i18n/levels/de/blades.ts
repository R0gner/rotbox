import type { LevelTexts } from '../types';

export const blades: LevelTexts = {
  machete: [
    {},
    { name: 'Pfadschneider', what: 'Jeder Hieb, der im Vorwärtsgehen trifft, macht dich 5 % schneller, bis zu 20 %.' },
    { name: 'Armab', what: 'Wer unter die Hälfte seiner Lebenspunkte fällt, verliert einen Arm. Seine Bisse tun dann nur noch halb so weh.', arena: 'Deine Hiebe sind schwerer, und jeder Treffer macht dich weiter schneller.', sounds: { form1: 'ein Arm fällt' } },
    { name: 'König des Dschungels', what: 'Bei vollem Tempo springst du mit jedem Hieb nach vorn, und er reicht weiter. Wer steht oder zurückweicht, bleibt am Platz.', sounds: { mode1: 'Sprung' } },
  ],
  katana: [
    {},
    { name: 'Sauberer Schnitt', what: 'Wen du schneidest, der steht kurz still. Dann öffnet sich der Schnitt und tut noch einmal weh.', arena: 'Die Klinge ist schärfer: Jeder Schnitt macht mehr Schaden.', sounds: { form1: 'der Schnitt öffnet sich' } },
    { name: 'Schwertscheide', what: 'Warte 1,5 Sekunden, und der nächste Schnitt wird gezogen: dreimal so weit. Im Vorwärtsgehen trägt er dich ans andere Ende.', sounds: { form2: 'gezogen' } },
    { name: 'Tausend Blüten', what: 'Nach einer Sekunde ist die Klinge bereit. Ein gezogener Schnitt trifft jeden noch einmal für jeden anderen Getroffenen, bis zu sechsmal.', arena: 'Schon nach einer Sekunde ist die Klinge zum Ziehen bereit.', sounds: { form3: 'Blüten fallen' } },
  ],
  shuriken: [
    {},
    { name: 'Zurück zum Absender', what: 'Ein Stern, der zwei Gegner getroffen hat, fliegt zurück in deine Hand und kann noch einmal geworfen werden.', sounds: { form1: 'zurück in der Hand' } },
    { name: 'Sternkarte', what: 'Sterne bleiben am Ende ihres Flugs fünf Sekunden liegen. Wirf an ihnen vorbei, und sie fliegen auf dasselbe Ziel.', sounds: { form2: 'löst sich' } },
    { name: 'Sternbild', what: 'Jeder fünfte Wurf verbindet die letzten Treffer deiner Sterne mit Linien aus Licht. Sie schneiden jeden, der darauf steht.', sounds: { mode1: 'fünfter Wurf', form3: 'eine Linie' } },
  ],
  kunai: [
    {},
    { name: 'Festgenagelt', what: 'Das zweite Kunai im selben Körper nagelt ihn fast eine Sekunde lang am Boden fest.', sounds: { form1: 'festgenagelt' } },
    { name: 'Papiersiegel', what: 'Jedes Kunai trägt ein Siegel. Das dritte im selben Körper zündet sie, und jede Klinge auch, sogar noch stärker.', sounds: { form2: 'ein Siegel zündet' } },
    { name: 'Fliegender Donner', what: 'Deine erste Fähigkeit zündet alle Siegel nacheinander. Verschwinde mit Blick auf einen Versiegelten, und du tauchst hinter ihm auf.', sounds: { form4: 'taucht dahinter auf' } },
  ],
  axe: [
    {},
    { name: 'Spaltaxt', what: 'Sie bleibt liegen, wo sie landet. Lauf darüber, und du hast sie sofort wieder in der Hand.', sounds: { form1: 'aufgehoben' } },
    { name: 'Berserker', what: 'Jede Axt, die dir in der Hand fehlt, macht den nächsten Wurf 15 % härter.', sounds: { mode1: 'eine fehlt', mode2: 'zwei fehlen' } },
    { name: 'Ragnarök', what: 'Deine letzte Axt ist riesig und rollt durch vier Gegner. Wo sie endet, ruft sie alle Äxte zurück in deine Hand.', sounds: { mode3: 'die Riesenaxt', form2: 'fliegt heim' } },
  ],
  fuma: [
    {},
    { name: 'Schwebe', what: 'Er bleibt am weitesten Punkt kurz stehen und zerschneidet alle um sich herum.', sounds: { form1: 'schwebt' } },
    { name: 'Tanz', what: 'Er folgt deinen Schritten: Geh seitwärts, um seine Bahn zu biegen, und führe ihn herum, solange er schwebt.' },
    { name: 'Schwarzer Mond', what: 'Solange er fliegt, kreist sein Schatten um dich und schneidet, wer dir nahe kommt. Fängst du ihn, schlagen beide rundum zu.', sounds: { form3: 'gefangen' } },
  ],
  vanish: [
    {},
    { name: 'Rauchbombe', line: 'Dein Rauch betäubt alle in der Nähe.', lineArena: 'Du bleibst länger verborgen.', what: 'Du verschwindest in einer Rauchwolke, die alle in deiner Nähe betäubt.', arena: 'Du bleibst länger verborgen.', sounds: { form1: 'Rauch' } },
    { name: 'Schritte', line: 'Schleich vorbei, dann triffst du sie alle.', lineArena: 'Du bleibst noch länger verborgen.', what: 'Schleich verborgen an bis zu drei Gegnern vorbei. Dein erster Schlag danach trifft sie alle, wo immer sie sind.', arena: 'Du bleibst noch länger verborgen.', sounds: { form2: 'Schritte', form3: 'aus der Ferne getroffen' } },
    { name: 'Geborgte Zeit', line: 'Ein Kill im Verborgenen hält dich verborgen.', lineArena: 'Länger verborgen und früher wieder bereit.', what: 'Töte aus dem Verborgenen, und du bist eine weitere Sekunde verborgen, höchstens zweimal. Greif an, um früher aufzutauchen.', arena: 'Du bleibst noch länger verborgen und kannst früher wieder verschwinden.', sounds: { form4: 'geborgt' } },
    { name: 'Die Nacht bricht an', line: 'Es wird Nacht, und Klingen treffen härter.', what: 'Wo du verschwindest, wird es Nacht: Niemand darin sieht dich und deine Freunde, und deine Klingen treffen immer wie von hinten.', arena: 'Wo du verschwindest, wird es Nacht: Darin treffen deine Klingen immer wie von hinten.', sounds: { form5: 'die Nacht bricht an' } },
  ],
  clone: [
    {},
    { name: 'Schattenboxen', line: 'Dein Klon schlägt mit, wenn du angreifst.', what: 'Immer wenn du angreifst, schlägt dein Klon mit, mit einem Viertel deines Schadens.', sounds: { form1: 'schlägt mit' } },
    { name: 'Abschiedsgeschenk', line: 'Wenn er platzt, fliegen Wurfsterne heraus.', what: 'Wenn er platzt, fliegen sechs Wurfsterne in alle Richtungen.', sounds: { form2: 'Sterne fliegen' } },
    { name: 'Zwei Orte', line: 'Du kannst zweimal mit ihm tauschen.', what: 'Du kannst zweimal den Platz mit ihm tauschen. Ein Faden zeigt, wo er steht und wie oft es noch geht.' },
    { name: 'Drei Schatten', line: 'Drei Klone auf einmal statt einem.', lineArena: 'Er platzt stärker.', what: 'Drei Klone auf einmal, jeder mit einem Fünftel deines Schadens. Du tauschst mit dem, den du ansiehst.', arena: 'Dein Klon platzt stärker, und ihr könnt weiterhin zweimal die Plätze tauschen.' },
  ],
};
