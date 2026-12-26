import { describe, expect, it } from 'vitest';
import { GOAL_SECONDS, IDLE_SECONDS, Room, SHOP_SECONDS, type Link, type Member } from '../../server/room';
import { Writer, decodeSnapshot, encodeSnapshot, type ServerMessage, type Snapshot } from '../../src/net/protocol';
import { Bots } from '../../src/sim/bot';
import { GOAL } from '../../src/sim/content';
import { loadSim, saveSim } from '../../src/sim/save';
import { Sim } from '../../src/sim/sim';
import { usual } from './usual';

const idle = { mx: 0, my: 0, buttons: 0 };
/** In the middle of a wave whose zombies are all dead */
function last(s: Sim, wave = GOAL): Sim {
  while (s.wave < wave) s.startWave();
  s.zn = s.toSpawn = s.guests = 0;
  s.internals = { ...s.internals, bossPending: false, fuses: [] };
  s.events = [];
  return s;
}
/** Until the end of the wave is over as well */
function survive(s: Sim): Sim {
  for (let i = 0; i < 60 * 5 && (s.phase === 'wave' || s.phase === 'cleared'); i++) s.step(s.players.map(() => idle));
  return s;
}
const atGoal = (players = 1) => survive(last(new Sim(3, players)));
const json = (s: Sim) => JSON.parse(JSON.stringify(saveSim(s)));

describe('The goal of a run', () => {
  it('comes after the last wave instead of the shop, and the coins are paid as always', () => {
    const s = last(new Sim(3, 2)), before = s.players[0]!.money;
    s.players[1]!.alive = false;
    survive(s);
    expect([s.phase, s.wave, s.endless]).toEqual(['goal', GOAL, true]);
    expect(s.events.filter((e) => ['cleared', 'goal', 'shop', 'over'].includes(e.t)).map((e) => e.t)).toEqual(['cleared', 'goal']);
    expect(s.players[0]!.money).toBeGreaterThan(before);
    expect(s.players.map((p) => [p.alive, p.offers.length])).toEqual([[true, 0], [true, 0]]);
    const { tick } = s;
    s.step([idle, idle]);
    s.setReady(0, true);
    expect([s.tick, s.phase]).toEqual([tick, 'goal']);
  });

  it('no other wave has it', () => {
    for (const wave of [GOAL - 1, GOAL + 1]) expect(survive(last(new Sim(3, 1), wave)).phase, `wave ${wave}`).toBe('shop');
  });

  it('going on leads to the shop and the next wave, and it never comes again', () => {
    const s = atGoal(), { money } = s.players[0]!;
    s.goOn();
    expect([s.phase, s.wave, s.players[0]!.money]).toEqual(['shop', GOAL, money]);
    expect(usual(s.players[0]!)).toHaveLength(5);
    s.goOn();
    expect(s.events.filter((e) => e.t === 'shop')).toHaveLength(1);
    s.setReady(0, true);
    expect([s.phase, s.wave]).toEqual(['wave', GOAL + 1]);
    expect(survive(last(s)).phase).toBe('shop');
  });

  it('stopping ends the run without a defeat, and only at the goal', () => {
    const s = atGoal(), { rounds } = { rounds: JSON.stringify(s.players[0]!.last) };
    s.events = [];
    s.stop();
    expect([s.phase, s.events, s.players[0]!.alive, JSON.stringify(s.players[0]!.last)]).toEqual(['over', [], true, rounds]);
    s.goOn();
    expect(s.phase).toBe('over');
    const other = new Sim(3, 1);
    other.startWave();
    other.stop(); other.goOn();
    expect(other.phase).toBe('wave');
  });

  it('computer players among themselves go on, one person is enough to be asked', () => {
    const s = last(new Sim(3, 2));
    for (const p of s.players) p.cpu = 'normal';
    survive(s);
    expect(s.phase).toBe('shop');
    new Bots(1).shop(s);
    expect([s.phase, s.wave]).toEqual(['wave', GOAL + 1]);
    const mixed = last(new Sim(3, 2));
    mixed.players[1]!.cpu = 'normal';
    expect(survive(mixed).phase).toBe('goal');
  });

  it('the arena has none', () => {
    const s = new Sim(3, 2, { mode: 'arena', rounds: 99 });
    while (s.wave < GOAL) s.startWave();
    expect(s.isLast).toBe(false);
    s.openShop();
    expect(s.phase).toBe('shop');
  });

  it('whoever joins there gets the coins of the last wave as well', () => {
    const s = atGoal(), shop = atGoal();
    shop.goOn();
    expect(s.addPlayer(1).money).toBe(shop.addPlayer(1).money);
    s.goOn();
    expect(usual(s.players[1]!)).toHaveLength(5);
  });

  it('a run is saved there and goes on, also later without an end', () => {
    const s = loadSim(json(atGoal()))!;
    expect([s.phase, s.endless]).toEqual(['goal', true]);
    s.goOn();
    const shop = loadSim(json(s))!;
    expect([shop.phase, shop.endless, shop.isLast]).toEqual(['shop', true, false]);
  });

  it('older saves: past the goal without an end, before it with one', () => {
    const old = (s: Sim) => { const { endless, ...rest } = json(s); return loadSim(rest)!; };
    const shop = atGoal();
    shop.goOn();
    expect(old(shop).endless).toBe(true);
    expect(old(last(new Sim(3, 1), GOAL + 3)).endless).toBe(true);
    const before = old(last(new Sim(3, 1)));
    expect(before.endless).toBe(false);
    expect(survive(before).phase).toBe('goal');
  });
});

describe('The goal online', () => {
  class Wire implements Link {
    backlog = 0;
    last: Snapshot | null = null;
    events: string[] = [];
    host = false;
    send(d: string | Uint8Array<ArrayBuffer>): void {
      if (typeof d !== 'string') { this.last = decodeSnapshot(d); this.events.push(...this.last.events.map((e) => e.t)); return; }
      const m = JSON.parse(d) as ServerMessage;
      if (m.t === 'seats') this.host = m.host;
    }
  }
  const wait = (room: Room, seconds: number) => { for (let i = 0; i < seconds * 60; i++) room.tick(); };
  function open() {
    const room = new Room('TEST', () => 3), wires = [new Wire(), new Wire()] as const;
    const [a, b] = wires.map((w, i) => room.join(w, `t${i}`, 1) as Member) as [Member, Member];
    room.message(a, { t: 'start' });
    last(room.sim!);
    wait(room, 3);
    expect(room.sim!.phase).toBe('goal');
    return { room, a, b, wires };
  }

  it('everybody hears of it and sees how long there is to decide', () => {
    const { room, wires } = open();
    for (const w of wires) {
      expect(w.events.filter((t) => t === 'goal')).toHaveLength(1);
      expect([w.last!.phase, w.last!.wave, w.last!.endless]).toEqual(['goal', GOAL, true]);
      expect(w.last!.shopLeft).toBeGreaterThan(GOAL_SECONDS - 3);
    }
    wait(room, 20);
    expect(wires[1].last!.shopLeft).toBeLessThan(GOAL_SECONDS - 19);
  });

  it('before it there is an end in sight', () => {
    const s = new Sim(3, 1), all = { l: -1, t: -1, r: 1, b: 1 };
    const info = { frame: 1, ack: 0, shopLeft: 0, pause: null, asked: 0, area: all, bots: new Set<number>(), events: [], own: new Set<number>() };
    expect(decodeSnapshot(encodeSnapshot(new Writer(), s, info)).endless).toBe(false);
  });

  it('only the host decides, and the shop has its whole time afterwards', () => {
    const { room, a, b, wires } = open(), { sim } = room;
    wait(room, 30);
    room.message(b, { t: 'goOn' });
    room.message(b, { t: 'start' });
    expect([room.sim, sim!.phase]).toEqual([sim, 'goal']);
    room.message(a, { t: 'goOn' });
    wait(room, 1);
    expect(sim!.phase).toBe('shop');
    expect(wires[0].last!.shopLeft).toBeGreaterThanOrEqual(SHOP_SECONDS - 2);
    room.message(a, { t: 'goOn' }); // nothing to decide any more
    expect(sim!.events.filter((e) => e.t === 'shop')).toHaveLength(0);
  });

  it('the host may start a new game instead', () => {
    const { room, a } = open(), { sim } = room;
    room.message(a, { t: 'start' });
    expect(room.sim).not.toBe(sim);
    expect([room.sim!.wave, room.sim!.endless]).toEqual([1, false]);
  });

  it('nobody can pause there', () => {
    const { room, b, wires } = open();
    room.message(b, { t: 'pause', pid: 1, on: true });
    wait(room, 1);
    expect(wires[0].last!.pause).toBeNull();
  });

  it.each(['leave', 'disconnect'] as const)('after the host is gone (%s) the next one decides', (how) => {
    const { room, a, b, wires } = open();
    expect(wires.map((w) => w.host)).toEqual([true, false]);
    room[how](a);
    expect(wires[1].host).toBe(true);
    room.message(b, { t: 'goOn' });
    expect(room.sim!.phase).toBe('shop');
  });

  it('without a decision the run ends, and then nobody is playing until somebody does something', () => {
    const { room, a, b, wires } = open();
    room.disconnect(b);
    wait(room, GOAL_SECONDS - 5);
    expect([room.sim!.phase, room.playing]).toEqual(['goal', true]);
    wait(room, 6);
    expect([room.sim!.phase, room.playing]).toEqual(['over', false]);
    expect(wires[0].events).not.toContain('over');
    room.message(a, { t: 'goOn' });
    expect(room.sim!.phase).toBe('over');
    room.message(a, { t: 'start' });
    expect([room.sim!.phase, room.playing]).toEqual(['wave', true]);
  });

  it('whoever has been away for long does not count there either', () => {
    const { room, a, b } = open();
    for (const m of [a, b]) m.idle = IDLE_SECONDS * 60 + 1;
    expect(room.playing).toBe(false);
  });
});
