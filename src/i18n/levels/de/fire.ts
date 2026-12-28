import type { LevelTexts } from '../types';

export const fire: LevelTexts = {
  flamer: [
    {},
    { name: 'Rückzündung', what: 'Wer brennend stirbt, während du ihn hältst, geht in Flammen auf und zündet alle ringsum an.', arena: 'Er brennt heißer.', sounds: { form1: 'geht in Flammen auf' } },
    { name: 'Blaue Flamme', what: 'Eine Sekunde auf demselben Gegner macht die Flamme blau: Sie reicht weiter und trifft 60 % härter. Gut gegen die Großen.', arena: 'Nach einer Sekunde Dauerfeuer wird die Flamme blau: Sie reicht weiter und trifft 60 % härter.', sounds: { mode1: 'blaue Flamme' } },
    { name: 'Drachenlunge', what: 'Feuerst du ohne Pause so viele Schüsse, wie in den Tank passen, läuft eine breite Feuerwand voraus, durch alle hindurch.', sounds: { form2: 'Feuerwand' } },
  ],
  torch: [
    {},
    { name: 'Pech', what: 'Beim Gehen fallen brennende Tropfen herab: Wer dir folgt, läuft durch kleine Feuer.', sounds: { form1: 'ein Tropfen' } },
    { name: 'Feuerspucker', what: 'Bei jedem fünften Schlag spuckst du Feuer, mehr als doppelt so weit, wie die Fackel reicht.', sounds: { form2: 'Feueratem', mode1: 'Schlag vor dem Atem' } },
    { name: 'Phönixfeder', what: 'Töte fünf brennende Gegner in vier Sekunden, und ein Feuervogel umkreist dich einmal und verbrennt, was er berührt.', arena: 'Sie brennt heißer.', sounds: { form3: 'der Vogel steigt auf' } },
  ],
  flaregun: [
    {},
    { name: 'Signal', what: 'Die Leuchtkugel bleibt kurz in der Luft stehen und lockt Gegner zu sich, weg von dir.', arena: 'Sie brennt heißer.', sounds: { form1: 'die Leuchtkugel pfeift' } },
    { name: 'Festbeleuchtung', what: 'Sie erhellt drei Sekunden lang den Boden. Wer im Licht steht, nimmt 15 % mehr Schaden, auch von deinen Freunden.', arena: 'Sie brennt heißer.', sounds: { form2: 'das Licht geht an' } },
    { name: 'Feuerbefehl', what: 'Zwei Leuchtkugeln dicht beieinander rufen fünf Granaten von außerhalb des Feldes.', sounds: { form3: 'der Funkspruch', form4: 'eine Granate fällt', form5: 'Einschlag' } },
  ],
  sprayer: [
    {},
    { name: 'Klebrige Mischung', what: 'Sie macht Gegner nass von Brennstoff. Sie brennen doppelt so lange, egal, wer sie anzündet.', arena: 'Sie brennt heißer.' },
    { name: 'Überdruck', what: 'Eine Sekunde Pause baut Druck auf: Dann beginnt sie mit einem Strahl, der doppelt so weit reicht.', sounds: { mode1: 'Strahl' } },
    { name: 'Höllenhund', what: 'Drei Strahlen auf einmal. Sie drehen sich von selbst zu Gegnern, zuerst zu nassen.', arena: 'Drei Strahlen auf einmal, die sich von selbst zu Gegnern drehen.' },
  ],
  molotov: [
    {},
    { name: 'Hausmischung', what: 'Feuerlachen, die sich berühren, werden zu einer größeren, die um die Hälfte länger brennt.', sounds: { form1: 'Lachen verbinden sich' } },
    { name: 'Cocktailstunde', what: 'Deine Flaschen wechseln sich ab: Feuer, Teer, der Gegner festhält, und Schnaps, der explodiert. Teer, der auf Feuer trifft, brennt.', sounds: { form2: 'Teer', form3: 'Schnaps' } },
    { name: 'Letzte Runde', what: 'Jede dritte Flasche ist eine ganze Kiste: Sechs davon zerplatzen hintereinander, von dir weg.', sounds: { form4: 'eine aus der Kiste' } },
  ],
  dragon: [
    {},
    { name: 'Jungdrache', what: 'Zwei Feuerbälle kreisen umeinander und treffen doppelt so breit.' },
    { name: 'Drachenhort', what: 'Wer im Feuer stirbt, das sie hinterlässt, gibt einen Schuss zurück. In der Menge wird sie kaum leer.', arena: 'Sie brennt heißer.', sounds: { form1: 'ein Schuss kommt zurück' } },
    { name: 'Uralter', what: 'Jeder sechste Schuss ist der Drache selbst: Er windet sich zwei Sekunden lang von Gegner zu Gegner und hinterlässt Feuer.', sounds: { form2: 'der Drache' } },
  ],
  firedash: [
    {},
    { name: 'Raketenstiefel', line: 'Er beginnt mit einer Explosion um dich.', what: 'Du startest mit einer kleinen Explosion, die alle um dich herum wegstößt und verbrennt.' },
    { name: 'Feuerkreis', line: 'Schließ einen Kreis, und alle darin brennen.', what: 'Deine Füße brennen noch kurz weiter. Schließt du mit deiner Spur einen Kreis, brennen alle darin.', sounds: { form1: 'der Kreis schließt sich' } },
    { name: 'Rauchvorhang', line: 'Deine Spur raucht und bremst sie.', what: 'Deine Spur raucht: Sie bremst alle, die dir folgen, und verschluckt Säure.', arena: 'Deine Spur raucht und bremst alle, die dir folgen.', sounds: { form2: 'Rauch' } },
    { name: 'Komet', line: 'Du kannst lenken, und die Spur explodiert.', what: 'Lenke, um deinen Sprint zu krümmen. Gleich danach explodiert die Spur von Anfang bis Ende.', sounds: { form3: 'die Spur explodiert' } },
  ],
  inferno: [
    {},
    { name: 'Zunder', line: 'Wer schon brennt, trägt es weiter.', lineArena: 'Es lädt schneller auf und trifft härter.', what: 'Es reicht für jeden weiter, der ringsum schon brennt: Zünde sie vorher an.', arena: 'Es lädt schneller auf und trifft härter.', sounds: { form1: 'es fängt Feuer' } },
    { name: 'Feuersturm', line: 'Der Ring kommt zurück und zieht sie heran.', lineArena: 'Der Ring kommt zurück und verletzt erneut.', what: 'Der Ring kommt zurück und zieht Gegner zur Mitte, ins Feuer.', arena: 'Der Ring kommt zurück und verletzt noch einmal.', sounds: { form2: 'der Ring kommt zurück' } },
    { name: 'Asche', line: 'Tote werden zu Asche und versperren den Weg.', lineArena: 'Es lädt noch schneller und trifft härter.', what: 'Wer darin stirbt, wird zu Asche und steht den anderen drei Sekunden lang im Weg. Du gehst hindurch.', arena: 'Es lädt schneller auf und trifft härter.', sounds: { form3: 'wird zu Asche' } },
    { name: 'Sonnenaufgang', line: 'Eine Sonne schießt auf alle, die brennen.', what: 'Eine kleine Sonne steht fünf Sekunden lang über dir und wirft Strahlen auf alle, die brennen.', sounds: { form4: 'die Sonne geht auf', form5: 'ein Strahl' } },
  ],
};
