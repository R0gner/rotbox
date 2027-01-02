/**
 * What `couchgames-check` needs to know about this game: how a recorded one goes on, which things are in the picture, and which limits
 * they have. src/render/renderer.ts makes the picture as always, only that nobody draws it (pixi.ts). `npm run look`, tests/unit/steady.test.ts
 */
import './browser';
import type { Happened, Limits, Moment, Play, Recording, Start, Subject } from 'couchgames-check/check';
import { Painting } from '../../src/render/ground';
import { Renderer } from '../../src/render/renderer';
import { Bots, createBot, type BotSkill } from '../../src/sim/bot';
import { ABILITIES, CHARACTERS, LEARN, WEAPONS, type AbilityId, type CharacterId, type WeaponId } from '../../src/sim/content';
import { DEMO, startDemo, stepDemo } from '../../src/sim/demo';
import { giveAbility, giveWeapon } from '../../src/sim/lab';
import { saveSim } from '../../src/sim/save';
import type { FieldChoice, ThemeChoice } from '../../src/sim/fields';
import { AIMS as LEAST, Sim, TICK, angleDiff, type GameEvent, type Mode, type PlayerInput } from '../../src/sim/sim';
import again from '../../tests/plays/again.json';
import aid from '../../tests/plays/aid.json';
import aisles from '../../tests/plays/aisles.json';
import arena from '../../tests/plays/arena.json';
import axes from '../../tests/plays/axes.json';
import bite from '../../tests/plays/bite.json';
import blinks from '../../tests/plays/blinks.json';
import boss from '../../tests/plays/boss.json';
import bounce from '../../tests/plays/bounce.json';
import buzzsaw from '../../tests/plays/buzzsaw.json';
import claim from '../../tests/plays/claim.json';
import coins from '../../tests/plays/coins.json';
import crate from '../../tests/plays/crate.json';
import creek from '../../tests/plays/creek.json';
import demo from '../../tests/plays/demo.json';
import dog from '../../tests/plays/dog.json';
import fields from '../../tests/plays/fields.json';
import flames from '../../tests/plays/flames.json';
import grave from '../../tests/plays/grave.json';
import graves from '../../tests/plays/graves.json';
import grip from '../../tests/plays/grip.json';
import guns from '../../tests/plays/guns.json';
import hearts from '../../tests/plays/hearts.json';
import image from '../../tests/plays/image.json';
import late from '../../tests/plays/late.json';
import launcher from '../../tests/plays/launcher.json';
import menu from '../../tests/plays/menu.json';
import scythe from '../../tests/plays/scythe.json';
import shop from '../../tests/plays/shop.json';
import spare from '../../tests/plays/spare.json';
import storm from '../../tests/plays/storm.json';
import swing from '../../tests/plays/swing.json';
import tower from '../../tests/plays/tower.json';
import trains from '../../tests/plays/trains.json';
import wires from '../../tests/plays/wires.json';
import { EXCEPTIONS } from './fine';
import { Bullets, Happens } from './happens';
import { Lens } from './lens';

/** The game paints the next field for a few ms in every picture, so how many it takes depends on the machine. Here it is always one. */
const { step: paint } = Painting.prototype;
Painting.prototype.step = function () { return paint.call(this, Infinity); };

/** Computer players do everything, so there are no inputs: seed and setup are the whole game */
interface Setup {
  characters: CharacterId[]; skill: BotSkill; mode: Mode;
  /** The first one. Later ones begin in the shop, with about as much money as somebody has by then, and with abilities that can have every level. */
  wave: number;
  /** Instead of that much, for a moment that needs something dear */
  money?: number;
  /** What somebody has from the beginning: who, which weapon or ability, and its level. Computer players hardly ever buy some of them. */
  gives?: [number, WeaponId | AbilityId, number][];
  /** boss: another field after every boss, new: after every wave */
  fields?: FieldChoice;
  /** The yard without it */
  theme?: ThemeChoice;
  /** So many steps are over when it begins. Nobody looks at them, that is much quicker. */
  skip: number;
}
/** The game behind the menus: who plays and how it begins says src/sim/demo/ */
interface Behind { demo: true; skip: number }
/** Without anybody at the screen the camera follows all of them, so all of them have to be in the picture */
const EVERYBODY: ReadonlySet<number> = new Set(Array.from({ length: DEMO.players }, (_, i) => i));
/** Steps that somebody stands in the shop */
const SHOPPING = 30;

/** What a game does by itself */
interface Game {
  sim: Sim;
  /** One step, without whatever happens outside of the rules */
  goes(): void;
  minds(): object;
  /** Who sits at this screen, null: the camera follows everybody */
  own: Set<number> | null;
  aims: Renderer['aims'];
  /** Between two waves there is a shop in the way, so nobody sees what changes there */
  shops: boolean;
}

/** Nobody sits there, and there is no shop */
function behind(seed: number): Game {
  const sim = new Sim(seed, DEMO.players), show = startDemo(sim);
  return { sim, goes: () => stepDemo(sim, show), minds: () => ({}), own: null, aims: () => null, shops: false };
}

function match(seed: number, { characters, skill, mode, wave, money, gives = [], fields, theme }: Setup): Game {
  // The first one is somebody at this screen, the others are computer players of the rules
  const sim = new Sim(seed, characters.length, { characters, mode, fields, theme }), bots = new Bots(seed), first = createBot(0, skill, seed);
  for (const p of sim.players.slice(1)) p.cpu = skill;
  if (mode === 'waves' && wave > 1) {
    sim.wave = wave - 1;
    // Abilities have the experience for every level, so that the money goes where it went when the games were chosen for what happens in them
    for (const p of sim.players) { p.money = money ?? 260 * wave; for (const a of p.abilities) a.xp = LEARN.abilities.at(-1)!; }
    sim.openShop();
  }
  for (const [who, id, tier] of gives) {
    if (id in ABILITIES) giveAbility(sim, who, id as AbilityId, tier);
    else giveWeapon(sim, who, CHARACTERS[characters[who]!].slots[0].some((cat) => cat === WEAPONS[id as WeaponId].cat) ? 0 : 1, id as WeaponId, tier);
  }
  let open = 0;
  /** What the first one is going to do in the next step: a hand is on its way there before the rules hear of it */
  let next: PlayerInput | null = null;
  const says = (): PlayerInput => (next ??= first.input(sim));
  const goes = (): void => {
    if (sim.phase !== 'shop') { sim.step(bots.drive(sim, [says()])); next = null; return; }
    if (open++ < SHOPPING) return;
    open = 0;
    first.shop(sim); bots.shop(sim);
  };
  return {
    sim, goes, minds: () => ({ bots: bots.minds, first: first.mind }), own: new Set([0]), shops: true,
    // Like somebody with a mouse or a stick, see aimOf() in src/main.ts: it is known in every picture, and not only in every step
    aims: (p, part) => {
      if (p.id !== 0 || sim.phase === 'shop') return null;
      const { mx, my, ax = mx, ay = my } = says();
      return Math.hypot(ax, ay) > LEAST ? p.face + angleDiff(Math.atan2(ay, ax), p.face) * part : null;
    },
  };
}

async function begin({ seed, setup, pictures }: Start): Promise<Play<never>> {
  const how = setup as Setup | Behind, { skip } = how, { sim, goes, minds, own, aims, shops } = 'demo' in how ? behind(seed) : match(seed, how);
  let acc = 0, cut = false, happens: Happens | null = null, events: GameEvent[] = [], happened: Happened[] = [];
  const step = (): void => {
    goes();
    if (happens) {
      cut ||= shops && sim.events.some((e) => e.t === 'shop' || e.t === 'wave');
      happened.push(...happens.after());
      events.push(...sim.events);
    }
    sim.events = [];
  };
  for (let n = 0; n < skip; n++) step();
  if (!pictures) return { step, state: () => ({ ...saveSim(sim), ...minds() }) };

  const renderer = await Renderer.create({ appendChild() {} } as unknown as HTMLElement, 'webgl'), bullets = new Bullets(sim), lens = new Lens(renderer, sim, bullets.of), { label } = renderer;
  renderer.shakeOn = false;                         // an explosion shakes the whole picture, that is meant
  renderer.focus = own;
  renderer.reset(sim);
  renderer.aims = aims;
  happens = new Happens(sim, lens, bullets);
  renderer.label = (...args) => { const before = lens.said(); label.apply(renderer, args); happened.push({ name: 'says', of: lens.said().filter((id) => !before.includes(id)) }); };
  return {
    step, state: () => sim,
    // The same as advance() in src/main.ts
    picture(seconds): Moment {
      acc += seconds;
      while (acc >= TICK - 1e-7) { acc -= TICK; step(); }
      renderer.handle(events, sim);
      lens.begin();
      const held = renderer.holds;
      renderer.render(lens.sim, shops && sim.phase === 'shop' ? 1 : acc / TICK, seconds);
      // Behind the shop: nothing moves until the next field is there, and then everything is somewhere else
      cut ||= held || renderer.holds;
      const moment: Moment = { things: lens.things(own ?? EVERYBODY), events: happened, counts: lens.counts, cut };
      events = []; happened = []; cut = false;
      return moment;
    },
  };
}

/** The camera follows whoever sits at this screen, everybody else may leave the picture */
const LEAVES: Limits = { outside: Infinity };
/** Of what is so small nobody sees less than a pixel */
const SMALL: Limits = { ...LEAVES, back: 1 };
/** None of the plays has to have one */
const RARE: Limits = { ...LEAVES, rare: true };
/** Whoever aims looks there at once, with a mouse, a stick and a finger */
const AIMS: Limits = { jumpTurn: 360 };

const subject: Subject<never> = {
  name: 'rotbox', step: 1000 * TICK, begin,
  plays: { menu, demo, coins, claim, crate, bite, grip, storm, bounce, buzzsaw, tower, late, boss, aid, launcher, shop, fields, graves, aisles, creek, trains, swing, arena,
    scythe, wires, dog, guns, again, image, flames, axes, grave, blinks, hearts, spare } as Record<string, Recording<unknown>> as Record<string, Recording<never>>,
  kinds: {
    camera: {}, 'own player': AIMS, player: { ...LEAVES, ...AIMS }, limb: { ...SMALL, ...AIMS },
    // It sways a little with the body
    weapon: { ...LEAVES, ...AIMS, backTurn: 2 },
    zombie: SMALL, boss: LEAVES, egg: LEAVES, spit: LEAVES,
    // They sway while they walk
    helper: { ...LEAVES, backTurn: 2 },
    structure: LEAVES, bullet: SMALL, grenade: SMALL, barrel: LEAVES, crate: LEAVES, find: LEAVES, coin: LEAVES, ground: LEAVES, number: LEAVES,
    clod: RARE, present: RARE, field: RARE,
  },
  counts: { effects: 2200, pieces: 4000 },
  exceptions: EXCEPTIONS,
};
export default subject;
