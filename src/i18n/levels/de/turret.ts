import type { LevelTexts } from '../types';

export const turret: LevelTexts = {
  turret: [
    {},
    { name: 'Flammenturm', line: 'Es setzt alle in der Nähe in Brand.', what: 'Schwenkt einen Feuerkegel über alle in der Nähe und setzt sie in Brand.', sounds: { form5: 'Flammen' } },
    { name: 'Raketenturm', line: 'Es schießt Raketen ins dichteste Gedränge.', what: 'Schießt Raketen weit ins dichteste Gedränge. Sie explodieren und betäuben kurz.', sounds: { form2: 'Rakete' } },
    { name: 'Sturmturm', line: 'Seine Blitze springen von einem zum anderen.', what: 'Blitze springen von einem zum nächsten und betäuben. Fällt der Turm, schlägt er ein letztes Mal zu.', sounds: { form4: 'lädt', form6: 'Blitz' } },
    { name: 'Bastion', line: 'Es hat Kanonen, Flammen und Raketen zugleich.', what: 'Eine Festung mit allem: Zwillingsgeschütz für die Ferne, Flammen für die Nähe, Raketensalven und ein Schlag für alle, die sie berühren.', sounds: { form1: 'Zwillingsgeschütz' } },
  ],
};
