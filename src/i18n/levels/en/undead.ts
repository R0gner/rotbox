import type { LevelTexts } from '../types';

export const undead: LevelTexts = {
  wand: [
    {},
    { name: 'Whisper', what: 'Bolts grow stronger with everyone they pass who has just died or whom you have raised, up to three times.', sounds: { form1: 'gets stronger' } },
    { name: 'Hex', what: 'Every sixth bolt puts a hex on its target: the next three deaths nearby hurt it as well.', arena: 'Every sixth bolt hits harder.', sounds: { mode1: 'hex bolt', form2: 'hexed', form3: 'a death strikes back' } },
    { name: 'Bone Conductor', what: 'Every bolt leaves a note in the air. The sixth one plays them all, and each flies at the closest enemy.', sounds: { mode1: 'the sixth bolt', form10: 'first note', form11: 'second note', form12: 'third note', form13: 'fourth note', form14: 'fifth note' } },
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
    { name: 'Pallbearers', what: 'Your dead carry the load together: each one close by takes a fifth off every hit, up to three.' },
    { name: 'Old Habits', what: 'They remember what they were: runners leap, brutes charge, spitters leave pools of acid.', sounds: { form2: 'runner leaps', form3: 'brute charges' } },
    { name: 'Again', what: 'Whoever falls gets up once more, with half the health. Bloaters burst both times.', sounds: { form1: 'gets up again' } },
    { name: 'King of Graves', what: 'Press again while six of them are up: they become a hydra of bones that bites with six heads at once.', sounds: { form5: 'becomes a hydra', form6: 'hydra bites' } },
  ],
};
