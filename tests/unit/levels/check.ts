/** What every level of a weapon or an ability has to have. Each package calls it with the list of what it has not done yet. */
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { levels as de } from '../../../src/i18n/levels/de';
import { levels as en } from '../../../src/i18n/levels/en';
import type { LevelText } from '../../../src/i18n/levels/types';
import { LEVELS } from '../../../src/render/levels';
import type { LevelLook } from '../../../src/render/levels/types';
import { ABILITIES, MAX_ABILITY_TIER, MAX_WEAPON_TIER, WEAPONS, isPrize, type AbilityId, type WeaponId } from '../../../src/sim/content';
import { formsAt } from '../../../src/sim/forms';
import { hasForms, levelsOf } from '../../../src/sim/levels';
import { formAt, tierIn, wayTo } from '../../../src/sim/rung';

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
  wires: ['monowire', 'twinwire', 'longwire'],
  livewire: ['swing', 'pylon'],
  support: ['hammer', 'trap', 'defib', 'hop', 'wall', 'medpack', 'adrenaline'],
  // Nobody carries it at the moment, so it gets no levels of its own either
  onhold: ['blink'],
} as const satisfies Record<string, readonly LevelId[]>;

const ICONS = join(import.meta.dirname, '../../../src/icons');
const SEEN = ['art', 'shot', 'bullet', 'strike', 'units', 'used', 'frame', 'forms'], HEARD = ['sounds', 'modes', 'formSounds'];
/** The same for a second form, which is known by what lies on the weapon as well */
const SEEN_ON_TOP = ['shot', 'bullet', 'strike', 'frame', 'forms', 'special', 'moves'];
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
      // Of a level with two forms both
      for (const rung of Array.from({ length: most - 1 }, (_, i) => i + 2).flatMap((n) => (kind === 'weapon' ? formsAt(id as WeaponId, n) : [n]))) {
        const n = tierIn(rung), other = (n === 2 || n === 3) && formAt(rung, n) === 1, pick = <T extends object>(all: readonly T[]): T => wayTo(all, rung)[n - 1]!, file = `${kind}-${id}-${n}${other ? 'b' : ''}.svg`;
        const { power: _, or: ___, stats = {}, ...hooks } = pick(rules) as { power?: unknown; or?: unknown; stats?: Record<string, unknown> }, look = pick(looks as readonly LevelLook[]), at = `${id} ${n}${other ? ' B' : ''}`;
        const { damage: __, ...numbers } = stats;
        expect(Object.keys(hooks).length + Object.keys(numbers).length, `${at} is only more damage`).toBeGreaterThan(0);
        expect((other ? SEEN_ON_TOP : SEEN).some((k) => k in look), `${at} looks as before`).toBe(true);
        if (kind === 'weapon' && hasForms(id) && n < most) expect('gear' in look, `${at} puts nothing onto the weapon, so nobody sees at IV which way it went`).toBe(true);
        expect(HEARD.some((k) => k in look), `${at} sounds as before`).toBe(true);
        for (const [lang, all] of [['en', en], ['de', de]] as const) {
          const way = wayTo<Partial<LevelText>>(all[id]!, rung), text = way[n - 1] as LevelText;
          if (hasForms(id) && n < most) expect(text.name, `${at} ${lang} needs a name of its own, so that one can choose`).toBeTruthy();
          expect(text.what?.length, `${at} ${lang}: what is new?`).toBeGreaterThan(15);
          expect(text.what.length, `${at} ${lang}: one sentence, it has to fit onto a card`).toBeLessThan(170);
          expect(`${text.what} ${text.arena ?? ''}`, `${at} ${lang} is read in the arena as well`).not.toMatch(/zombie|walker|\bwaves?\b|welle\b|wellen|schlurfer/i);
          // Every sound that only this level has needs a name in the sound lab
          const kinds = [...Object.keys(look.modes ?? {}).map((k) => `mode${k}`), ...Object.keys(look.formSounds ?? {}).map((k) => `form${k}`)];
          const named = (key: string) => way.some((x) => x.sounds?.[key]);
          expect(kinds.filter((k) => !named(k)), `${at} ${lang}: sounds without a name`).toEqual([]);
        }
        expect(existsSync(join(ICONS, file)), `src/icons/${file}`).toBe(true);
      }
      // The last one is a form of its own
      expect((en[id]!.at(-1) as LevelText).name, `${id} needs a name for its last form`).toBeTruthy();
      expect((de[id]!.at(-1) as LevelText).name).toBeTruthy();
    });
  });
}
