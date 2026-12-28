import type { LevelTexts } from '../types';

export const undead: LevelTexts = {
  wand: [
    {},
    { name: 'Shooting Star', line: 'The further a bolt flies, the harder it hits.', what: 'A bolt grows on its way. At the end of its range it hits almost twice as hard as right in front of you.',
      or: { name: 'Bogeyman', line: 'Every fourth bolt makes one run away.', lineArena: 'Every fourth bolt hits harder and shoves.', what: 'Every fourth bolt frightens whoever it hits, and they run away from you for a moment.', arena: 'Every fourth bolt hits harder and throws back.', sounds: { mode2: 'bolt of fear', form4: 'scream' } } },
    { name: 'Evil Eye', line: 'Every hit on the same one hurts more.', lineArena: 'Every bolt hits harder.', what: 'Every hit makes the curse on its target stronger, up to three times, and with it all further hits. After a few seconds without one it fades.', arena: 'Dark bolts that hit harder than before.', sounds: { form2: 'curse is complete' },
      or: { name: 'Forked Lightning', line: 'A bolt that hits splits into two.', what: 'A bolt that hits somebody splits into two weaker ones that look for others.', sounds: { form5: 'splits' } } },
    { name: 'Bone Conductor', line: 'Every sixth bolt plays a volley of notes.', what: 'Every bolt leaves a note in the air. The sixth one plays them all, and each flies at the closest enemy.', sounds: { mode16: 'the sixth bolt', form10: 'first note', form11: 'second note', form12: 'third note', form13: 'fourth note', form14: 'fifth note' } },
  ],
  skullstaff: [
    {},
    { name: 'Chatterer', what: 'The skull bites everyone it passes a second time.', sounds: { form1: 'second bite' } },
    { name: 'Company', what: 'Whoever the skull kills joins in: up to three more skulls fly on.', arena: 'The skull bites a second time, and harder than before.', sounds: { form2: 'joins in' } },
    { name: 'Lich Lord', what: 'Your skulls come back and circle you, up to six. They bite whoever comes close, and your next shot sends them all.', sounds: { mode3: 'sends them all', form3: 'comes back', form5: 'bites' } },
  ],
  soulstorm: [
    {},
    { name: 'Undertow', what: 'Souls that hit nobody come back and circle you, until someone comes close enough.', sounds: { form1: 'comes back', form2: 'leaves again' } },
    { name: 'Lament', what: 'Four souls in the same body make it scream, which hurts and stuns everyone around it.', arena: 'The souls hit harder. Those that miss still come back to you.', sounds: { form3: 'scream' } },
    { name: 'Eye of the Storm', what: 'Keep firing, and every fifth shot opens an eye: a whirl that drifts ahead, pulls enemies in and spits souls.', sounds: { form4: 'the eye opens' } },
  ],
  raise: [
    {},
    { name: 'Pallbearers', line: 'Side by side your dead take less damage.', what: 'Your dead carry the load together: each one close by takes a fifth off every hit, up to three.' },
    { name: 'Old Habits', line: 'They leap, charge and spit as in life.', what: 'They remember what they were: runners leap, brutes charge, spitters leave pools of acid.', sounds: { form2: 'runner leaps', form3: 'brute charges' } },
    { name: 'Again', line: 'Whoever falls gets up once more.', what: 'Whoever falls gets up once more, with half the health. Bloaters burst both times.', sounds: { form1: 'gets up again' } },
    { name: 'King of Graves', line: 'Press again to turn six of them into a hydra.', what: 'Press again while six of them are up: they become a hydra of bones that bites with six heads at once.', sounds: { form5: 'becomes a hydra', form6: 'hydra bites' } },
  ],
  claws: [
    {},
    { name: 'Open Wounds', what: 'Every hit opens a wound that bleeds on, up to five on the same enemy. They close when you leave them alone for two seconds.', arena: 'Opponents do not bleed, but every hit is harder.' },
    { name: 'Feast', what: 'Kill someone with five wounds, and your next three hits are certain to be critical.', arena: 'Opponents do not bleed, but every hit is harder.', sounds: { mode1: 'after a feast', form1: 'gulp' } },
    { name: 'Elder Blood', what: 'After every hit, spilt blood becomes a third claw that strikes a moment later and reaches twice as far.', sounds: { form2: 'claw of blood' } },
  ],
  scythe: [
    {},
    { name: 'Harvest', what: 'Everyone you hit makes your next swing stronger, by 8% each and up to six. Best against a crowd.' },
    { name: 'Reaper\'s Due', what: 'Whoever has less than 15% health left after your swing dies. Only the big ones are spared.', arena: 'Every hit is harder. Opponents are not finished off.', sounds: { form2: 'someone is due' } },
    { name: 'Last Harvest', what: 'The souls of those who were due stay with you. With eight of them, your next swing sends a blade of moonlight around you.', arena: 'Every hit is harder. Nobody gives you a soul here.', sounds: { mode1: 'swing of the last harvest', form3: 'blade of moonlight' } },
  ],
  wraith: [
    {},
    { name: 'Cold Touch', line: 'Whoever you walk through gets slower.', lineArena: 'You stay a ghost for longer.', what: 'Whoever you walk through is a third slower for two seconds.', arena: 'You stay a ghost for longer. Opponents do not feel the cold.', sounds: { form1: 'cold touch' } },
    { name: 'Collector', line: 'You take souls from those you walk through.', lineArena: 'You stay a ghost for even longer.', what: 'Walking through the living takes a soul from every fourth one, which makes your raised dead stronger.', arena: 'You stay a ghost for longer. Opponents keep their souls.', sounds: { form2: 'soul taken' } },
    { name: 'Possession', line: 'End it in an enemy, who then fights for you.', lineArena: 'You stay a ghost for longer once more.', what: 'End it inside an enemy to take them along: they fight for you for five seconds. Does not work on bosses.', arena: 'You stay a ghost for longer. Opponents cannot be possessed.', sounds: { form3: 'possessed' } },
    { name: 'Banshee', line: 'It ends in a scream that drives them away.', lineArena: 'It ends in a scream that stuns them.', what: 'It ends in a scream: everyone you walked through runs away for two seconds and gives a second soul if they die meanwhile.', arena: 'It ends in a scream that stuns opponents close by for a moment.', sounds: { form4: 'scream' } },
  ],
  bats: [
    {},
    { name: 'Blood Trail', line: 'The bats bite everybody you fly over.', what: 'The bats bite everyone they fly over.', sounds: { form1: 'bite in flight' } },
    { name: 'Scatter', line: 'You fly as three swarms that all bite.', what: 'You fly as three swarms side by side, and all of them bite. Press again to land where the swarm on the side you look to is.' },
    { name: 'Roost', line: 'Two bats stay with you for a while.', what: 'Two bats stay with you for six seconds after landing and bite whoever comes close.', sounds: { form2: 'bite of the roost' } },
    { name: 'Night Court', line: 'The bats stay, and kills call more of them.', lineArena: 'Two bats stay until the round is over.', what: 'The bats stay until the fight is over. Every tenth kill calls another one, up to six.', arena: 'Two bats stay with you until the round is over.' },
  ],
  bloodnova: [
    {},
    { name: 'Clot', line: 'Health you cannot use stops whole hits.', what: 'Health you have no room for becomes clots: up to two, and each one stops a hit completely.', arena: 'Health you have no room for becomes a clot that stops one hit completely.', sounds: { form1: 'clots', form2: 'clot stops a hit' } },
    { name: 'Red Tide', line: 'Its pool makes you faster and them slower.', what: 'It leaves a pool of blood for five seconds: you are a quarter faster in it, enemies a quarter slower.' },
    { name: 'Transfusion', line: 'It strikes everybody a second time.', what: 'A second heartbeat pulls and hurts everyone once more. Health you have no room for goes to friends within reach first.', sounds: { form3: 'second heartbeat', form4: 'health for a friend' } },
    { name: 'Blood Moon', line: 'The blood of the dead strikes the closest.', lineArena: 'Both heartbeats hit harder.', what: 'For six seconds, the blood of everyone who dies near you strikes the closest enemy.', arena: 'Both heartbeats hit harder. The moon finds no blood here.', sounds: { form5: 'the moon rises', form6: 'blood strikes' } },
  ],
};
