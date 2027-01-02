import { describe, expect, it } from 'vitest';
import { GOAL_SECONDS, IDLE_SECONDS, Room, type Link, type Member } from '../../server/room';
import { encodeInput, type MatchSettings, type ServerMessage } from '../../src/net/protocol';
import { GOAL } from '../../src/sim/content';

/** Out of a run back into the lobby, to play again with other characters. What the browser does then is in net.test.ts and in tests/e2e/others.spec.ts. */
describe('Back to the lobby', () => {
  type Seats = Extract<ServerMessage, { t: 'seats' }>;
  class Wire implements Link {
    backlog = 0;
    seats!: Seats;
    told: string[] = [];
    snapshots = 0;
    send(d: string | Uint8Array<ArrayBuffer>): void {
      if (typeof d !== 'string') { this.snapshots++; return; }
      const m = JSON.parse(d) as ServerMessage;
      if (m.t === 'seats') this.seats = m;
      if (m.t === 'notice') this.told.push(`${m.kind} ${m.pid}`);
    }
  }
  const SETTINGS: MatchSettings = { mode: 'waves', rounds: 5, friendlyFire: true, difficulty: 'hard', fields: 'new', theme: 'mixed', bots: [{ char: 'medic', skill: 'hard' }] };
  const wait = (room: Room, seconds: number) => { for (let i = 0; i < seconds * 60; i++) room.tick(); };
  const lobby = (room: Room, m: Member, pid = m.own[0]!) => room.message(m, { t: 'lobby', pid });
  /** The host with two players, a guest with one, and a bot */
  function open(settings = SETTINGS) {
    const room = new Room(() => 3), wires = [new Wire(), new Wire()] as const;
    const a = room.join(wires[0], 'a', 2, ['tank', 'ninja']) as Member, b = room.join(wires[1], 'b', 1, ['hunter']) as Member;
    room.message(a, { t: 'settings', settings });
    room.message(a, { t: 'start' });
    wait(room, 0.5);
    for (const w of wires) w.told = [];
    return { room, a, b, wires };
  }
  const defeat = (room: Room) => { const s = room.sim!; for (const p of s.players) { p.invuln = 0; s.hurtPlayer(p, 9999, 0, 0); } wait(room, 0.1); expect(s.phase).toBe('over'); };

  it('during a run and at the goal only the host may, and only for a player of their own', () => {
    const { room, a, b } = open(), { sim } = room;
    lobby(room, b);
    lobby(room, a, 2);
    lobby(room, a, 7);
    expect(room.sim).toBe(sim);
    sim!.wave = GOAL; sim!.openShop();
    expect(sim!.phase).toBe('goal');
    lobby(room, b);
    expect(room.sim).toBe(sim);
    lobby(room, a, 1);
    expect(room.sim).toBeNull();
  });

  it('after a defeat everybody may', () => {
    const { room, b, wires } = open();
    defeat(room);
    lobby(room, b);
    expect(room.sim).toBeNull();
    expect(wires.map((w) => w.told)).toEqual([['others 2'], []]); // whoever did it knows
    lobby(room, b); // twice in a hurry
    expect(wires[0].told).toHaveLength(1);
  });

  it('people, characters, bots, settings and host stay, and others can join', () => {
    const { room, a, wires } = open(), before = wires.map((w) => w.seats);
    lobby(room, a);
    // Which character an empty seat would have changes, because the bot no longer counts as the one who comes next
    const taken = (s: Seats) => ({ ...s, chars: s.chars.slice(0, 4) });
    wires.forEach((w, i) => expect(taken(w.seats)).toEqual(taken({ ...before[i], running: false } as Seats)));
    expect([wires[0].seats.host, wires[0].seats.settings]).toEqual([true, SETTINGS]);
    expect(wires[0].seats.chars.slice(0, 4)).toEqual(['tank', 'ninja', 'hunter', 'medic']);
    const seen = wires[0].snapshots;
    wait(room, 1);
    expect(wires[0].snapshots).toBe(seen);
    const c = new Wire();
    expect(room.join(c, 'c', 1, ['pyro'])).not.toBe('full');
    expect(c.seats.running).toBe(false);
  });

  it('the next run has the new characters, and nothing of the old one', () => {
    const { room, a, b } = open();
    room.message(a, { t: 'pause', pid: 0, on: true });
    room.input(b, encodeInput(900, [{ mx: 1, my: 0, buttons: 0 }]));
    wait(room, 0.1);
    lobby(room, a);
    room.input(b, encodeInput(901, [{ mx: 1, my: 0, buttons: 0 }])); // was on its way
    expect(b.queue).toHaveLength(0);
    room.message(b, { t: 'char', pid: 2, char: 'vampire' });
    room.message(a, { t: 'drop', pid: 0 });
    room.message(a, { t: 'start' });
    const sim = room.sim!;
    expect(sim.players.map((p) => p.char)).toEqual(['ninja', 'vampire', 'medic']);
    expect(sim.players.map((p) => !!p.cpu)).toEqual([false, false, true]);
    expect([sim.wave, sim.friendlyFire, sim.difficulty]).toEqual([1, true, 'hard']);
    const { tick } = sim;
    wait(room, 1);
    expect(sim.tick).toBeGreaterThan(tick + 50); // nobody has paused
  });

  it('whoever took the place of a bot keeps the character they have played', () => {
    const { room, a } = open(), c = new Wire(), m = room.join(c, 'c', 3, ['pyro', 'pyro', 'pyro']) as Member;
    // The free places come first, the last one was that of the bot
    expect(m.own).toEqual([4, 5, 3]);
    expect(room.sim!.players[m.own[2]!]!.char).toBe('medic');
    lobby(room, a);
    expect(c.seats.chars[m.own[2]!]).toBe('medic');
  });

  it('whoever has lost the connection is out, as always in a lobby', () => {
    const { room, a, b, wires } = open();
    room.disconnect(b);
    wires[0].told = [];
    lobby(room, a);
    expect(room.members).toEqual([a]);
    expect(wires[0].seats.seats).toEqual(['here', 'here', 'bot', 'empty', 'empty', 'empty']);
    expect(wires[0].told).toEqual(['left 2']);
    expect(room.resume(new Wire(), 'b')).toBeNull();
    expect(room.join(new Wire(), 'b2', 1)).not.toBe('full');
  });

  it('while the group is choosing it counts as playing, also after a run that nobody has decided about', () => {
    const { room, a, b } = open();
    room.sim!.wave = GOAL; room.sim!.openShop();
    wait(room, GOAL_SECONDS + 1);
    expect([room.sim!.phase, room.playing]).toEqual(['over', false]);
    lobby(room, b);
    expect([room.sim, room.playing]).toEqual([null, true]);
    for (const m of [a, b]) m.idle = IDLE_SECONDS * 60 + 1;
    expect(room.playing).toBe(false);
    room.message(a, { t: 'char', pid: 0, char: 'pyro' });
    expect(room.playing).toBe(true);
  });

  it('works in the arena as well', () => {
    const arena: MatchSettings = { ...SETTINGS, mode: 'arena' }, { room, a, b, wires } = open(arena);
    lobby(room, b);
    expect(room.sim!.arena).toBeTruthy();
    lobby(room, a);
    expect([room.sim, wires[1].seats.settings]).toEqual([null, arena]);
    for (const m of [a, b]) for (const pid of m.own) room.message(m, { t: 'ready', pid, on: true });
    room.message(b, { t: 'start' });
    expect(room.sim!.arena!.rounds).toBe(5);
  });
});
