import type { LevelTexts } from '../types';

export const shields: LevelTexts = {
  buckler: [
    {},
    { name: 'Quick Hand', what: 'After a perfect block your other hand strikes at once, and again after half the pause.', sounds: { form1: 'quick hand' } },
    { name: 'Discus', what: 'Let go right after a perfect block to throw it: it hits up to three enemies and comes back.', sounds: { form2: 'flies', form3: 'comes back' } },
    { name: 'Echo', what: 'Perfect blocks are stored, up to three. Each one makes a throw send out stronger, stunning shock rings wherever it hits.', sounds: { form4: 'one stored block', form5: 'two stored blocks', form6: 'three stored blocks' } },
  ],
  kite: [
    {},
    { name: 'Standard', what: 'While it is raised, you and every friend behind you take a fifth less damage from all sides.', sounds: { form3: 'goes up' } },
    { name: 'Phalanx', what: 'Stand still behind it for a second to plant it: nothing pushes you, and biters fall back twice as far.', arena: 'Stand still behind it for a second to plant it: nothing pushes you any more.', sounds: { form1: 'planted' } },
    { name: 'Lionheart', what: 'A planted shield stores what it blocks. Let go or walk on, and a lion of light leaps ahead: the fuller, the harder.', sounds: { form2: 'lion' } },
  ],
  spiked: [
    {},
    { name: 'Barbs', what: 'Whoever bites it keeps a spike that hurts for three seconds, up to three at once.', arena: 'Whoever strikes it from close by hurts themselves.', sounds: { form1: 'a spike sticks' } },
    { name: 'Porcupine', what: 'Every eighth blocked hit shoots the spikes out ahead as a fan.', sounds: { form2: 'spikes fly' } },
    { name: 'Iron Maiden', what: 'Your bash shuts the closest enemy in for two seconds. A third of what is done to them hurts everyone around, too.', arena: 'Your bash hits harder, and the spikes still fly after every eighth blocked hit.', sounds: { form3: 'shuts', form4: 'opens' } },
  ],
  tower: [
    {},
    { name: 'Loophole', what: 'You strike faster behind the raised shield, and shots of friends that pass through it hit harder.', sounds: { form1: 'shot through the slit' } },
    { name: 'Drawbridge', what: 'At the end of a bash it falls over ahead of you like a gate and pins down everyone under it.', sounds: { form2: 'the bridge falls' } },
    { name: 'Castle', what: 'Keep it raised for two seconds, and walls grow on both sides of you. They stand for six more seconds when you move on.', arena: 'Keep it raised for two seconds, and walls grow on both sides of you. They stand for two seconds.', sounds: { form3: 'walls rise' } },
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
