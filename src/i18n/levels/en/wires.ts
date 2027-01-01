import type { LevelTexts } from '../types';

export const wires: LevelTexts = {
  monowire: [
    {},
    { name: 'Hot Tip', line: 'The tip of the wire burns much hotter.', what: 'The outermost quarter of the wire is white hot: Whoever the tip hits burns more than half as hot again. Keep your distance.',
      or: { name: 'Deadline', line: 'It leaves a line of fire nobody crosses.', what: 'Every strike burns a curved line into the ground in front of you. For a second it lights whoever steps over it.', sounds: { form1: 'the line burns' } } },
    { name: 'Merry-Go-Round', line: 'Every third strike goes all around you.', what: 'With every third strike the wire runs in a full circle and back again. It hits everybody around you twice, even behind your back.', arena: 'With every third strike the wire runs in a full circle and back again. Nobody gets behind your back unharmed.', sounds: { mode4: 'all the way around' },
      or: { name: 'House Arrest', line: 'The wire ties their legs for a moment.', what: 'It winds around the legs of everybody it hits and holds them for a moment. After that they are free for a while. Bosses get loose sooner.', arena: 'It winds around the legs of whoever it hits and holds them for a blink.', sounds: { form2: 'around the legs' } } },
    { name: 'Burnout', line: 'Whoever burns already burns out at once.', what: 'Hit somebody who is burning, and a good part of what is left of the fire hurts at once. Then it is out, and the next strike lights them again.', sounds: { form3: 'burns out' } },
  ],
  twinwire: [
    {},
    { name: 'Hot Gossip', line: 'The fire jumps to others further away.', lineArena: 'Both wires hit harder.', what: 'The fire jumps across wider gaps, and from everybody who burns to several others at a time.', arena: 'There is nobody to jump to, so both wires hit a little harder.' },
    { name: 'Hands Off', line: 'Whoever gets too close to you catches fire.', what: 'The wires glow around you while you hold them: Whoever comes too close catches fire, even from behind.' },
    { name: 'In It Together', line: 'Every fourth strike ties them together.', lineArena: 'Every fourth strike hits much harder.', what: 'Every fourth strike ties together whoever it hits. If one of them dies, the wire burns through all the others.', arena: 'There is nobody to tie together, so every fourth strike hits much harder.', sounds: { mode16: 'strike that ties', form1: 'tied', form2: 'the wire burns through' } },
  ],
  longwire: [
    {},
    { name: 'Sonic Boom', line: 'The end of the wire bangs and stuns.', what: 'The end of the wire is faster than sound: The bang hurts and stuns everybody around it.', sounds: { form1: 'the bang' } },
    { name: 'Campfire', line: 'Whoever burns to death leaves a fire.', lineArena: 'The wire hits harder.', what: 'Where somebody burns to death a fire stays on the ground for a while and lights everybody who walks through.', arena: 'Hardly anybody burns to death there, so the wire hits a little harder.', sounds: { form2: 'a campfire' } },
    { name: 'Lighthouse', line: 'Every fourth strike stays and turns with you.', what: 'Every fourth strike stays for a second as a glowing beam. It turns to where you look and cuts everybody it touches.', sounds: { mode16: 'the beam' } },
  ],
};
