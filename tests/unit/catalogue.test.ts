import { beforeAll, describe, expect, it, vi } from 'vitest';
import { de } from '../../src/i18n/de';
import { en } from '../../src/i18n/en';
import {
  ABILITIES, AMBUSH_SECONDS, ARENA, BACKSTAB, BATS, CHARACTERS, DOG, ENEMIES, FIRE, ITEMS, KNIVES, MAX_ABILITY_TIER, MAX_WEAPON_TIER, MEDKIT_HEAL, NOVA, PASSIVES, ROLL, SOULS, STORM, stormPower, TRAPS, UNITS, WEAPONS, WRAITH, ZOMBIES, ZONES, byTier, raiseMost, raiseReach, raiseSeconds, raiseWindow, stockOf,
  abilityCooldown, abilityPower, grenadeRadius, weapon, weaponAt, wraithSeconds, type AbilityId, type CharacterId, type ItemId, type WeaponId,
  classOf, isPrize,
} from '../../src/sim/content';
import { abilityEffect as at, shotRange, weaponDps } from '../../src/measure';
import { openLab } from '../../src/sim/lab';
import { shieldStrength } from '../../src/sim/kits/shield';
import { BTN_PRIMARY, Sim, TICK } from '../../src/sim/sim';
import { rulesOf } from '../../src/sim/levels';
import { towerDps, towerRange } from '../../src/sim/levels/turret';
import { worth } from '../../src/sim/levels/undead';

// The catalogue is part of the interface. Nothing of the browser is needed to build its rows, only to load the modules.
vi.mock('../../src/render/renderer', () => ({ PLAYER_CSS: [] }));
vi.stubGlobal('location', { search: '' });
vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {} });
vi.stubGlobal('document', { documentElement: {}, querySelectorAll: () => [] });

let catalogue: typeof import('../../src/catalogue'), setLang: typeof import('../../src/i18n').setLang, icon: typeof import('../../src/icons').icon, coins: typeof import('../../src/markup').coins;
beforeAll(async () => {
  catalogue = await import('../../src/catalogue');
  ({ setLang } = await import('../../src/i18n'));
  ({ icon } = await import('../../src/icons'));
  ({ coins } = await import('../../src/markup'));
});

describe('Catalogue', () => {
  for (const [lang, t] of [['en', en], ['de', de]] as const) {
    it(`shows everything there is with icon, name and description (${lang})`, () => {
      setLang(lang);
      const all = catalogue.sections(), html = (kind: string, id: string) => {
        const found = all.flatMap((s) => s.entries).filter((e) => e.kind === kind && e.id === id);
        expect(found, `${kind} ${id}`).toHaveLength(1);
        return found[0]!.html;
      };
      const check = (row: string, ...parts: (string | undefined)[]) => {
        for (const p of parts) { expect(p).toBeTruthy(); expect(row).toContain(p); }
        expect(row).not.toMatch(/undefined|NaN|Infinity|null/);
      };
      for (const id of Object.keys(CHARACTERS) as CharacterId[]) check(html('character', id), icon('character', id), t.characters[id].name, t.characters[id].desc, ...t.characters[id].plus, ...t.characters[id].minus,
        icon('passive', CHARACTERS[id].passive), t.passives[CHARACTERS[id].passive].desc, ...CHARACTERS[id].slots.flat().map((c) => (c === 'tool' ? t.catalogue.nothingElse : t.categories[c])), ...CHARACTERS[id].abilities.map((a) => t.abilities[a].name));
      for (const id of Object.keys(WEAPONS) as WeaponId[]) {
        const row = html('weapon', id);
        check(row, icon('weapon', id), t.weapons[id].name, t.weapons[id].desc, ...(isPrize(id) ? [t.catalogue.finds[classOf(id)]] : [t.rarity[WEAPONS[id].rarity], coins(WEAPONS[id].price)]));
        // Nobody can buy it, and it has no levels
        if (isPrize(id)) expect(row).not.toMatch(/<strong>|<table>/);
      }
      for (const id of Object.keys(ABILITIES) as AbilityId[]) check(html('ability', id), icon('ability', id), t.abilities[id].name, t.abilities[id].desc, t.rarity[ABILITIES[id].rarity], coins(ABILITIES[id].price));
      for (const id of Object.keys(ITEMS) as ItemId[]) check(html('item', id), icon('item', id), t.items[id], t.itemDescs[id], t.rarity[ITEMS[id].rarity], coins(ITEMS[id].price));
      ENEMIES.forEach((id, i) => check(html('enemy', id), icon('enemy', id), t.enemies[i], t.enemyDescs[i]));
      const total = [CHARACTERS, WEAPONS, ABILITIES, ITEMS, ZOMBIES].reduce((n, o) => n + Object.keys(o).length, 0);
      expect(all.flatMap((s) => s.entries)).toHaveLength(total);
      expect(all.map((s) => s.id)).toEqual(['characters', 'weapons', 'abilities', 'items', 'enemies']);
    });
  }

  it('has a picture of its own for every enemy', () => {
    expect(new Set(ENEMIES.map((id) => icon('enemy', id))).size).toBe(ZOMBIES.length);
  });
});

describe('Values of the catalogue', () => {
  it('match what the abilities do', () => {
    for (const tier of [1, 3, 5]) {
      const pow = abilityPower(tier);
      expect(at('grenade', tier).radius).toBeCloseTo(grenadeRadius(pow));
      expect(at('roll', tier).invulnerable).toBeCloseTo(byTier(ROLL.invuln, ROLL.invulnPerTier, tier));
      expect(at('turret', tier)).toMatchObject({ dps: towerDps(tier, pow), range: towerRange(tier) });
      expect(at('turret', tier).health).toBeCloseTo(UNITS.turret.hp * pow);
      expect(at('grenade', tier).damage / at('grenade', 1).damage).toBeCloseTo(pow / abilityPower(1));
      expect(at('wall', tier)).toMatchObject({ count: 1, stock: stockOf('wall', tier), health: UNITS.wall.hp * pow });
      expect(at('raise', tier)).toMatchObject({ count: raiseMost(tier), radius: raiseReach(tier), window: raiseWindow(tier), range: 0 });
      expect(at('raise', tier).health).toBeCloseTo(UNITS.risenWalker.hp * worth(tier) * pow);
      expect(at('raise', tier).seconds).toBeCloseTo(raiseSeconds(tier));
      expect(at('medpack', tier).mends).toBeCloseTo(ZONES.medpack.heals * pow);
      expect(at('firedash', tier).seconds).toBeCloseTo(byTier(ZONES.trail.life, FIRE.trailPerTier, tier), 1);
      expect(at('wraith', tier).seconds).toBeCloseTo(wraithSeconds(tier), 1);
      expect(at('storm', tier).weapons).toBeCloseTo(stormPower(tier));
      expect(at('bloodnova', tier).radius).toBeCloseTo(byTier(NOVA.radius, NOVA.perTier, tier), -1);
      expect(at('sic', tier).seconds).toBeCloseTo(DOG.hold + DOG.holdPerPower * (pow - 1), 1);
      expect(at('mine', tier)).toEqual(at('mine', 1)); // only recharges faster, as its description says
    }
    for (const id of ['dash', 'roll', 'blink', 'leap', 'firedash'] as const) expect(at(id, 3).distance, id).toBeGreaterThan(at(id, 1).distance);
    expect([1, 2, 3].map((n) => Math.round(at('rage', n).seconds * 10) / 10)).toEqual([2.8, 4, 5]);
    expect(at('rage', 3)).toMatchObject({ speed: expect.closeTo(0.3), attackSpeed: expect.closeTo(0.4) });
    expect(at('bats', 3).seconds).toBeCloseTo(BATS.seconds, 1);
    expect(at('knives', 3)).toMatchObject({ count: KNIVES.count, damage: KNIVES.damage });
    for (const id of ['shockwave', 'ram', 'bash', 'clone'] as const) expect(at(id, 1).stun, id).toBeGreaterThan(0);
  });

  it('exist for every ability, and every tier is at least as good as the one before', () => {
    for (const id of Object.keys(ABILITIES) as AbilityId[]) {
      expect(Object.values(at(id, 1)).some((v) => v > 0), id).toBe(true);
      for (let n = 2; n <= MAX_ABILITY_TIER; n++) {
        expect(abilityCooldown(id, n, 0)).toBeLessThan(abilityCooldown(id, n - 1, 0));
        // A level that is a machine of its own may reach less far
        for (const [k, v] of Object.entries(at(id, n)).filter(([key]) => !['revive', 'again', 'builds'].includes(key) && !(key === 'range' && rulesOf(id, n).act))) expect(v, `${id} ${k} ${n}`).toBeGreaterThanOrEqual(at(id, n - 1)[k as keyof ReturnType<typeof at>] - 0.02);
      }
    }
  });

  it('match the damage per second of real shooting, with and without reloading', () => {
    for (const id of (Object.keys(WEAPONS) as WeaponId[]).filter((id) => ['melee', 'ranged'].includes(weapon(id).kind) && !isPrize(id))) for (const tier of [1, MAX_WEAPON_TIER]) {
      const d = weapon(id), s = new Sim(1, 1), p = s.players[0]!;
      openLab(s);
      Object.assign(p, { weapons: [{ id, tier }, { id: 'machete', tier: 1 }] });
      s.fillWeapons(p);
      // Six times until it is empty, each time followed by the reload
      const shots = (d.capacity ?? 20) * 6;
      let fired = 0, first = 0, end = 0;
      for (let n = 0; !end && n < 60 * 300; n++) {
        s.events = [];
        // A bow is let go as soon as it is drawn
        s.step([{ mx: 0, my: 0, buttons: n && !(d.draw && p.charge >= 1) ? BTN_PRIMARY : 0 }]);
        if (!s.events.some((e) => e.t === 'shot' || e.t === 'swing')) continue;
        if (!fired++) first = s.time;
        if (fired === shots + 1) end = s.time;
      }
      const damage = weaponDps(id, tier) * (weaponAt(id, tier).cooldown + (d.draw ?? 0)), real = (damage * shots) / (end - first);
      const shown = weaponDps(id, tier, true);
      expect(Math.abs(real / shown - 1), `${id} ${tier}: ${real} instead of ${shown}`).toBeLessThan(0.05);
    }
  });

  it('match how far shots fly', () => {
    for (const id of Object.keys(WEAPONS) as WeaponId[]) {
      const d = weapon(id);
      if (d.kind !== 'ranged' || d.flame) continue;
        const far = d.range!;
      expect(Math.abs(shotRange(id) - far), id).toBeLessThan(d.speed! * TICK * 2 + 22);
    }
    // Flames slow down, and still get as far as they say
    for (const id of ['flamer', 'sprayer'] as const) expect(Math.abs(shotRange(id) - weapon(id).range!), id).toBeLessThan(26);
    expect([1, 2, 3, 4].map((n) => weaponAt('pistol', n).range)).toEqual([340, 380, 420, 460]);
    expect(shotRange('pistol', 4)).toBeGreaterThan(shotRange('pistol') + 100);
  });

  it('show what is special about weapons', () => {
    setLang('en');
    const rows = catalogue.sections().find((s) => s.id === 'weapons')!.entries, html = (id: WeaponId) => rows.find((e) => e.id === id)!.html, v = en.catalogue.values, traits = en.catalogue.traits;
    expect(html('tower')).toContain(String(shieldStrength('tower', MAX_WEAPON_TIER)));
    expect(html('tower')).not.toContain(v.dps);
    expect(html('spiked')).toContain(v.biters);
    expect(html('bow')).toContain(v.draw);
    expect(html('soulstorm')).toContain(traits.seek);
    expect(html('fuma')).toContain(traits.returns);
    expect(html('torch')).toContain(v.burning);
    expect(html('molotov')).toContain(v.ground);
    // The heavy one at the last level is the only pistol that kicks
    expect(html('pistol')).toMatch(new RegExp(`${v.special}</td><td>–</td><td>–</td><td>–</td><td>${en.shop.kicks}`));
    expect(html('bat')).not.toContain(v.special);
    // Every category is one block with its own heading
    const groups = rows.map((e) => e.group).filter((g, i, all) => g !== all[i - 1]);
    expect(groups).toEqual(Object.values(en.categories));
  });
});

describe('Numbers in the descriptions', () => {
  it('are those of the game', () => {
    for (const t of [en, de]) {
      const says = (text: string, ...numbers: number[]) => { for (const n of numbers) expect(text).toContain(n.toLocaleString(t.locale)); }, p = t.passives;
      says(p.haggler.desc, PASSIVES.haggler.mods.greed);
      says(p.nimble.desc, PASSIVES.nimble.mods.dodge);
      says(p.overcharge.desc, PASSIVES.overcharge.mods.recharge);
      says(p.ambusher.desc, AMBUSH_SECONDS, BACKSTAB.factor);
      expect(WRAITH.most).toBe(0.5); // written as a word
      says(p.souls.desc, SOULS.max, SOULS.power * 100);
      says(p.companion.desc, DOG.back);
      says(p.fireproof.desc, Math.round((FIRE.bonus - 1) * 100));
      says(t.abilities.bloodnova.desc, NOVA.cost * 100);
      says(t.shop.medkit.desc, MEDKIT_HEAL * 100);
    }
    // Written as words
    expect([PASSIVES.ambusher.mods.ambush, STORM.damage, ARENA.storm.damage, KNIVES.count]).toEqual([100, 0.25, 0.5, 7]);
  });

  it('do not name a duration that changes with the tier', () => {
    for (const id of (Object.keys(ABILITIES) as AbilityId[]).filter((id) => at(id, 1).seconds !== at(id, 3).seconds))
      for (const t of [en, de]) expect(t.abilities[id].desc, id).not.toMatch(/\d+ ?(s\b|seconds|Sekunden)/);
  });
});
