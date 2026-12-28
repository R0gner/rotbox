import type { LevelTexts } from '../types';

export const hunt: LevelTexts = {
  bow: [
    {},
    { name: 'Perfect Shot', line: 'Let go as the tip flashes: a much harder hit.', what: 'Draw it all the way and let go the moment the tip flashes: that arrow hits half as hard again.', sounds: { mode1: 'perfect shot' },
      or: { name: 'Draw on the Run', line: 'Drawing no longer slows you down.', what: 'You walk at full speed while you draw the bow, and every arrow hits a little harder.' } },
    { name: 'Third Arrow', line: 'The third arrow in the same one hits triple.', lineArena: 'Every arrow hits harder.', what: 'Arrows stay stuck. Every third one in the same body hits three times as hard, quick shots count as well.', arena: 'A darker, harder bow with steel thorns: every arrow does more damage.', sounds: { form1: 'third arrow' },
      or: { name: 'Splinter Arrow', line: 'Every arrow bursts into splinters.', what: 'Every arrow bursts where its way ends, and its splinters fly in all directions.', sounds: { form3: 'arrow bursts' } } },
    { name: 'Wild Hunt', line: 'Every third full draw calls a white stag.', what: 'Every third arrow at full draw calls a white stag. It runs along with the arrow and throws everybody aside.', sounds: { mode16: 'shot that calls the stag', form2: 'hooves of the stag' } },
  ],
  crossbow: [
    {},
    { name: 'Harpoon', what: 'The bolt takes the first one it hits along and nails them to the next one or to a wall. Both hang there for a moment.', arena: 'A barbed steel bolt that hits a good deal harder.', sounds: { form1: 'nailed' } },
    { name: 'Tripwire', what: 'For three seconds a wire runs from the nailed one to you, wherever you go. Whoever gets into it falls and limps.', arena: 'A bolt that hits even harder, wound up with steel wire.', sounds: { form4: 'wire is strung', form2: 'falls over the wire' } },
    { name: 'Ballista', what: 'Made for crowds: a giant bolt carries up to six along and explodes at the end of its way. It takes a little longer to wind up.', arena: 'A giant bolt that explodes at the end of its way and leaves a wire that trips whoever crosses it. It takes a little longer to wind up.', sounds: { form3: 'the bolt explodes' } },
  ],
  tribow: [
    {},
    { name: 'Crossfire', what: 'The three arrows no longer fly apart: they meet exactly where the one you are aiming at stands. Quick shots do that as well.' },
    { name: 'Elements', what: 'One arrow freezes, one burns, one is a spark. Two different ones in the same body do nearly a third more damage.', arena: 'Frost, fire and spark on the arrowheads, and more power behind every one of them.', sounds: { form1: 'two elements meet' } },
    { name: 'Rain of Heaven', what: 'Every shot at full draw also goes up: a second later nine arrows come down around the target. Quick shots stay as they are.', sounds: { form2: 'arrows from above' } },
  ],
  leap: [
    {},
    { name: 'Barbed', line: 'Whoever steps into the caltrops limps on.', lineArena: 'You drop more caltrops.', what: 'The caltrops stay in their feet: whoever has stepped into them limps on for two more seconds.', arena: 'More caltrops where you jumped off.' },
    { name: 'Parting Shot', line: 'An arrow flies at the closest one by itself.', what: 'While you are in the air, an arrow flies by itself at whoever is closest.', sounds: { form1: 'arrow in the air' } },
    { name: 'Bait', line: 'You drop a bait that lures them away.', lineArena: 'More caltrops, and a stronger arrow.', what: 'You leave a piece of meat among the caltrops. For two seconds they would rather have that than you.', arena: 'More caltrops where you jumped off, and an arrow that hits harder.', sounds: { form2: 'bait' } },
    { name: "Owl's Flight", line: 'You glide, and arrows fly where you aim.', what: 'You glide to the same place in twice the time. Turn while you are in the air: five arrows fly to where you aim.' },
  ],
  sic: [
    {},
    { name: 'Good Boy', line: 'It fetches coins when nobody is near.', lineArena: 'A stronger dog.', what: 'When there is nobody to bite, the dog runs to coins close to you. They fly to you and heal you as if you had walked there.', arena: 'A stronger dog with a red scarf.', sounds: { form1: 'brings coins' } },
    { name: 'Hamstring', line: 'Whoever it has bitten limps for good.', lineArena: 'An even stronger dog.', what: 'Whoever the dog has bitten limps from then on, for good. Big ones limp less.', arena: 'A stronger dog with a spiked collar.', sounds: { form2: 'starts to limp' } },
    { name: 'Pack Call', line: 'Two ghostly wolves come along and bite.', what: 'Two ghostly wolves come along and leap at whoever stands next to the prey. Then they are gone again.', arena: 'Two ghostly wolves come along and leap at the same opponent.', sounds: { form3: 'the pack howls' } },
    { name: 'Cerberus', line: 'Three heads bite three of them at once.', lineArena: 'Three heads bite at once.', what: 'Three heads hold three at once and breathe fire at a fourth. If there is only one, all three bite.', arena: 'Three heads that all bite the same opponent.', sounds: { form4: 'breathes fire' } },
  ],
  roll: [
    {},
    { name: 'Rolling Start', line: 'You get up at once and run faster.', what: 'You are on your feet at once, and run a little faster for a second after every roll.', sounds: { form1: 'off at a run' } },
    { name: 'Low Profile', line: 'After a near miss your next hit is critical.', what: 'If something just misses you while you roll, your next shot or blow within two and a half seconds is critical.', sounds: { form2: 'just missed' } },
    { name: 'Bowling', line: 'Whoever you roll into falls over.', lineArena: 'Whoever you roll into is thrown back.', what: 'Whoever you roll into goes down like a pin and lies there for a moment.', arena: 'If you roll into an opponent, they are thrown back and stagger.', sounds: { form3: 'bowled over' } },
    { name: 'Human Cannonball', line: 'Roll again after a hit to bounce to the next.', lineArena: 'Roll again after a hit to bounce away.', what: 'After a hit, a ring marks the next one: roll again and you bounce there, up to four times and harder each time. If you do not, it ends.', arena: 'After a hit, a ring marks a place away from the opponent: roll again and you bounce there, once.', sounds: { form4: 'bounces on' } },
  ],
};
