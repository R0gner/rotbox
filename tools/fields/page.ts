/** One moment of a game on a field, see shoot.mjs */
import '../../src/look/basics.css';
import { Renderer } from '../../src/render/renderer';
import { Bots, createBot } from '../../src/sim/bot';
import { Z_DIGGER } from '../../src/sim/content';
import type { ThemeId } from '../../src/sim/fields';
import { Rng } from '../../src/sim/rng';
import { COLS, TILE, WORLD_H, WORLD_W } from '../../src/sim/map';
import { WATER } from '../../src/sim/fields/types';
import { Sim, TICK } from '../../src/sim/sim';
import { SOURCE } from '../../src/sim/tally';
const q = new URLSearchParams(location.search), seed = Number(q.get('seed') ?? 1), near = q.has('near'), theme = (q.get('theme') ?? 'graveyard') as ThemeId;
const chance = new Rng(5); Math.random = () => chance.next();
const sim = new Sim(seed, 4, { characters: ['survivor', 'knight', 'pyro', 'hunter'], theme }), bots = new Bots(seed), first = createBot(0, 'hard', seed);
for (const p of sim.players.slice(1)) p.cpu = 'hard';
sim.wave = 11; for (const p of sim.players) p.money = 2200;
sim.openShop();
let waits = 0;
for (let n = 0; n < 20000 && (n < Number(q.get('steps') ?? 1100) || sim.phase === 'shop'); n++) {
  if (sim.phase === 'shop') { if (waits++ > 60) { waits = 0; first.shop(sim); bots.shop(sim); } continue; }
  sim.events = []; sim.step(bots.drive(sim, [first.input(sim)]));
  for (const p of sim.players) p.hp = Math.max(p.hp, p.stats.maxHp * 0.6);
}
const rng = new Rng(seed + 3), me = sim.players[0]!;
for (let t = 0; t < 4000 && sim.zn < 100; t++) { const x = rng.range(60, WORLD_W - 60), y = rng.range(60, WORLD_H - 60); if (!sim.map.isSolid(x, y) && sim.players.every((p) => Math.hypot(p.x - x, p.y - y) > 190)) sim.spawnZombie(rng.pick([0, 0, 0, 0, 1, 2, 3, 4]), x, y, 0); }
for (let t = 0; t < 400; t++) { const a = rng.range(0, 6.28), x = me.x + Math.cos(a) * 300, y = me.y + Math.sin(a) * 300; if (x > 80 && y > 80 && x < WORLD_W - 80 && y < WORLD_H - 80 && !sim.map.isSolid(x, y)) { sim.spawnZombie(Z_DIGGER, x, y, 0); break; } }
for (const e of sim.map.exits.slice(0, 8)) sim.spawnZombie(0, e.x, e.y, 0.4);
if (q.get('after') === 'topple') for (const n of sim.map.tips.keys()) sim.map.tip(n, 1 + (n % 2));
const renderer = await Renderer.create(document.body, 'webgl'), r = renderer as any;
renderer.setGraphics({ resolution: 100, effects: 'high' } as never);
renderer.reset(sim);
if (!near) r.camera = () => {
  const { width: W, height: H } = renderer.app.screen, zoom = Math.min(W / (WORLD_W + 40), H / (WORLD_H + 40));
  for (const c of [r.below, r.above]) { c.scale.set(zoom); c.position.set(W / 2 - (WORLD_W / 2) * zoom, H / 2 - (WORLD_H / 2) * zoom); }
  r.cam.zoom = zoom; return { l: -60, r: WORLD_W + 60, t: -60, b: WORLD_H + 60 };
};
for (let k = 0; k < 12; k++) { sim.events = []; if (sim.phase === 'wave') sim.step(bots.drive(sim, [first.input(sim)])); renderer.handle(sim.events, sim); renderer.render(sim, 1, TICK); }
/** For the contrast: the same moment in the light with nothing, coins or bullets on the floor. Gives back where they lie in the picture. */
const spots: { x: number; y: number }[] = [];
Object.assign(window, { lay(what: 'nothing' | 'coins' | 'bullets') {
  const { map } = sim;
  if (!spots.length) {
    const wet = q.has('water') ? map.wet.indexOf(WATER, COLS * 10) : -1;
    if (wet >= 0) Object.assign(me, { x: (wet % COLS + 2) * TILE, y: (Math.floor(wet / COLS) + 0.5) * TILE });
    Object.assign(sim, { zn: 0, units: [], barrels: [], crates: [], arrivals: [], finds: [], generator: null, shots: [], zones: [] });
    for (const p of sim.players) Object.assign(p, { x: me.x, y: me.y, px: me.x, py: me.y, alive: p === me });
    renderer.reset(sim);
    for (let t = 0; t < 4000 && spots.length < 90; t++) {
      const a = rng.range(0, 6.28), d = rng.range(70, 330), x = me.x + Math.cos(a) * d, y = me.y + Math.sin(a) * d;
      if (x > 20 && y > 20 && x < WORLD_W - 20 && y < WORLD_H - 20 && !map.isSolid(x, y) && !map.isSolid(x, y + 30) && (wet < 0 || map.wades(x, y)) && spots.every((s) => Math.hypot(s.x - x, s.y - y) > 34)) spots.push({ x, y });
    }
  }
  sim.coins = []; sim.bn = 0; sim.events = [];
  if (what === 'coins') sim.coins = spots.map(({ x, y }, id) => ({ id, x, y, px: x, py: y, vx: 0, vy: 0, value: 1, age: 1, pull: false }));
  if (what === 'bullets') for (const [i, { x, y }] of spots.entries()) sim.spawnBullet(x, y, i, 900, 1, 1, 0, 0, 0, 0, false, false, SOURCE.pistol);
  // No time goes by, so that the light is the same in all of them
  renderer.render(sim, 1, 0);
  return spots.map(({ x, y }) => { const at = r.below.toGlobal({ x, y }); return [at.x, at.y]; });
} });
document.title = `ready zombies ${sim.zn} ${sim.phase}`;
