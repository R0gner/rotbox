import type { LevelTexts } from '../types';

export const heavy: LevelTexts = {
  bat: [
    {},
    { name: 'Billiards', line: 'Whoever you hit knocks over the next one.', lineArena: 'Every blow sends them flying back.', what: 'Up to four of a swing fly against the next ones in line and knock them over, for half of the damage.', arena: 'Every blow pushes almost twice as hard.', sounds: { form1: 'one hits another' },
      or: { name: 'Tooth Fairy', line: 'Whoever you hit cannot bite for a moment.', lineArena: 'Every hit stops them for a moment.', what: 'Your swing knocks their teeth out: whoever is hit cannot bite for two seconds. Bosses grow new ones much sooner.', arena: 'Every hit hurts a little more and stops them for a moment.', sounds: { form8: 'a tooth falls' } } },
    { name: 'Home Run', line: 'Every fifth swing hits far harder.', what: 'Every fifth swing is a home run: far more damage, and the first one hit flies right out of the field.', arena: 'Every fifth swing is a home run with half as much damage again.', sounds: { form2: 'flies away', mode4: 'home run' },
      or: { name: 'Rush Hour', line: 'The more you hit, the sooner you swing again.', lineArena: 'Hit somebody, and you swing again sooner.', what: 'Everybody you hit makes your next swing come sooner, up to half as fast again in a crowd.', arena: 'If you hit, your next swing comes a quarter faster.', sounds: { form9: 'already the next one' } } },
    { name: 'Grand Slam', line: 'Every fifth swing sends off a jumping ball.', what: 'Every fifth swing also sends off a ball of light. It jumps between up to five opponents and hits harder every time.', sounds: { mode16: 'ball of light', form3: 'ball, first hit', form4: 'ball, second hit', form5: 'ball, third hit', form6: 'ball, fourth hit', form7: 'ball, fifth hit' } },
  ],
  sledge: [
    {},
    { name: 'Pothole', line: 'Every blow cracks the ground and trips them.', what: 'Every blow tears a crack into the ground ahead. Whoever steps on it in the next two seconds stumbles.', sounds: { form1: 'the ground cracks' },
      or: { name: 'Tee Time', line: 'Every blow drives a rock straight ahead.', what: 'Every blow also drives a rock out of the ground. It flies straight ahead and goes through up to four.' } },
    { name: 'Nutcracker', line: 'The closest one is hit far harder.', lineArena: 'Every blow hits harder.', what: 'Whoever stands closest to you takes 60 % more from every blow.', arena: 'Every blow hits a quarter harder.', sounds: { form2: 'the nut cracks' },
      or: { name: 'Watermelon', line: 'Whoever dies to it bursts over the others.', lineArena: 'Every blow reaches further around.', what: 'Whoever dies to a blow bursts and hurts everybody around them, up to four times per blow.', arena: 'Every blow reaches a quarter further.', sounds: { form5: 'bursts' } } },
    { name: 'Meteor', line: 'Every fifth blow calls down a meteor.', what: 'Every blow heats the head. The fifth one calls down a meteor where you look, which throws everybody there into the air.', arena: 'Every blow heats the head. The fifth one calls down a meteor where you look.', sounds: { form3: 'on its way', form4: 'impact' } },
  ],
  chainsaw: [
    {},
    { name: 'Bulldog', line: 'It holds on to whoever you saw.', lineArena: 'It pushes nobody away any more.', what: 'It holds on to up to three opponents while you saw: they can neither walk away nor bite. A boss tears itself loose.', arena: 'It cuts deeper, and nobody is pushed out of its reach any more.',
      or: { name: 'Giraffe', line: 'The blade reaches much further.', what: 'The blade is more than half as long again, so you saw them before they get to you.' } },
    { name: 'Red Line', line: 'Every kill makes it saw faster for a moment.', lineArena: 'Every hit makes it saw faster for a moment.', what: 'Every kill makes it saw almost a third faster for two seconds.', arena: 'Every hit makes it saw almost a third faster for two seconds.', sounds: { form1: 'full throttle' },
      or: { name: 'Bear Hug', line: 'The closer they are, the deeper it cuts.', what: 'The closer somebody is to you, the more damage it does. At the tip of the blade there is nothing on top.', arena: 'Whoever is close to you takes clearly more damage than at the tip of the blade.' } },
    { name: 'Butcher\'s Waltz', line: 'Every third kill spins it all around you.', lineArena: 'It cuts even deeper.', what: 'After every third kill it spins around you for a second and saws everybody on all sides.', arena: 'Two blades that cut even deeper.', sounds: { form2: 'the waltz begins', mode16: 'waltz' } },
  ],
  ram: [
    {},
    { name: 'Snowplough', line: 'You push a whole group along in front of you.', lineArena: 'You run further and hit harder.', what: 'You push up to eight opponents along in front of you. At the end they lie there in a heap.', arena: 'You run further and hit harder.', sounds: { form1: 'the heap' } },
    { name: 'Wrecking Ball', line: 'Running into a wall stuns everybody around.', what: 'If you run into a wall, a brute or a boss, the ground quakes and stuns everybody around.', arena: 'If you run into a wall, the ground quakes and stuns opponents around you.', sounds: { form2: 'quake' } },
    { name: 'Second Gear', line: 'Press again to turn once.', what: 'Press again while you run to turn once and start over in another direction.', sounds: { form3: 'turns' } },
    { name: 'Juggernaut', line: 'You run longer, and it ends in an explosion.', what: 'You run twice as long and push brutes along, too. At the end the whole heap blows up.', arena: 'You run twice as long, and at the end everything around you blows up.', sounds: { form4: 'the heap blows up' } },
  ],
  shockwave: [
    {},
    { name: 'Aftershock', line: 'A second, smaller one follows.', what: 'A moment later a second, smaller one follows from wherever you stand by then.', sounds: { form1: 'aftershock' } },
    { name: 'Upheaval', line: 'Whoever is close is thrown onto the others.', lineArena: 'It reaches further and stuns for longer.', what: 'Whoever is close to you is thrown up and comes down on others, who are hurt and stunned as well.', arena: 'It reaches further and stuns for longer.', sounds: { form2: 'comes down' } },
    { name: 'Fault Line', line: 'Cracks in the ground hit again, far away.', what: 'The ground tears open to four sides. Whoever stands on a crack is hit again, far beyond the blow itself.', sounds: { form3: 'the ground tears' } },
    { name: 'Tectonic', line: 'The ground keeps quaking where you walk.', what: 'The ground stays broken for four seconds. Walk around on it: every few steps make it quake around you.', sounds: { form4: 'the ground breaks', form5: 'a step' } },
  ],
  dash: [
    {},
    { name: 'Slipstream', line: 'You hit harder for a moment after it.', what: 'For half a second after it you hit harder: shots fly faster and go through one more, blades reach further.', sounds: { form1: 'slipstream' } },
    { name: 'Shoulder', line: 'It throws aside whoever is in your way.', what: 'You throw aside whoever is in your way, and they are stunned for a moment.', arena: 'You push aside whoever is in your way.', sounds: { form2: 'bump' } },
    { name: 'Encore', line: 'A kill right after it makes it ready again.', what: 'Kill somebody within a second after it, and it is ready again at once. Not twice in a row.', sounds: { form3: 'ready again' } },
    { name: 'Afterimage', line: 'An image of you stays and fights along.', what: 'An image of you stays where you started. It draws attackers and repeats your attacks at half strength.', arena: 'An image of you stays where you started. It repeats your attacks at a quarter of their strength.', sounds: { form4: 'the image attacks' } },
  ],
  grenade: [
    {},
    { name: 'Pineapple', line: 'Splinters fly out to all sides.', what: 'Eight splinters fly out of the explosion to all sides and hit those who were too far away for it.', sounds: { form1: 'splinters' } },
    { name: 'Cooked', line: 'The longest throw explodes at once.', what: 'Hold the key for the longest throw: it flies faster, goes off the moment it arrives, and reaches further.' },
    { name: 'Pocketful', line: 'Tap again to throw a second one after it.', what: 'Tap the key again right after the throw to send a second, smaller one after it.', sounds: { form2: 'the second one' } },
    { name: 'Holy Ordnance', line: 'It pulls them closer before it goes off.', lineArena: 'It hovers and counts before it goes off.', what: 'It hovers for a second and counts to three. Every ring pulls opponents closer before it goes off.', arena: 'It hovers for a second and counts to three before it goes off.', sounds: { form3: 'one', form4: 'two', form5: 'three' } },
  ],
};
