import type { LevelTexts } from '../types';

export const guns: LevelTexts = {
  smg: [
    {},
    { name: 'Stitcher', what: 'The longer you hold the trigger, the steadier it gets: after ten rounds in a row the spread is only a third.', sounds: { mode1: 'steady' } },
    { name: 'Double Stack', what: 'Reload before the magazine is empty, and up to ten of the rounds that were left are fired two at a time.', sounds: { mode2: 'two at a time', mode3: 'two at a time, steady' } },
    { name: 'Hornet', what: 'Every tenth round is a hornet: it leaves the line, buzzes after whoever is closest and stings three times.', arena: 'Every tenth round is a hornet that hits half as hard again.', sounds: { mode4: 'hornet', form1: 'sting' } },
  ],
  shotgun: [
    {},
    { name: 'Slam Fire', what: 'Load it from empty to full, and the first shell hits twice as hard and throws you back a step.', arena: 'Load it from empty to full, and the first shell hits half as hard again and throws you back a step.', sounds: { mode1: 'first shell' } },
    { name: 'Breaching', what: 'Whoever is thrown against a wall, a barrel or somebody else gets hurt once more and lies on the ground for a moment.', sounds: { form1: 'thrown against something' } },
    { name: 'Thunderhead', what: 'If five pellets of a shot hit the same opponent, it thunders: six new ones fly on out of the other side.', arena: 'Four short barrels of blue steel, and the hardest shot of all shotguns.', sounds: { form2: 'thunder' } },
  ],
  rifle: [
    {},
    { name: 'Spotter', what: 'The first one a shot hits is marked for four seconds and takes a fifth more damage from everybody.', arena: 'A scope for long distances, and more power behind every shot.', sounds: { form5: 'marked' } },
    { name: 'Overpenetration', what: 'The bullet gets a quarter stronger with everybody it goes through, up to four times.', sounds: { form1: 'second body', form2: 'third body', form3: 'fourth body' } },
    { name: 'Longinus', what: 'Stand still for a moment: the next shot is a beam across the whole field, and its trail tears open half a second later.', arena: 'Stand still for a moment, and the next shot is a beam across the whole field.', sounds: { mode1: 'beam', form7: 'the trail tears open' } },
  ],
  launcher: [
    {},
    { name: 'Bouncer', what: 'Grenades that hit nobody bounce once, off walls and off the ground, and fly on for a bit.', sounds: { form1: 'bounces' } },
    { name: 'Bomblets', what: 'Every explosion throws out four small grenades that go off all around a moment later.' },
    { name: 'Hole in One', what: 'Every fourth grenade opens a hole that pulls everybody around it together before it explodes.', arena: 'Every fourth grenade opens a hole, and a moment later a bigger explosion comes out of it.', sounds: { mode4: 'fourth grenade', form2: 'hole' } },
  ],
  minigun: [
    {},
    { name: 'Warm Barrels', what: 'After a second and a half of fire the barrels glow, and from then on every round sets alight.', arena: 'After a second and a half of fire the barrels glow and leave red tracers behind.', sounds: { mode1: 'barrels glow' } },
    { name: 'Bulwark of Lead', what: 'While you fire, acid that flies towards you from the front is shot out of the air.', arena: 'Armour plates beside the barrels, and more power behind every round.', sounds: { form1: 'acid shot down' } },
    { name: 'Hurricane', what: 'Every fifty rounds without a pause a whirl of brass cuts everybody around you. After the first you walk at full speed while you fire.', sounds: { form2: 'whirl of brass' } },
  ],
  storm: [
    {},
    { name: 'Brass Rain', line: 'They stumble over the shells on the ground.', lineArena: 'It lasts longer and leaves shells behind.', what: 'The storm covers the ground with shells: whoever walks over them stumbles again and again.', arena: 'A longer storm that covers the ground with shells.', sounds: { form1: 'stumbles over shells' } },
    { name: 'Crescendo', line: 'It fires faster and faster.', what: 'The storm fires faster and faster until it is over.' },
    { name: 'Encirclement', line: 'It drives them to where you are looking.', lineArena: 'It lasts longer and hits harder.', what: 'Whoever is hit is driven around you, to where you are looking.', arena: 'A longer storm, and every round hits harder.' },
    { name: 'Grand Finale', line: 'In the end all missed shots fly back.', lineArena: 'It lasts even longer and hits even harder.', what: 'Rounds that hit nobody stop in the air. When the storm is over there is a moment of silence, then all of them fly back to you.', arena: 'The longest storm of all, and every round hits harder.', sounds: { form2: 'the rounds come back' } },
  ],
};
