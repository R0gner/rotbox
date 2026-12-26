import type { LevelTexts } from '../types';

export const undead: LevelTexts = {
  wand: [
    {},
    { name: 'Geflüster', what: 'Blitze werden stärker, wenn sie an frisch Gefallenen oder deinen erweckten Toten vorbeifliegen, bis zu dreimal.', sounds: { form1: 'wird stärker' } },
    { name: 'Fluch', what: 'Jeder sechste Blitz verflucht sein Ziel: Die nächsten drei Tode in der Nähe verletzen es mit.', arena: 'Jeder sechste Blitz trifft härter.', sounds: { mode1: 'Fluchblitz', form2: 'verflucht', form3: 'ein Tod schlägt zurück' } },
    { name: 'Knochendirigent', what: 'Jeder Blitz hinterlässt eine Note in der Luft. Der sechste spielt sie alle, und jede fliegt auf den nächsten Gegner.', sounds: { mode1: 'der sechste Blitz', form10: 'erste Note', form11: 'zweite Note', form12: 'dritte Note', form13: 'vierte Note', form14: 'fünfte Note' } },
  ],
  skullstaff: [
    {},
    { name: 'Klapperer', what: 'Der Schädel beißt alle, an denen er vorbeikommt, ein zweites Mal.', sounds: { form1: 'zweiter Biss' } },
    { name: 'Gefolge', what: 'Wen der Schädel tötet, der schließt sich an: Bis zu drei weitere Schädel fliegen mit.', arena: 'Der Schädel beißt ein zweites Mal, und härter als zuvor.', sounds: { form2: 'schließt sich an' } },
    { name: 'Lichfürst', what: 'Deine Schädel kommen zurück und umkreisen dich, bis zu sechs. Sie beißen, wer zu nah kommt, und dein nächster Schuss schickt alle los.', sounds: { mode3: 'schickt alle los', form3: 'kommt zurück', form5: 'beißt' } },
  ],
  soulstorm: [
    {},
    { name: 'Sog', what: 'Seelen, die niemanden treffen, kommen zurück und umkreisen dich, bis jemand nah genug ist.', sounds: { form1: 'kommt zurück', form2: 'fliegt wieder los' } },
    { name: 'Wehklage', what: 'Vier Seelen im selben Körper bringen ihn zum Schreien. Das verletzt und betäubt alle um ihn herum.', arena: 'Die Seelen treffen härter. Was nicht trifft, kommt weiterhin zu dir zurück.', sounds: { form3: 'Schrei' } },
    { name: 'Auge des Sturms', what: 'Bleib am Abzug, und jeder fünfte Schuss öffnet ein Auge: einen Wirbel, der vorauszieht, Gegner ansaugt und Seelen spuckt.', sounds: { form4: 'das Auge öffnet sich' } },
  ],
  raise: [
    {},
    { name: 'Sargträger', what: 'Deine Toten tragen gemeinsam: Jeder, der dicht daneben steht, nimmt jedem Treffer ein Fünftel, bis zu drei.' },
    { name: 'Alte Gewohnheit', what: 'Sie wissen noch, was sie waren: Läufer springen, Brocken stürmen los, Spucker hinterlassen Säurepfützen.', sounds: { form2: 'Läufer springt', form3: 'Brocken stürmt los' } },
    { name: 'Noch einmal', what: 'Wer fällt, steht noch einmal auf, mit halbem Leben. Platzer platzen beide Male.', sounds: { form1: 'steht wieder auf' } },
    { name: 'König der Gräber', what: 'Drück noch einmal, wenn sechs von ihnen stehen: Sie werden zu einer Hydra aus Knochen, die mit sechs Köpfen zugleich beißt.', sounds: { form5: 'wird zur Hydra', form6: 'Hydra beißt' } },
  ],
};
