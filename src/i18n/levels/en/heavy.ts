import type { LevelTexts } from '../types';

export const heavy: LevelTexts = {
  bat: [
    {},
    { name: 'Slugger', what: 'Whoever you knock away knocks over the next one in line, for half of the damage.', arena: 'Your blows push much harder.', sounds: { form1: 'one hits another' } },
    { name: 'Home Run', what: 'Every fifth swing, or the first one after a short rest, is a home run: 2.5 times the damage, and the first one hit flies out of the field.', arena: 'Every fifth swing, or the first one after a short rest, is a home run with half as much damage again.', sounds: { form2: 'flies away', mode1: 'home run' } },
    { name: 'Grand Slam', what: 'A home run also sends off a ball of light. It jumps between up to five opponents and hits harder every time.', sounds: { form3: 'ball, first hit', form4: 'ball, second hit', form5: 'ball, third hit', form6: 'ball, fourth hit', form7: 'ball, fifth hit' } },
  ],
  sledge: [
    {},
    { name: 'Cracked Ground', what: 'Every blow tears a crack into the ground ahead. Whoever steps on it in the next two seconds stumbles.', sounds: { form1: 'the ground cracks' } },
    { name: 'Anvil', what: 'Whoever is stunned or in the air takes 60 % more from your blow and stays where they are. Your cracks set them up for it.', arena: 'Your cracks still make opponents stumble, and your blows hit harder.', sounds: { form2: 'on the anvil' } },
    { name: 'Meteor', what: 'Every hit heats the head, on somebody stunned twice as much. After four, your next blow calls a meteor down where you look.', sounds: { form3: 'on its way', form4: 'impact' } },
  ],
  chainsaw: [
    {},
    { name: 'Bite', what: 'It holds on to up to three opponents while you saw: they can neither walk away nor bite. A boss tears itself loose.', arena: 'It cuts deeper, and nobody is pushed out of its reach any more.' },
    { name: 'Red Line', what: 'Every kill revs it up for two seconds, up to three times: it cuts faster and pulls you forward. Sawing through something big revs it up, too.', arena: 'It cuts harder than before.', sounds: { form1: 'next gear' } },
    { name: "Butcher's Waltz", what: 'In third gear you spin around for a second. It cuts everybody around you and holds five of them.', arena: 'It cuts harder still.', sounds: { form2: 'the waltz begins', mode1: 'waltz' } },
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
