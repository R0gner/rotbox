import { describe, expect, it } from 'vitest';
import { Room, type Link, type Member } from '../../server/room';
import { NetGame, type SocketHandlers } from '../../src/net/client';
import { Writer, decodeSnapshot, encodeSnapshot, type ClientMessage, type ServerMessage } from '../../src/net/protocol';
import { botInput } from '../../src/sim/bot';
import {
  ABILITIES, BASE_STATS, CHARACTERS, ITEMS, PASSIVES, ROLL, characterStats, rollTumble, toCharacter, type CharacterId, type ItemId, type Stats,
} from '../../src/sim/content';
import { addItem, giveAbility, openLab, removeItem, resetLab, setCharacter } from '../../src/sim/lab';
import { loadSim, saveSim } from '../../src/sim/save';
import { BTN_ABILITY1, BTN_ABILITY2, BTN_PRIMARY, Sim, TICK, tumbling, type Player, type PlayerInput } from '../../src/sim/sim';

const IDS = Object.keys(CHARACTERS) as CharacterId[];
const idle: PlayerInput = { mx: 0, my: 0, buttons: 0 };
const json = (s: Sim) => JSON.parse(JSON.stringify(saveSim(s)));
const hurt = (s: Sim, p: Player) => (s as unknown as { hurtPlayer(p: Player, dmg: number, x: number, y: number): void }).hurtPlayer(p, 10, p.x - 1, p.y);

function run(s: Sim, ticks: number, input: PlayerInput = idle): void {
  for (let t = 0; t < ticks; t++) {
    s.events = [];
    s.step(s.players.map(() => input));
  }
}
/** One player in the empty lab, in the middle, buttons released */
function arena(char: CharacterId): Sim {
  const s = new Sim(1, 1, { characters: [char] });
  openLab(s);
  for (const a of s.players[0]!.abilities) a.tier = 3; // as strong as its numbers in content.ts say
  run(s, 1);
  return s;
}
const roller = () => { const s = arena('acrobat'); s.players[0]!.stats.dodge = 0; return s; };
/** How far the first ability carries, measured until the player stands again */
function leap(char: CharacterId, tier = 3): number {
  const s = arena(char), p = s.players[0]!, x = p.x;
  p.abilities[0].tier = tier;
  run(s, 1, { mx: 1, my: 0, buttons: BTN_ABILITY1 });
  while (p.dash > 0 || tumbling(p)) run(s, 1);
  return p.x - x;
}

describe('Characters', () => {
  it('leave a game without a choice exactly as it was', () => {
    const plain = new Sim(7, 2), chosen = new Sim(7, 2, { characters: ['survivor', 'survivor'] });
    expect(plain.players[0]).toMatchObject({
      char: 'survivor', hp: 100, stats: characterStats('survivor'), weapons: [{ id: 'pistol', tier: 1 }, { id: 'bat', tier: 1 }],
      abilities: [{ id: 'dash', tier: 1 }, { id: 'grenade', tier: 1 }],
    });
    for (let t = 0; t < 1500; t++) for (const s of [plain, chosen]) { s.events = []; s.step(s.players.map((p) => botInput(s, p.id))); }
    expect(json(chosen)).toEqual(json(plain));
    // Another character changes neither the map nor the random numbers of the start
    const tank = new Sim(7, 2, { characters: ['tank', 'acrobat'] });
    expect([tank.rng.state, tank.map.props, tank.barrels]).toEqual([new Sim(7, 2).rng.state, new Sim(7, 2).map.props, new Sim(7, 2).barrels]);
  });

  it('start with their own stats, weapons and abilities, also when joining later', () => {
    for (const id of IDS) {
      const c = CHARACTERS[id], s = new Sim(1, 1, { characters: [id] });
      for (const p of [s.players[0]!, s.addPlayer(1, id)]) {
        expect(p.char).toBe(id);
        expect(p.weapons.map((w) => w.id)).toEqual(c.weapons);
        expect(p.abilities.map((a) => a.id)).toEqual(c.abilities);
        for (const k of Object.keys(BASE_STATS) as (keyof Stats)[]) expect(p.stats[k], `${id} ${k}`).toBe(BASE_STATS[k] + ((c.stats as Partial<Stats>)[k] ?? 0) + ((PASSIVES[c.passive].mods as Partial<Stats>)[k] ?? 0));
        expect(p.hp).toBe(p.stats.maxHp);
      }
      // Everybody but the all-rounder is better at something and worse at something else
      const diffs = Object.values(c.stats);
      if (id !== 'survivor') expect([diffs.some((v) => v > 0), diffs.some((v) => v < 0)], id).toEqual([true, true]);
    }
    for (const junk of [undefined, null, 3, '', 'toString', '__proto__', 'hero', ['tank']]) expect(toCharacter(junk)).toBe('survivor');
    expect(toCharacter('tank')).toBe('tank');
  });

  it('return to their own values when the lab removes items or resets', () => {
    for (const id of IDS) {
      const s = arena(id), p = s.players[0]!, own = characterStats(id);
      for (const item of Object.keys(ITEMS) as ItemId[]) { addItem(s, 0, item); removeItem(s, 0, item); expect(p.stats, `${id} ${item}`).toEqual(own); }
      for (let n = 0; n < 6; n++) addItem(s, 0, 'glass');
      expect(p.stats.maxHp).toBe(10);
      for (let n = 0; n < 6; n++) removeItem(s, 0, 'glass');
      expect(p.stats).toEqual(own);
      addItem(s, 0, 'steak');
      resetLab(s);
      expect(p).toMatchObject({ char: id, stats: own, hp: own.maxHp, items: {} });
    }
  });

  it('can be swapped in the lab, items stay', () => {
    const s = arena('survivor'), p = s.players[0]!;
    addItem(s, 0, 'steak');
    setCharacter(s, 0, 'tank');
    expect(p).toMatchObject({ char: 'tank', items: { steak: 1 }, weapons: [{ id: 'sledge', tier: 1 }, { id: 'bat', tier: 1 }] });
    expect(p.stats.maxHp).toBe(characterStats('tank').maxHp + 12);
    expect(p.hp).toBe(p.stats.maxHp);
  });

  it('are saved; old saves are all-rounders and unknown ones invalid', () => {
    const s = new Sim(1, 2, { characters: ['tank', 'acrobat'] });
    expect(loadSim(json(s))!.players.map((p) => [p.char, p.stats.maxHp])).toEqual([['tank', characterStats('tank').maxHp], ['acrobat', characterStats('acrobat').maxHp]]);
    const old = json(s);
    for (const p of old.players) { delete p.char; delete p.roll; }
    expect(loadSim(old)!.players.map((p) => [p.char, p.roll])).toEqual([['survivor', 0], ['survivor', 0]]);
    // A value the save lacks comes from the character
    const partial = json(s);
    delete partial.players[0].stats.armor;
    expect(loadSim(partial)!.players[0]!.stats.armor).toBe(4);
    for (const bad of ['hero', 'toString', 7]) {
      const data = json(s);
      data.players[1].char = bad;
      expect(loadSim(data)).toBeNull();
    }
  });
});

describe('Dive roll', () => {
  it('covers more ground than a dash, takes longer and recharges faster; tiers improve it', () => {
    expect(leap('acrobat')).toBeGreaterThan(leap('survivor') + 30);
    expect(leap('acrobat', 5)).toBeGreaterThan(leap('acrobat') + 30);
    expect(ABILITIES.roll.cooldown).toBeLessThan(ABILITIES.dash.cooldown);
    // From level II on there is no getting up, see levels/hunt.ts
    for (const tier of [1, 3]) {
      const s = roller(), p = s.players[0]!;
      p.abilities[0].tier = tier;
      run(s, 1, { mx: 1, my: 0, buttons: BTN_ABILITY1 });
      let ticks = 1;
      for (; p.roll > 0; ticks++) run(s, 1);
      expect(ticks * TICK).toBeCloseTo(rollTumble(tier) + (tier === 1 ? ROLL.recovery : 0), 1);
    }
  });

  it('protects only at the start', () => {
    for (let tier = 1; tier <= 5; tier++) {
      const s = roller(), p = s.players[0]!;
      p.abilities[0].tier = tier;
      run(s, 1, { mx: 1, my: 0, buttons: BTN_ABILITY1 });
      hurt(s, p);
      expect(p.hp).toBe(p.stats.maxHp);
      while (p.invuln > 0) run(s, 1);
      expect(tumbling(p), 'still in the air without protection').toBe(true);
      hurt(s, p);
      expect(p.hp).toBeLessThan(p.stats.maxHp);
    }
  });

  it('lets shots through while protected, not afterwards', () => {
    const s = roller(), p = s.players[0]!;
    const shot = () => { s.shots = [{ id: 1, x: p.x + 8, y: p.y, px: p.x, py: p.y, vx: 0, vy: 0, life: 1, damage: 5 }]; run(s, 1); return s.shots.length; };
    run(s, 1, { mx: 1, my: 0, buttons: BTN_ABILITY1 });
    expect(shot()).toBe(1);
    while (p.invuln > 0) run(s, 1);
    expect(shot()).toBe(0);
    expect(p.hp).toBeLessThan(p.stats.maxHp);
  });

  it('ends with getting up: slower, and no attacking during the whole roll', () => {
    const s = roller(), p = s.players[0]!, fire = { mx: 1, my: 0, buttons: BTN_PRIMARY };
    p.abilities[0].tier = 1;
    run(s, 1, { mx: 1, my: 0, buttons: BTN_ABILITY1 });
    let walked = 0;
    while (p.roll > 0) {
      const x = p.x, up = !tumbling(p);
      run(s, 1, fire);
      expect(s.bn).toBe(0);
      if (up) walked = p.x - x;
    }
    const x = p.x;
    run(s, 1, { mx: 1, my: 0, buttons: 0 });
    expect(walked).toBeCloseTo((p.x - x) * ROLL.recoverySpeed, 1);
    run(s, 2, fire);
    expect(s.bn).toBeGreaterThan(0);
  });

  it('follows the feet, not the eyes, and the eyes stay put in the air', () => {
    const s = roller(), p = s.players[0]!, x = p.x, y = p.y;
    run(s, 1, { mx: 0, my: 1, ax: -1, ay: 0, buttons: BTN_ABILITY1 });
    run(s, 10, { mx: 1, my: 0, ax: 0, ay: -1, buttons: 0 });
    expect([p.x, p.y > y + 80]).toEqual([x, true]);
    expect(p.dashA).toBeCloseTo(Math.PI / 2);
    expect(Math.abs(p.face)).toBeCloseTo(Math.PI);
  });

  it('goes over barrels', () => {
    const s = roller(), p = s.players[0]!, x = p.x;
    s.barrels = [{ x: p.x + 60, y: p.y, hp: 12 }];
    run(s, 1, { mx: 1, my: 0, buttons: BTN_ABILITY1 });
    while (tumbling(p)) run(s, 1);
    expect(p.x).toBeGreaterThan(x + 150);
  });

  it('does not mix with a special', () => {
    for (const second of ['shockwave', 'rage', 'turret', 'knives'] as const) {
      const s = roller(), p = s.players[0]!;
      giveAbility(s, 0, second, 1);
      run(s, 1, { mx: 1, my: 0, buttons: BTN_ABILITY1 });
      run(s, 1, { mx: 1, my: 0, buttons: BTN_ABILITY2 });
      expect(p.abilityCd[1], second).toBe(0);
    }
  });

  it('is used by the computer player to get away', () => {
    const s = roller(), p = s.players[0]!;
    s.spawnZombie(0, p.x + 40, p.y, 0);
    let rolled = false;
    for (let t = 0; t < 60 && !rolled; t++) { run(s, 1, botInput(s, 0)); rolled = p.roll > 0; }
    expect(rolled).toBe(true);
  });

  it('travels in the snapshot', () => {
    const s = new Sim(1, 1, { characters: ['acrobat'] });
    s.players[0]!.roll = 0.25;
    const info = { frame: 1, ack: 0, shopLeft: 0, bots: new Set<number>(), own: new Set<number>(), events: [], area: { l: 0, r: 9e3, t: 0, b: 9e3 } };
    expect(decodeSnapshot(encodeSnapshot(new Writer(), s, info)).players[0]!.roll).toBe(0.25);
  });
});

/** A link that only remembers what the server sent */
function fakeLink() {
  const sent: ServerMessage[] = [];
  const link: Link = { backlog: 0, send: (d) => { if (typeof d === 'string') sent.push(JSON.parse(d) as ServerMessage); } };
  const chars = () => sent.filter((m) => m.t === 'seats').at(-1)!.chars;
  return { link, sent, chars };
}
const join = (room: Room, link: Link, token: string, count: number, chars?: unknown) => room.join(link, token, count, chars) as Member;

describe('Characters online', () => {
  it('are validated by the server and shown to everybody', () => {
    const room = new Room('TEST', () => 1), a = fakeLink(), b = fakeLink();
    const host = join(room, a.link, 'a', 2, ['tank', 'nonsense']);
    const guest = join(room, b.link, 'b', 1, 'gunner'); // not a list
    expect(b.chars()).toEqual(['tank', 'survivor', 'survivor', 'survivor']);
    room.message(guest, { t: 'char', pid: 2, char: 'engineer' });
    room.message(guest, { t: 'char', pid: 0, char: 'gunner' }); // not their seat
    room.message(host, { t: 'char', pid: 1, char: { evil: true } as unknown as CharacterId });
    room.message(host, { t: 'add', char: 'acrobat' });
    expect(a.chars()).toEqual(['tank', 'survivor', 'engineer', 'acrobat']);
    expect(b.chars()).toEqual(a.chars());
    room.message(host, { t: 'start' });
    expect(room.sim!.players.map((p) => p.char)).toEqual(['tank', 'survivor', 'acrobat', 'engineer']);
    // Too late now
    room.message(host, { t: 'char', pid: 0, char: 'gunner' });
    expect(room.sim!.players[0]!.char).toBe('tank');
  });

  it('stay with their seat when others leave before the start', () => {
    const room = new Room('TEST', () => 1), a = join(room, fakeLink().link, 'a', 1, ['tank']), b = fakeLink();
    const second = join(room, b.link, 'b', 1, ['acrobat']);
    room.leave(a);
    room.message(second, { t: 'start' });
    expect(room.sim!.players.map((p) => p.char)).toEqual(['acrobat']);
  });

  it('are kept by the bot and by whoever comes back; latecomers bring their own', () => {
    const room = new Room('TEST', () => 1), a = fakeLink(), b = fakeLink();
    const host = join(room, a.link, 'a', 1, ['tank']);
    const guest = join(room, b.link, 'b', 1, ['acrobat']);
    room.message(host, { t: 'start' });
    room.disconnect(guest);
    room.tick();
    expect(room.sim!.players[1]!.char).toBe('acrobat');
    const back = fakeLink();
    join(room, back.link, 'c', 2, ['gunner', 'engineer']); // one seat of the bot, one new
    expect(back.sent.filter((m) => m.t === 'seats').at(-1)!.own).toEqual([1, 2]);
    expect(room.sim!.players.map((p) => p.char)).toEqual(['tank', 'acrobat', 'engineer']);
    expect(back.chars().slice(0, 3)).toEqual(['tank', 'acrobat', 'engineer']);
    expect(back.sent.filter((m) => m.t === 'player').map((m) => m.s.char)).toEqual(['tank', 'acrobat', 'engineer']);
  });

  it.each(['acrobat', 'tank', 'engineer', 'ninja', 'hunter', 'pyro', 'vampire', 'necromancer'] as const)('predict the utility of the %s exactly, with their own stats', (char) => {
    for (const tier of [1, 2, 3, 5]) {
      let ms = 0, input: PlayerInput = idle, member: Member | null = null, handlers!: SocketHandlers;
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
            if (m.t === 'create') member = join(room, link, 'a', m.players, m.chars);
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
      const server = room.sim!;
      server.god = true;
      server.barrels = [];
      server.players[0]!.abilities[0].tier = tier;
      wait(0.5);
      const me = net.sim!.players[0]!, x = me.x;
      expect([me.char, me.stats]).toEqual([char, characterStats(char)]);
      input = { mx: -1, my: 0, ax: 1, ay: 0, buttons: BTN_ABILITY1 }; wait(0.05);
      expect(me.abilityCd[0]).toBeGreaterThan(0);
      expect(server.players[0]!.abilityCd[0], 'the server has not heard of it yet').toBe(0);
      input = { mx: -1, my: 0, ax: 1, ay: 0, buttons: 0 }; wait(0.8);
      input = idle; wait(0.8);
      // The spring plate leaves its owner where they are, so they only walk
      expect(me.x).toBeLessThan(x - (char === 'engineer' ? 100 : 150));
      expect(me.x).toBeCloseTo(server.players[0]!.x, 1);
      expect(worst).toBeLessThan(3);
    }
  });
});
