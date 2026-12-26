import { describe, expect, it } from 'vitest';
import { Room, type Link, type Member } from '../../server/room';
import { NetGame, type SocketHandlers } from '../../src/net/client';
import type { ClientMessage } from '../../src/net/protocol';
import { RECOIL, WEAPONS, weapon, type CharacterId, type WeaponId } from '../../src/sim/content';
import { COLS, ROWS, TILE } from '../../src/sim/map';
import { PLAYER_RADIUS, BTN_ABILITY1, BTN_ABILITY2, BTN_PRIMARY, BTN_SECONDARY, Sim, TICK, type Player, type PlayerInput } from '../../src/sim/sim';

const ALL = Object.keys(WEAPONS) as WeaponId[];
const MELEE = ALL.filter((id) => weapon(id).kind === 'melee'), RANGED = ALL.filter((id) => weapon(id).kind === 'ranged');
const KICKING = RANGED.filter((id) => weapon(id).recoil), BOTH = BTN_PRIMARY | BTN_SECONDARY;
const idle: PlayerInput = { mx: 0, my: 0, buttons: 0 };
/** Aims to the right */
const go = (mx: number, my = 0, buttons = BTN_PRIMARY): PlayerInput => ({ mx, my, ax: 1, ay: 0, buttons });

/** One player on an empty map, with this weapon in both hands */
function arena(id: WeaponId, char: CharacterId = 'survivor'): { s: Sim; p: Player } {
  const s = new Sim(3, 1, { characters: [char] }), p = s.players[0]!;
  s.startWave();
  s.toSpawn = 0;
  s.map.solid.fill(0);
  s.barrels = [];
  s.spawnZombie(0, 1e5, 1e5, 0); // keeps the wave going
  s.zstun[0] = 1e9;
  Object.assign(p, { x: 1200, y: 800, weapons: [{ id, tier: 1 }, { id, tier: 1 }] });
  p.stats.endless = 1;
  for (let t = 0; t < 30; t++) s.step([idle]);
  return { s, p };
}
/** Way per second, and the fastest tick */
function walk(id: WeaponId, input: PlayerInput, { char, attackSpeed = 0 }: { char?: CharacterId; attackSpeed?: number } = {}) {
  const { s, p } = arena(id, char), { x, y } = p;
  p.stats.attackSpeed = attackSpeed;
  let top = 0;
  for (let t = 0; t < 180; t++) {
    s.step([input]);
    top = Math.max(top, Math.hypot(p.x - p.px, p.y - p.py) / TICK);
  }
  return { x: (p.x - x) / 3, y: (p.y - y) / 3, top };
}
const NORMAL = walk('pistol', go(1, 0, 0)).x;

describe('Weight', () => {
  it('no weapon makes anybody faster, and every melee weapon slows', () => {
    for (const id of ALL) expect(weapon(id).move, id).toBeLessThanOrEqual(1);
    for (const id of MELEE) expect(weapon(id).move, id).toBeLessThan(1);
  });

  it('slows in every direction and in every tick while the button is held', () => {
    for (const id of MELEE) for (const [mx, my] of [[1, 0], [0, 1], [-1, 0]] as const) {
      const { s, p } = arena(id), free = walk(id, go(mx, my, 0)).top;
      for (let t = 0; t < 150; t++) {
        s.step([go(mx, my)]);
        expect(Math.hypot(p.x - p.px, p.y - p.py) / TICK, `${id} ${t}`).toBeCloseTo(free * weapon(id).move, 3);
      }
    }
  });

  it('a tap slows for the whole swing, then no longer', () => {
    const { s, p } = arena('bat'), slow: boolean[] = [];
    for (let t = 0; t < 30; t++) {
      s.step([go(1, 0, t ? 0 : BTN_PRIMARY)]);
      slow.push((p.x - p.px) / TICK < NORMAL - 1);
      if (p.swing > 0) expect(slow[t], String(t)).toBe(true);
    }
    expect(slow.at(-1)).toBe(false);
  });

  it('heavier is slower', () => {
    const speeds = (['claws', 'katana', 'sword', 'bat', 'chainsaw', 'sledge'] as const).map((id) => walk(id, go(1)).x);
    for (let n = 1; n < speeds.length; n++) expect(speeds[n]!).toBeLessThan(speeds[n - 1]! - 5);
  });
});

describe('Recoil', () => {
  /** What the weapon alone would allow */
  const free = (id: WeaponId, back = false) => NORMAL * weapon(id).move * (back ? 0.7 : 1);

  it('slows when firing ahead and speeds up a little when firing while backing away', () => {
    for (const id of KICKING) {
      const ahead = walk(id, go(1)).x, back = -walk(id, go(-1)).x;
      expect(ahead, id).toBeLessThan(free(id) - 1);
      expect(ahead, id).toBeGreaterThan(free(id) * 0.6);
      expect(back, id).toBeGreaterThan(free(id, true) + 1);
    }
  });

  it('never makes backing away as fast as walking, not even for a single tick or with fast attacks', () => {
    for (const id of RANGED) for (const attackSpeed of [0, 60, 200, 1000]) for (const [char, buttons] of [['survivor', BTN_PRIMARY], ['gunner', BOTH]] as const)
      expect(walk(id, go(-1, 0, buttons), { char, attackSpeed }).top, `${id} ${attackSpeed} ${char}`).toBeLessThan(NORMAL * 0.9);
  });

  it('does not grow with the attack speed', () => {
    for (const id of KICKING) for (const attackSpeed of [100, 1000]) expect(walk(id, go(1), { attackSpeed }).x, id).toBeGreaterThan(free(id) * 0.6);
  });

  it('two guns at once do not push twice as hard', () => {
    for (const id of KICKING) expect(-walk(id, go(0, 0, BOTH), { char: 'gunner' }).x, id).toBeLessThanOrEqual(-walk(id, go(0)).x + 1e-6);
  });

  it('makes whoever walks sideways drift', () => {
    for (const id of KICKING) {
      const { x, y } = walk(id, go(0, 1));
      expect(x, id).toBeLessThan(-1);
      expect(y, id).toBeGreaterThan(free(id) * 0.6);
    }
    expect(walk('bow', go(0, 1)).x).toBeCloseTo(0);
  });

  it('only heavy guns move somebody who stands still', () => {
    for (const id of ['pistol', 'smg', 'flaregun', 'wand', 'flamer'] as const) expect(walk(id, go(0)).x, id).toBe(0);
    for (const id of ['minigun', 'shotgun', 'rifle', 'launcher', 'dragon'] as const) expect(walk(id, go(0)).x, id).toBeLessThan(-10);
  });

  it('stops at walls and barrels', () => {
    const { s, p } = arena('minigun');
    s.barrels = [{ x: p.x - 40, y: p.y, hp: 1e9 }];
    for (let t = 0; t < 240; t++) s.step([go(0)]);
    expect(Math.hypot(p.x - s.barrels[0]!.x, p.y - s.barrels[0]!.y)).toBeGreaterThanOrEqual(28 - 1e-6);
    const wall = arena('minigun'), col = Math.floor(1200 / TILE) - 2;
    for (let r = 0; r < ROWS; r++) wall.s.map.solid[r * COLS + col] = 1;
    for (let t = 0; t < 300; t++) wall.s.step([go(0)]);
    expect(wall.p.x).toBeCloseTo((col + 1) * TILE + PLAYER_RADIUS, 3);
  });

  it('does not push during a bullet storm or a dive roll', () => {
    const { s, p } = arena('minigun', 'gunner'), { x, y } = p;
    s.step([go(0, 0, BTN_ABILITY2)]);
    expect(p.storm).toBeGreaterThan(0);
    while (p.storm > TICK) { s.step([go(0, 0, BOTH)]); expect([p.x, p.y]).toEqual([x, y]); }
    const way = (fire: boolean) => {
      const a = arena('minigun', 'acrobat');
      if (fire) { a.s.step([go(0)]); a.p.x = 1200; }
      a.s.step([go(-1, 0, BTN_ABILITY1)]);
      while (a.p.roll > 0) a.s.step([go(-1, 0, BTN_PRIMARY)]);
      return a.p.x;
    };
    expect(way(true)).toBe(way(false));
  });

  it('is strong enough to be told apart', () => {
    for (const id of KICKING) expect(weapon(id).recoil! >= RECOIL.heavy, id).toBe(walk(id, go(0)).x < 0);
  });
});

describe('Weight and recoil online', () => {
  it.each([['gunner', 'shotgun'], ['gunner', 'minigun'], ['survivor', 'launcher'], ['tank', 'sledge'], ['survivor', 'bat']] as const)('the %s with the %s is predicted where the server has them', (char, id) => {
    let ms = 0, input = idle, member: Member | null = null, handlers!: SocketHandlers;
    const room = new Room('TEST', () => 4242), queue: { at: number; fn: () => void }[] = [];
    const later = (fn: () => void) => queue.push({ at: ms + 80, fn });
    const link: Link = { backlog: 0, send: (d) => later(() => handlers.message(typeof d === 'string' ? d : d.slice().buffer)) };
    const net = new NetGame((h) => {
      handlers = h;
      later(() => h.open());
      return {
        close: () => {},
        send: (d: string | Uint8Array<ArrayBuffer>) => later(() => {
          if (typeof d !== 'string') { room.input(member!, d); return; }
          const m = JSON.parse(d) as ClientMessage;
          if (m.t === 'create') member = room.join(link, 'a', m.players, m.chars) as Member;
          else room.message(member!, m);
        }),
      };
    }, 'test', { seats: () => {}, lobby: () => {}, run: () => {}, notice: () => {}, status: () => {}, end: () => {} }, () => ms);
    let worst = 0;
    const wait = (seconds: number) => {
      for (let i = 0; i < seconds * 60; i++) {
        ms += 1000 / 60;
        while (queue.length && queue[0]!.at <= ms) queue.shift()!.fn();
        room.tick();
        net.update(TICK, () => [input]);
        net.takeEvents();
        const me = net.sim?.players[0];
        if (me) worst = Math.max(worst, Math.hypot(me.ex, me.ey));
      }
    };
    net.create(1, [char]); wait(0.5); net.send({ t: 'start' }); wait(1);
    const server = room.sim!, hands: Player['weapons'] = [{ id, tier: 1 }, { id, tier: 1 }];
    server.god = true;
    server.barrels = [];
    server.players[0]!.weapons = hands;
    server.fillWeapons(server.players[0]!);
    wait(0.5);
    const me = net.sim!.players[0]!;
    me.weapons = hands.map((w) => ({ ...w })) as Player['weapons'];
    worst = 0;
    const { x, y } = me;
    for (const [mx, my, buttons] of [[-1, 0, BTN_PRIMARY], [1, 0, BTN_PRIMARY], [0, 1, BOTH], [0, 0, BTN_PRIMARY], [-1, 0, 0], [-1, 0, BTN_SECONDARY]] as const) { input = go(mx, my, buttons); wait(0.7); }
    input = idle; wait(0.8);
    expect(Math.hypot(me.x - x, me.y - y)).toBeGreaterThan(20);
    expect(me.x).toBeCloseTo(server.players[0]!.x, 2);
    expect(me.y).toBeCloseTo(server.players[0]!.y, 2);
    expect(worst).toBeLessThan(0.05);
  });
});
