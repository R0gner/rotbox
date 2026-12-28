import type { LevelTexts } from '../types';

export const fire: LevelTexts = {
  flamer: [
    {},
    { name: 'Backdraft', what: 'Whoever dies burning while you hold it goes up in flames and lights whoever stands around.', arena: 'It burns hotter.', sounds: { form1: 'goes up in flames' } },
    { name: 'Blue Flame', what: 'A second on the same opponent turns the flame blue: it reaches further and hits 60 % harder. Made for the big ones.', arena: 'After a second of steady fire the flame turns blue: it reaches further and hits 60 % harder.', sounds: { mode1: 'blue flame' } },
    { name: "Dragon's Lung", what: 'Fire as many shots as the tank holds without a pause, and a wide wall of fire walks ahead through everybody.', sounds: { form2: 'wall of fire' } },
  ],
  torch: [
    {},
    { name: 'Pitch', what: 'Burning drops fall from it while you walk: whoever follows you walks through small fires.', sounds: { form1: 'a drop' } },
    { name: 'Fire Eater', what: 'Every fifth swing you breathe fire, more than twice as far as the torch reaches.', sounds: { form2: 'breath of fire', mode1: 'swing before the breath' } },
    { name: 'Phoenix Feather', what: 'Kill five burning opponents within four seconds, and a bird of fire circles you once and burns whatever it touches.', arena: 'It burns hotter.', sounds: { form3: 'the bird rises' } },
  ],
  flaregun: [
    {},
    { name: 'Signal', what: 'The flare stays in the air for a moment and draws opponents to it, away from you.', arena: 'It burns hotter.', sounds: { form1: 'the flare whistles' } },
    { name: 'Illumination', what: 'It lights up the ground for three seconds. Whoever stands in the light takes 15 % more damage, from your friends as well.', arena: 'It burns hotter.', sounds: { form2: 'the light goes on' } },
    { name: 'Fire Mission', what: 'Two flares close together call in five shells from off the field.', sounds: { form3: 'the call', form4: 'a shell comes down', form5: 'impact' } },
  ],
  sprayer: [
    {},
    { name: 'Sticky Mix', what: 'It makes opponents wet with fuel. They burn twice as long, whoever lights them.', arena: 'It burns hotter.' },
    { name: 'Pressure', what: 'Rest for a second and pressure builds up: then it starts with a jet that reaches twice as far.', sounds: { mode1: 'jet' } },
    { name: 'Hellhound', what: 'Three streams at once. They turn towards opponents by themselves, wet ones first.', arena: 'Three streams at once that turn towards opponents by themselves.' },
  ],
  molotov: [
    {},
    { name: 'House Blend', what: 'Pools of fire that touch become one bigger pool that burns half as long again.', sounds: { form1: 'pools become one' } },
    { name: 'Cocktail Hour', what: 'Your bottles take turns: fire, tar that holds opponents back, and spirits that explode. Tar that meets fire burns.', sounds: { form2: 'tar', form3: 'spirits' } },
    { name: 'Last Orders', what: 'Every third bottle is a whole crate: six of them burst in a row, away from you.', sounds: { form4: 'one of the crate' } },
  ],
  dragon: [
    {},
    { name: 'Young Dragon', what: 'Two balls of fire circle around each other and hit twice as wide.' },
    { name: 'Hoard', what: 'Whoever dies in the fire it leaves behind gives a shot back. In a crowd it hardly runs dry.', arena: 'It burns hotter.', sounds: { form1: 'a shot comes back' } },
    { name: 'Ancient One', what: 'Every sixth shot is the dragon itself: it winds from one opponent to the next for two seconds and leaves fire behind.', sounds: { form2: 'the dragon' } },
  ],
  firedash: [
    {},
    { name: 'Rocket Boots', line: 'It starts with an explosion around you.', what: 'You start with a small explosion that pushes away and burns whoever stands around you.' },
    { name: 'Burning Circle', line: 'Close a circle, and everybody in it burns.', what: 'Your feet go on burning for a moment. Close a circle with your trail, and everybody inside burns.', sounds: { form1: 'the circle closes' } },
    { name: 'Smoke Screen', line: 'Your trail smokes and slows them down.', what: 'Your trail smokes: it slows down whoever follows you and swallows acid.', arena: 'Your trail smokes and slows down whoever follows you.', sounds: { form2: 'smoke' } },
    { name: 'Comet', line: 'You can steer, and your trail explodes.', what: 'Steer to bend your dash. Right after it the trail explodes from start to end.', sounds: { form3: 'the trail explodes' } },
  ],
  inferno: [
    {},
    { name: 'Kindling', line: 'Whoever burns already carries it further.', lineArena: 'It recharges faster and hits harder.', what: 'It reaches further for everybody around who is burning already: light them first.', arena: 'It recharges faster and hits harder.', sounds: { form1: 'it catches' } },
    { name: 'Firestorm', line: 'The ring comes back and pulls them in.', lineArena: 'The ring comes back and hurts again.', what: 'The ring comes back and drags opponents towards the middle, into the fire.', arena: 'The ring comes back and hurts once more.', sounds: { form2: 'the ring comes back' } },
    { name: 'Ash', line: 'The dead turn to ash that blocks the others.', lineArena: 'It recharges even faster and hits harder.', what: 'Whoever dies in it turns to ash and stands in the way of the others for three seconds. You walk through.', arena: 'It recharges faster and hits harder.', sounds: { form3: 'turns to ash' } },
    { name: 'Sunrise', line: 'A small sun throws rays at the burning.', what: 'A small sun stands over you for five seconds and throws rays at whoever is burning.', sounds: { form4: 'the sun rises', form5: 'a ray' } },
  ],
};
