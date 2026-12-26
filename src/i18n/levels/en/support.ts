import type { LevelTexts } from '../types';

export const support: LevelTexts = {
  hammer: [
    {},
    { name: 'Nail Gun', what: 'A blow that hits nobody drives a nail into the ground. The first one to step on it is held for 1.2 seconds. Three nails at most.', sounds: { form1: 'a nail goes in', form2: 'steps on a nail' } },
    { name: 'Foreman', what: 'Your blows go on behind whoever they hit, and right through your own walls without hurting them.', sounds: { form3: 'comes out behind' } },
    { name: 'Master Builder', what: 'Every tenth kill, yours or at your walls, drops a plank. Pick it up: it repairs a wall, and your next blow is golden and throws a whole row.', arena: 'Every fifth hit makes your next blow golden: it reaches much further and throws whoever it hits.', sounds: { form4: 'a plank drops', form5: 'picked up', form6: 'the golden blow' } },
  ],
  trap: [
    {},
    { name: 'Spring', what: 'The first one on it is thrown into the air and comes down on others. After five seconds it is ready again.', arena: 'The first one on it cannot move for a moment. After five seconds it is ready again.', sounds: { form1: 'throws somebody', form2: 'comes down' } },
    { name: 'Linked', what: 'Every trap is joined to the closest one nearby by a wire that cuts whoever crosses it.', sounds: { form4: 'the wire hums' } },
    { name: 'Assembly Line', what: 'Every trap sends a saw blade along the wire and back. A trap on its own lets it run around its edge.', sounds: { form3: 'the saw bites' } },
  ],
  defib: [
    {},
    { name: 'Live Wire', what: 'Whoever was shocked passes it on to the next one they touch.', arena: 'The bolt is stronger and reaches further.', sounds: { form1: 'passes it on' } },
    { name: 'Aftershock', what: 'Every shock throws back whoever is close to you. A friend you bring back stands in a much bigger one.', arena: 'Every shock also throws back whoever is close to you.', sounds: { form2: 'throws back' } },
    { name: 'Lazarus Machine', what: 'The shock leaves a heart that beats for 5 seconds and shocks. Once every 30 seconds it leaves you or a friend beside it 1 health instead of falling.', arena: 'The shock leaves a heart that beats for 5 seconds, and every beat shocks whoever is close.', sounds: { form3: 'the heart starts', form4: 'it beats', form5: 'it holds somebody' } },
  ],
  hop: [
    {},
    { name: 'Hard Hat', what: 'Whoever you land on is hurt and lies flat for a moment.', arena: 'Whoever you land on is hurt and cannot move for a moment.', sounds: { form1: 'helmet on head' } },
    { name: 'Scaffold', what: 'Take off right beside your own wall, and you jump half as far again and repair it a little.', sounds: { form2: 'off the wall' } },
    { name: 'Double Jump', what: 'Press again in the air to jump once more, in any direction.', sounds: { form3: 'the second jump' } },
    { name: 'Crane Drop', what: 'You land the second jump with a load of bricks. It hits everyone around you and leaves a piece of wall behind you for 4 seconds.', sounds: { form4: 'the load comes down' } },
  ],
  wall: [
    {},
    { name: 'Barbed Wire', what: 'Whoever gnaws at it is hurt, until half their health is gone.', arena: 'Opponents who touch it are hurt.', sounds: { form1: 'scratches', form3: 'a new level' } },
    { name: 'Reinforced', what: 'Pieces that touch share what they take. A single piece falls sooner, a row holds together.', sounds: { form2: 'a beam settles' } },
    { name: 'Gate', what: 'You and your friends walk right through. Nobody else does.', sounds: { form5: 'hinges' } },
    { name: 'Fortress', what: 'Four pieces in a row or a block get a small tower, with an archer who shoots on their own.', sounds: { form4: 'an arrow' } },
  ],
  medpack: [
    {},
    { name: 'Good Throw', what: 'It flies straight to a hurt friend ahead of you, or to you if nobody needs it and you are below half. It holds a little less.', arena: 'Below half your health it helps at once, without having to step on it. It holds a little less.', sounds: { form1: 'thrown and stuck' } },
    { name: 'Second Dose', what: 'What is more than somebody needs becomes a shield that fades within 5 seconds.', sounds: { form2: 'a shield' } },
    { name: 'House Call', what: 'A pack on the ground grows feet and runs to whoever is hurt the most.', arena: 'A pack on the ground grows feet and runs after you when you are hurt.', sounds: { form5: 'small steps' } },
    { name: 'Field Hospital', what: 'It unfolds into a tent for 8 seconds: those inside share what it heals and stop burning, and attackers in it keep falling asleep.', arena: 'It unfolds into a tent for 8 seconds that heals you, half as much, and puts out flames.', sounds: { form3: 'unfolds', form4: 'calm breathing' } },
  ],
  adrenaline: [
    {},
    { name: 'Shared Needle', what: 'Friends you touch meanwhile get it for half the time. If you are on your own, it lasts a quarter longer.', arena: 'It makes you a little faster than before.', sounds: { form1: 'a friend gets it' } },
    { name: 'Overdose', what: 'When it wears off, your defibrillator is ready again, and so is the first ability of every friend who had it.', arena: 'When it wears off, your defibrillator is ready again.', sounds: { form2: 'a deep breath' } },
    { name: 'Second Life', what: 'It blocks one killing blow for each of you, and throws back everyone around.', sounds: { form3: 'throws everybody back' } },
    { name: 'Code Red', what: 'Every kill by anyone under its effect makes it longer for all of you, up to 3 seconds in all.', arena: 'The second life throws everyone around you back even harder.', sounds: { form4: 'the monitor beeps' } },
  ],
};
