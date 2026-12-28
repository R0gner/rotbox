import type { LevelTexts } from '../types';

export const guns: LevelTexts = {
  smg: [
    {},
    { name: 'Sewing Machine', line: 'The longer you fire, the straighter it hits.', what: 'The longer you hold the trigger, the steadier it gets: after ten rounds in a row the spread is only a third.', sounds: { mode1: 'steady' },
      or: { name: 'Hot Feet', line: 'It fires faster while you walk.', what: 'As long as you walk while firing, it fires a third faster. Whoever stands still has nothing of it.', sounds: { mode2: 'while walking' } } },
    { name: 'Flip Side', line: 'Every second reload takes no time at all.', what: 'Two magazines taped together: you turn them around in an instant, only every second reload takes as long as usual.', sounds: { form2: 'turned around' },
      or: { name: 'Lawn Sprinkler', line: 'It sweeps from side to side by itself.', what: 'While you fire, it sweeps to and fro by itself and covers a wide strip ahead of you.', sounds: { mode4: 'to the left', mode8: 'close to the middle' } } },
    { name: 'Hornet', line: 'Every tenth round hunts and stings by itself.', lineArena: 'Every tenth round is a much harder hornet.', what: 'Every tenth round is a hornet: it leaves the line, buzzes after whoever is closest and stings three times.', arena: 'Every tenth round is a hornet that hits half as hard again.', sounds: { mode16: 'hornet', form1: 'sting' } },
  ],
  shotgun: [
    {},
    { name: 'Grand Opening', line: 'Freshly loaded, the first shell hits harder.', what: 'Load it from empty to full, and the first shell hits twice as hard.', arena: 'Load it from empty to full, and the first shell hits half as hard again.', sounds: { mode1: 'first shell' },
      or: { name: 'Barn Door', line: 'The pellets fly much further apart.', what: 'The barrel is cut off: the pellets fly much further apart and hit whoever stands beside as well.' } },
    { name: 'Rug Pull', line: 'Whoever is hit falls over.', what: 'Whoever a pellet hits falls over and lies on the ground for a moment. Bosses are hardly impressed.', sounds: { form1: 'falls over' },
      or: { name: 'Airmail', line: 'Every shot flies much further.', what: 'The pellets fly two thirds further than before.' } },
    { name: 'Thunderhead', line: 'A full hit flies on out of the other side.', lineArena: 'Four barrels with a very hard shot.', what: 'If most pellets of a shot hit the same opponent, it thunders: six new ones fly on out of the other side.', arena: 'Four short barrels of blue steel, and the hardest shot of all shotguns.', sounds: { form2: 'thunder' } },
  ],
  rifle: [
    {},
    { name: 'Open Season', line: 'Whoever you hit takes more from everybody.', lineArena: 'Every shot hits harder.', what: 'The first one a shot hits is marked for four seconds and takes a fifth more damage from everybody.', arena: 'A scope for long distances, and more power behind every shot.', sounds: { form5: 'marked' },
      or: { name: 'Next, Please', line: 'After a kill the next shot comes sooner.', lineArena: 'After a hit the next shot comes sooner.', what: 'When a shot kills, you wait less than half as long for the next one.', arena: 'When a shot hits, you wait a third less for the next one.', sounds: { form8: 'ready sooner' } } },
    { name: 'Snowball', line: 'Every body it goes through makes it harder.', lineArena: 'Copper coils make every shot hit harder.', what: 'The bullet gets a quarter stronger with everybody it goes through, up to four times.', arena: 'Copper coils around the barrel make every shot hit much harder than before.', sounds: { form1: 'second body', form2: 'third body', form3: 'fourth body' },
      or: { name: 'Deep Breath', line: 'Wait a moment, then the shot hits harder.', what: 'If it has been ready for half a second without a shot, a light at the muzzle shows it: the next one hits twice as hard.', arena: 'If it has been ready for half a second without a shot, the next one hits half as hard again.', sounds: { mode4: 'aimed' } } },
    { name: 'Longinus', line: 'Stand still, then a beam crosses the field.', what: 'Stand still for a moment: the next shot is a beam across the whole field, and its trail tears open half a second later.', arena: 'Stand still for a moment, and the next shot is a beam across the whole field.', sounds: { mode16: 'beam', form7: 'the trail tears open' } },
  ],
  launcher: [
    {},
    { name: 'Skipping Stone', line: 'Grenades that hit nobody bounce on.', what: 'Grenades that hit nobody bounce once, off walls and off the ground, and fly on for a bit.', sounds: { form1: 'bounces' },
      or: { name: 'Knuckle Sandwich', line: 'Whoever the grenade itself hits takes more.', what: 'Whoever the grenade itself runs into takes more than half as much on top of the explosion.', arena: 'Whoever the grenade itself runs into takes almost half as much on top of the explosion.', sounds: { form3: 'direct hit' } } },
    { name: 'Popcorn', line: 'Every explosion throws out four small ones.', what: 'Every explosion throws out four small grenades that go off all around a moment later.',
      or: { name: 'Liftoff', line: 'Every explosion throws them into the air.', lineArena: 'Every explosion stuns for a moment.', what: 'Every explosion throws them into the air, and up there they can do nothing. Big ones stay on the ground, but stop.', arena: 'Every explosion stuns whoever stands in it for a moment.', sounds: { form4: 'into the air' } } },
    { name: 'Hole in One', line: 'Every fourth grenade pulls them together.', lineArena: 'Every fourth explosion is bigger.', what: 'Every fourth grenade opens a hole that pulls everybody around it together before it explodes.', arena: 'Every fourth grenade opens a hole, and a moment later a bigger explosion comes out of it.', sounds: { mode16: 'fourth grenade', form2: 'hole' } },
  ],
  minigun: [
    {},
    { name: 'Hot Sauce', line: 'Every round sets them on fire.', what: 'Every round sets whoever it hits on fire for a second.', sounds: { mode1: 'fire rounds' },
      or: { name: 'Reverse Gear', line: 'Firing carries you backwards much faster.', what: 'If you walk backwards while firing, the recoil carries you along, almost as fast as without the minigun.', sounds: { mode2: 'backwards' } } },
    { name: 'Headwind', line: 'Every round pushes them back.', what: 'Every round pushes much harder than before, so hardly anybody gets close. Big ones hardly notice.', arena: 'Every round pushes much harder than before.', sounds: { mode4: 'heavy rounds' },
      or: { name: 'Giant Killer', line: 'The bigger they are, the harder it hits.', what: 'The bigger somebody is, the harder every round hits, up to almost twice as hard.', arena: 'The more health somebody has at most, the harder every round hits.', sounds: { mode8: 'rounds for big ones', form1: 'big one hit' } } },
    { name: 'Hurricane', line: 'Again and again a whirl cuts all around you.', what: 'Every fifty rounds without a pause a whirl of brass cuts everybody around you. After the first you walk at full speed while you fire.', sounds: { mode4: 'heavy rounds', mode8: 'rounds for big ones', form2: 'whirl of brass' } },
  ],
  storm: [
    {},
    { name: 'Brass Rain', line: 'They stumble over the shells on the ground.', lineArena: 'It lasts longer and leaves shells behind.', what: 'The storm covers the ground with shells: whoever walks over them stumbles again and again.', arena: 'A longer storm that covers the ground with shells.', sounds: { form1: 'stumbles over shells' } },
    { name: 'Crescendo', line: 'It fires faster and faster.', what: 'The storm fires faster and faster until it is over.' },
    { name: 'Encirclement', line: 'It drives them to where you are looking.', lineArena: 'It lasts longer and hits harder.', what: 'Whoever is hit is driven around you, to where you are looking.', arena: 'A longer storm, and every round hits harder.' },
    { name: 'Grand Finale', line: 'In the end all missed shots fly back.', lineArena: 'It lasts even longer and hits even harder.', what: 'Rounds that hit nobody stop in the air. When the storm is over there is a moment of silence, then all of them fly back to you.', arena: 'The longest storm of all, and every round hits harder.', sounds: { form2: 'the rounds come back' } },
  ],
};
