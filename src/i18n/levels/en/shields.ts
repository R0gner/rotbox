import type { LevelTexts } from '../types';

export const shields: LevelTexts = {
  buckler: [
    {},
    { name: 'Riposte', line: 'A perfect block lets you strike at once.', what: 'After a perfect block your other hand strikes at once, however long its pause would have been.', sounds: { form1: 'riposte' },
      or: { name: 'Tortoise', line: 'It blocks hits from every side.', what: 'While it is raised, it blocks hits from every side, also from behind.', sounds: { form4: 'blocks from the side' } } },
    { name: 'Discus', line: 'Letting go throws it at those ahead.', what: 'Hold it up for a moment and let go: it flies at up to three of those ahead and comes back. Until then you have no shield.', sounds: { form2: 'flies', form3: 'comes back' },
      or: { name: 'Right Hook', line: 'A perfect block hits the attacker hard.', what: 'A perfect block also hits whoever attacked you, hard enough to throw them back.', sounds: { form5: 'punch' } } },
    { name: 'Echo', line: 'A perfect block stuns everybody around you.', what: 'A perfect block sends out a ring that stuns everybody around you for a moment. It rings again after two seconds.', sounds: { form6: 'ring' } },
  ],
  kite: [
    {},
    { name: 'Umbrella', line: 'Raised, it softens hits for you and friends.', what: 'While it is raised, everything that still gets through hurts you a third less, also from behind. Friends close by take a fifth less.', sounds: { form3: 'goes up' },
      or: { name: 'Featherweight', line: 'Raising it no longer slows you down.', what: 'You walk as fast with it raised as without it.', sounds: { form4: 'goes up lightly' } } },
    { name: 'Breakwater', line: 'Stand still, and biters are flung far back.', what: 'Stand still behind it for half a second: biters are flung more than twice as far back, and nothing pushes you.', lineArena: 'Stand still, and nothing pushes you away.', arena: 'Stand still behind it for half a second, and nothing pushes you any more.', sounds: { form1: 'planted' },
      or: { name: 'Thunder Block', line: 'Every block hits everybody ahead of you.', what: 'Every hit you block sends a clap of thunder ahead that hurts everybody close in front of you.', sounds: { form5: 'thunder' } } },
    { name: 'Lionheart', line: 'Letting go sends all it blocked as a lion.', what: 'It stores what it blocks. Let go, and a lion of light leaps ahead: the more is stored, the harder it hits.', sounds: { form2: 'lion' } },
  ],
  spiked: [
    {},
    { name: 'Fishhook', line: 'Whoever bites it keeps a hook that hurts.', what: 'Whoever bites it keeps a hook that hurts for three seconds, up to three at once.', lineArena: 'Whoever strikes it hurts themselves.', arena: 'Whoever strikes it from close by hurts themselves.', sounds: { form1: 'a hook sticks' },
      or: { name: 'Jawbreaker', line: 'Bites hardly wear it down.', what: 'A bite you block costs the shield less than half as much, so it holds out far longer.', lineArena: 'Blocking costs it less strength.', arena: 'A hit you block costs the shield a third less strength.', sounds: { form5: 'teeth break' } } },
    { name: 'Porcupine', line: 'Every few blocks, spikes fly out as a fan.', what: 'Every sixth hit you block shoots the spikes out ahead as a fan.', sounds: { form2: 'spikes fly' },
      or: { name: 'Pressure Cooker', line: 'The longer you hold it, the harder it pricks.', what: 'While you hold it up, its spikes charge for up to two seconds. The next one who strikes it takes all of that.', sounds: { form6: 'charged spikes' } } },
    { name: 'Iron Maiden', line: 'A perfect block locks the attacker in spikes.', what: 'A perfect block shuts the attacker in for two seconds. A third of what is done to them hurts everybody around, too.', lineArena: 'A perfect block stuns the attacker.', arena: 'A perfect block hurts an attacker close by and stuns them for a moment.', sounds: { form3: 'shuts', form4: 'opens' } },
  ],
  tower: [
    {},
    { name: 'Loophole', line: 'Raised, it no longer slows your strikes.', what: 'Behind the raised shield your other hand strikes as fast as without it.', sounds: { form1: 'strike through the slit' },
      or: { name: 'Plan B', line: 'When it breaks, it is back at once.', what: 'When it breaks, another one with more than half its strength takes its place at once. The next spare one is ready after twenty seconds.', sounds: { form4: 'the spare one' } } },
    { name: 'Drawbridge', line: 'Letting go drops it on everybody ahead.', what: 'Hold it up for a moment and let go: it falls over ahead of you, and everybody under it lies there for a moment.', sounds: { form2: 'the bridge falls' },
      or: { name: 'Plough', line: 'Walk with it up and shove everybody ahead.', what: 'Walk forward with it raised, and you push up to four of those ahead along. The big ones do not move.', arena: 'Walk forward with it raised, and you push whoever is close ahead along.', sounds: { form5: 'pushes' } } },
    { name: 'Castle', line: 'Held up, it grows walls on both sides.', what: 'Keep it raised for two seconds, and walls grow on both sides of you. They stand for six more seconds when you move on.', arena: 'Keep it raised for two seconds, and walls grow on both sides of you. They stand for two seconds.', sounds: { form3: 'walls rise' } },
  ],
  bash: [
    {},
    { name: 'Follow Through', line: 'Your first strike after it goes all around.', what: 'Your first strike within a second after the bash goes all the way around and hits harder.', sounds: { form1: 'follow through' } },
    { name: 'Domino', line: 'Whoever you hit knocks over those behind.', lineArena: 'It recharges faster and hits harder.', what: 'Whoever you hit falls against those behind them, and they knock over the next, up to three rows deep.', arena: 'The bash recharges faster and hits harder.', sounds: { form2: 'falls over' } },
    { name: 'Bounce Back', line: 'Press again to leap back to the start.', what: 'Press again within a second to leap back to where you started. Hitting a wall or somebody big makes your shield whole.', sounds: { form3: 'leaps back', form4: 'shield whole' } },
    { name: 'Siege Ram', line: 'A ram of light charges on and stuns.', what: 'A ram of light goes on where your bash ends and stuns everyone in its way. You and your friends run faster on its lane.', sounds: { form5: 'the gate breaks' } },
  ],
  taunt: [
    {},
    { name: 'Insult', line: 'They are so angry that they bite each other.', lineArena: 'It reaches further and lasts longer.', what: 'Whoever takes up the challenge is so angry that they bite each other in passing.', arena: 'The challenge reaches further and lasts longer.', sounds: { form1: 'bite each other' } },
    { name: 'Duel', line: 'Beat the strongest to make your shield whole.', what: 'The strongest one is challenged to a duel. When they fall, your shield is whole again.', sounds: { form2: 'duel', form3: 'duel won' } },
    { name: 'Hold the Line', line: 'The more of them come, the less hits hurt.', lineArena: 'It reaches even further and lasts longer.', what: 'The more enemies take up the challenge, the more armour you have: one point each, up to ten.', arena: 'The challenge reaches further and lasts longer than before.' },
    { name: "King's Challenge", line: 'Near your banner you all hit harder.', what: 'Your banner stays where you call. You and your friends hit harder near it, and they share the armour of your challenge.', sounds: { form4: 'the banner stands' } },
  ],
};
