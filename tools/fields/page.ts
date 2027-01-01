/** Shows one draft with the renderer of the game and a game that computer players have played on it: ?theme=forest&seed=2&near=1 */
import { Texture } from 'pixi.js';
import '../../src/look/basics.css';
import { Renderer } from '../../src/render/renderer';
import { Bots, createBot } from '../../src/sim/bot';
import { Z_BOSS, Z_BROOD, Z_DIGGER } from '../../src/sim/content';
import { Rng } from '../../src/sim/rng';
import { COLS, TILE, WORLD_H, WORLD_W } from '../../src/sim/map';
import { Sim, TICK } from '../../src/sim/sim';
import { paintGround, paintThings, paintTrain } from './paint';
import { TRACK, planField, type Plan, type Theme } from './plan';

const q = new URLSearchParams(location.search), theme = q.get('theme') ?? 'yard', seed = Number(q.get('seed') ?? 1), near = q.has('near'), steps = Number(q.get('steps') ?? 430);
const BOSS: Record<string, number> = { yard: Z_BOSS, graveyard: Z_DIGGER, supermarket: Z_BOSS, underground: Z_BROOD, forest: Z_BOSS };

// Chance of the effects: the same picture every time
const chance = new Rng(5); Math.random = () => chance.next();

const plan: Plan | null = theme === 'yard' ? null : planField(theme as Theme, seed);
const sim = new Sim(seed, 4, { characters: ['survivor', 'knight', 'pyro', 'hunter'] }), bots = new Bots(seed), first = createBot(0, 'hard', seed);
for (const p of sim.players.slice(1)) p.cpu = 'hard';
const clear = (x: number, y: number): boolean => [-1, 0, 1].every((r) => [-1, 0, 1].every((c) => !sim.map.solid[(Math.floor(y / TILE) + r) * COLS + Math.floor(x / TILE) + c]));
const dry = (x: number, y: number): boolean => (plan?.flat[Math.floor(y / TILE) * COLS + Math.floor(x / TILE)] ?? 0) < 2;
if (plan) { sim.map.solid.set(plan.solid.map((v) => (v ? 1 : 0))); sim.map.props.length = 0; }
sim.wave = 11; for (const p of sim.players) p.money = 2200;
sim.barrels = []; sim.generator = null; sim.openShop();
let waits = 0, begun = false;
const shops = (): void => { if (waits++ > 60) { waits = 0; first.shop(sim); bots.shop(sim); } };
/** Barrels where there is room on this field, the game has put them where there was room on another one */
const putBarrels = (): void => {
  const rng = new Rng(seed + 77); sim.barrels = []; sim.generator = null;
  for (let t = 0; t < 400 && sim.barrels.length < 6; t++) { const x = (rng.int(3, 44) + 0.5) * TILE, y = (rng.int(3, 28) + 0.5) * TILE; if (clear(x, y) && dry(x, y) && !sim.barrels.some((b) => Math.hypot(b.x - x, b.y - y) < 300)) sim.barrels.push({ x, y, hp: 12, kind: 'fire' }); }
};
for (let n = 0; n < 20000 && (n < steps || sim.phase === 'shop'); n++) {
  if (sim.phase === 'shop') { shops(); continue; }
  if (!begun) { begun = true; putBarrels(); }
  sim.events = []; sim.step(bots.drive(sim, [first.input(sim)]));
  for (const p of sim.players) p.hp = Math.max(p.hp, p.stats.maxHp * 0.6);
}
// One of the large ones, a crate, and enough of the others: whoever draws the picture wants to see them everywhere
const rng = new Rng(seed + 3), inside = (x: number, y: number): boolean => x > 60 && y > 60 && x < WORLD_W - 60 && y < WORLD_H - 60 && clear(x, y);
const spot = (away: number): { x: number; y: number } => { for (let t = 0; t < 900; t++) { const x = rng.range(100, WORLD_W - 100), y = rng.range(100, WORLD_H - 100); if (inside(x, y) && sim.players.every((p) => Math.hypot(p.x - x, p.y - y) > away)) return { x, y }; } return { x: 300, y: 300 }; };
const [me] = sim.players as [Sim['players'][number]];
// Nobody stands in anybody else
for (const p of sim.players) for (let t = 0; t < 300 && sim.players.some((o) => o !== p && Math.hypot(o.x - p.x, o.y - p.y) < 95); t++) {
  const a = rng.range(0, 6.28), d = 60 + t, x = me.x + Math.cos(a) * d, y = me.y + Math.sin(a) * d;
  if (p !== me && x > 60 && y > 60 && x < WORLD_W - 60 && y < WORLD_H - 60 && !sim.map.isSolid(x, y) && sim.map.lineOfSight(me.x, me.y, x, y)) { sim.map.collide(x, y, 16); p.x = p.px = sim.map.ox; p.y = p.py = sim.map.oy; }
}
let big = spot(260); for (let t = 0; t < 60; t++) { const s = spot(260); if (Math.hypot(s.x - me.x, s.y - me.y) < Math.hypot(big.x - me.x, big.y - me.y)) big = s; }
sim.spawnZombie(BOSS[theme]!, big.x, big.y, 0);
for (let n = sim.zn; n < 46; n++) { const s = spot(190); sim.spawnZombie(rng.pick([0, 0, 0, 0, 1, 2, 3, 4]), s.x, s.y, 0); }
let box = spot(330); for (let t = 0; t < 40 && !dry(box.x, box.y); t++) box = spot(330);
sim.crates = []; sim.finds = []; sim.crates.push({ ...box, hp: 60, kind: 'weapon' });
for (const t of plan?.things ?? []) if (t.kind === 'grave') sim.spawnZombie(0, t.c * TILE + 25, t.r * TILE + 26, 0.34);

const renderer = await Renderer.create(document.body, 'webgl'), r = renderer as unknown as Record<string, unknown> & Renderer;
renderer.setGraphics({ resolution: 100, effects: 'high' } as never);
renderer.reset(sim, seed);
let took = '';
if (plan) {
  const from = performance.now(), things = paintThings(plan), ground = paintGround(plan);
  took = `${Math.round(performance.now() - from)} ms to paint`;
  if (theme === 'underground') {
    const nose = 640, { x, y } = paintTrain(plan, things, nose), row = (i: number): boolean => plan.flat[Math.floor(sim.zy[i]! / TILE) * COLS] === TRACK || plan.flat[Math.floor(sim.zy[i]! / TILE) * COLS + 1] === TRACK;
    // Nobody stands on a train. Somebody stands in front of it
    for (let i = 0; i < sim.zn; i++) if (row(i) && sim.zx[i]! < nose + 40 && Math.abs(sim.zy[i]! - y) < 120) { sim.zx[i] = sim.zpx[i] = nose + 90 + ((i * 53) % 260); sim.zy[i] = sim.zpy[i] = y - 24 + ((i * 31) % 50); }
    sim.barrels = sim.barrels.filter((b) => b.x > nose + 60 || Math.abs(b.y - y) > 110);
    sim.map.lamps.push({ x: x + 160, y });
  }
  (r.ground as { texture: Texture }).texture = Texture.from(ground); (r.props as { texture: Texture }).texture = Texture.from(things);
}
if (!near) {
  // The whole field in one picture, whatever the camera of a game would show
  r.camera = () => {
    const { width: W, height: H } = renderer.app.screen, zoom = Math.min(W / (WORLD_W + 40), H / (WORLD_H + 40));
    for (const c of [r.below, r.above] as { scale: { set(n: number): void }; position: { set(x: number, y: number): void } }[]) { c.scale.set(zoom); c.position.set(W / 2 - (WORLD_W / 2) * zoom, H / 2 - (WORLD_H / 2) * zoom); }
    (r.cam as { zoom: number }).zoom = zoom;
    return { l: -60, r: WORLD_W + 60, t: -60, b: WORLD_H + 60 };
  };
}
// A few steps with pictures, so that blows, shots and light are on their way
for (let k = 0; k < 10; k++) { sim.events = []; if (sim.phase === 'wave') sim.step(bots.drive(sim, [first.input(sim)])); renderer.handle(sim.events, sim); renderer.render(sim, 1, TICK); }
document.title = `ready ${theme} ${seed} zombies ${sim.zn} phase ${sim.phase} ${took}`;
