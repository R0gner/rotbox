/** Somebody else computes: how it feels to whoever plays. Who may compute and when is tested in couchgames-sdk. */
import { describe, expect, it } from 'vitest';
import type { NetGame } from '../../src/net/client';
import { split, Parts } from '../../src/net/parts';
import { Load, OnlineGame, rules } from '../../src/net/rules';
import { themeAt } from '../../src/sim/fields';
import { CODE, World, type Client } from './world';

const GOOD = 100, STEADY = 22;
const run = (c: Client) => c.net.own.map((_, i) => ({ mx: Math.cos(c.w.ms / 700 + i), my: Math.sin(c.w.ms / 700 + i), buttons: 0 }));

/** What is on its way still arrives */
const close = (c: Client) => { c.session!.bye(); c.frozen = true; c.w.at(c.w.ms + 100, () => c.cut(false)); };

/** Everybody in the lobby, one after the other. score 0: it has no direct lines */
function lobby(w: World, ...scores: number[]): Client[] {
  const all = scores.map((score) => w.client(run, score));
  all.forEach((c, i) => { if (i) c.net.join(CODE, 1); else c.net.create(1); w.run(0.5); });
  return all;
}
const start = (w: World, c: Client) => { c.net.send({ t: 'start' }); w.run(1); w.room.sim!.god = true; w.room.sim!.players.forEach((p, i) => { p.money = 100 + i; }); w.run(0.2); };
const who = (all: Client[]) => all.map((c) => c.net.computes).join();
/** What must be the same afterwards, as this page shows it */
const mine = (net: NetGame) => { const p = net.sim!.players[net.own[0]!]!; return { own: net.own, money: Math.floor(p.money), weapons: p.weapons.map((x) => x.id), wave: net.sim!.wave, match: net.match }; };

/** The moment that is on screen. Without news the clock of a page runs on for a while by itself. */
const shown = (c: Client) => (c.net as unknown as { buffer: { time: number }[] }).buffer[0]?.time ?? 0;

/** Lets something happen while the clock of every page and the room is watched */
function steady(w: World, watched: Client[], seconds: number): void {
  let room = w.room.sim!.time;
  const seen = watched.map(shown);
  w.run(seconds, () => {
    const now = w.room.sim!.time;
    expect(now, 'the room goes back').toBeGreaterThan(room - 0.5);
    room = Math.max(room, now);
    watched.forEach((c, i) => {
      expect(shown(c) || seen[i], `page ${i} goes back`).toBeGreaterThan(seen[i]! - 0.5);
      seen[i] = Math.max(seen[i]!, shown(c));
    });
  });
}

describe('Somebody else computes', () => {
  it('alone it is this page, and nobody notices', () => {
    const w = new World(STEADY), [a] = lobby(w, GOOD) as [Client];
    expect(a.net.computes).toBe('server');
    w.until(() => a.net.computes === 'me');
    expect(a.log).toEqual([]);
    start(w, a);
    steady(w, [a], 5);
    expect([a.log, a.net.computes, w.room.playing]).toEqual([['run'], 'me', true]);
  });

  it('never in the middle of a wave, but in the shop, with everything that is open or bought', () => {
    const w = new World(STEADY), a = w.client(run, GOOD), b = w.client(run, 1);
    a.net.create(1); w.run(0.3); b.net.join(CODE, 1); w.run(0.3);
    start(w, a);
    w.run(6);
    expect(who([a, b])).toBe('server,server');
    const s = w.room.sim!;
    s.toSpawn = 0; s.zn = 0;
    w.until(() => b.net.sim!.phase === 'shop');
    b.net.send({ t: 'reroll', pid: 1 });
    const before = [a, b].map((c) => mine(c.net));
    w.until(() => who([a, b]) === 'me,page');
    w.run(1);
    expect([a, b].map((c) => ({ ...mine(c.net), money: c === a ? 100 : 0 }))).toEqual(before.map((m, i) => ({ ...m, money: i ? 0 : 100 })));
    // Every page shows what the room has
    for (const c of [a, b]) expect(c.net.sim!.players.map((p) => [p.money, p.offers])).toEqual(w.room.sim!.players.map((p) => [p.money, p.offers]));
    for (const c of [a, b]) c.net.send({ t: 'ready', pid: c.net.own[0]!, on: true });
    w.until(() => [a, b].every((c) => c.net.sim!.phase === 'wave'));
    expect([a.log, b.log]).toEqual([['joined 1', 'run'], ['run']]);
  });

  /** Two in the same network, the stronger one computes, and a wave runs */
  function pair(loss = 0) {
    const w = new World(STEADY);
    w.loss = loss;
    const [a, b] = lobby(w, GOOD, 1) as [Client, Client];
    w.until(() => who([a, b]) === 'me,page');
    start(w, a);
    w.run(2);
    return { w, a, b, before: [a, b].map((c) => mine(c.net)) };
  }

  it('somebody without a direct line comes in during a wave: the server at once, and the page again after they have left', () => {
    const { w, a, b, before } = pair(), c = w.client(run);
    c.net.join(CODE, 1);
    steady(w, [a, b], 3);
    expect(who([a, b, c])).toBe('server,server,server');
    expect([a, b].map((x) => mine(x.net))).toEqual(before);
    c.net.leave();
    steady(w, [a, b], 2);
    expect(who([a, b])).toBe('server,server');
    w.room.sim!.toSpawn = 0; w.room.sim!.zn = 0;
    w.until(() => who([a, b]) === 'me,page', 60);
    expect([a, b].map((x) => x.log.filter((l) => l === 'run' || l === 'lobby'))).toEqual([['run'], ['run']]);
  });

  it.each<[string, (a: Client) => void]>([
    ['closes the page', close],
    ['is gone without a goodbye', (a) => { a.silent = true; a.frozen = true; a.session = null; }],
    ['hides the page', (a) => { a.session!.setHidden(true); a.net.setHidden(true); a.frozen = true; }],
  ])('whoever computes %s during a wave: the other one plays on', (_, gone) => {
    const { w, a, b, before } = pair();
    gone(a);
    steady(w, [b], 6);
    expect(b.net.computes).not.toBe('page');
    expect(mine(b.net)).toEqual(before[1]);
    expect([b.log.includes('lobby'), b.log.filter((x) => x === 'run').length, w.room.sim!.phase]).toEqual([false, 1, 'wave']);
    expect(b.net.frozen).toBe(false);
  });

  it('the field stays for five waves, also when somebody else computes in the middle of them', () => {
    const { w, a, b } = pair(), on = (wave: number) => {
      const s = w.room.sim!;
      while (s.wave < wave) { s.toSpawn = 0; s.zn = 0; s.openShop(); for (const p of s.players) s.setReady(p.id, true); }
      w.run(1);
    };
    const first = w.room.sim!.map.field;
    on(3);
    expect(w.room.sim!.map.field).toEqual(first);
    close(a);
    steady(w, [b], 6);
    expect(b.net.computes).not.toBe('page');
    expect([w.room.sim!.wave, w.room.sim!.fields, w.room.sim!.map.field, b.net.sim!.map.field]).toEqual([3, 'boss', first, first]);
    on(5);
    expect(b.net.sim!.map.field).toEqual(first);
    on(6);
    expect(b.net.sim!.map.field).toEqual(w.room.sim!.map.field);
    expect([themeAt(4242, 1, 'boss'), themeAt(4242, 6, 'boss')]).toEqual([first!.theme, b.net.sim!.map.field!.theme]);
    // The page knows when it changes, or the shop could not say it
    expect([5, 6].map((n) => b.net.sim!.movesAfter(n))).toEqual([true, false]);
  });

  it('whoever computes loads the page again: back in the same place, and the other one plays on', () => {
    const { w, a, b, before } = pair(), { token } = a.net;
    close(a);
    steady(w, [b], 1);
    const again = w.client(run, GOOD);
    again.net.resume(token, CODE, 1);
    steady(w, [b], 3);
    expect(mine(again.net)).toEqual(before[0]);
    expect(again.log.filter((x) => x === 'run')).toEqual(['run']);
    expect(mine(b.net)).toEqual(before[1]);
    expect(w.room.sim!.players.map((p) => p.gone)).toEqual([false, false]);
    const { x, y } = again.me;
    w.run(0.5);
    expect(Math.hypot(again.me.x - x, again.me.y - y)).toBeGreaterThan(20);
  });

  // 1250 bytes in a millisecond are 10 Mbit/s. A page whose states are longer than 230 ms on their way gives the game to the server
  describe.each([['usual', 350, 350, 625], ['as full as items can make it', 2000, 900, 1250]])('a late wave on a slow line, %s,', (_, zombies, coins, rate) => {
    function late() {
      const all = pair(), { w } = all, s = w.room.sim!;
      w.rate = rate;
      s.toSpawn = 0;
      for (let i = s.zn; i < zombies; i++) s.spawnZombie(i % 5, 100 + (i % 44) * 50, 100 + (Math.floor(i / 44) % 26) * 50, 0);
      for (let i = 0; i < coins; i++) { const x = 100 + (i * 37.123456789) % 2200, y = 100 + (i * 91.98765432) % 1400; s.coins.push({ id: 1e5 + i, x, y, px: x, py: y, vx: 0, vy: 0, value: 0.1 + i / 977, age: i / 60, pull: false }); }
      return all;
    }
    it('stays with the page', () => {
      const { w, a, b } = late();
      steady(w, [a, b], 6);
      expect(who([a, b])).toBe('me,page');
    });
    it('goes on when the page is gone', () => {
      const { w, a, b } = late();
      steady(w, [a, b], 1);
      expect(who([a, b])).toBe('me,page');
      a.silent = true; a.frozen = true; a.session = null;
      steady(w, [b], 4);
      expect([b.net.computes, b.log.includes('lobby'), b.net.frozen]).toEqual(['server', false, false]);
      expect(w.room.sim!.zn).toBeGreaterThan(zombies / 2);
    });
  });

  it('an open menu stays open, and still holds the game', () => {
    const { w, a, b } = pair();
    b.net.setMenu(1);
    w.run(1);
    const time = w.room.sim!.time;
    close(a);
    w.run(4);
    expect([b.net.menuOver, b.net.pause?.by, w.room.sim!.time - time < 0.5]).toEqual([false, 1, true]);
    b.net.setMenu(null);
    w.run(5);
    expect(b.net.pause).toBeNull();
    expect(w.room.sim!.time).toBeGreaterThan(time + 0.5);
  });

  it('a lobby is not loaded again', () => {
    const w = new World(STEADY), [a, b] = lobby(w, GOOD, 1) as [Client, Client];
    b.net.send({ t: 'char', pid: 1, char: 'medic' });
    w.until(() => who([a, b]) === 'me,page');
    w.run(1);
    expect([a.log, b.log, b.net.chars]).toEqual([['joined 1'], [], a.net.chars]);
    expect(b.net.chars[1]).toBe('medic');
    a.net.leave();
    w.run(2);
    expect([b.log.filter((x) => !x.startsWith('left')), b.net.host, b.net.own.length]).toEqual([[], true, 1]);
  });

  it('whoever leaves in the very moment in which a page takes over is gone, and holds nobody up', () => {
    for (let ms = 0; ms <= 120; ms += 1000 / 60) {
      const w = new World(STEADY), [a, b] = lobby(w, GOOD, 1) as [Client, Client];
      start(w, a);
      expect(who([a, b])).toBe('server,server');
      b.net.setMenu(1);
      const hosting = (w.rooms.find(CODE) as unknown as { hosting: { handover: boolean } }).hosting;
      w.until(() => hosting.handover);
      w.run(ms / 1000);
      b.net.leave();
      w.run(5);
      expect([a.net.pause, w.room.members.length], `${Math.round(ms)} ms after it began`).toEqual([null, 1]);
    }
  });

  it('the server begins anew: everybody meets in the lobby again, under the same code and as they were', () => {
    const w = new World(STEADY), [a, b] = lobby(w, 0, 0) as [Client, Client];
    b.net.choose(1, 'medic');
    start(w, a);
    w.restart();
    w.run(8);
    expect([a, b].map((c) => [c.net.code, c.net.running, c.net.sim, c.net.own.length, c.log.filter((l) => l === 'lobby' || l.startsWith('end'))])).toEqual([a, b].map(() => [CODE, false, null, 1, ['lobby']]));
    expect(a.net.chars[b.net.own[0]!]).toBe('medic');
    a.net.send({ t: 'start' });
    b.net.send({ t: 'start' });
    w.run(1);
    b.net.setMenu(b.net.own[0]!);
    w.run(1);
    expect([a.net.pause?.by, b.net.menuOver]).toEqual([b.net.own[0], false]);
  });

  it('a page that was loaded again after it goes there as well, and a room that never was stays none', () => {
    const w = new World(STEADY), [a] = lobby(w, 0) as [Client], { token } = a.net;
    a.frozen = true;
    w.restart();
    const again = w.client(run), wrong = w.client(run);
    again.net.resume(token, CODE, 1, ['medic']);
    wrong.net.join('ABCD', 1);
    w.run(3);
    expect([again.net.code, again.net.chars[0], again.log.filter((l) => l.startsWith('end')), wrong.log]).toEqual([CODE, 'medic', [], ['end notFound']]);
  });

  it('a direct line that loses every twentieth message loses no step of whoever plays', () => {
    const { w, a, b } = pair(0.05);
    const far: number[] = [];
    w.run(10, () => far.push(Math.hypot(b.me.ex, b.me.ey)));
    expect(who([a, b])).toBe('me,page');
    expect(far.reduce((x, y) => x + y, 0) / far.length).toBeLessThan(0.5);
    expect(b.net.frozen).toBe(false);
  });

  it('the switch in the menu: off, and it is the server for everybody', () => {
    const { w, a, b, before } = pair();
    b.session!.allowDirect(false);
    steady(w, [a, b], 3);
    expect(who([a, b])).toBe('server,server');
    expect([a, b].map((c) => mine(c.net))).toEqual(before);
  });
});

describe('What the connection holds', () => {
  const out = () => { const sent: unknown[][] = []; return { sent, out: { send: (...all: unknown[]) => { sent.push(all); }, backlog: () => 0 } as never }; };
  const place = { seed: () => 1, now: () => 0, load: new Load(), near: false };

  it('the state of a visit moves cleanly with its guests and still refuses strangers', () => {
    const game = new OnlineGame(out().out, place);
    expect(game.join(1, { visit: 'a-long-secret', seats: [{ id: 'a', key: 'hashed-a', char: 'medic', profile: { name: 'a', device: null } }], group: { revision: 1, host: 'a', people: ['a', 'b'] }, settings: {} })).toBe(true);
    expect(game.quiet).toBe(true);
    const saved = game.save();
    const restored = new OnlineGame(out().out, place);
    restored.load(saved);
    expect(restored.room!.visited).toBe(true);
    expect(restored.room!.members[0]!.people).toEqual(['a']);
    // Non-visit joins are still rejected
    expect(restored.join(2, { players: 1 })).toBe('notFound');
    // Wrong key for an existing guest is rejected with 'taken'
    const sent: unknown[][] = [];
    const checked = new OnlineGame({ send: (...all: unknown[]) => { sent.push(all); }, backlog: () => 0 } as never, place);
    checked.load(saved);
    expect(checked.join(2, { visit: 'a-long-secret', seats: [{ id: 'a', key: 'wrong-key', char: 'medic', profile: { name: 'a', device: null } }], group: { revision: 2, host: 'a', people: ['a'] }, settings: {} })).toBe(true);
    checked.here(2);
    expect(sent.map(([, msg]) => JSON.parse(String(msg)))).toContainEqual({ t: 'error', code: 'taken' });
    // How long it is there is up to the lobby
    for (let i = 0; i < 100; i++) restored.tick();
    expect([restored.room!.unused, restored.idle]).toEqual([100, 0]);
  });
  it('a room that nobody has used for half an hour ends for everybody, and the time goes on when somebody else computes', () => {
    const w = new World(STEADY), [a] = lobby(w, GOOD) as [Client];
    // Somebody has put it aside: nobody presses anything any more
    w.room.unused = 29.9 * 60 * 60;
    w.until(() => a.net.computes === 'me');
    expect(w.room.unused).toBeGreaterThan(29.9 * 60 * 60);
    expect(a.log).toEqual([]);
    a.net.choose(0, 'medic');
    w.run(0.5);
    expect(w.room.unused).toBeLessThan(60);
    w.room.unused = 30 * 60 * 60;
    w.until(() => a.log.length > 0);
    expect(a.log).toEqual(['end idle']);
  });
  it('with a run that is not over it takes two hours, and the time goes on when somebody else computes', () => {
    const w = new World(STEADY), [a] = lobby(w, GOOD) as [Client], minutes = (n: number) => n * 60 * 60;
    start(w, a);
    a.net.setMenu(a.net.own[0]!);
    w.run(0.2);
    w.room.unused = minutes(119.9);
    const before = w.room;
    w.until(() => a.net.computes === 'me');
    expect(w.room).not.toBe(before);
    expect(w.room.unused).toBeGreaterThan(minutes(119.9));
    expect([a.log.filter((l) => l.startsWith('end')), a.net.pause?.by]).toEqual([[], a.net.own[0]]);
    w.room.unused = minutes(120);
    w.until(() => a.log.includes('end idle'));
  });
  it('what is there now decides how long it takes', () => {
    const game = new OnlineGame(out().out, place), after = (minutes: number) => { game.room!.unused = minutes * 60 * 60; return game.idle / 60 / 60; };
    game.join(1, { players: 1 });
    expect([after(29), after(30)]).toEqual([29, 30]);
    game.message(1, JSON.stringify({ t: 'start' }));
    const sim = game.room!.sim!;
    for (const phase of ['wave', 'cleared', 'shop', 'goal'] as const) {
      sim.phase = phase;
      expect([after(45), after(119), after(120)], phase).toEqual([0, 29, 30]);
    }
    sim.phase = 'over';
    expect(after(30)).toBe(30);
    game.room!.sim = null;
    expect(after(30)).toBe(30);
  });
  it('a state that is none is refused', () => {
    for (const bytes of [[], [0], [1, 255, 255, 255, 255, 1], Array<number>(3000).fill(1)]) expect(() => rules(place).make(out().out).load(new Uint8Array(bytes))).toThrow();
  });
  it('long messages go in parts that belong together', () => {
    const long = 'ä€x'.repeat(20_000), bytes = Uint8Array.from({ length: 40_000 }, (_, i) => i), parts = new Parts();
    for (const data of [long, 'short', bytes]) {
      const all = split(data as never), got = all.map((p) => parts.add(p));
      for (const p of all) expect(typeof p === 'string' ? p.length * 3 : p.length).toBeLessThanOrEqual(16_384);
      expect(got.slice(0, -1).every((g) => g === null)).toBe(true);
      expect(got.at(-1)).toEqual(data);
    }
  });
});
