/**
 * The game behind the menus: two who know what they are doing go from one scene to the next, see scenes.ts. The page and
 * tools/check/adapter.ts both play it from here, so what is looked at is what people see. It is a lab for the rules, without waves, shop
 * or end, and everything else is said from the outside: nothing of it is in the rules, in what is sent or in what is saved.
 */
import { COINS, type AbilityId, type CharacterId, type WeaponId } from '../content';
import { Lab, giveAbility, giveWeapon, setCharacter } from '../lab';
import type { PlayerInput, Sim } from '../sim';
import { Actor, type Point } from './actor';
import { SCENES, type Scene, type SceneId } from './scenes';
import { Stage, type Script } from './stage';

export const DEMO = { players: 2, wave: 4 };
/** Seconds: a scene is over by then whatever happens, and so much time is between two big ones */
export const LONGEST = 45;
const BIG = 60;

/** Who, what they shoot with and its level, and what they do to a crowd. Both can shoot, and one of them has a grenade. */
type Part = readonly [char: CharacterId, gun: WeaponId, level: number, special: AbilityId];
const PAIRS: readonly (readonly [Part, Part])[] = [
  [['survivor', 'rifle', 3, 'grenade'], ['gunner', 'smg', 3, 'storm']],
  [['engineer', 'smg', 3, 'turret'], ['acrobat', 'pistol', 3, 'grenade']],
  [['survivor', 'shotgun', 3, 'grenade'], ['hunter', 'bow', 3, 'sic']],
  [['medic', 'smg', 3, 'grenade'], ['ninja', 'kunai', 3, 'knives']],
  [['acrobat', 'smg', 3, 'grenade'], ['necromancer', 'skullstaff', 3, 'raise']],
  [['survivor', 'crossbow', 2, 'grenade'], ['engineer', 'shotgun', 3, 'turret']],
];

/** The scenes without anything big */
const SMALL = (Object.keys(SCENES) as SceneId[]).filter((id) => !(SCENES[id] as Scene).big);

export class Show {
  readonly duo: readonly [Actor, Actor];
  readonly stage: Stage;
  /** What is played right now, or on the way to it */
  scene: SceneId;
  /** How many scenes there have been */
  played = 0;
  private script: Script;
  private began = 0;
  private bigAt = 0;
  private deck: SceneId[] = [];

  constructor(private readonly sim: Sim) {
    this.duo = [new Actor(sim, 0), new Actor(sim, 1)];
    this.stage = new Stage(sim, this.duo);
    // One without anything big, and both are there already: somebody who looks for five seconds sees it begin
    this.scene = sim.rng.pick(SMALL);
    const marks = this.marks(SCENES[this.scene]);
    this.duo.forEach(({ p }, n) => { sim.map.collide(marks[n]!.x, marks[n]!.y, 15); p.x = p.px = sim.map.ox; p.y = p.py = sim.map.oy; });
    this.script = SCENES[this.scene].play(this.stage);
  }

  /** What both do in the next step */
  inputs(): PlayerInput[] {
    if (this.script.next().done || this.sim.time > this.began + LONGEST) this.change();
    this.stage.flow();
    const [a, b] = this.duo;
    return [a.input(b), b.input(a)];
  }

  private change(): void {
    const { sim, stage } = this;
    this.played++;
    // Nobody walks around for them here, so they do not pile up
    for (const c of sim.coins) if (!c.pull) c.out ??= COINS.fade;
    this.began = sim.time;
    // Every scene once, in another order each time
    if (!this.deck.length) this.deck = (Object.keys(SCENES) as SceneId[]).filter((id) => id !== this.scene).map((id) => ({ id, by: sim.rng.next() })).sort((x, y) => x.by - y.by).map(({ id }) => id);
    const fits = (id: SceneId) => id !== this.scene && !(this.big(id) && sim.time < this.bigAt);
    // Only big ones left, and it is too early for them
    const n = this.deck.findIndex(fits);
    this.scene = n < 0 ? sim.rng.pick(SMALL.filter((id) => id !== this.scene)) : this.deck.splice(n, 1)[0]!;
    if (this.big(this.scene)) this.bigAt = sim.time + BIG;
    const marks = this.marks(SCENES[this.scene]), scene = SCENES[this.scene];
    // That one begins with a grenade
    for (const o of this.duo) o.saves = this.scene === 'breach';
    this.script = (function* () {
      yield* stage.travel(marks);
      yield* scene.play(stage);
    })();
  }
  private big(id: SceneId): boolean { return !!(SCENES[id] as Scene).big; }
  /** Where it begins. Without a corner on this field it is played in the open. */
  private marks(scene: Scene): readonly [Point, Point] {
    const marks = scene.marks(this.stage);
    if (marks) return marks;
    this.scene = 'backs';
    return SCENES.backs.marks(this.stage)!;
  }
}

/** Nobody can die, and it never ends. Two others with each start. */
export function startDemo(sim: Sim): Show {
  sim.lab = new Lab();
  sim.god = true;
  sim.wave = DEMO.wave;
  sim.toSpawn = 0;
  Object.assign(sim, { barrels: [], crates: [], finds: [], arrivals: [], generator: null });
  sim.rng.pick(PAIRS).forEach(([char, gun, level, special], pid) => {
    setCharacter(sim, pid, char);
    giveWeapon(sim, pid, 0, gun, level);
    giveAbility(sim, pid, special, 3);
  });
  sim.events = [];
  return new Show(sim);
}
export function stepDemo(sim: Sim, show: Show): void { sim.step(show.inputs()); }
