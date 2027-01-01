import { describe, expect, it } from 'vitest';
import { ABILITIES, CHARACTERS, ITEMS, WEAPONS, Z_SPITTER, fits, raiseMost, type AbilityId, type CharacterId, type ItemId, type WeaponId } from '../../src/sim/content';
import { rising } from '../../src/sim/corpses';
import { giveWeapon, openLab, opponents, setCharacter } from '../../src/sim/lab';
import { SCENES, abilityScene, characterScene, playScene, weaponScene, type SceneId } from '../../src/sim/scenes';
import { Sim, TICK } from '../../src/sim/sim';
import { RELEASED, carriers, isNew, isReworked, slotFor, usefulFor } from '../../src/showcase/catalog';
import { judgeKey, readJudgements, report, vote, write } from '../../src/showcase/judge';

function arena(): Sim {
  const s = new Sim(1, 1);
  openLab(s);
  return s;
}
function run(s: Sim, seconds: number): void {
  for (let t = 0; t < seconds / TICK; t++) {
    s.events = [];
    s.step(s.players.map(() => ({ mx: 0, my: 0, buttons: 0 })));
  }
}

describe('Scenes of the lab', () => {
  it('each puts its enemies there, keeps them coming and leaves the weapons alone', () => {
    for (const id of Object.keys(SCENES) as SceneId[]) {
      const s = arena();
      giveWeapon(s, 0, 0, 'smg', 2);
      playScene(s, 0, id);
      const expected = SCENES[id].spawn.reduce((n, [, amount]) => n + amount, 0);
      expect(s.zn, id).toBe(expected);
      expect(opponents(s).length, id).toBe('opponent' in SCENES[id] ? 1 : 0);
      expect(s.players[0]!.weapons[0]).toEqual({ id: 'smg', tier: 2 });
      s.zn = 0;
      run(s, 0.1);
      expect(s.zn, id).toBe(expected);
    }
  });

  it('a new scene replaces the old one', () => {
    const s = arena();
    playScene(s, 0, 'duel');
    playScene(s, 0, 'spitters');
    expect(opponents(s)).toHaveLength(0);
    expect([...s.ztype.subarray(0, s.zn)].filter((z) => z === Z_SPITTER)).toHaveLength(9);
    expect(s.lab!.frozen).toBe(false);
    playScene(s, 0, 'targets');
    expect(s.lab!.frozen).toBe(true);
  });

  it('a graveyard always has somebody to raise, for whoever can', () => {
    const s = arena(), p = s.players[0]!;
    playScene(s, 0, 'graveyard');
    run(s, 1);
    expect(s.corpses).toEqual([]);
    setCharacter(s, 0, 'necromancer');
    run(s, 1);
    expect(rising(s, p)).toHaveLength(raiseMost(1));
    for (let n = 0; n < 40; n++) { run(s, 0.5); expect(rising(s, p).length).toBeGreaterThan(0); }
    expect(s.corpses.length).toBeLessThan(60);
    playScene(s, 0, 'crowd');
    expect(s.corpses).toEqual([]);
  });

  it('there is one for everything that can be looked at', () => {
    for (const id of Object.keys(CHARACTERS) as CharacterId[]) expect(SCENES[characterScene(id)]).toBeDefined();
    for (const id of Object.keys(WEAPONS) as WeaponId[]) expect(SCENES[weaponScene(id)]).toBeDefined();
    for (const id of Object.keys(ABILITIES) as AbilityId[]) expect(SCENES[abilityScene(id)]).toBeDefined();
    // Specials against a crowd, utilities against a mix, the shield against those who spit, adrenaline needs a friend and raising the dead, a Livewire needs poles
    const own: Partial<Record<AbilityId, SceneId>> = { bash: 'spitters', raise: 'graveyard', adrenaline: 'together', swing: 'poles', pylon: 'poles' };
    for (const id of Object.keys(ABILITIES) as AbilityId[]) expect(abilityScene(id), id).toBe(own[id] ?? (ABILITIES[id].kind === 'special' ? 'crowd' : 'mixed'));
    expect(characterScene('knight')).toBe('spitters');
    expect(weaponScene('buckler')).toBe('spitters');
  });
});

describe('Showcase catalog', () => {
  it('marks what the published game does not have', () => {
    expect(isNew('character', 'survivor')).toBe(false);
    expect(isNew('character', 'knight')).toBe(true);
    expect(isNew('weapon', 'something added tomorrow')).toBe(true);
    expect(isReworked('gunner')).toBe(true);
    expect(isReworked('knight')).toBe(false);
    for (const id of RELEASED.item) expect(Object.keys(ITEMS)).toContain(id);
  });

  it('equips a weapon where it fits', () => {
    for (const char of Object.keys(CHARACTERS) as CharacterId[])
      for (const id of Object.keys(WEAPONS) as WeaponId[]) if (carriers(id).includes(char)) expect(fits(char, slotFor(char, id), id), `${char} ${id}`).toBe(true);
    expect(slotFor('knight', 'buckler')).toBe(1);
    expect(slotFor('tank', 'buckler')).toBe(1);
  });

  it('knows who an item is for', () => {
    expect(usefulFor('steak' as ItemId)).toEqual(Object.keys(CHARACTERS));
    expect(usefulFor('scope')).not.toContain('knight');
    expect(usefulFor('scope')).toContain('gunner');
  });
});

describe('Verdicts', () => {
  const key = judgeKey('character', 'knight');

  it('a thumb can be given and taken back, an empty verdict disappears', () => {
    const up = vote({}, key, 1);
    expect(up[key]).toEqual({ vote: 1, note: '' });
    expect(vote(up, key, -1)[key]?.vote).toBe(-1);
    expect(vote(up, key, 1)).toEqual({});
    expect(write(write({}, key, 'nice'), key, '')).toEqual({});
  });

  it('survive the storage, damaged entries are dropped', () => {
    const all = write(vote({}, key, -1), key, 'too dark');
    expect(readJudgements(JSON.stringify(all))).toEqual(all);
    for (const broken of [null, '', 'nonsense', '3', '{"a":null}', '{"a":{"vote":7}}']) expect(readJudgements(broken)).toEqual({});
  });

  it('are copied as text, grouped by kind', () => {
    let all = write(vote({}, key, 1), key, 'love the\nhelmet');
    all = vote(all, judgeKey('item', 'scope'), -1);
    const text = report(all, 'Verdicts', { character: 'Characters', weapon: 'Weapons', ability: 'Abilities', item: 'Items' }, (_, id) => id.toUpperCase());
    expect(text).toBe('Verdicts\n\nCharacters:\n+ KNIGHT [knight]: love the helmet\n\nItems:\n− SCOPE [scope]');
  });
});
