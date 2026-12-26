/** What every level of a weapon or an ability has to have. Each package calls it with the list of what it has not done yet. */
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { levels as de } from '../../../src/i18n/levels/de';
import { levels as en } from '../../../src/i18n/levels/en';
import type { LevelText } from '../../../src/i18n/levels/types';
import { LEVELS } from '../../../src/render/levels';
import { ABILITIES, MAX_ABILITY_TIER, MAX_WEAPON_TIER, WEAPONS, isPrize, type AbilityId, type WeaponId } from '../../../src/sim/content';
import { levelsOf } from '../../../src/sim/levels';

export type LevelId = WeaponId | AbilityId;
/** Who does what, as in docs/levels.md */
export const PACKAGES = {
  pistol: ['pistol'], sword: ['sword'], turret: ['turret'], springplate: ['springplate'], bullettime: ['bullettime'],
  guns: ['smg', 'shotgun', 'rifle', 'launcher', 'minigun', 'storm', 'mine'],
  heavy: ['bat', 'sledge', 'chainsaw', 'ram', 'shockwave', 'dash', 'grenade', 'rage'],
  shields: ['buckler', 'kite', 'spiked', 'tower', 'bash', 'taunt'],
  blades: ['machete', 'katana', 'shuriken', 'kunai', 'axe', 'fuma', 'vanish', 'clone'],
  fire: ['flamer', 'torch', 'flaregun', 'sprayer', 'molotov', 'dragon', 'firedash', 'inferno'],
  undead: ['wand', 'skullstaff', 'soulstorm', 'claws', 'scythe', 'wraith', 'raise', 'bats', 'bloodnova'],
  hunt: ['bow', 'crossbow', 'tribow', 'leap', 'sic', 'knives', 'roll'],
  support: ['hammer', 'trap', 'defib', 'hop', 'wall', 'medpack', 'adrenaline'],
  // Nobody carries it at the moment, so it gets no levels of its own either
  onhold: ['blink'],
} as const satisfies Record<string, readonly LevelId[]>;

const ICONS = join(import.meta.dirname, '../../../src/icons');
const SEEN = ['art', 'shot', 'bullet', 'strike', 'units', 'used', 'frame', 'forms'], HEARD = ['sounds', 'modes', 'formSounds'];
export const steps = (id: LevelId): number => (id in WEAPONS ? MAX_WEAPON_TIER : MAX_ABILITY_TIER);
/** Weapons out of crates have no levels */
export const every: readonly LevelId[] = [...(Object.keys(WEAPONS) as WeaponId[]).filter((id) => !isPrize(id)), ...Object.keys(ABILITIES)] as LevelId[];

/** open: what still is the same at every level. The list only ever gets shorter. */
export function checkLevels(name: keyof typeof PACKAGES, open: readonly LevelId[] = []): void {
  const own: readonly LevelId[] = PACKAGES[name];
  describe(`Levels of the package ${name}`, () => {
    it('names as open only what is', () => {
      expect(open.filter((id) => !own.includes(id)), 'belongs to another package').toEqual([]);
      expect(open.filter((id) => levelsOf(id).length || LEVELS[id] || en[id]), 'is done or begun, take it off the list').toEqual([]);
    });
    for (const id of own.filter((x) => !open.includes(x))) it(`${id}: every level does something new, and one can read, see and hear it`, () => {
      const rules = levelsOf(id), looks = LEVELS[id] ?? [], most = steps(id), kind = id in WEAPONS ? 'weapon' : 'ability';
      expect([rules.length, looks.length, en[id]?.length, de[id]?.length], 'one entry per level in rules, looks and both languages').toEqual([most, most, most, most]);
      for (let n = 2; n <= most; n++) {
        const { power: _, stats = {}, ...hooks } = rules[n - 1] as { power?: number; stats?: Record<string, unknown> }, look = looks[n - 1]!, at = `${id} ${n}`;
        const { damage: __, ...numbers } = stats;
        expect(Object.keys(hooks).length + Object.keys(numbers).length, `${at} is only more damage`).toBeGreaterThan(0);
        expect(SEEN.some((k) => k in look), `${at} looks as before`).toBe(true);
        expect(HEARD.some((k) => k in look), `${at} sounds as before`).toBe(true);
        for (const [lang, all] of [['en', en], ['de', de]] as const) {
          const text = all[id]![n - 1] as LevelText;
          expect(text.what?.length, `${at} ${lang}: what is new?`).toBeGreaterThan(15);
          expect(text.what.length, `${at} ${lang}: one sentence, it has to fit onto a card`).toBeLessThan(170);
          expect(`${text.what} ${text.arena ?? ''}`, `${at} ${lang} is read in the arena as well`).not.toMatch(/zombie|walker|\bwaves?\b|welle\b|wellen|schlurfer/i);
          // Every sound that only this level has needs a name in the sound lab
          const kinds = [...Object.keys(look.modes ?? {}).map((k) => `mode${k}`), ...Object.keys(look.formSounds ?? {}).map((k) => `form${k}`)];
          const named = (key: string) => all[id]!.slice(0, n).some((x) => (x as Partial<LevelText>).sounds?.[key]);
          expect(kinds.filter((k) => !named(k)), `${at} ${lang}: sounds without a name`).toEqual([]);
        }
        expect(existsSync(join(ICONS, `${kind}-${id}-${n}.svg`)), `src/icons/${kind}-${id}-${n}.svg`).toBe(true);
      }
      // The last one is a form of its own
      expect((en[id]!.at(-1) as LevelText).name, `${id} needs a name for its last form`).toBeTruthy();
      expect((de[id]!.at(-1) as LevelText).name).toBeTruthy();
    });
  });
}
