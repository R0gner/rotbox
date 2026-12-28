import { describe, expect, it } from 'vitest';
import { COUNTDOWN_SECONDS, MOST_EVENTS, PAUSE_SECONDS, REPAUSE_SECONDS, Room, SHOP_SECONDS, type Link, type Member } from '../../server/room';
import { decodeCheckpoint, encodeCheckpoint, readCheckpointFlags } from '../../src/net/checkpoint';
import { CONNECT_MS, DROP_MS, NetGame, PREDICT_MS, STALL_MS, type SocketHandlers } from '../../src/net/client';
import {
  DEFAULT_SETTINGS, Writer, cleanName, cleanProfile, decodeInput, decodeSnapshot, encodeInput, encodeSnapshot, normalizeCode, quantizeInput, type ClientMessage, type Pause, type Profile,
  readSettings, type BotChoice,
} from '../../src/net/protocol';
import { botInput } from '../../src/sim/bot';
import { waveCount, weapon } from '../../src/sim/content';
import { DREAD, PLAYS } from '../../src/sim/levels/undead';
import { rungOf } from '../../src/sim/rung';
import { blame } from '../../src/sim/omens';
import { BTN_ABILITY1, BTN_PRIMARY, BTN_RELOAD, Sim, TICK, type GameEvent, type Player, type PlayerInput } from '../../src/sim/sim';
import { usual } from './usual';

const idle: PlayerInput = { mx: 0, my: 0, buttons: 0 };

/** Server and clients in simulated time with latency and jitter. Messages stay in order like on a real WebSocket. */
class World {
  ms = 0;
  room = new Room('TEST', () => 4242);
  private queue: { at: number; n: number; fn: () => void }[] = [];
  private n = 0;
  private wobble = 7;
  constructor(readonly ping: number, readonly jitter = 0) {}
  at(ms: number, fn: () => void): void { this.queue.push({ at: ms, n: this.n++, fn }); }
  delay(): number { this.wobble = (this.wobble * 16807) % 2147483647; return this.ping / 2 + (this.wobble / 2147483647) * this.jitter; }

  client(input: (c: Client) => PlayerInput[] = (c) => c.net.own.map(() => idle)): Client {
    const c = new Client(this, input);
    this.clients.push(c);
    return c;
  }
  clients: Client[] = [];
  run(seconds: number, each: () => void = () => {}): void {
    for (let i = 0; i < seconds * 60; i++) {
      this.ms += 1000 / 60;
      for (;;) {
        this.queue.sort((a, b) => a.at - b.at || a.n - b.n);
        if (!this.queue.length || this.queue[0]!.at > this.ms) break;
        this.queue.shift()!.fn();
      }
      this.room.tick();
      for (const c of this.clients) c.frame();
      each();
    }
  }
}

class Client {
  net: NetGame;
  events: GameEvent[] = [];
  log: string[] = [];
  member: Member | null = null;
  frozen = false;
  silent = false;
  opened = 0;
  live = 0;
  delays: number[] = [];
  private handlers: SocketHandlers | null = null;
  online = true;
  alpha = 0;
  constructor(readonly w: World, private readonly input: (c: Client) => PlayerInput[]) {
    this.net = new NetGame((h) => this.connect(h), 'test', {
      seats: () => {}, run: () => this.log.push('run'), lobby: () => this.log.push('lobby'), notice: (k, p) => this.log.push(`${k} ${p}`), status: (s) => this.log.push(s), end: (c) => this.log.push(`end ${c}`),
    }, () => this.w.ms, (fn, ms) => { this.delays.push(ms); this.w.at(this.w.ms + ms, fn); });
  }
  private connect(h: SocketHandlers) {
    const w = this.w;
    let open = true, up = 0, down = 0;
    this.opened++;
    this.live++;
    const shut = () => { if (!open) return; open = false; this.live--; };
    const link: Link = { backlog: 0, send: (d) => { down = Math.max(down, w.ms + w.delay()); w.at(down, () => { if (open && !this.silent) h.message(typeof d === 'string' ? d : d.slice().buffer); }); } };
    if (!this.online) { w.at(w.ms + 1, () => { if (!open) return; shut(); h.close(); }); return { send: () => {}, close: shut }; }
    this.handlers = { ...h, close: () => { shut(); h.close(); } };
    w.at(w.ms, () => { if (open) h.open(); });
    return {
      close: shut,
      send: (d: string | Uint8Array<ArrayBuffer>) => {
        up = Math.max(up, w.ms + w.delay());
        w.at(up, () => {
          if (this.silent) return;
          if (typeof d !== 'string') { if (this.member) w.room.input(this.member, d); return; }
          const m = JSON.parse(d) as ClientMessage;
          switch (m.t) {
            case 'create': case 'join': {
              const r = w.room.join(link, `token${w.clients.indexOf(this)}`, m.players, m.chars, m.profiles);
              if (r === 'full') link.send(JSON.stringify({ t: 'error', code: 'full' })); else this.member = r;
              break;
            }
            case 'resume':
              this.member = w.room.resume(link, m.token);
              if (!this.member) link.send(JSON.stringify({ t: 'error', code: 'lost' }));
              break;
            default: if (this.member) w.room.message(this.member, m);
          }
        });
      },
    };
  }
  /** noticed = false: the server still takes the old connection for a good one */
  cut(back = true, noticed = true): void { this.online = back; if (this.member && noticed) this.w.room.disconnect(this.member); this.member = null; this.handlers?.close(); }
  frame(): void {
    if (this.frozen) return;
    this.alpha = this.net.update(TICK, () => this.input(this));
    this.events.push(...this.net.takeEvents());
  }
  get me() { return this.net.sim!.players[this.net.own[0]!]!; }
}

const asBot = (c: Client) => c.net.own.map((pid) => botInput(c.net.sim!, pid));

describe('Protocol', () => {
  it('inputs survive the round trip and malformed data is rejected', () => {
    const inputs = [{ mx: 0.5, my: -1, buttons: 5 }, { mx: 0, my: 1, ax: 0.7, ay: 0.7, buttons: 8 }].map(quantizeInput);
    expect(decodeInput(encodeInput(77, inputs))).toEqual({ seq: 77, inputs });
    expect(decodeInput(new Uint8Array([1, 2, 3]))).toBeNull();
    expect(decodeInput(new Uint8Array([1, 0, 0, 0, 200]))).toBeNull();
  });

  it('snapshots describe the visible world', () => {
    const s = new Sim(3, 2);
    for (let i = 0; i < 900; i++) s.step(s.players.map((p) => botInput(s, p.id)));
    s.players[0]!.dashA = 1.25;
    const all = { l: -9e3, r: 9e3, t: -9e3, b: 9e3 }, info = { frame: 900, ack: 12, shopLeft: 0, pause: null, asked: 7, bots: new Set([1]), own: new Set([0]), area: all };
    const d = decodeSnapshot(encodeSnapshot(new Writer(), s, { ...info, events: s.events }));
    expect([d.frame, d.ack, d.zn, d.wave, d.remaining]).toEqual([900, 12, s.zn, 1, s.remaining]);
    expect([d.pause, d.asked]).toEqual([null, 7]);
    const pause = { by: 1, countdown: 3, wait: 42 };
    expect(decodeSnapshot(encodeSnapshot(new Writer(), s, { ...info, pause, events: [] })).pause).toEqual(pause);
    for (let i = 0; i < s.zn; i++) { expect(d.zx[i]).toBeCloseTo(s.zx[i]!, 1); expect(d.zflags[i]! & 7).toBe(s.ztype[i]); }
    expect(d.players[0]!.x).toBeCloseTo(s.players[0]!.x, 3);
    expect(d.players[0]!.dashA).toBe(1.25);
    expect(d.players.map((p) => p.bot)).toEqual([false, true]);
    expect(d.events.filter((e) => e.t === 'kill').length).toBe(s.events.filter((e) => e.t === 'kill').length);
    expect(d.events.some((e) => e.t === 'shot' && e.player === 0)).toBe(false);
    expect(d.events.some((e) => e.t === 'shot' && e.player === 1)).toBe(true);
  });

  it('codes ignore case, spaces and unknown characters', () => {
    expect(normalizeCode(' ab-c 1dz')).toBe('ABCD');
  });
});

describe('Names and devices', () => {
  const as = (name: string, device: Profile['device'] = 'pad'): Profile => ({ name, device });
  const names = (c: Client) => c.net.profiles.map((p) => p.name);
  it('are short, on one line and without invisible characters', () => {
    expect(cleanName('  Max \n  K\u202e\u200b ')).toBe('Max K');
    expect([...cleanName('🧟'.repeat(30))]).toHaveLength(12);
    for (const bad of [undefined, null, 5, {}, '\u0000 \t']) expect(cleanName(bad)).toBe('');
  });

  it('reach everybody, follow their player and only the owner can change them', () => {
    const w = new World(40), a = w.client(), b = w.client();
    a.net.create(2, undefined, [as('Ann'), as('Bob')]); w.run(0.2);
    b.net.join('TEST', 1, ['tank'], [as('Cid')]); w.run(0.2);
    expect(names(b)).toEqual(['Ann', 'Bob', 'Cid', '']);
    expect(a.net.chars[2]).toBe('tank');
    b.net.send({ t: 'profile', pid: 0, profile: as('Nope', 'keyboard') });
    b.net.send({ t: 'profile', pid: 2, profile: as('Cleo', 'keyboard') });
    b.net.send({ t: 'add', profile: as('Dan') });
    a.net.send({ t: 'drop', pid: 0 }); w.run(0.3);
    expect(names(a)).toEqual(['', 'Bob', 'Cleo', 'Dan']);
    expect(a.net.profiles.map((p) => p.device)).toEqual([null, 'pad', 'keyboard', 'pad']);
    expect(cleanProfile({ name: 1, device: '<b>' })).toEqual({ name: '', device: null });
    a.net.send({ t: 'start' }); w.run(0.5); // closes the gap
    expect(names(a)).toEqual(['Bob', 'Cleo', 'Dan', '']);
    // A bot keeps the name, whoever takes over brings a new one
    b.cut(false); w.run(0.3);
    expect(names(a)).toEqual(['Bob', 'Cleo', 'Dan', '']);
    const c = w.client(); c.net.join('TEST', 1, undefined, [as('Eve')]); w.run(0.3);
    expect(names(a)).toEqual(['Bob', 'Eve', 'Dan', '']);
  });
});

describe('Online game', () => {
  it('two players at one screen and two remote ones share a run', () => {
    const w = new World(60, 10), a = w.client(asBot), b = w.client(asBot), c = w.client(asBot);
    a.net.create(2); w.run(0.3);
    b.net.join('TEST', 1); c.net.join('TEST', 1); w.run(0.3);
    expect([a.net.own, b.net.own, c.net.own]).toEqual([[0, 1], [2], [3]]);
    expect(b.net.seats).toEqual(['remote', 'remote', 'here', 'remote']);
    const late = w.client(); late.net.join('TEST', 1); w.run(0.3);
    expect(late.log).toEqual(['end full']);
    b.net.send({ t: 'start' });
    w.run(8);
    const server = w.room.sim!;
    expect(server.players).toHaveLength(4);
    for (const k of [a, b, c]) {
      expect(k.log).toContain('run');
      expect(k.net.sim!.map.props).toEqual(server.map.props);
      for (const p of server.players) expect(Math.hypot(k.net.sim!.players[p.id]!.x - p.x, k.net.sim!.players[p.id]!.y - p.y)).toBeLessThan(60);
      expect(k.events.some((e) => e.t === 'hit')).toBe(true);
    }
    expect(server.players.reduce((n, p) => n + p.kills, 0)).toBeGreaterThan(0);
    // Everybody gets the numbers of their own hits from the server, and only those
    const dealt = [a, b, c].map((k) => new Set(k.events.flatMap((e) => (e.t === 'dealt' ? [e.player] : []))));
    expect(dealt.some((d) => d.size > 0)).toBe(true);
    [a, b, c].forEach((k, n) => { for (const pid of dealt[n]!) expect(k.net.own).toContain(pid); });
  });

  it('a weapon with second forms is the same one for whoever carries it and for whoever watches', () => {
    const fire: PlayerInput = { mx: 0, my: 0, ax: 1, ay: 0, buttons: BTN_PRIMARY };
    const w = new World(80, 10), a = w.client(() => [fire]), b = w.client();
    a.net.create(1, ['necromancer']); w.run(0.3); b.net.join('TEST', 1); w.run(0.3); a.net.send({ t: 'start' }); w.run(1);
    const own = w.room.sim!.players[0]!;
    w.room.sim!.god = true;
    own.weapons[0] = { id: 'wand', tier: 4, forms: 3 }; own.active = 0;
    const seen = [new Set<number>(), new Set<number>()], modes = [new Set<number>(), new Set<number>()];
    w.run(8, () => [a, b].forEach((c, n) => { const { sim } = c.net; if (sim) for (let i = 0; i < sim.bn; i++) if (sim.bowner[i] === 0) { seen[n]!.add(sim.blevel[i]!); modes[n]!.add(sim.bmode[i]!); } }));
    for (const [n, c] of [a, b].entries()) {
      expect(rungOf(c.net.sim!.players[0]!.weapons[0])).toBe(28);
      expect(seen[n]).toContain(28);
      // The bolt that frightens and the one that plays the notes
      expect([...modes[n]!].some((m) => m & DREAD), `client ${n}`).toBe(true);
      expect([...modes[n]!].some((m) => m & PLAYS), `client ${n}`).toBe(true);
    }
  });

  it('back in the lobby nothing of the last run is left, and the next one starts at once with other characters', () => {
    const w = new World(300, 60);
    const run: PlayerInput = { mx: 1, my: 0, buttons: 0 };
    const a = w.client(() => [run]), b = w.client((c) => c.net.own.map(() => run));
    a.net.create(1, ['tank']); w.run(0.5); b.net.join('TEST', 2, ['ninja', 'medic']); w.run(0.5); a.net.send({ t: 'start' }); w.run(2);
    // The other one has just opened their menu, that message meets the end of the run
    b.net.setMenu(1);
    a.net.send({ t: 'lobby', pid: 0 });
    w.run(1);
    for (const c of [a, b]) {
      expect(c.log.at(c === a ? -1 : -2)).toBe('lobby');
      expect([c.net.sim, c.net.running, c.net.pause, c.net.menuOver, c.net.takeEvents()]).toEqual([null, false, null, false, []]);
      expect([c.net.code, c.net.chars.slice(0, 3)]).toEqual(['TEST', ['tank', 'ninja', 'medic']]);
    }
    expect(b.log.at(-1)).toBe('others 0');
    b.net.choose(2, 'hunter'); w.run(0.3);
    a.net.send({ t: 'start' }); w.run(2);
    const server = w.room.sim!;
    expect(server.players.map((p) => p.char)).toEqual(['tank', 'ninja', 'hunter']);
    expect(server.phase).toBe('wave');
    // Nobody is still in a menu, and the inputs of everybody count
    expect([a.net.pause, b.net.pause]).toEqual([null, null]);
    const from = server.players.map((p) => p.x);
    server.god = true; server.map.solid.fill(0); w.run(0.7);
    for (const p of server.players) expect(p.x - from[p.id]!, `player ${p.id}`).toBeGreaterThan(40);
    expect(b.me.x).toBeCloseTo(server.players[1]!.x, -2);
  });

  it('inputs of the last run that arrive in the next one do not lock anybody out', () => {
    const w = new World(40), a = w.client(() => [{ mx: 1, my: 0, buttons: 0 }]);
    a.net.create(1); w.run(0.3); a.net.send({ t: 'start' }); w.run(2);
    const late = encodeInput(130, [idle]);
    a.net.send({ t: 'lobby', pid: 0 }); a.net.send({ t: 'start' }); w.run(0.2);
    w.room.input(a.member!, late); // everything was slow for a moment
    const p = w.room.sim!.players[0]!, { x } = p;
    w.room.sim!.god = true; w.room.sim!.map.solid.fill(0);
    w.run(1);
    expect(p.x - x).toBeGreaterThan(60);
  });

  it('whoever was away while the run ended is out, with a connection that only looked broken they are in the lobby', () => {
    const w = new World(40), a = w.client(), b = w.client(), c = w.client();
    a.net.create(1); w.run(0.2); b.net.join('TEST', 1); c.net.join('TEST', 1); w.run(0.2); a.net.send({ t: 'start' }); w.run(1);
    b.cut(true); c.cut(true, false);
    a.net.send({ t: 'lobby', pid: 0 }); w.run(2);
    expect(b.log.at(-1)).toBe('end lost');
    expect(a.net.seats).toEqual(['here', 'empty', 'remote', 'empty']);
    expect([c.net.sim, c.net.running, c.net.seats]).toEqual([null, false, ['remote', 'empty', 'here', 'empty']]);
    expect(c.log).toContain('lobby');
  });

  it('somebody else who teleports is shown jumping, not sliding, however short the jump', () => {
    const w = new World(60, 0);
    let input: PlayerInput = idle;
    const a = w.client(() => [input]), b = w.client();
    a.net.create(1); w.run(0.3); b.net.join('TEST', 1); w.run(0.3); a.net.send({ t: 'start' }); w.run(1);
    const sim = w.room.sim!, p = sim.players[0]!;
    sim.god = true;
    p.abilities[0] = { id: 'blink', tier: 1 };
    // Close to the edge of the map the jump ends early, far below what would count as a jump by its length alone
    // The watcher stands nearby, so that the jump is in their sight
    const q = sim.players[1]!;
    p.x = p.px = 140;
    q.x = q.px = 300;
    w.run(1);
    const seen = () => b.net.sim!.players[0]!.x, from = seen(), trail: number[] = [];
    input = { mx: -1, my: 0, ax: -1, ay: 0, buttons: BTN_ABILITY1 }; w.run(1 / 30);
    input = idle; w.run(1, () => trail.push(seen()));
    const to = seen();
    expect(from - to).toBeGreaterThan(40);
    expect(from - to).toBeLessThan(200);
    // Every frame shows the start or the end of the jump, give or take one step of walking
    expect(trail.filter((x) => Math.abs(x - from) > 12 && Math.abs(x - to) > 12)).toEqual([]);
  });

  it('a fire dash leaves its whole trail for everybody who has it, and the prediction agrees', () => {
    const w = new World(80);
    let input = idle;
    const a = w.client(() => [input]);
    a.net.create(1); w.run(0.3); a.net.send({ t: 'start' }); w.run(1);
    const sim = w.room.sim!, p = sim.players[0]!;
    sim.god = true;
    sim.map.solid.fill(0);
    a.net.sim!.map.solid.fill(0);
    sim.barrels = [];
    p.abilities[0] = { id: 'firedash', tier: 3 };
    w.run(0.5);
    let off = 0;
    const from = a.me.x;
    input = { mx: 1, my: 0, ax: 1, ay: 0, buttons: BTN_ABILITY1 }; w.run(1 / 30);
    input = idle; w.run(0.6, () => { off = Math.max(off, a.net.correction); });
    expect(p.char).not.toBe('pyro');
    expect(a.me.x - from).toBeGreaterThan(130);
    expect(a.me.x).toBeCloseTo(p.x, 0);
    expect(off).toBeLessThan(3);
    // The client gets it from the server
    expect(sim.zones.filter((z) => z.kind === 'trail').length).toBeGreaterThan(4);
    expect(a.net.sim!.zones.filter((z) => z.kind === 'trail').length).toBe(sim.zones.filter((z) => z.kind === 'trail').length);
  });

  it('a jump on a spring plate feels the same online, for whoever put it down and for a friend', () => {
    const w = new World(120, 0);
    let one = idle, two = idle;
    const a = w.client(() => [one]), b = w.client(() => [two]);
    a.net.create(1); w.run(0.3); b.net.join('TEST', 1); w.run(0.3); a.net.send({ t: 'start' }); w.run(1);
    const sim = w.room.sim!, [p, q] = sim.players as [Player, Player];
    sim.god = true;
    for (const x of [sim, a.net.sim!, b.net.sim!]) { x.map.solid.fill(0); x.barrels = []; }
    p.abilities[0] = { id: 'springplate', tier: 3 };
    Object.assign(p, { x: 900, y: 700, px: 900, py: 700 });
    Object.assign(q, { x: 780, y: 700, px: 780, py: 700 });
    w.run(1);
    // What is left of putting them there
    a.net.correction = b.net.correction = 0;
    let off = 0, flew = [false, false];
    const watch = () => { off = Math.max(off, a.net.correction, b.net.correction); flew = [flew[0]! || a.me.fly > 0, flew[1]! || b.me.fly > 0]; };
    // Put down and left again right away, before the server has answered: nobody is thrown
    one = { mx: 1, my: 0, ax: 1, ay: 0, buttons: BTN_ABILITY1 }; w.run(1 / 30, watch);
    one = { mx: 1, my: 0, buttons: 0 }; w.run(0.5, watch);
    expect(flew).toEqual([false, false]);
    expect(sim.units.map((u) => u.kind)).toEqual(['springplate']);
    one = idle; two = { mx: 1, my: 0, buttons: 0 }; w.run(0.9, watch);
    two = idle; w.run(0.4, watch);
    expect(flew).toEqual([false, true]);
    one = { mx: -1, my: 0, buttons: 0 }; w.run(0.9, watch);
    one = idle; w.run(0.4, watch);
    expect(flew).toEqual([true, true]);
    expect(a.me.x).toBeCloseTo(p.x, 0);
    expect(b.me.x).toBeCloseTo(q.x, 0);
    expect(off).toBeLessThan(0.2);
  });

  it('own movement reacts immediately and matches the server exactly', () => {
    const w = new World(160, 0);
    let dir = 0;
    const a = w.client(() => [{ mx: dir, my: 0, buttons: 0 }]);
    a.net.create(1); w.run(0.4); a.net.send({ t: 'start' }); w.run(1);
    w.room.sim!.god = true;
    const x = a.me.x;
    dir = 1; w.run(0.1);
    expect(a.me.x - x).toBeGreaterThan(12); // the server has not even answered yet
    expect(w.room.sim!.players[0]!.x).toBeLessThan(a.me.x);
    w.run(0.6);
    dir = 0; w.run(0.6);
    expect(a.me.x).toBeCloseTo(w.room.sim!.players[0]!.x, 1);
    expect(a.net.correction).toBeLessThan(1);
    expect(a.net.rtt).toBeGreaterThan(0.15);
  });

  it('walking backwards and dashing are predicted exactly', () => {
    const w = new World(160, 0);
    let input: PlayerInput = idle;
    const a = w.client(() => [input]);
    a.net.create(1); w.run(0.4); a.net.send({ t: 'start' }); w.run(1);
    w.room.sim!.god = true;
    w.room.sim!.barrels = [];
    const x = a.me.x;
    let worst = 0;
    const watch = () => { worst = Math.max(worst, Math.hypot(a.me.ex, a.me.ey)); };
    input = { mx: -1, my: 0, ax: 1, ay: 0, buttons: 0 }; w.run(0.3, watch);
    input = { ...input, buttons: 4 }; w.run(0.5, watch);
    input = idle; w.run(0.6, watch);
    expect(a.me.x - x).toBeLessThan(-150);
    expect(Math.cos(a.me.face)).toBeGreaterThan(0.99);
    expect(a.me.x).toBeCloseTo(w.room.sim!.players[0]!.x, 1);
    expect(worst).toBeLessThan(3);
  });

  it('supplies and reloading are predicted exactly, whole and round by round', () => {
    for (const gun of ['pistol', 'shotgun', 'flamer'] as const) {
      const w = new World(160, 0);
      let input: PlayerInput = idle;
      const a = w.client(() => [input]);
      a.net.create(1); w.run(0.4); a.net.send({ t: 'start' }); w.run(1);
      const sim = w.room.sim!, server = () => sim.players[0]!, full = weapon(gun).capacity!;
      sim.god = true;
      server().weapons[0] = { id: gun, tier: 1 };
      sim.fillWeapons(server());
      w.run(0.5);
      input = { mx: 0, my: 0, buttons: BTN_PRIMARY }; w.run(1);
      input = idle; w.run(0.5);
      expect(server().ammo[0], gun).toBeLessThan(full);
      expect(a.me.ammo, gun).toEqual(server().ammo);
      input = { mx: 0, my: 0, buttons: BTN_RELOAD }; w.run(0.1);
      expect(a.me.reload, gun).toBeGreaterThan(0.3); // the server has not even answered yet
      input = idle; w.run(4);
      expect([a.me.ammo[0], a.me.reload, server().ammo[0]], gun).toEqual([full, 0, full]);
      // Empty the weapon, reload by itself and go on firing
      input = { mx: 0, my: 0, buttons: BTN_PRIMARY }; w.run(9);
      expect(Math.abs(a.me.ammo[0] - server().ammo[0]), gun).toBeLessThanOrEqual(12); // the client is ahead
      input = idle; w.run(4);
      expect([a.me.ammo, a.me.reload], gun).toEqual([server().ammo, server().reload]);
      // Own actions are heard once, from the prediction, and not again from the server
      const heard = (t: string) => a.events.filter((e) => e.t === t).length;
      expect(heard('reload'), gun).toBeGreaterThan(1);
      expect(heard('reloaded'), gun).toBeLessThanOrEqual(heard('reload'));
    }
  });

  it('prediction stays close on a bad line', () => {
    const w = new World(120, 60);
    const a = w.client((c) => [{ mx: Math.sin(c.w.ms / 300), my: Math.cos(c.w.ms / 470), buttons: 1 }]);
    a.net.create(1); w.run(0.5); a.net.send({ t: 'start' }); w.run(1);
    let worst = 0;
    w.run(10, () => { worst = Math.max(worst, Math.hypot(a.me.ex, a.me.ey)); });
    expect(worst).toBeLessThan(45);
    expect(a.net.correction).toBeLessThan(6);
  });

  it('the run goes on when the creator disconnects, and the same code brings the character back', () => {
    const w = new World(40), a = w.client(asBot), b = w.client(asBot);
    a.net.create(1); w.run(0.2); b.net.join('TEST', 1); w.run(0.2); a.net.send({ t: 'start' }); w.run(3);
    w.room.sim!.god = true;
    w.room.sim!.players[0]!.money = 321;
    a.cut(false);
    const t = w.room.sim!.time;
    w.run(4);
    expect(w.room.sim!.time - t).toBeGreaterThan(3.9);
    expect(b.log).toContain('dropped 0');
    expect(b.net.seats[0]).toBe('away');
    expect(b.net.bots.has(0)).toBe(true);
    const again = w.client(asBot); again.net.join('TEST', 1); w.run(1);
    expect(again.net.own).toEqual([0]);
    expect(again.me.money).toBeGreaterThanOrEqual(321);
    expect(b.log).toContain('returned 0');
    expect(b.net.bots.size).toBe(0);
  });

  it('reconnects by itself after a short interruption', () => {
    const w = new World(40), a = w.client(asBot);
    a.net.create(2); w.run(0.2); a.net.send({ t: 'start' }); w.run(2);
    a.cut(); w.run(3);
    expect(a.log).toEqual(['run', 'reconnecting', 'connected', 'run']);
    expect(a.net.own).toEqual([0, 1]);
    const x = a.me.x; w.run(1.5);
    expect(a.me.x).not.toBe(x);
  });

  it('a hidden browser tab is played by a bot and recovers', () => {
    const w = new World(40), a = w.client(), b = w.client();
    a.net.create(1); w.run(0.2); b.net.join('TEST', 1); w.run(0.2); a.net.send({ t: 'start' }); w.run(1);
    w.room.sim!.god = true;
    a.frozen = true; w.run(5);
    expect(b.net.bots.has(0)).toBe(true);
    a.frozen = false; w.run(2);
    expect(b.net.bots.has(0)).toBe(false);
    expect(a.net.sim!.coins.length).toBe(w.room.sim!.coins.length);
  });

  it('shop: everyone buys for themselves, latecomers join, the timer ends the break', () => {
    const w = new World(40), a = w.client(), b = w.client();
    a.net.create(1); w.run(0.2); b.net.join('TEST', 1); w.run(0.2); a.net.send({ t: 'start' }); w.run(1);
    const s = w.room.sim!;
    (s as unknown as { openShop(): void }).openShop();
    s.players[0]!.money = 100; s.players[1]!.money = 100;
    w.run(0.5);
    expect(a.net.sim!.phase).toBe('shop');
    expect(a.net.sim!.players[0]!.offers).toEqual(s.players[0]!.offers);
    a.net.send({ t: 'buy', pid: 0, index: 1, slot: 0 });
    a.net.send({ t: 'buy', pid: 1, index: 1, slot: 0 }); // not mine, must be ignored
    w.run(0.4);
    expect(a.me.money).toBeLessThan(100);
    expect(s.players[1]!.money).toBe(100);
    expect(a.events.filter((e) => e.t === 'buy')).toHaveLength(1);
    expect(b.events.filter((e) => e.t === 'buy')).toHaveLength(0);
    const c = w.client(); c.net.join('TEST', 1); w.run(0.4);
    expect(c.net.own).toEqual([2]);
    expect(usual(c.me)).toHaveLength(5);
    expect(a.log).toContain('joined 2');
    a.net.send({ t: 'ready', pid: 0, on: true }); w.run(0.5);
    expect(s.phase).toBe('shop');
    w.run(SHOP_SECONDS);
    expect(s.wave).toBe(2);
    expect(a.net.sim!.phase).toBe('wave');
  });

  it('shop: everybody buys the levels of their own gear, and sees the experience before', () => {
    const w = new World(40), a = w.client(), b = w.client();
    a.net.create(1); w.run(0.2); b.net.join('TEST', 1); w.run(0.2); a.net.send({ t: 'start' }); w.run(1);
    const s = w.room.sim!, [p, q] = s.players as [Player, Player];
    s.openShop();
    for (const x of [p, q]) { x.money = 1000; x.weapons[0].xp = 30; }
    w.run(0.5);
    expect(a.me.weapons[0]).toMatchObject({ tier: 1, xp: 30 });
    for (const rung of [undefined, 3, 18, 'x', null, {}]) a.net.send({ t: 'level', pid: 0, place: 0, rung: rung as number }); // which of the two has to be said
    w.run(0.4);
    expect([p.weapons[0].tier, p.money]).toEqual([1, 1000]);
    a.net.send({ t: 'level', pid: 0, place: 0, rung: 10 }); a.net.send({ t: 'level', pid: 0, place: 2 });
    a.net.send({ t: 'level', pid: 1, place: 0, rung: 2 }); // not mine
    a.net.send({ t: 'level', pid: 0, place: 9 as 0 });
    w.run(0.4);
    expect([a.me.weapons[0].tier, a.me.abilities[0].tier, p.weapons[0].tier, q.weapons[0].tier, q.money]).toEqual([2, 2, 2, 1, 1000]);
    expect([a.me.weapons[0].forms, b.net.sim!.players[0]!.weapons[0]]).toEqual([1, expect.objectContaining({ id: 'pistol', tier: 2, forms: 1 })]);
    expect(a.me.money).toBeLessThan(1000);
  });

  it('shop: everybody locks and heals for themselves, and sees it at once', () => {
    const w = new World(40), a = w.client(), b = w.client();
    a.net.create(1); w.run(0.2); b.net.join('TEST', 1); w.run(0.2); a.net.send({ t: 'start' }); w.run(1);
    const s = w.room.sim!, [p, q] = s.players as [Player, Player];
    s.openShop();
    for (const x of [p, q]) { x.money = 100; x.hp = 20; }
    w.run(0.5);
    a.net.send({ t: 'lock', pid: 0, index: 1, on: true }); a.net.send({ t: 'heal', pid: 0 });
    a.net.send({ t: 'lock', pid: 1, index: 0, on: true }); a.net.send({ t: 'heal', pid: 1 }); // not mine
    a.net.send({ t: 'lock', pid: 0, index: 99, on: true });
    w.run(0.4);
    expect(a.me.offers.map((o) => !!o.locked)).toEqual(p.offers.map((_, i) => i === 1));
    expect(a.me.offers).toEqual(p.offers);
    expect([a.me.hp > 50, a.me.medkits, q.hp, q.money, q.offers.some((o) => o.locked)]).toEqual([true, 1, 20, 100, false]);
    const kept = p.offers[1]!;
    a.net.send({ t: 'reroll', pid: 0 }); w.run(0.4);
    expect(a.me.offers[1]).toEqual(kept);
    a.net.send({ t: 'lock', pid: 0, index: 1, on: false }); w.run(0.4);
    expect(a.me.offers.some((o) => o.locked)).toBe(false);
    // Neither while somebody has paused the game
    b.net.setMenu(1); w.run(0.5);
    const { hp } = p;
    a.net.send({ t: 'lock', pid: 0, index: 1, on: true }); a.net.send({ t: 'heal', pid: 0 }); w.run(0.5);
    expect([p.offers.some((o) => o.locked), p.hp]).toEqual([false, hp]);
  });

  it('an item that changes the next wave: everybody knows who bought it, and everybody gets the zombies', () => {
    const w = new World(40), a = w.client(), b = w.client();
    a.net.create(1); w.run(0.2); b.net.join('TEST', 1); w.run(0.2); a.net.send({ t: 'start' }); w.run(1);
    const s = w.room.sim!;
    s.openShop();
    s.players[1]!.money = 100;
    s.players[1]!.offers.push({ kind: 'item', id: 'bell', rarity: 0, price: 16, sold: false });
    w.run(0.5);
    b.net.send({ t: 'buy', pid: 1, index: s.players[1]!.offers.length - 1, slot: 0 });
    w.run(0.4);
    for (const c of [a, b]) expect(blame(c.net.sim!)).toEqual([{ what: 'count', n: 50, who: [1] }]);
    a.net.send({ t: 'ready', pid: 0, on: true }); b.net.send({ t: 'ready', pid: 1, on: true }); w.run(0.5);
    expect([s.phase, s.spawnTotal]).toEqual(['wave', Math.round(waveCount(2, 2) * 1.5)]);
    // As long as the wave lasts, for the announcement and the light
    for (const c of [a, b]) { expect(c.net.sim!.omen).toEqual(s.omen); expect(c.net.sim!.players.map((p) => p.stats.attackSpeed)).toEqual(s.players.map((p) => p.stats.attackSpeed)); }
    s.openShop();
    w.run(0.5);
    for (const c of [a, b]) expect(blame(c.net.sim!)).toEqual([]);
  });

  it('a connection that does not keep up gets no endless list of events, but the whole state once it is free again', () => {
    const w = new World(40), a = w.client(asBot), b = w.client(asBot);
    a.net.create(1); w.run(0.2); b.net.join('TEST', 1); w.run(0.2); a.net.send({ t: 'start' }); w.run(1);
    const s = w.room.sim!, slow = b.member!, line = slow.link as { backlog: number };
    s.god = true;
    let sent = 0;
    const send = slow.link!.send;
    slow.link!.send = (d) => { sent++; send(d); };
    // A short while: nothing is lost
    line.backlog = 1e6; w.run(1);
    expect([sent, slow.behind, slow.events.length > 0]).toEqual([0, false, true]);
    line.backlog = 0; w.run(0.5);
    expect([b.log.filter((l) => l === 'run').length, slow.events.length < 50]).toEqual([1, true]);
    // Too long
    line.backlog = 1e6;
    let most = 0;
    const flood = () => { for (let i = 0; i < 20; i++) s.events.push({ t: 'buy', player: 0, ok: false }); most = Math.max(most, slow.events.length); };
    w.run(5, flood);
    expect([most <= MOST_EVENTS, slow.behind, slow.events]).toEqual([true, true, []]);
    line.backlog = 0; w.run(1);
    expect([slow.behind, b.log.filter((l) => l === 'run').length, a.log.filter((l) => l === 'run').length]).toEqual([false, 2, 1]);
    expect([b.net.sim!.wave, b.net.sim!.coins.length]).toEqual([a.net.sim!.wave, a.net.sim!.coins.length]);
    const { x, y } = b.me; w.run(2);
    expect(Math.hypot(b.me.x - x, b.me.y - y)).toBeGreaterThan(20);
    expect(Math.hypot(b.me.x - s.players[1]!.x, b.me.y - s.players[1]!.y)).toBeLessThan(80);
  });

  it('leaving frees the seat, an empty room gets deleted', () => {
    const w = new World(20), a = w.client(), b = w.client();
    a.net.create(1); w.run(0.2); b.net.join('TEST', 2); w.run(0.2); a.net.send({ t: 'start' }); w.run(1);
    b.net.leave(); w.run(0.3);
    expect(w.room.sim!.headcount).toBe(1);
    expect(a.net.sim!.players.map((p) => p.gone)).toEqual([false, true, true]);
    const c = w.client(); c.net.join('TEST', 1); w.run(0.3);
    expect(c.net.own).toEqual([1]);
    a.net.leave(); c.net.leave(); w.run(0.2);
    expect(w.room.dead).toBe(true);
  });

  it('the creator sets up bots and friendly fire, the server checks them and hands the job on', () => {
    const w = new World(40), a = w.client(), b = w.client();
    a.net.create(1); w.run(0.2); b.net.join('TEST', 1); w.run(0.2);
    expect([a.net.host, b.net.host]).toEqual([true, false]);
    const bots: BotChoice[] = [{ char: 'ninja', skill: 'hard' }, { char: 'medic', skill: 'easy' }, { char: 'knight', skill: 'normal' }];
    b.net.send({ t: 'settings', settings: { ...DEFAULT_SETTINGS, friendlyFire: true, bots } }); w.run(0.2);
    expect(a.net.settings).toEqual(DEFAULT_SETTINGS);
    a.net.send({ t: 'settings', settings: { friendlyFire: 'yes', bots: [{ char: '__proto__', skill: 'toString' }, null, 7, ...bots] } as never }); w.run(0.2);
    expect(a.net.settings).toEqual({ ...DEFAULT_SETTINGS, bots: Array(3).fill({ char: 'survivor', skill: 'normal' }) });
    a.net.send({ t: 'settings', settings: { ...DEFAULT_SETTINGS, friendlyFire: true, bots } }); w.run(0.2);
    expect(b.net.settings).toEqual({ ...DEFAULT_SETTINGS, friendlyFire: true, bots });
    expect(b.net.seats).toEqual(['remote', 'here', 'bot', 'bot']);
    expect(b.net.chars.slice(2)).toEqual(['ninja', 'medic']); // no seat for the last one
    a.net.leave(); w.run(0.3);
    expect(b.net.host).toBe(true);
    expect(b.net.seats).toEqual(['bot', 'here', 'bot', 'bot']);
    b.net.send({ t: 'start' }); w.run(0.5);
    const s = w.room.sim!;
    expect([s.friendlyFire, s.players.map((p) => p.cpu)]).toEqual([true, [null, 'hard', 'easy', 'normal']]);
    expect([b.net.sim!.friendlyFire, b.net.sim!.players.map((p) => p.cpu)]).toEqual([true, [null, 'hard', 'easy', 'normal']]);
    expect(s.players.slice(1).map((p) => p.char)).toEqual(['ninja', 'medic', 'knight']);
    b.net.send({ t: 'settings', settings: DEFAULT_SETTINGS }); w.run(0.2);
    expect(b.net.settings.bots).toEqual(bots); // not during a run
  });

  it('settings of older versions become as many bots of that skill', () => {
    expect(readSettings({ friendlyFire: true, bots: 2, skill: 'hard' })).toEqual({ ...DEFAULT_SETTINGS, friendlyFire: true, bots: Array(2).fill({ char: 'survivor', skill: 'hard' }) });
    for (const bots of [99, -1, 'x', null, NaN]) expect(readSettings({ bots, skill: 'hard' }).bots).toEqual([]);
  });

  it('bots play by themselves, a person takes a free seat or else a bot, and bots alone keep no room open', () => {
    const w = new World(40), a = w.client();
    a.net.create(1); w.run(0.2);
    a.net.send({ t: 'settings', settings: { friendlyFire: false, bots: [{ char: 'survivor', skill: 'hard' }, { char: 'medic', skill: 'hard' }] } });
    a.net.send({ t: 'start' }); w.run(3);
    const s = w.room.sim!;
    s.god = true;
    expect(s.players.map((p) => p.cpu)).toEqual([null, 'hard', 'hard']);
    const x = s.players[1]!.x, y = s.players[1]!.y;
    w.run(2);
    expect(Math.hypot(s.players[1]!.x - x, s.players[1]!.y - y)).toBeGreaterThan(20);
    expect(a.net.bots.size).toBe(0); // nobody has to be stood in for

    const b = w.client(); b.net.join('TEST', 1); w.run(0.3);
    expect(b.net.own).toEqual([3]);
    s.players[1]!.money = 123;
    const c = w.client(); c.net.join('TEST', 1); w.run(0.3);
    expect(c.net.own).toEqual([1]);
    expect([s.players.length, s.players[1]!.cpu, s.players[1]!.money >= 123]).toEqual([4, null, true]);
    expect(a.net.seats).toEqual(['here', 'remote', 'bot', 'remote']);

    (s as unknown as { openShop(): void }).openShop();
    w.run(1);
    expect(s.players[2]!.ready).toBe(false);
    w.run(1);
    expect(s.players.map((p) => p.ready)).toEqual([false, false, true, false]);

    a.net.leave(); b.net.leave(); c.net.leave(); w.run(0.3);
    expect(w.room.dead).toBe(true);
  });

  it('in the shop everybody gets their own statistics, and only then', () => {
    const w = new World(60), a = w.client(asBot), b = w.client(asBot);
    a.net.create(1); w.run(0.3);
    b.net.join('TEST', 1); w.run(0.3);
    a.net.send({ t: 'start' }); w.run(0.3);
    w.room.sim!.god = true;
    w.run(12);
    const s = w.room.sim!, damage = (p: { last: { by: object } }) => Object.values(p.last.by).reduce((n: number, r) => n + (r as { damage: number }).damage, 0);
    expect(damage(s.players[0]!)).toBe(0);
    // The prediction shoots as well, but only the server counts
    expect(a.me.round.by).toEqual({});
    (s as unknown as { openShop(): void }).openShop();
    w.run(0.5);
    for (const [c, pid] of [[a, 0], [b, 1]] as const) {
      expect(damage(s.players[pid]!)).toBeGreaterThan(0);
      expect(damage(c.me)).toBeCloseTo(damage(s.players[pid]!), 0);
      expect(c.me.total.time).toBeCloseTo(s.players[pid]!.total.time, 0);
      expect(damage(c.net.sim!.players[1 - pid]!)).toBe(0);
    }
  });

  it('needs little bandwidth even with 300 zombies', () => {
    const w = new World(40), a = w.client();
    a.net.create(1); w.run(0.2); a.net.send({ t: 'start' }); w.run(0.5);
    const s = w.room.sim!;
    s.god = true;
    for (let i = 0; i < 300; i++) s.spawnZombie(0, s.players[0]!.x + (i % 20) * 30 - 300, s.players[0]!.y + Math.floor(i / 20) * 30 - 200, 0);
    const before = a.net.received; w.run(3);
    const mbit = ((a.net.received - before) * 8) / 3 / 1e6;
    console.log(`Download with 300 zombies: ${mbit.toFixed(2)} Mbit/s`);
    expect(mbit).toBeLessThan(0.7);
  });
});

describe('Online pause', () => {
  const start = (w: World, ...inputs: ((c: Client) => PlayerInput[])[]): Client[] => {
    const all = inputs.map((f) => w.client(f));
    all[0]!.net.create(1); w.run(0.4);
    for (const c of all.slice(1)) { c.net.join('TEST', 1); w.run(0.4); }
    all[0]!.net.send({ t: 'start' }); w.run(2);
    w.room.sim!.god = true;
    return all;
  };
  const still = () => [idle];
  /** All that is drawn, apart from the fading corrections of own players */
  const picture = (c: Client): string => {
    const s = c.net.sim!, z = (a: ArrayLike<number>, n: number) => Array.from(a).slice(0, n);
    return JSON.stringify([c.alpha, s.time, s.tick, s.phase, s.shots, s.grenades, s.coins, s.turrets, s.barrels, s.zn, s.bn,
      ...[s.zx, s.zy, s.zpx, s.zpy, s.zrot, s.zrise, s.zflash].map((a) => z(a, s.zn)), ...[s.bx, s.by, s.bpx, s.bpy].map((a) => z(a, s.bn)),
      s.players.map((p) => [p.x, p.y, p.px, p.py, p.face, p.hp, p.roll, p.swing, p.windup, p.reload, p.ammo])]);
  };
  const by = (pid: number, countdown = 0, more = {}) => expect.objectContaining({ by: pid, countdown, ...more });

  it.each([[120, 60], [50, 30], [160, 0]])('stops the world for everybody, and only whoever paused continues after 3, 2, 1 (ping %i, jitter %i)', (ping, jitter) => {
    const w = new World(ping, jitter), walk = (c: Client) => [{ mx: Math.sin(c.w.ms / 300), my: Math.cos(c.w.ms / 470), buttons: 1 }];
    const [a, b] = start(w, walk, asBot) as [Client, Client], s = w.room.sim!;
    s.players[0]!.weapons[0] = { id: 'smg', tier: 1 }; s.fillWeapons(s.players[0]!);
    for (let i = 0; i < 12; i++) s.spawnZombie(0, s.players[0]!.x + 200 + i * 9, s.players[0]!.y - 150 + i * 25, 0.8);
    for (let i = 0; i < 4; i++) s.shots.push({ id: 900 + i, x: s.players[0]!.x - 200 + 40 * i, y: s.players[0]!.y - 300, px: 0, py: 0, vx: 40 * i - 60, vy: -50, life: 9, damage: 1 });
    w.run(0.3);
    a.net.setMenu(0);
    a.net.setMenu(0); // repeating changes nothing
    const seen = [a, b].map(() => ({ steps: [] as (string | null)[], ticks: {} as Record<string, number>, shot: '' }));
    const watch = () => [a, b].forEach((c, i) => {
      s.players[0]!.kx = 500; // being pushed: must stop as well and not start again before the others
      const { steps, ticks } = seen[i]!, p = c.net.pause, now = p && `${p.by}:${p.countdown}`;
      if (steps.at(-1) !== now || !steps.length) steps.push(now);
      if (!p) return;
      ticks[now!] = (ticks[now!] ?? 0) + 1;
      // From the first to the last frame of the pause, also while its end is already on the way
      if (!seen[i]!.shot) { seen[i]!.shot = picture(c); expect(c.net.sim!.shots.length).toBeGreaterThan(0); expect(c.net.sim!.zn).toBeGreaterThan(5); }
      expect(picture(c)).toBe(seen[i]!.shot);
      expect([a.net.menuOver, b.net.menuOver]).toEqual([false, false]);
    });
    w.run(1, watch);
    const time = s.time, { x, y } = s.players[0]!;
    w.run(4, watch);
    expect(s.time).toBe(time);
    expect([a.net.pause, b.net.pause]).toEqual([by(0), by(0)]);
    expect([a.me.x, a.me.y]).toEqual([expect.closeTo(x, 2), expect.closeTo(y, 2)]);
    expect(Math.hypot(a.me.ex, a.me.ey)).toBeLessThan(0.01);
    b.net.send({ t: 'pause', pid: 1, on: false }); b.net.send({ t: 'pause', pid: 0, on: false }); // neither the owner nor allowed to speak for them
    w.run(1, watch);
    expect(b.net.pause).toEqual(by(0));

    a.net.setMenu(null);
    let ticks = 0;
    w.run(5, () => { if (s.time === time && w.room.sim) ticks++; watch(); });
    expect(ticks / 60).toBeGreaterThan(COUNTDOWN_SECONDS);
    expect(ticks / 60).toBeLessThan(COUNTDOWN_SECONDS + 0.15); // plus the way to the server
    for (const { steps, ticks: t } of seen) {
      expect(steps).toEqual([null, '0:0', '0:3', '0:2', '0:1', null]);
      for (const n of [3, 2, 1]) expect(Math.abs(t[`0:${n}`]! - 60), `${n}`).toBeLessThan(9);
    }
    expect([a.net.menuOver, b.net.menuOver]).toEqual([false, false]);
    expect(s.time - time).toBeGreaterThan(1.5);
  });

  it('after a long pause nobody is a bot, nobody walks by themselves and the prediction is right again', () => {
    const w = new World(120, 60);
    let input: PlayerInput = { mx: 1, my: 0.3, buttons: 0 };
    const [a, b] = start(w, () => [input], still) as [Client, Client], s = w.room.sim!;
    s.barrels = [];
    b.net.setMenu(1); w.run(1);
    const { x, y } = s.players[0]!;
    input = idle;
    w.run(35);
    expect([a.net.bots.size, b.net.bots.size]).toEqual([0, 0]);
    b.net.setMenu(null); w.run(COUNTDOWN_SECONDS + 1);
    expect([a.net.pause, a.net.bots.size, b.net.bots.size]).toEqual([null, 0, 0]);
    expect([s.players[0]!.x, s.players[0]!.y]).toEqual([x, y]); // the old direction is forgotten

    // Now with the stick held all the time, so that it moves again as soon as possible
    let angle = 0;
    input = { mx: -1, my: 0, buttons: 0 };
    w.run(0.3); b.net.setMenu(1); w.run(20); b.net.setMenu(null);
    let worst = 0, bots = 0;
    w.run(COUNTDOWN_SECONDS + 4, () => {
      if (a.net.pause) return;
      angle += 0.03; input = { mx: Math.cos(angle), my: Math.sin(angle), buttons: 0 };
      worst = Math.max(worst, Math.hypot(a.me.ex, a.me.ey)); bots += a.net.bots.size;
    });
    expect(bots).toBe(0);
    expect(worst).toBeLessThan(45); // like on this line without a pause
    expect(a.net.correction).toBeLessThan(6);
    input = idle; w.run(1);
    expect([a.me.x, a.me.y]).toEqual([expect.closeTo(s.players[0]!.x, 1), expect.closeTo(s.players[0]!.y, 1)]);
  });

  it('on a steady line the first steps after a pause are predicted exactly', () => {
    const w = new World(160);
    let input: PlayerInput = idle;
    const [a, b] = start(w, () => [input], still) as [Client, Client], s = w.room.sim!;
    s.barrels = [];
    b.net.setMenu(1); w.run(1); b.net.setMenu(null);
    let worst = 0, first = Infinity;
    const x = a.me.x;
    input = { mx: 1, my: 0, buttons: 0 };
    w.run(COUNTDOWN_SECONDS + 1.5, () => {
      worst = Math.max(worst, Math.hypot(a.me.ex, a.me.ey));
      if (a.me.x !== x && first === Infinity) { first = w.ms; expect(a.net.pause).toBeNull(); }
    });
    expect(a.me.x - x).toBeGreaterThan(100);
    expect(worst).toBeLessThan(3);
  });

  it('a second menu is ignored and closes when the game goes on', () => {
    const w = new World(80, 30), [a, b] = start(w, asBot, asBot) as [Client, Client];
    a.net.setMenu(0); w.run(0.5);
    b.net.setMenu(1); w.run(1);
    expect([a.net.pause, b.net.pause]).toEqual([by(0), by(0)]);
    b.net.setMenu(null); w.run(0.5);
    expect(b.net.pause).toEqual(by(0)); // closing it does not continue
    b.net.setMenu(1); w.run(0.5);
    a.net.setMenu(null);
    let early = 0;
    w.run(2.5, () => { early += Number(b.net.menuOver); });
    expect(early).toBe(0);
    w.run(1);
    expect([b.net.pause, b.net.menuOver, a.net.menuOver]).toEqual([null, true, false]);
    b.net.setMenu(null); w.run(0.5);
    expect([a.net.pause, b.net.pause, b.net.menuOver]).toEqual([null, null, false]);
  });

  it('a menu opened during the countdown takes the pause over', () => {
    const w = new World(80, 30), [a, b] = start(w, asBot, asBot) as [Client, Client], s = w.room.sim!;
    a.net.setMenu(0); w.run(1); a.net.setMenu(null); w.run(1.5);
    expect(b.net.pause).toEqual(by(0, 2));
    b.net.setMenu(1); w.run(5);
    const time = s.time;
    expect([a.net.pause, b.net.pause, b.net.menuOver]).toEqual([by(1), by(1), false]);
    a.net.setMenu(0); w.run(0.5); a.net.setMenu(null); w.run(4); // no longer theirs
    expect([a.net.pause, s.time]).toEqual([by(1), time]);
    b.net.setMenu(null); w.run(1);
    expect(a.net.pause).toEqual(by(1, 3));
    b.net.setMenu(1); w.run(5); // back into their own countdown
    expect([a.net.pause, s.time]).toEqual([by(1), time]);
    b.net.setMenu(null); w.run(4);
    expect([a.net.pause, b.net.pause]).toEqual([null, null]);
  });

  it('a menu opened at the very end of a countdown never closes by itself', () => {
    let running = 0;
    for (let ms = -200; ms <= 500; ms += 25) {
      const w = new World(160, 60), [a, b] = start(w, asBot, asBot) as [Client, Client], s = w.room.sim!;
      a.net.setMenu(0); w.run(0.7);
      const time = s.time;
      a.net.setMenu(null); w.run(COUNTDOWN_SECONDS + 0.1 + ms / 1000);
      b.net.setMenu(1);
      if (!b.net.pause) running++;
      w.run(1.5, () => expect(b.net.menuOver, `${ms}`).toBe(false));
      expect([a.net.pause, b.net.pause], `${ms}`).toEqual([by(1), by(1)]);
      expect(s.time - time, `${ms}`).toBeLessThan(0.9);
    }
    expect(running).toBeGreaterThan(3); // both kinds were there: countdown still on screen, game already running
    expect(running).toBeLessThan(26);
  });

  it('two menus at the same moment: one pauses, the other one closes later', () => {
    for (const gap of [0, 1, 3, 6]) {
      const w = new World(100, 60), pair = start(w, asBot, asBot);
      pair[0]!.net.setMenu(0); w.run(gap / 60); pair[1]!.net.setMenu(1);
      w.run(1.5, () => expect(pair.map((c) => c.net.menuOver)).toEqual([false, false]));
      const owner = pair[0]!.net.pause!.by, other = 1 - owner;
      expect(pair.map((c) => c.net.pause)).toEqual([by(owner), by(owner)]);
      pair[owner]!.net.setMenu(null); w.run(COUNTDOWN_SECONDS + 1);
      expect(pair.map((c) => c.net.menuOver)[other]).toBe(true);
      expect(pair.map((c) => c.net.menuOver)[owner]).toBe(false);
    }
  });

  it('opening and closing within one snapshot still ends in a countdown', () => {
    const w = new World(60, 20), [a, b] = start(w, asBot, asBot) as [Client, Client], s = w.room.sim!;
    a.net.setMenu(0); a.net.setMenu(null); w.run(0.4);
    const time = s.time;
    expect(b.net.pause).toEqual(by(0, 3));
    w.run(4, () => expect(a.net.menuOver).toBe(false));
    expect([a.net.pause, b.net.pause]).toEqual([null, null]);
    expect(s.time).toBeGreaterThan(time);
    // The other way round it stays open
    a.net.setMenu(0); w.run(0.5); a.net.setMenu(null); a.net.setMenu(0); w.run(4);
    expect([a.net.pause, b.net.pause, a.net.menuOver]).toEqual([by(0), by(0), false]);
  });

  it('goes on when whoever paused leaves or loses the connection', () => {
    for (const go of [(c: Client) => c.net.leave(), (c: Client) => c.cut(false)]) {
      const w = new World(60), [a, b] = start(w, asBot, asBot) as [Client, Client], s = w.room.sim!;
      a.net.setMenu(0); w.run(2);
      go(a);
      const time = s.time;
      w.run(1.5);
      expect(b.net.pause).toEqual(by(0, 2));
      expect(s.time).toBe(time);
      w.run(2.5);
      expect(b.net.pause).toBeNull();
      expect(s.time).toBeGreaterThan(time);
      expect(b.net.bots.has(1)).toBe(false);
    }
  });

  it('somebody else leaving does not end the pause, and newcomers land in it', () => {
    const w = new World(60), [a, b] = start(w, asBot, asBot, asBot) as [Client, Client], s = w.room.sim!;
    a.net.setMenu(0); w.run(0.5);
    const time = s.time;
    b.net.leave(); w.run(1);
    const c = w.client(asBot); c.net.join('TEST', 1); w.run(1);
    expect([c.net.own, c.net.pause, a.net.pause, s.time]).toEqual([[1], by(0), by(0), time]);
    const shot = picture(c);
    w.run(1, () => expect(picture(c)).toBe(shot));
    a.net.leave(); w.run(COUNTDOWN_SECONDS + 1.5);
    expect([c.net.pause, c.net.bots.size, w.clients[2]!.net.pause]).toEqual([null, 0, null]);
    expect(Math.hypot(c.me.x - s.players[1]!.x, c.me.y - s.players[1]!.y)).toBeLessThan(60);
  });

  it('after a short interruption the open menu holds the game again, a closed one does not', () => {
    for (const noticed of [true, false]) for (const open of [true, false]) {
      const w = new World(60), [a, b] = start(w, asBot, asBot) as [Client, Client], s = w.room.sim!, label = `${noticed} ${open}`;
      a.net.setMenu(0); w.run(2);
      a.cut(true, noticed);
      const time = s.time;
      w.run(0.5);
      if (!open) a.net.setMenu(null);
      w.run(5.5, () => expect(a.net.menuOver, label).toBe(false));
      expect(a.log, label).toContain('connected');
      expect([a.net.pause, b.net.pause], label).toEqual(open ? [by(0), by(0)] : [null, null]);
      if (open) expect(s.time, label).toBe(time); else expect(s.time, label).toBeGreaterThan(time);
    }
  });

  it('coming back with an open menu to a running game closes the menu', () => {
    const w = new World(60), [a, b] = start(w, asBot, asBot) as [Client, Client];
    a.net.setMenu(0); w.run(1);
    a.cut(false); w.run(6, () => expect(a.net.menuOver).toBe(false)); // offline the menu may stay, it has the way out
    w.room.sim!.players[0]!.money = 77;
    a.online = true; w.run(2, () => { if (!a.net.pause) expect(a.me.money).toBeGreaterThanOrEqual(77); }); // the right state from the first frame
    expect([a.net.menuOver, a.net.pause, b.net.pause]).toEqual([true, null, null]);
    a.net.setMenu(null); w.run(0.3);
    a.net.setMenu(0); w.run(0.5); // and the next one works as usual
    expect([a.net.menuOver, b.net.pause]).toEqual([false, by(0)]);
    // Opened while offline
    a.net.setMenu(null); w.run(4);
    a.cut(); a.net.setMenu(0); w.run(3);
    expect([a.net.menuOver, b.net.pause]).toEqual([true, null]);
  });

  it('shop: timer, purchases and bots wait', () => {
    const w = new World(40), [a, b] = start(w, still, still) as [Client, Client], s = w.room.sim!;
    (s as unknown as { openShop(): void }).openShop();
    for (const p of s.players) p.money = 100;
    w.run(2);
    b.net.setMenu(1); w.run(0.5);
    const left = a.net.shopLeft;
    a.net.send({ t: 'buy', pid: 0, index: 1, slot: 0 }); a.net.send({ t: 'reroll', pid: 0 }); a.net.send({ t: 'ready', pid: 0, on: true });
    w.run(SHOP_SECONDS + 5);
    expect([s.phase, a.net.shopLeft, a.net.pause]).toEqual(['shop', left, by(1)]);
    expect([s.players[0]!.money, s.players[0]!.rerolls, s.players[0]!.ready]).toEqual([100, 0, false]);
    b.net.setMenu(null); w.run(COUNTDOWN_SECONDS + 0.5);
    a.net.send({ t: 'buy', pid: 0, index: 1, slot: 0 }); w.run(0.5);
    expect(s.players[0]!.money).toBeLessThan(100);
    expect(a.net.shopLeft).toBeGreaterThan(left - 3);
    // Whoever is left has been waiting: the next wave begins, but only after the countdown
    a.net.send({ t: 'ready', pid: 0, on: true }); w.run(0.2);
    b.net.setMenu(1); w.run(0.5);
    b.net.leave(); w.run(1);
    const time = s.time;
    expect([s.phase, a.net.sim!.phase, a.net.pause]).toEqual(['wave', 'wave', by(1, 3)]);
    w.run(3);
    expect(a.net.pause).toBeNull();
    expect(s.time).toBeGreaterThan(time);
  });

  it('there is no pause without a run or after its end, and a new run starts without one', () => {
    const w = new World(40), a = w.client(asBot);
    a.net.create(1); w.run(0.3);
    a.net.setMenu(0); w.run(0.3); a.net.setMenu(null); w.run(0.3);
    a.net.send({ t: 'start' }); w.run(1);
    expect(a.net.pause).toBeNull();
    const s = w.room.sim!;
    s.players[0]!.alive = false; w.run(0.5);
    expect(s.phase).toBe('over');
    a.net.setMenu(0); w.run(0.5);
    expect([a.net.pause, a.net.menuOver]).toEqual([null, true]);
    a.net.setMenu(null); a.net.send({ t: 'start' }); w.run(1);
    expect([w.room.sim === s, a.net.pause, w.room.sim!.time > 0.5]).toEqual([false, null, true]);
    a.net.setMenu(0); w.run(0.5);
    a.net.leave(); w.run(0.3); // leaving works from inside the menu
    expect(w.room.dead).toBe(true);
  });

  /** Somebody opens their menu and walks away until the others may continue */
  const forgotten = (w: World, c: Client) => { c.net.setMenu(c.net.own[0]!); w.run(PAUSE_SECONDS + 0.5); };
  const goOn = (c: Client, pid = c.net.own[0]!) => c.net.send({ t: 'continue', pid });

  it('after a minute anybody else can continue, not before, and the owner hears who it was', () => {
    const w = new World(60), [a, b, c] = start(w, still, still, still) as [Client, Client, Client], s = w.room.sim!;
    a.net.setMenu(0); w.run(0.5);
    const time = s.time;
    expect(b.net.pause).toEqual(by(0, 0, { wait: PAUSE_SECONDS }));
    w.run(PAUSE_SECONDS - 5);
    expect([a, b, c].map((x) => x.net.pause)).toEqual([by(0, 0, { wait: 5 }), by(0, 0, { wait: 5 }), by(0, 0, { wait: 5 })]);
    goOn(b); w.run(2);
    expect([b.net.pause, a.log.includes('continued 1')]).toEqual([by(0), false]);
    w.run(4);
    expect([b.net.pause, s.time]).toEqual([by(0, 0, { wait: 0 }), time]);
    goOn(a); goOn(b, 0); goOn(b, 2); goOn(b, 7); w.run(0.5); // the owner has a menu to close, and nobody speaks for others
    expect(b.net.pause).toEqual(by(0));
    goOn(b); goOn(c); w.run(0.5); // two at once are one
    for (const x of [a, b, c]) expect(x.net.pause).toEqual(by(0, 3, { wait: 0 }));
    expect([a, b, c].map((x) => x.log.filter((l) => l.startsWith('continued')))).toEqual([['continued 1'], [], []]);
    a.net.setMenu(null); w.run(COUNTDOWN_SECONDS + 0.5);
    expect([a.net.pause, b.net.pause, a.net.menuOver]).toEqual([null, null, false]);
    expect(s.time).toBeGreaterThan(time);
  });

  it('whoever was overruled cannot pause again by accident, later it is a new pause with a full minute', () => {
    const w = new World(60), [a, b] = start(w, still, still) as [Client, Client], s = w.room.sim!;
    forgotten(w, a);
    goOn(b); w.run(0.5);
    const time = s.time;
    a.net.setMenu(null); w.run(0.2); a.net.setMenu(0); // closed and opened again during the countdown
    w.run(COUNTDOWN_SECONDS + 0.5);
    expect([b.net.pause, a.net.menuOver]).toEqual([null, true]);
    expect(s.time).toBeGreaterThan(time);
    a.net.setMenu(null); w.run(1); a.net.setMenu(0); w.run(0.5); // and right after it
    expect([b.net.pause, a.net.menuOver]).toEqual([null, true]);
    b.net.setMenu(1); w.run(0.5); // everybody else may
    expect(a.net.pause).toEqual(by(1, 0, { wait: PAUSE_SECONDS }));
    b.net.setMenu(null); a.net.setMenu(null); w.run(COUNTDOWN_SECONDS + REPAUSE_SECONDS);
    a.net.setMenu(0); w.run(0.5);
    expect([b.net.pause, a.net.menuOver]).toEqual([by(0, 0, { wait: PAUSE_SECONDS }), false]);
    goOn(b); w.run(1);
    expect(b.net.pause).toEqual(by(0));
  });

  it('closing and opening again starts a new minute, a short interruption or another player of the same screen does not', () => {
    const w = new World(60), a = w.client((c) => c.net.own.map(() => idle)), b = w.client();
    a.net.create(2); w.run(0.4); b.net.join('TEST', 1); w.run(0.4);
    a.net.send({ t: 'start' }); w.run(1); w.room.sim!.god = true;
    const wait = () => b.net.pause!.wait;
    a.net.setMenu(0); w.run(30);
    expect(wait()).toBeLessThan(32);
    a.net.setMenu(1); w.run(0.5);
    expect(b.net.pause).toEqual(by(1));
    expect(wait()).toBeLessThan(32);
    a.cut(); w.run(3);
    expect(b.net.pause).toEqual(by(1));
    expect(wait()).toBeLessThan(32);
    a.net.setMenu(null); w.run(1); a.net.setMenu(1); w.run(0.5);
    expect(wait()).toBe(PAUSE_SECONDS);
  });

  it('somebody at the same screen can continue as well', () => {
    const w = new World(60), a = w.client();
    a.net.create(2); w.run(0.4); a.net.send({ t: 'start' }); w.run(1); w.room.sim!.god = true;
    forgotten(w, a);
    goOn(a, 0); w.run(0.3);
    expect(a.net.pause).toEqual(by(0));
    goOn(a, 1); w.run(0.3);
    expect([a.net.pause, a.log.at(-1)]).toEqual([by(0, 3), 'continued 1']);
  });

  it('a lost connection does not undo it, whoever comes back is told', () => {
    const w = new World(60), [a, b] = start(w, still, still) as [Client, Client], s = w.room.sim!;
    forgotten(w, a);
    a.online = false; a.cut(false, false); // the server has not noticed yet
    goOn(b); w.run(0.5);
    expect([b.net.pause, a.log.includes('continued 1')]).toEqual([by(0, 3), false]);
    const time = s.time;
    a.online = true; w.run(COUNTDOWN_SECONDS + 1); // the menu is still open there
    expect([a.log.filter((l) => l.startsWith('continued')), a.net.pause, b.net.pause, a.net.menuOver]).toEqual([['continued 1'], null, null, true]);
    expect(s.time).toBeGreaterThan(time);
  });

  it('bots never continue, a latecomer can', () => {
    const w = new World(60), a = w.client();
    a.net.create(1); w.run(0.4);
    a.net.send({ t: 'settings', settings: { ...a.net.settings, bots: 2 } }); w.run(0.3);
    a.net.send({ t: 'start' }); w.run(1); w.room.sim!.god = true;
    const time = () => w.room.sim!.time;
    a.net.setMenu(0); w.run(0.5);
    const before = time();
    w.run(PAUSE_SECONDS * 2);
    goOn(a, 1); w.run(0.5); // nobody can speak for them either
    expect([a.net.pause, time()]).toEqual([by(0, 0, { wait: 0 }), before]);
    const c = w.client(); c.net.join('TEST', 1); w.run(0.5);
    expect(c.net.pause).toEqual(by(0, 0, { wait: 0 }));
    goOn(c); w.run(COUNTDOWN_SECONDS + 0.5);
    expect([a.net.pause, c.net.pause]).toEqual([null, null]);
    expect(time()).toBeGreaterThan(before);
  });

  it('the shop goes on as well, with the time it had left', () => {
    const w = new World(40), [a, b] = start(w, still, still) as [Client, Client], s = w.room.sim!;
    (s as unknown as { openShop(): void }).openShop(); w.run(2);
    a.net.setMenu(0); w.run(0.5);
    const left = b.net.shopLeft;
    w.run(PAUSE_SECONDS);
    expect([s.phase, b.net.shopLeft]).toEqual(['shop', left]);
    goOn(b); w.run(COUNTDOWN_SECONDS + 1.5);
    expect([s.phase, b.net.pause]).toEqual(['shop', null]);
    expect(b.net.shopLeft).toBeLessThan(left);
  });
});

describe('Silent connection loss', () => {
  it('shows the sign after 1.5 s without snapshots in a running game, not in the lobby, and clears when they return', () => {
    const w = new World(40), a = w.client();
    a.net.create(1); w.run(0.2);
    // In the lobby the server sends no snapshots, so silence is normal
    a.silent = true;
    for (let i = 0; i < 600; i++) { w.ms += 1000 / 60; a.net.watch(); }
    expect([a.log, a.net.frozen, a.opened]).toEqual([[], false, 1]);

    a.silent = false; a.net.send({ t: 'start' }); w.run(1);
    w.room.sim!.god = true;
    a.silent = true;
    w.run((STALL_MS - 150) / 1000);
    expect([a.log.at(-1), a.net.frozen]).toEqual(['run', false]);
    w.run(0.3);
    expect([a.log.at(-1), a.net.frozen, a.opened]).toEqual(['stalled', true, 1]);
    a.silent = false;
    w.run(0.3);
    expect([a.log.at(-1), a.net.frozen, a.opened]).toEqual(['connected', false, 1]);

    // In a pause and in the shop the server keeps sending snapshots, so silence still shows up
    a.net.setMenu(0); w.run(4);
    expect(a.log.at(-1)).toBe('connected');
    a.silent = true; w.run((STALL_MS + 200) / 1000);
    expect(a.log.at(-1)).toBe('stalled');
    a.silent = false; w.run(0.3);
    expect(a.log.at(-1)).toBe('connected');
    a.net.setMenu(null); w.run(COUNTDOWN_SECONDS + 0.5);

    (w.room.sim as unknown as { openShop(): void }).openShop(); w.run(4);
    expect(a.log.at(-1)).toBe('connected');
    a.silent = true; w.run((STALL_MS + 200) / 1000);
    expect(a.log.at(-1)).toBe('stalled');
    a.silent = false; w.run(0.3);
    expect(a.log.at(-1)).toBe('connected');
  });

  it('a hidden tab does not count as lost, and the first late frame after returning does not flash the sign', () => {
    const w = new World(40), a = w.client();
    a.net.create(1); w.run(0.2); a.net.send({ t: 'start' }); w.run(1);
    w.room.sim!.god = true;
    a.net.setHidden(true);
    a.silent = true;
    w.run(10);
    expect([a.log, a.net.frozen, a.opened]).toEqual([['run'], false, 1]);
    // Back in sight: the first snapshot is still on its way
    a.net.setHidden(false);
    w.run(0.5);
    expect([a.log, a.net.frozen]).toEqual([['run'], false]);
    a.silent = false;
    w.run(0.3);
    expect([a.log, a.net.frozen, a.opened]).toEqual([['run'], false, 1]);
    // If snapshots really stay gone after returning, the sign appears after 1.5 s
    a.net.setHidden(true); a.silent = true; w.run(5);
    a.net.setHidden(false); w.run((STALL_MS + 200) / 1000);
    expect([a.log.at(-1), a.net.frozen]).toEqual(['stalled', true]);
  });

  it('prediction of the own player stops without the server and the picture freezes', () => {
    const w = new World(40);
    let input: PlayerInput = { mx: 1, my: 0, buttons: 0 };
    const a = w.client(() => [input]);
    a.net.create(1); w.run(0.2); a.net.send({ t: 'start' }); w.run(1);
    const s = w.room.sim!;
    s.god = true; s.map.solid.fill(0); a.net.sim!.map.solid.fill(0); s.barrels = [];
    const startX = a.me.x;
    a.silent = true;
    w.run((PREDICT_MS - 100) / 1000);
    const aheadX = a.me.x;
    expect(aheadX).toBeGreaterThan(startX + 40);
    w.run(0.4);
    const stoppedX = a.me.x;
    w.run(3);
    expect(a.me.x).toBe(stoppedX);
    expect(a.net.frozen).toBe(true);
    input = idle;
  });

  it('drops a silent socket after a few seconds, retries with growing pauses, and reconnects at once on online', () => {
    const w = new World(40);
    let input: PlayerInput = idle;
    const a = w.client(() => [input]);
    a.net.create(1); w.run(0.2); a.net.send({ t: 'start' }); w.run(1);
    const s = w.room.sim!;
    s.god = true; s.map.solid.fill(0); s.barrels = []; s.players[0]!.money = 250;
    let maxLive = 0;
    const watch = () => { maxLive = Math.max(maxLive, a.live); };

    a.silent = true; a.online = false;
    w.run((STALL_MS + 100) / 1000, watch);
    expect(a.log.at(-1)).toBe('stalled');
    w.run((DROP_MS - STALL_MS) / 1000 + 0.2, watch);
    expect(a.log.slice(-2)).toEqual(['stalled', 'reconnecting']);
    expect(a.opened).toBe(2);
    w.run(16, watch);
    expect(a.delays.slice(0, 5)).toEqual([1000, 2000, 4000, 5000, 5000]);
    expect(maxLive).toBeLessThanOrEqual(1);

    // Network comes back while waiting on a 5 s retry timer: reconnects at once
    a.silent = false; a.online = true;
    a.net.setOnline(true);
    w.run(0.25, watch);
    expect([a.log.at(-2), a.log.at(-1), a.net.frozen, a.net.own]).toEqual(['connected', 'run', false, [0]]);
    expect(a.me.money).toBeGreaterThanOrEqual(250);
    expect(maxLive).toBeLessThanOrEqual(1);

    // Inputs resume cleanly with no doubled or blocked sequence numbers
    const before = s.players[0]!.x;
    input = { mx: 1, my: 0, buttons: 0 };
    w.run(0.6, watch);
    expect(s.players[0]!.x - before).toBeGreaterThan(60);
  });

  it('an old socket waking up later does nothing, and a stuck reconnect attempt times out', () => {
    let clock = 1000;
    const lines: { h: SocketHandlers; sent: unknown[]; closed: boolean }[] = [];
    const timers: { at: number; fn: () => void }[] = [];
    const log: string[] = [];
    const net = new NetGame((h) => {
      const l = { h, sent: [] as unknown[], closed: false };
      lines.push(l);
      return { send: (d) => l.sent.push(d), close: () => { l.closed = true; } };
    }, 'b', {
      seats: () => {}, run: () => log.push('run'), lobby: () => {}, notice: () => {}, status: (s) => log.push(s), end: (c) => log.push(`end ${c}`),
    }, () => clock, (fn, ms) => timers.push({ at: clock + ms, fn }));
    const pass = () => { for (const t of timers.splice(0)) if (t.at <= clock) t.fn(); else timers.push(t); };

    net.create(1);
    lines[0]!.h.open();
    lines[0]!.h.message(JSON.stringify({ t: 'room', code: 'TEST', token: 'tok' }));
    lines[0]!.h.message(JSON.stringify({ t: 'run', match: 'm', seed: 1, count: 1, mode: 'waves', rounds: 0, friendlyFire: false, coins: [] }));

    // Silent past DROP_MS: socket 0 is closed and socket 1 opens
    clock += DROP_MS + 10;
    net.watch();
    expect([lines.length, lines[0]!.closed, log.at(-1)]).toEqual([2, true, 'reconnecting']);

    // Old socket 0 wakes up later: must send nothing and change nothing
    const sentBefore = lines[0]!.sent.length;
    lines[0]!.h.open();
    lines[0]!.h.message(JSON.stringify({ t: 'error', code: 'lost' }));
    lines[0]!.h.close();
    expect([lines[0]!.sent.length, lines.length, log.at(-1)]).toEqual([sentBefore, 2, 'reconnecting']);

    // Socket 1 hangs without opening or closing: times out after CONNECT_MS and schedules a retry
    clock += CONNECT_MS + 10;
    net.watch();
    expect([lines[1]!.closed, lines.length, timers.length]).toEqual([true, 2, 1]);

    // Browser says online while retry is pending: opens socket 2 at once and cancels the old timer
    net.setOnline(true);
    expect(lines.length).toBe(3);
    clock += 10_000;
    pass();
    expect(lines.length).toBe(3);
  });
});

describe('LAN hosting and low-latency kills', () => {
  it('dispatches kill events immediately on snapshot arrival without duplicates and hides dead zombies right away', () => {
    const w = new World(80, 0), a = w.client();
    a.net.create(1); w.run(0.3); a.net.send({ t: 'start' }); w.run(0.8);
    const s = w.room.sim!;
    s.god = true;
    s.toSpawn = 0;
    s.zn = 0;
    s.spawnZombie(0, s.players[0]!.x + 80, s.players[0]!.y, 0);
    const targetId = s.zid[0]! & 0xffff;
    w.run(0.4);
    expect(a.net.sim!.zn).toBe(1);

    const killedAt = w.ms;
    s.hurtZombie(0, 9999, 100, 0, 0, false, false);
    let seenKillAt = -1;
    let bodyHiddenAt = -1;
    w.run(0.4, () => {
      if (seenKillAt < 0 && a.events.some((e) => e.t === 'kill' && e.id === targetId)) seenKillAt = w.ms - killedAt;
      if (bodyHiddenAt < 0 && a.net.sim!.zn === 0) bodyHiddenAt = w.ms - killedAt;
    });
    expect(seenKillAt).toBeGreaterThanOrEqual(0);
    expect(seenKillAt).toBeLessThan(110);
    expect(bodyHiddenAt).toBeGreaterThanOrEqual(0);
    expect(bodyHiddenAt).toBeLessThan(110);
    expect(a.events.filter((e) => e.t === 'kill' && e.id === targetId)).toHaveLength(1);
  });

  it('Room.save and Room.restore continue the match after a LAN host drops', () => {
    const w = new World(20), a = w.client(asBot), b = w.client(asBot);
    a.net.create(1); w.run(0.2); b.net.join('TEST', 1); w.run(0.2); a.net.send({ t: 'start' }); w.run(2);
    const saved = JSON.parse(JSON.stringify(w.room.save()));
    const restored = Room.restore(saved, () => 9999, PAUSE_SECONDS, 'token0');
    const msgs: string[] = [];
    const linkB: Link = { backlog: 0, fast: true, send: (d) => { if (typeof d === 'string') msgs.push(d); } };
    const resumedB = restored.resume(linkB, 'token1');
    expect(resumedB?.own).toEqual([1]);
    expect(msgs.some((m) => m.includes('"t":"run"'))).toBe(true);
    const linkD: Link = { backlog: 0, fast: true, send: () => {} };
    const joinedD = restored.join(linkD, 'tokenD', 1);
    expect(joinedD).not.toBe('full');
    if (joinedD !== 'full') expect(joinedD.own).toEqual([0]);
  });

  it('binary checkpoints are smaller, faster, and restore 400 zombies bit-identically', () => {
    const room = new Room('TEST', () => 42);
    const noop: Link = { send: () => {}, backlog: 0 };
    room.join(noop, 't1', 2);
    room.message(room.members[0]!, { t: 'start' });
    const sim = room.sim!;
    sim.god = true;
    for (let i = 0; i < 400; i++) sim.spawnZombie(i % 5, 100 + (i % 20) * 50, 100 + Math.floor(i / 20) * 50, 0);
    for (let i = 0; i < 60; i++) sim.step(sim.players.map((p) => botInput(sim, p.id)));

    // Warmup
    for (let i = 0; i < 2; i++) { JSON.stringify({ t: 'checkpoint', data: room.save() }); encodeCheckpoint(room); }

    const N = 10;
    const tJson = performance.now();
    let jsonStr = '';
    for (let i = 0; i < N; i++) jsonStr = JSON.stringify({ t: 'checkpoint', data: room.save() });
    const jsonMs = (performance.now() - tJson) / N;

    const tBin = performance.now();
    let bin!: Uint8Array<ArrayBuffer>;
    for (let i = 0; i < N; i++) bin = encodeCheckpoint(room);
    const binMs = (performance.now() - tBin) / N;

    const jsonBytes = Buffer.byteLength(jsonStr);
    console.log(`Checkpoint (${sim.zn} zombies, ${sim.bn} bullets): JSON ${(jsonBytes / 1024).toFixed(1)} KB / ${jsonMs.toFixed(2)} ms vs Binary ${(bin.byteLength / 1024).toFixed(1)} KB / ${binMs.toFixed(2)} ms`);
    expect(bin.byteLength).toBeLessThan(jsonBytes * 0.7);
    expect(binMs).toBeLessThan(jsonMs * 0.5);

    const flags = readCheckpointFlags(bin);
    expect(flags).toEqual({ yielded: false, playing: true, hasSim: true });

    const restored = decodeCheckpoint(bin, () => 42);
    expect(restored).not.toBeNull();
    const a = room.sim!, b = restored!.sim!;
    expect([b.zn, b.bn, b.time, b.wave, b.rng.state]).toEqual([a.zn, a.bn, a.time, a.wave, a.rng.state]);
    // Step both 60 more ticks with identical inputs and verify exact determinism
    for (let i = 0; i < 60; i++) {
      const inputs = a.players.map((p) => botInput(a, p.id));
      a.step(inputs);
      b.step(inputs);
    }
    expect([b.zn, b.time, b.rng.state]).toEqual([a.zn, a.time, a.rng.state]);
    expect(b.players.map((p) => [p.x, p.y, p.hp, p.kills])).toEqual(a.players.map((p) => [p.x, p.y, p.hp, p.kills]));
  });
});
