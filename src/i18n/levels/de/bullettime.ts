import type { LevelTexts } from '../types';

export const bullettime: LevelTexts = {
  bullettime: [
    {},
    { name: 'Leichtfüßig', line: 'Schießen bremst dich dabei nicht mehr.', what: 'Solange sie läuft, bremst dich weder Schießen noch Seitwärtslaufen.' },
    { name: 'Schnitt', line: 'Zu Beginn fallen feindliche Schüsse herab.', what: 'Sie beginnt mit einem Schnitt: Wer gerade anstürmt, bricht ab, und Säure und Schüsse um dich herum fallen zu Boden.', arena: 'Sie beginnt mit einem Schnitt: Schüsse von Gegnern um dich herum fallen zu Boden.', sounds: { form1: 'Schnitt' } },
    { name: 'Standbild', line: 'Am Ende stehen Gegner kurz still.', what: 'Sie endet mit einem Foto: Alle um dich herum stehen einen Moment lang still.', sounds: { form2: 'Foto' } },
    { name: 'Zwölf Uhr mittags', line: 'Am Ende gehen alte Wunden wieder auf.', what: 'Wenn sie endet, schlägt es zwölf und alte Wunden gehen auf: Alle um dich herum verlieren ein Viertel des bisher Verlorenen noch einmal.', arena: 'Wenn sie endet, schlägt es zwölf und alte Wunden gehen auf: Gegner um dich herum verlieren ein Achtel des bisher Verlorenen noch einmal.', sounds: { form4: 'Glockenschlag' } },
  ],
};
