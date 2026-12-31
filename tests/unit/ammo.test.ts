import { describe, expect, it } from 'vitest';
import { de } from '../../src/i18n/de';
import { en } from '../../src/i18n/en';
import { decodeInput, decodeSnapshot, encodeInput, encodeSnapshot, quantizeInput, Writer } from '../../src/net/protocol';
import { botInput } from '../../src/sim/bot';
import { FEEDS, ITEMS, WEAPONS, Z_WALKER, isPrize, supplyAmount, weapon, type ItemId, type WeaponId } from '../../src/sim/content';
import { addItem, giveWeapon, openLab, refill } from '../../src/sim/lab';
import { loadSim, saveSim } from '../../src/sim/save';
import { BTN_ABILITY1, BTN_ABILITY2, BTN_PRIMARY, BTN_RELOAD, BTN_SECONDARY, Sim, TICK, type Player, type PlayerInput } from '../../src/sim/sim';

const idle: PlayerInput = { mx: 0, my: 0, buttons: 0 };
const press = (buttons: number): PlayerInput => ({ mx: 0, my: 0, buttons });
/** Ticks of one reload step */
const ticks = (id: WeaponId) => Math.ceil(weapon(id).reload! / TICK - 0.5);
const PISTOL = ticks('pistol'), SHELL = ticks('shotgun');
const RANGED = (Object.keys(WEAPONS) as WeaponId[]).filter((id) => weapon(id).kind === 'ranged' && !!weapon(id).feed && !isPrize(id));

/** Empty arena without reinforcements, pistol and bat unless another gun goes into slot 1 */
function arena(gun: WeaponId = 'pistol'): Sim {
  const s = new Sim(1, 1);
  s.map.solid.fill(0);
  s.barrels = [];
  s.toSpawn = 1e6;
  (s as unknown as { spawnStep: () => void }).spawnStep = () => {};
  me(s).weapons[0] = { id: gun, tier: 1 };
  for (const a of me(s).abilities) a.tier = 3; // as strong as its numbers in content.ts say
  s.fillWeapons(me(s));
  run(s, 1); // release the buttons held at the start of the wave
  return s;
}
function run(s: Sim, n: number, input: PlayerInput = idle): void {
  for (let t = 0; t < n; t++) s.step([input]);
}
const me = (s: Sim): Player => s.players[0]!;
const count = (s: Sim, type: 'shot' | 'reload' | 'insert' | 'reloaded' | 'dry') => s.events.filter((e) => e.t === type).length;
/** Fires the last shot and lets go. The automatic reload has just started. */
function empty(s: Sim): Player {
  const p = me(s);
  p.ammo[0] = 1;
  run(s, 60);
  run(s, 1, press(BTN_PRIMARY));
  expect([p.ammo[0], p.reload > 0]).toEqual([0, true]);
  run(s, 1);
  s.events = [];
  return p;
}
/** A pistol with 5 rounds that is being reloaded with the button */
function reloading(s: Sim): Player {
  const p = me(s);
  p.ammo[0] = 5;
  run(s, 1, press(BTN_RELOAD));
  run(s, 20);
  expect(p.reload).toBeGreaterThan(0.5);
  return p;
}

describe('Supplies', () => {
  it('every ranged weapon has a kind, a capacity and a reload time, melee weapons have none', () => {
    for (const id of Object.keys(WEAPONS) as WeaponId[]) {
      const w = weapon(id);
      if (w.kind === 'tool') continue; // tests/unit/kits/builder.test.ts
      // Out of a crate there is no more than what is in it
      if (isPrize(id)) { expect([w.kind === 'melee' || w.feed! in FEEDS, w.capacity! > 0, w.reload], id).toEqual([true, true, undefined]); continue; }
      if (w.kind !== 'ranged' || w.cat === 'bow' || w.returns) expect([w.feed, w.capacity, w.reload], id).toEqual([undefined, undefined, undefined]);
      else expect([w.feed! in FEEDS, w.capacity! > 0, w.reload! > 0], id).toEqual([true, true, true]);
    }
    expect(RANGED.map((id) => weapon(id).feed)).toEqual(['magazine', 'magazine', 'shells', 'rounds', 'tank', 'grenades', 'belt', 'blades', 'blades', 'blades', 'mana', 'mana', 'mana', 'rounds', 'tank', 'bottles', 'tank']);
    for (const texts of [en.feeds, de.feeds]) expect(Object.keys(texts).sort()).toEqual(Object.keys(FEEDS).sort());
  });

  it('a full reload from empty takes about as long as planned, for every kind', () => {
    const planned: Partial<Record<WeaponId, number>> = { pistol: 1.3, smg: 1.9, shotgun: 2.6, rifle: 2.3, flamer: 2.8, launcher: 3, minigun: 4.2, sprayer: 2, dragon: 2.8, shuriken: 2.24, kunai: 2.4, axe: 2.25, flaregun: 2.5, wand: 2.4, skullstaff: 2.68, soulstorm: 3, molotov: 2.85 };
    for (const id of RANGED) {
      const s = arena(id), p = me(s);
      p.ammo[0] = 0;
      let t = 0;
      for (; p.ammo[0] < weapon(id).capacity!; t++) run(s, 1);
      expect(t * TICK - planned[id]!, id).toBeGreaterThanOrEqual(-0.02);
      expect(t * TICK - planned[id]!, id).toBeLessThan(0.06);
      expect([p.reload, count(s, 'reload'), count(s, 'reloaded')], id).toEqual([0, 1, 1]);
      expect(count(s, 'insert'), id).toBe(FEEDS[weapon(id).feed!].single ? weapon(id).capacity! - 1 : 0);
    }
  });

  it('empties while firing and then reloads by itself, a whole magazine counts only at the end', () => {
    const s = arena(), p = me(s);
    expect(p.ammo).toEqual([12, 0]);
    for (let t = 0; t < 600 && p.ammo[0] > 0; t++) run(s, 1, press(BTN_PRIMARY));
    expect([count(s, 'shot'), count(s, 'reload'), p.reload]).toEqual([12, 1, weapon('pistol').reload]);
    s.events = [];
    run(s, PISTOL - 1);
    expect([p.ammo[0], count(s, 'reloaded')]).toEqual([0, 0]);
    run(s, 1);
    expect([p.ammo[0], p.reload, count(s, 'reloaded')]).toEqual([12, 0, 1]);
  });

  it('a held trigger does not cancel the reload of an empty magazine, fire goes on when it is done', () => {
    const s = arena(), p = me(s);
    p.ammo[0] = 1;
    run(s, 1, press(BTN_PRIMARY));
    s.events = [];
    run(s, PISTOL - 1, press(BTN_PRIMARY));
    expect([count(s, 'shot'), count(s, 'reload'), count(s, 'dry')]).toEqual([0, 0, 0]);
    run(s, 1, press(BTN_PRIMARY));
    expect([count(s, 'reloaded'), count(s, 'shot'), p.ammo[0]]).toEqual([1, 1, 11]);
  });

  it('pulling the trigger of an empty weapon clicks once and changes nothing', () => {
    const s = arena(), p = empty(s), left = p.reload;
    run(s, 5, press(BTN_PRIMARY));
    expect(count(s, 'dry')).toBe(1);
    expect(p.reload).toBeCloseTo(left - 5 * TICK);
  });

  it('the reload button works whenever the weapon is not full', () => {
    const s = arena(), p = me(s);
    run(s, 1, press(BTN_RELOAD));
    expect(p.reload).toBe(0);
    run(s, 1);
    p.ammo[0] = 11;
    run(s, 1, press(BTN_RELOAD));
    expect(p.reload).toBeGreaterThan(0);
    run(s, PISTOL);
    expect(p.ammo[0]).toBe(12);
    // Pressing again does not start over, and a melee weapon has nothing to reload
    p.ammo[0] = 4;
    run(s, 1, press(BTN_RELOAD));
    run(s, 10);
    const left = p.reload;
    run(s, 1, press(BTN_RELOAD));
    expect(p.reload).toBeCloseTo(left - TICK);
    run(s, 1, press(BTN_SECONDARY));
    run(s, 30);
    run(s, 1, press(BTN_RELOAD));
    // With the bat in hand it takes out the gun
    expect([p.active, p.reload > 0]).toEqual([0, true]);
  });

  it('walking and aiming do not cancel', () => {
    const s = arena(), p = reloading(s);
    for (let t = 0; t < PISTOL; t++) run(s, 1, { mx: Math.sin(t / 9), my: 1, ax: Math.cos(t / 5), ay: Math.sin(t / 5), buttons: 0 });
    expect([p.ammo[0], p.reload]).toEqual([12, 0]);
  });

  it('firing with rounds left cancels and the progress is lost', () => {
    const s = arena(), p = reloading(s);
    run(s, 1, press(BTN_PRIMARY));
    expect([p.reload, p.ammo[0]]).toEqual([0, 4]);
    run(s, 200);
    expect([p.reload, p.ammo[0]]).toEqual([0, 4]);
    run(s, 1, press(BTN_RELOAD));
    expect(p.reload).toBeCloseTo(weapon('pistol').reload!);
    // Pressing the button while the trigger is held does nothing
    run(s, 1);
    // The button also works with the trigger held, and fire goes on afterwards
    run(s, 1, press(BTN_PRIMARY));
    run(s, 1, press(BTN_PRIMARY | BTN_RELOAD));
    expect(p.reload).toBeGreaterThan(0);
    run(s, 30, press(BTN_PRIMARY));
    expect(p.reload).toBeGreaterThan(0);
    s.events = [];
    run(s, PISTOL, press(BTN_PRIMARY));
    expect([count(s, 'reloaded'), count(s, 'shot') > 0]).toEqual([1, true]);
  });

  it('a melee attack cancels, and so does switching back', () => {
    const s = arena(), p = reloading(s);
    run(s, 1, press(BTN_SECONDARY));
    expect([p.active, p.reload, p.ammo[0]]).toEqual([1, 0, 5]);
    run(s, 200);
    expect([p.reload, p.ammo[0]]).toEqual([0, 5]);
  });

  it('switching to another gun cancels', () => {
    const s = arena(), p = me(s);
    p.weapons[1] = { id: 'smg', tier: 1 };
    s.fillWeapons(p);
    reloading(s);
    run(s, 1, press(BTN_SECONDARY));
    expect([p.active, p.reload, p.ammo[0]]).toEqual([1, 0, 5]);
  });

  it('an empty weapon starts anew once it is in hand again', () => {
    const s = arena(), p = empty(s);
    run(s, 40);
    run(s, 1, press(BTN_SECONDARY));
    run(s, 200);
    expect([p.active, p.reload, p.ammo[0]]).toEqual([1, 0, 0]);
    run(s, 1, press(BTN_PRIMARY));
    expect([p.active, p.reload]).toEqual([0, weapon('pistol').reload]);
    run(s, PISTOL);
    expect(p.ammo[0]).toBe(12);
  });

  it('every ability cancels, one that is still recharging does not', () => {
    for (const [slot, button] of [[0, BTN_ABILITY1], [1, BTN_ABILITY2]] as const) {
      const s = arena(), p = reloading(s);
      run(s, 1, press(button));
      expect([p.reload, p.ammo[0]], p.abilities[slot].id).toEqual([0, 5]);
    }
    const s = arena(), p = reloading(s);
    p.abilityCd = [5, 5];
    const left = p.reload;
    run(s, 1, press(BTN_ABILITY1));
    expect(p.reload).toBeCloseTo(left - TICK);
  });

  it('a dive roll cancels, and nothing is reloaded until it is over', () => {
    const s = arena(), p = me(s);
    p.abilities[0] = { id: 'roll', tier: 1 };
    reloading(s);
    run(s, 1, press(BTN_ABILITY1));
    expect([p.roll > 0, p.reload]).toEqual([true, 0]);
    run(s, 1);
    run(s, 1, press(BTN_RELOAD));
    expect(p.reload).toBe(0);
    while (p.roll > 0) run(s, 1);
    run(s, 1, press(BTN_RELOAD));
    expect(p.reload).toBeGreaterThan(0);
  });

  it('a dash during an automatic reload restarts it after the dash', () => {
    const s = arena(), p = empty(s);
    run(s, 40);
    run(s, 1, press(BTN_ABILITY1));
    let dashing = 0;
    while (p.dash > 0) {
      expect(p.reload).toBe(0);
      run(s, 1);
      dashing++;
    }
    expect(dashing).toBeGreaterThan(5);
    expect(p.reload).toBe(weapon('pistol').reload);
    run(s, PISTOL);
    expect(p.ammo[0]).toBe(12);
  });

  it('are full at a new wave, after buying and upgrading, and for new players', () => {
    const s = arena(), p = empty(s);
    s.startWave();
    expect([p.ammo, p.reload]).toEqual([[12, 0], 0]);
    (s as unknown as { openShop: () => void }).openShop();
    p.money = 1000;
    p.offers[1] = { kind: 'weapon', id: 'shotgun', tier: 1, rarity: 1, price: 1, sold: false };
    for (const bought of [() => s.buy(0, 1, 1), () => { p.weapons[1].xp = 1e3; return s.levelUp(0, 1, 2); }]) {
      p.ammo = [0, 0];
      p.reload = 1;
      expect(bought()).toBe(true);
      expect([p.ammo, p.reload]).toEqual([[12, 6], 0]);
    }
    expect(s.addPlayer(1).ammo).toEqual([12, 0]);
  });

  it('a tank is counted in shots and shown in litres', () => {
    const s = arena('flamer'), p = me(s);
    run(s, 97, press(BTN_PRIMARY));
    expect(Number.isInteger(p.ammo[0])).toBe(true);
    expect(supplyAmount(weapon('flamer'), 64)).toBe(6.4);
    expect((6.4).toLocaleString('de-DE')).toBe('6,4');
    expect(de.feeds.tank.amount('10')).toBe('10 l');
  });
});

describe('Single rounds', () => {
  const singles = RANGED.filter((id) => FEEDS[weapon(id).feed!].single);

  it('each one counts as soon as it is in, cancelling loses only the one being pushed in', () => {
    for (const id of singles) {
      const s = arena(id), p = empty(s);
      run(s, 2 * ticks(id) + 5);
      expect(p.ammo[0], id).toBe(2);
      run(s, 1, press(BTN_ABILITY2));
      run(s, 300);
      expect([p.ammo[0], p.reload], id).toEqual([2, 0]);
      // The button goes on from what is there
      run(s, 1, press(BTN_RELOAD));
      run(s, ticks(id));
      expect(p.ammo[0], id).toBe(3);
    }
  });

  it('a new pull of the trigger fires what is in at once', () => {
    for (const id of singles) {
      const s = arena(id), p = empty(s);
      run(s, ticks(id) + 40);
      expect(p.ammo[0], id).toBeGreaterThanOrEqual(1);
      const loaded = p.ammo[0];
      s.events = [];
      run(s, 1, press(BTN_PRIMARY));
      expect([count(s, 'shot'), p.ammo[0]], id).toEqual([1, loaded - 1]);
    }
  });

  it('a trigger held on an empty gun waits until it is full, then fire goes on', () => {
    const s = arena('shotgun'), p = me(s), full = weapon('shotgun').capacity!;
    p.ammo[0] = 1;
    run(s, 1, press(BTN_PRIMARY));
    s.events = [];
    run(s, full * SHELL - 1, press(BTN_PRIMARY));
    expect([count(s, 'shot'), count(s, 'dry'), count(s, 'insert'), p.ammo[0]]).toEqual([0, 0, full - 1, full - 1]);
    run(s, 1, press(BTN_PRIMARY));
    expect([count(s, 'reloaded'), count(s, 'shot'), p.ammo[0]]).toEqual([1, 1, full - 1]);
  });

  it('a pull before the first round is in only clicks', () => {
    const s = arena('shotgun'), p = empty(s);
    run(s, 1, press(BTN_PRIMARY));
    expect([count(s, 'dry'), p.reload > 0]).toEqual([1, true]);
  });

  it('a dash with fire held shoots what is in and then loads again', () => {
    const s = arena('shotgun'), p = me(s);
    p.ammo[0] = 1;
    run(s, 1, press(BTN_PRIMARY));
    run(s, 2 * SHELL, press(BTN_PRIMARY));
    s.events = [];
    run(s, 120, press(BTN_PRIMARY | BTN_ABILITY1));
    expect(count(s, 'shot')).toBe(2);
    expect(p.reload).toBeGreaterThan(0);
  });

  it('switching away keeps what is loaded', () => {
    const s = arena('rifle'), p = empty(s);
    run(s, ticks('rifle') + 3);
    run(s, 1, press(BTN_SECONDARY));
    run(s, 100);
    expect([p.ammo[0], p.reload]).toEqual([1, 0]);
  });
});

describe('Endless supply', () => {
  it('is the rarest and most expensive item', () => {
    for (const [id, item] of Object.entries(ITEMS))
      if (id !== 'supply') expect(item.price).toBeLessThan(ITEMS.supply.price);
    expect(ITEMS.supply.rarity).toBe(3);
  });

  it('means no reloading, whatever the gun is fed with', () => {
    for (const id of RANGED) {
      const s = arena(id), p = empty(s);
      s.giveItem(p, 'supply');
      s.events = [];
      run(s, 300, press(BTN_PRIMARY | BTN_RELOAD));
      expect(count(s, 'shot'), id).toBeGreaterThan(2);
      expect([p.reload, count(s, 'reload'), count(s, 'dry'), p.ammo[0]], id).toEqual([0, 0, 0, 0]);
    }
  });

  it('is offered, but never to somebody who has it', () => {
    const offered = (have: boolean) => {
      let n = 0;
      for (let seed = 1; seed <= 600; seed++) {
        const s = new Sim(seed, 1), p = me(s);
        s.wave = 20;
        s.endless = true; // otherwise the goal comes before the shop
        if (have) s.giveItem(p, 'supply');
        (s as unknown as { openShop: () => void }).openShop();
        n += p.offers.filter((o) => o.kind === 'item' && o.id === ('supply' satisfies ItemId)).length;
      }
      return n;
    };
    expect(offered(false)).toBeGreaterThan(0);
    expect(offered(true)).toBe(0);
  });
});

describe('Computer player and lab', () => {
  it('reloads when nobody is near', () => {
    for (const id of ['pistol', 'shotgun', 'flamer'] as const) {
      const s = arena(id), p = me(s);
      p.ammo[0] = 3;
      // Nor anything worth shooting at
      s.arrivals = [];
      for (let t = 0; t < 300; t++) s.step([botInput(s, 0)]);
      expect(p.ammo[0], id).toBe(weapon(id).capacity);
    }
  });

  it('takes the melee weapon when the gun is empty and enemies are close', () => {
    const s = arena(), p = me(s);
    s.spawnZombie(Z_WALKER, p.x + 80, p.y, 0);
    expect(botInput(s, 0).buttons).toBe(BTN_PRIMARY);
    p.ammo[0] = 0;
    expect(botInput(s, 0).buttons, 'running away: a swing would only slow down').toBe(0);
    s.tick = 30; // turns around to them
    expect(botInput(s, 0).buttons).toBe(BTN_SECONDARY);
  });

  it('walks away while reloading', () => {
    const s = arena(), p = me(s);
    s.spawnZombie(Z_WALKER, p.x + 180, p.y, 0);
    s.tick = 30; // not one of the ticks in which it flees anyway
    expect(botInput(s, 0).mx).toBeGreaterThan(0);
    p.ammo[0] = 0;
    expect(botInput(s, 0).mx).toBeLessThan(0);
  });

  it('interrupts loading single rounds when enemies come', () => {
    const s = arena('shotgun'), p = empty(s);
    run(s, SHELL + 5);
    s.spawnZombie(Z_WALKER, p.x + 150, p.y, 0);
    p.buttons = BTN_PRIMARY;
    expect(botInput(s, 0).buttons).toBe(0);
    p.buttons = 0;
    expect(botInput(s, 0).buttons).toBe(BTN_PRIMARY);
  });

  it('takes an empty gun back into the hand to reload it', () => {
    const s = arena(), p = me(s);
    p.active = 1;
    p.ammo[0] = 0;
    for (let t = 0; t < 200; t++) s.step([botInput(s, 0)]);
    expect([p.active, p.ammo[0]]).toEqual([0, 12]);
  });

  it('lab: full weapons when given, and a switch for unlimited ammunition', () => {
    const s = new Sim(1, 1), p = me(s);
    openLab(s);
    run(s, 1);
    giveWeapon(s, 0, 0, 'rifle', 1);
    expect(p.ammo[0]).toBe(5);
    run(s, 1, press(BTN_PRIMARY));
    run(s, 1, press(BTN_RELOAD));
    expect(p.reload).toBeGreaterThan(0);
    run(s, ticks('rifle'));
    expect(p.ammo[0]).toBe(5);
    p.ammo[0] = 0;
    refill(s, 0);
    expect(p.ammo[0]).toBe(5);
    s.lab!.unlimited = true;
    s.events = [];
    run(s, 600, press(BTN_PRIMARY));
    expect(count(s, 'shot')).toBeGreaterThan(5);
    expect([p.ammo[0], p.reload, count(s, 'reload')]).toEqual([5, 0, 0]);
    s.lab!.unlimited = false;
    addItem(s, 0, 'supply');
    run(s, 300, press(BTN_PRIMARY));
    expect(count(s, 'reload')).toBe(0);
  });
});

describe('Saves and wire format', () => {
  it('a reload in progress is saved and goes on the same way', () => {
    const s = arena('shotgun'), p = empty(s);
    run(s, SHELL + 7);
    const b = loadSim(JSON.parse(JSON.stringify(saveSim(s))))!;
    expect([me(b).ammo, me(b).reload]).toEqual([p.ammo, p.reload]);
  });

  it('old saves load with full weapons', () => {
    const s = arena();
    me(s).weapons = [{ id: 'bat', tier: 1 }, { id: 'minigun', tier: 2 }];
    const data = JSON.parse(JSON.stringify(saveSim(s)));
    delete data.players[0].ammo;
    delete data.players[0].reload;
    delete data.players[0].stats.endless;
    const p = loadSim(data)!.players[0]!;
    expect([p.ammo, p.reload, p.stats.endless]).toEqual([[0, 150], 0, 0]);
  });

  it('the reload button survives the wire next to the aim', () => {
    const inputs = [{ mx: 0, my: 1, buttons: BTN_RELOAD }, { mx: 1, my: 0, ax: 0, ay: 1, buttons: 31 }].map(quantizeInput);
    expect(decodeInput(encodeInput(1, inputs))).toEqual({ seq: 1, inputs, seen: 0 });
  });

  it('snapshots carry supplies, reload, buttons, flags and the events', () => {
    const s = arena(), p = reloading(s);
    p.buttons = 31;
    p.active = 1;
    p.moving = true;
    p.ammo = [5, 150];
    const events = (['reload', 'insert', 'reloaded', 'dry'] as const).map((t) => ({ t, player: 0, weapon: 'shotgun' as const }));
    const info = { frame: 1, ack: 0, shopLeft: 0, bots: new Set<number>(), own: new Set<number>(), area: { l: -9e3, r: 9e3, t: -9e3, b: 9e3 }, events };
    const d = decodeSnapshot(encodeSnapshot(new Writer(), s, info)), f = d.players[0]!;
    expect([f.ammo, f.buttons, f.alive, f.gone, f.moving, f.active, f.bot]).toEqual([[5, 150], 31, true, false, true, 1, false]);
    expect(f.reload).toBeCloseTo(p.reload, 5);
    expect(d.events).toEqual(events);
  });
});
