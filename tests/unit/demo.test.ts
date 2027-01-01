/** The game behind the menus: every scene ends, nobody walks against a wall or on the spot, and it is the same game with the same row of chance */
import { expect, test } from 'vitest';
import { LONGEST, startDemo, stepDemo } from '../../src/sim/demo';
import { far } from '../../src/sim/demo/actor';
import { SCENES, type SceneId } from '../../src/sim/demo/scenes';
import { Sim } from '../../src/sim/sim';

const SEEDS = 20, MINUTES = 4, STEPS = MINUTES * 3600;
/** Whoever walks has come this far, in px, after so many steps */
const GETS = { px: 20, steps: 90 };
/** Seconds: longer than that no zombie may hang on somebody, and no scene may take. The longest of 1000 scenes took 34, and LONGEST would end it after 45. */
const HANGS = 4, SCENE = 35;
/** Seconds without a single zombie close by */
const EMPTY = 4;
const BIG: readonly SceneId[] = (Object.keys(SCENES) as SceneId[]).filter((id) => 'big' in SCENES[id]);

interface Played { seen: Set<SceneId>; pair: string; wrong: string[] }
const games = new Map<number, Played>();
/** With this row of chance. Each is played once. */
function played(seed: number): Played {
  const there = games.get(seed);
  if (there) return there;
  const seen = new Set<SceneId>(), wrong: string[] = [];
  const sim = new Sim(seed, 2), show = startDemo(sim), says = (what: string) => wrong.push(`seed ${seed}, ${show.scene}, ${sim.time.toFixed(1)} s: ${what}`);
  const from = show.duo.map(({ p }) => ({ x: p.x, y: p.y, k: 0 })), hangs = [0, 0];
  let played = 0, began = 0, big = -1e9, apart = 0, coins = 0, near = 0, most = 0, empty = 0;
  for (let k = 1; k <= STEPS; k++) {
    stepDemo(sim, show);
    // The end of a wave has a band and whirling coins, and nothing of that belongs behind a menu
    if (sim.events.some((e) => e.t === 'cleared' || e.t === 'claim' || e.t === 'shop')) says('a wave has ended');
    coins = Math.max(coins, sim.coins.length);
    const foes = show.stage.foes();
    near += foes; most = Math.max(most, sim.zn);
    empty = foes ? 0 : empty + 1;
    if (empty === EMPTY * 60) says('nobody comes');
    sim.events = [];
    seen.add(show.scene);
    if (show.played !== played) {
      if (sim.time - began > SCENE) says(`the scene before took ${(sim.time - began).toFixed(0)} s`);
      played = show.played; began = sim.time;
      if (BIG.includes(show.scene)) { if (sim.time - big < 60) says('something big again already'); big = sim.time; }
    }
    show.duo.forEach((o, n) => {
      const { p } = o, last = from[n]!;
      if (k - last.k === GETS.steps) says(`${p.char} walks and gets nowhere at ${p.x.toFixed(0)}, ${p.y.toFixed(0)}`);
      if (!o.walking || far(p, last) > GETS.px) from[n] = { x: p.x, y: p.y, k };
      let close = false;
      for (let i = 0; i < sim.zn && !close; i++) close = Math.hypot(sim.zx[i]! - p.x, sim.zy[i]! - p.y) < 34;
      hangs[n] = close ? hangs[n]! + 1 : 0;
      if (hangs[n] === HANGS * 60) says(`a zombie hangs on ${p.char}`);
    });
    apart = Math.max(apart, far(show.duo[0].p, show.duo[1].p));
  }
  if (near / STEPS < 6.5 || most > 44) says(`${(near / STEPS).toFixed(1)} zombies close by, and ${most} at most`);
  if (played < 9) says(`only ${played} scenes`);
  if (apart > 560) says(`${apart.toFixed(0)} px apart`);
  if (coins > 90) says(`${coins} coins at once`);
  if (sim.phase !== 'wave' || sim.players.some((p) => !p.alive)) says('it is over');
  const game = { seen, pair: sim.players.map((p) => p.char).join(), wrong };
  games.set(seed, game);
  return game;
}

const SEED = Array.from({ length: SEEDS }, (_, i) => i + 1);
test.each(SEED)(`${MINUTES} minutes with row of chance %i: every scene ends, and the two are never stuck`, (seed) => { expect(played(seed).wrong).toEqual([]); });
test('every scene is played, by several pairs', () => {
  const all = SEED.map(played);
  expect([...new Set(all.flatMap(({ seen }) => [...seen]))].sort()).toEqual(Object.keys(SCENES).sort());
  expect(new Set(all.map(({ pair }) => pair)).size).toBeGreaterThan(4);
  expect(LONGEST).toBeGreaterThan(SCENE);
}, 120_000);

test('the same row of chance is the same game', () => {
  const end = () => { const sim = new Sim(5, 2), show = startDemo(sim); for (let k = 0; k < 3600; k++) stepDemo(sim, show); return sim.players.map(({ x, y, face }) => [x, y, face]); };
  expect(end()).toEqual(end());
});
