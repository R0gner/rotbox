import type { LevelTexts } from '../types';

export const hunt: LevelTexts = {
  bow: [
    {},
    { name: 'Sweet Spot', what: 'Draw it all the way and let go the moment the tip flashes: that shot hits a quarter harder and goes straight through everybody.', sounds: { mode1: 'perfect shot' },
      or: { name: 'Light Foot', what: 'Drawing no longer slows you down, and after a few steps the arrow flies faster and further and hits harder.', sounds: { mode2: 'shot on the run' } } },
    { name: 'Pin Cushion', what: 'Arrows stay stuck, those of quick shots too. The third one, or a bite of the dog, tears all of them out, and each hurts once more.', arena: 'A darker, harder bow with steel thorns: every arrow does more damage, quick shots as well as full ones.', sounds: { form1: 'arrows torn out' },
      or: { name: 'Splinterwood', what: 'A fully drawn arrow bursts where its way ends, and its splinters fly in all directions.', sounds: { form3: 'arrow bursts' } } },
    { name: 'Wild Hunt', what: 'A perfect shot, with Light Foot every third full draw, calls a white stag. It runs along with the arrow and throws everybody aside.', ways: ['A perfect shot, let go as the tip flashes, calls a white stag. It runs along with the arrow and throws everybody aside.', 'Every third full draw calls a white stag. It runs along with the arrow and throws everybody aside.'], sounds: { mode16: 'shot that calls the stag', form2: 'hooves of the stag' } },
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
    { name: 'Barbed', what: 'The caltrops stay in their feet: whoever has stepped into them limps on for two more seconds.', arena: 'More caltrops where you jumped off.' },
    { name: 'Parting Shot', what: 'While you are in the air, an arrow flies by itself at whoever is closest.', sounds: { form1: 'arrow in the air' } },
    { name: 'Bait', what: 'You leave a piece of meat among the caltrops. For two seconds they would rather have that than you.', arena: 'More caltrops where you jumped off, and an arrow that hits harder.', sounds: { form2: 'bait' } },
    { name: "Owl's Flight", what: 'You glide to the same place in twice the time. Turn while you are in the air: five arrows fly to where you aim.' },
  ],
  sic: [
    {},
    { name: 'Good Boy', what: 'When there is nobody to bite, the dog runs to coins close to you. They fly to you and heal you as if you had walked there.', arena: 'A stronger dog with a red scarf.', sounds: { form1: 'brings coins' } },
    { name: 'Hamstring', what: 'Whoever the dog has bitten limps from then on, for good. Big ones limp less.', arena: 'A stronger dog with a spiked collar.', sounds: { form2: 'starts to limp' } },
    { name: 'Pack Call', what: 'Two ghostly wolves come along and leap at whoever stands next to the prey. Then they are gone again.', arena: 'Two ghostly wolves come along and leap at the same opponent.', sounds: { form3: 'the pack howls' } },
    { name: 'Cerberus', what: 'Three heads hold three at once and breathe fire at a fourth. If there is only one, all three bite.', arena: 'Three heads that all bite the same opponent.', sounds: { form4: 'breathes fire' } },
  ],
  roll: [
    {},
    { name: 'Rolling Start', what: 'You are on your feet at once, and run a little faster for a second after every roll.', sounds: { form1: 'off at a run' } },
    { name: 'Low Profile', what: 'If something just misses you while you roll, your next shot or blow within two and a half seconds is critical.', sounds: { form2: 'just missed' } },
    { name: 'Bowling', what: 'Whoever you roll into goes down like a pin and lies there for a moment.', arena: 'If you roll into an opponent, they are thrown back and stagger.', sounds: { form3: 'bowled over' } },
    { name: 'Human Cannonball', what: 'After a hit, a ring marks the next one: roll again and you bounce there, up to four times and harder each time. If you do not, it ends.', arena: 'After a hit, a ring marks a place away from the opponent: roll again and you bounce there, once.', sounds: { form4: 'bounces on' } },
  ],
};
