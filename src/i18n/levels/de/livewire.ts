import type { LevelTexts } from '../types';

export const livewire: LevelTexts = {
  swing: [
    { sounds: { form1: 'weiter zum nächsten Mast', form2: 'lässt los', form3: 'kehrt an einer Wand um' } },
    { name: 'Heißer Draht', line: 'Der Draht zündet an, wen er überstreicht.', what: 'Der Draht zwischen dir und dem Mast glüht: Wen er überstreicht, der fängt Feuer.' },
    { name: 'Großer Abgang', line: 'Du fliegst weiter und landest mit Knall.', what: 'Lässt du los, fliegst du weiter, und der Draht knallt einmal um dich herum: Er verletzt alle in der Nähe, stößt sie weg und zündet sie an.', sounds: { form4: 'der Knall' } },
    { name: 'Abrissbirne', line: 'Du wirfst um, wer dir im Weg steht.', what: 'Wer dir beim Schwingen im Weg steht, wird getroffen, fliegt zur Seite und liegt kurz da. Bosse bleiben stehen.', arena: 'Wer dir beim Schwingen im Weg steht, wird getroffen, fliegt zur Seite und ist kurz betäubt.', sounds: { form5: 'wirft jemanden um' } },
    { name: 'Feuerring', line: 'Eine ganze Runde setzt den Ring in Brand.', what: 'Schwinge einmal ganz um einen Mast, und sein Ring brennt drei Sekunden lang. Er zündet an, wer hineintritt, aber nie dich und deine Freunde.', arena: 'Schwinge einmal ganz um einen Mast, und sein Ring brennt drei Sekunden lang. Er zündet an, wer hineintritt, aber nie dich.', sounds: { form6: 'der Ring brennt' } },
  ],
  pylon: [
    {},
    { name: 'Nachglühen', line: 'Nach dem Ring bleibst du kurz schnell.', what: 'Wer einen Ring verlässt, greift noch eine Sekunde lang schneller an und lädt schneller.' },
    { name: 'Stolperdraht', line: 'Ein heißer Draht verbindet nahe Masten.', what: 'Wo sich die Ringe zweier deiner Masten berühren, läuft ein heißer Draht dazwischen: Wer hindurchgeht, fängt Feuer.' },
    { name: 'Halbes Dutzend', line: 'Ein Mast mehr darf stehen.', what: 'Sechs Masten dürfen zugleich stehen, und ihre Ringe machen alle etwas schneller.', arena: 'Vier Masten dürfen zugleich stehen, und ihre Ringe machen dich etwas schneller.' },
    { name: 'Baum fällt', line: 'Ein fallender Mast lässt den Draht knallen.', what: 'Fällt ein Mast, schlägt sein Draht um sich, verletzt alle in der Nähe, stößt sie weg und zündet sie an. Auch beim ältesten, wenn du einen zu viel aufstellst.', sounds: { form2: 'ein Mast fällt' } },
  ],
};
