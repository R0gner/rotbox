import { describe, expect, it } from 'vitest';
import { de } from '../../src/i18n/de';
import { en } from '../../src/i18n/en';
import { botInput, botShop } from '../../src/sim/bot';
import {
  ABILITIES, abilitySlot, characterStats, ITEMS, MAX_ABILITY_TIER, MAX_WEAPON_TIER, WEAPONS, ZOMBIES, Z_BOSS, Z_BRUTE, Z_WALKER, zombieHpScale,
  type AbilityId, type ItemId, type WeaponId,
} from '../../src/sim/content';
import {
  addItem, clearEnemies, giveAbility, giveWeapon, labDps, openLab, refill, removeItem, resetLab, setCharacter, setEndless, setFrozen, setWave, spawnGroup,
} from '../../src/sim/lab';
import { BTN_ABILITY1, BTN_ABILITY2, BTN_PRIMARY, Sim, type Player, type PlayerInput } from '../../src/sim/sim';
import { addUnit, addZone } from '../../src/sim/units';

const idle: PlayerInput = { mx: 0, my: 0, buttons: 0 };

function arena(players = 1): Sim {
  const s = new Sim(1, players);
  openLab(s);
  run(s, 1); // release the buttons held at the start
  return s;
}
function run(s: Sim, ticks: number, input: PlayerInput = idle): void {
  for (let t = 0; t < ticks; t++) {
    s.events = [];
    s.step(s.players.map((p) => (p.id ? idle : input)));
  }
}
/** A frozen zombie right in front of player 1, done rising from the ground */
function target(s: Sim, type: number, distance = 75): void {
  const p = s.players[0]!;
  setFrozen(s, true);
  spawnGroup(s, 0, type, 1);
  s.zx[s.zn - 1] = p.x + distance;
  s.zy[s.zn - 1] = p.y;
  run(s, 60);
}
const hurt = (s: Sim) => (s as unknown as { hurtPlayer: (p: unknown, dmg: number, x: number, y: number) => void }).hurtPlayer(s.players[0], 9999, 0, 0);

describe('Lab', () => {
  it('leaves normal games alone', () => {
    const play = () => {
      const s = new Sim(7, 2);
      for (let t = 0; t < 6000 && s.phase !== 'over'; t++) {
        s.events = [];
        if (s.phase === 'shop') s.players.forEach((p) => botShop(s, p.id));
        else s.step(s.players.map((p) => botInput(s, p.id)));
      }
      return [s.lab, s.tick, s.wave, s.zn, s.rng, s.players];
    };
    const before = play();
    run(arena(), 100);
    expect(before[0]).toBeNull();
    expect(play()).toEqual(before);
  });

  it('every weapon at every tier damages every enemy', () => {
    for (const id of (Object.keys(WEAPONS) as WeaponId[]).filter((id) => WEAPONS[id].kind !== 'shield'))
      for (let tier = 1; tier <= MAX_WEAPON_TIER; tier++)
        for (let type = 0; type < ZOMBIES.length; type++) {
          const s = arena();
          giveWeapon(s, 0, 0, id, tier);
          target(s, type, id === 'trap' ? 40 : 75);
          run(s, 50, { ...idle, buttons: BTN_PRIMARY });
          run(s, 30); // a bow shoots on release
          expect(s.lab!.damage, `${id} ${tier} against ${type}`).toBeGreaterThan(0);
        }
  });

  it('every ability works at every tier', () => {
    // Those that do more than damage have tests of their own in tests/unit/kits/
    const own = new Set<AbilityId>(['bash', 'taunt', 'clone', 'wall', 'wraith', 'raise', 'leap', 'sic', 'firedash', 'bats', 'hop', 'medpack', 'swing', 'pylon']);
    for (const id of (Object.keys(ABILITIES) as AbilityId[]).filter((a) => !own.has(a)))
      for (let tier = 1; tier <= MAX_ABILITY_TIER; tier++) {
        const s = arena(), p = s.players[0]!, x = p.x;
        const slot = abilitySlot(id);
        giveAbility(s, 0, id, tier);
        target(s, Z_BRUTE, ({ grenade: 200 } as Partial<Record<AbilityId, number>>)[id] ?? 100);
        run(s, 1, { ...idle, buttons: slot ? BTN_ABILITY2 : BTN_ABILITY1 });
        if (id === 'grenade') run(s, 1); // thrown when the key is released
        expect(p.abilityCd[slot], id).toBeGreaterThan(0);
        // The last grenade hovers for a second before it goes off
        run(s, id === 'grenade' ? 150 : 90);
        switch (id) {
          case 'dash': case 'roll': case 'blink': expect(p.x, id).toBeGreaterThan(x + 50); break;
          case 'vanish': expect(p.vanish).toBeGreaterThan(0); break;
          case 'rage': expect(p.rage).toBeGreaterThan(0); break;
          case 'adrenaline': expect(p.rush).toBeGreaterThan(0); break;
          case 'bullettime': expect(p.slowmo).toBeGreaterThan(0); break;
          case 'mine': expect(s.barrels).toHaveLength(1); break;
          default: expect(s.lab!.damage, id).toBeGreaterThan(0);
        }
      }
  });

  it('frozen enemies neither move nor hurt', () => {
    const s = arena(), p = s.players[0]!;
    for (let type = 0; type < ZOMBIES.length; type++) spawnGroup(s, 0, type, 3);
    for (let i = 0; i < s.zn; i++) { s.zx[i] = p.x + 20 + i; s.zy[i] = p.y; }
    setFrozen(s, true);
    const where = [...s.zx.subarray(0, s.zn), ...s.zy.subarray(0, s.zn)];
    run(s, 600);
    expect([...s.zx.subarray(0, s.zn), ...s.zy.subarray(0, s.zn)]).toEqual(where);
    expect(s.shots).toHaveLength(0);
    expect(p.hp).toBe(p.stats.maxHp);
    setFrozen(s, false);
    run(s, 60);
    expect(p.hp).toBeLessThan(p.stats.maxHp);
  });

  it('never ends: no waves, no shop, and the dead come back', () => {
    const s = arena(2);
    run(s, 1200);
    expect([s.zn, s.wave, s.phase, s.barrels.length]).toEqual([0, 1, 'wave', 0]);
    hurt(s);
    s.players[1]!.alive = false;
    run(s, 1);
    expect(s.players.map((p) => p.alive)).toEqual([false, false]);
    expect(s.phase).toBe('wave');
    run(s, 120);
    expect(s.players.map((p) => [p.alive, p.hp])).toEqual([[true, 100], [true, 100]]);
    expect(s.phase).toBe('wave');
  });

  it('items add and remove cleanly', () => {
    const s = arena(), p = s.players[0]!, ids = Object.keys(ITEMS) as ItemId[];
    for (const id of ids) {
      addItem(s, 0, id);
      removeItem(s, 0, id);
      expect(p.stats, id).toEqual(characterStats('survivor'));
    }
    for (let n = 0; n < 4; n++) for (const id of ids) addItem(s, 0, id);
    for (let n = 0; n < 4; n++) for (const id of ids) removeItem(s, 0, id);
    removeItem(s, 0, 'steak');
    expect(p.stats).toEqual(characterStats('survivor'));
    expect(p.items).toEqual({});
    expect(p.hp).toBeLessThanOrEqual(p.stats.maxHp);
    // Health does not go below its minimum, and that does not stick
    for (let n = 0; n < 5; n++) addItem(s, 0, 'glass');
    expect(p.stats.maxHp).toBe(10);
    for (let n = 0; n < 5; n++) removeItem(s, 0, 'glass');
    expect(p.stats).toEqual(characterStats('survivor'));
    refill(s, 0);
    expect(p.hp).toBe(100);
  });

  it('endless respawn keeps the number of enemies', () => {
    const s = arena(), count = (type: number) => [...s.ztype.subarray(0, s.zn)].filter((t) => t === type).length;
    spawnGroup(s, 0, Z_WALKER, 20);
    setEndless(s, true);
    spawnGroup(s, 0, Z_BOSS, 1);
    s.god = true;
    for (let n = 0; n < 5; n++) {
      s.zhp[0] = s.zhp[3] = s.zhp[20] = 0;
      run(s, 2);
      expect([count(Z_WALKER), count(Z_BOSS)]).toEqual([20, 1]);
    }
    clearEnemies(s);
    run(s, 10);
    expect(s.zn).toBe(0);
    setEndless(s, false);
    spawnGroup(s, 0, Z_WALKER, 5);
    s.zhp[0] = 0;
    run(s, 2);
    expect(s.zn).toBe(4);
  });

  it('measures damage, kills and the time to kill', () => {
    const s = arena(), lab = s.lab!;
    target(s, Z_WALKER, 120);
    const health = s.zhp[0]!;
    run(s, 90, { ...idle, buttons: BTN_PRIMARY });
    expect([lab.kills, s.zn]).toEqual([1, 0]);
    expect(lab.damage).toBeCloseTo(health);
    expect(labDps(lab)).toBeCloseTo(health / 5);
    expect(lab.killTime).toBeGreaterThan(0);
    expect(lab.killTime).toBeLessThan(1);
    run(s, 300);
    expect(labDps(lab)).toBe(0);
  });

  it('the wave scales enemies, and everything can be reset', () => {
    const s = arena(), p = s.players[0]!;
    spawnGroup(s, 0, Z_WALKER, 100);
    expect(s.zn).toBe(100);
    setWave(s, 99);
    expect(s.wave).toBe(30);
    expect(s.zhp[0]).toBeCloseTo(ZOMBIES[Z_WALKER]!.hp * zombieHpScale(30), 1);
    giveWeapon(s, 0, 1, 'katana', 4);
    addItem(s, 0, 'exo');
    s.god = true;
    setFrozen(s, true);
    resetLab(s);
    expect([s.zn, s.wave, s.god, s.lab!.frozen, s.lab!.damage]).toEqual([0, 1, false, false, 0]);
    expect(p.weapons[1]).toEqual({ id: 'bat', tier: 1 });
    expect(p.stats).toEqual(characterStats('survivor'));
    expect(s.players[0]).toBe(p);
  });

  it('allies and effects of the old character are gone after a change, those of others stay', () => {
    const s = arena(2), [p, q] = s.players as [Player, Player];
    setCharacter(s, 0, 'hunter');
    run(s, 5);
    expect(s.units.map((u) => u.kind)).toEqual(['dog']);
    addUnit(s, p, 'turret', p.x + 60, p.y, 1);
    addUnit(s, q, 'turret', q.x + 60, q.y, 1);
    addZone(s, p, 'spikes', p.x, p.y, 1);
    addZone(s, q, 'spikes', q.x, q.y, 1);
    setCharacter(s, 0, 'survivor');
    run(s, 60);
    expect(s.units.map((u) => [u.kind, u.owner])).toEqual([['turret', 1]]);
    expect(s.zones.map((z) => z.owner)).toEqual([1]);
  });

  it('every enemy has a name', () => {
    expect(en.enemies).toHaveLength(ZOMBIES.length);
    expect(de.enemies).toHaveLength(ZOMBIES.length);
  });
});
