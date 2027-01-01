import type { LevelTexts } from '../types';

export const wires: LevelTexts = {
  monowire: [
    {},
    { name: 'Heißer Tipp', line: 'Die Spitze des Drahts brennt viel heißer.', what: 'Das äußerste Viertel des Drahts glüht weiß: Wen die Spitze trifft, der brennt mehr als um die Hälfte heißer. Halte Abstand.',
      or: { name: 'Schlussstrich', line: 'Er zieht eine Feuerlinie vor dir.', what: 'Jeder Hieb brennt vor dir einen Bogen in den Boden. Eine Sekunde lang zündet er jeden an, der darübersteigt.', sounds: { form1: 'die Linie brennt' } } },
    { name: 'Karussell', line: 'Jeder dritte Hieb geht rings um dich herum.', what: 'Bei jedem dritten Hieb läuft der Draht einmal im Kreis und wieder zurück. Er trifft alle um dich herum zweimal, auch hinter dir.', arena: 'Bei jedem dritten Hieb läuft der Draht einmal im Kreis und wieder zurück. Auch hinter dir ist niemand sicher.', sounds: { mode4: 'rings herum' },
      or: { name: 'Fußfessel', line: 'Der Draht fesselt kurz ihre Beine.', what: 'Er wickelt sich um die Beine aller, die er trifft, und hält sie kurz fest. Danach sind sie eine Weile frei. Bosse reißen sich schneller los.', arena: 'Er wickelt sich um die Beine von jedem, den er trifft, und hält ihn ganz kurz fest.', sounds: { form2: 'um die Beine' } } },
    { name: 'Kernschmelze', line: 'Wer schon brennt, brennt sofort aus.', what: 'Triffst du jemanden, der brennt, tut ein guter Teil des restlichen Feuers sofort weh. Dann ist es aus, und der nächste Hieb zündet ihn wieder an.', sounds: { form3: 'brennt aus' } },
  ],
  twinwire: [
    {},
    { name: 'Heiße Gerüchte', line: 'Das Feuer springt weiter auf andere über.', lineArena: 'Beide Drähte treffen härter.', what: 'Das Feuer springt über größere Lücken, und von jedem, der brennt, gleich auf mehrere andere.', arena: 'Es gibt niemanden, auf den es überspringt, also treffen beide Drähte etwas härter.' },
    { name: 'Finger weg', line: 'Wer dir zu nahe kommt, fängt Feuer.', what: 'Die Drähte glühen um dich herum, solange du sie hältst: Wer dir zu nahe kommt, fängt Feuer, auch von hinten.' },
    { name: 'Mitgefangen', line: 'Jeder vierte Hieb bindet sie aneinander.', lineArena: 'Jeder vierte Hieb trifft viel härter.', what: 'Jeder vierte Hieb bindet alle aneinander, die er trifft. Stirbt einer davon, brennt sich der Draht durch alle anderen.', arena: 'Es gibt niemanden zum Aneinanderbinden, also trifft jeder vierte Hieb viel härter.', sounds: { mode16: 'Hieb, der bindet', form1: 'gebunden', form2: 'der Draht brennt durch' } },
  ],
  longwire: [
    {},
    { name: 'Überschall', line: 'Das Ende des Drahts knallt und betäubt.', what: 'Das Ende des Drahts ist schneller als der Schall: Der Knall tut weh und betäubt alle ringsum.', sounds: { form1: 'der Knall' } },
    { name: 'Lagerfeuer', line: 'Wer verbrennt, lässt ein Feuer zurück.', lineArena: 'Der Draht trifft härter.', what: 'Wo jemand verbrennt, bleibt eine Weile ein Feuer am Boden und zündet alle an, die hindurchlaufen.', arena: 'Dort verbrennt kaum jemand, also trifft der Draht etwas härter.', sounds: { form2: 'ein Lagerfeuer' } },
    { name: 'Leuchtturm', line: 'Jeder vierte Hieb bleibt und dreht sich mit.', what: 'Jeder vierte Hieb bleibt eine Sekunde als glühender Strahl. Er dreht sich dorthin, wo du hinsiehst, und schneidet alle, die er berührt.', sounds: { mode16: 'der Strahl' } },
  ],
};
