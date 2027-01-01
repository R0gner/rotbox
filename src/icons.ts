/**
 * The one place that knows what things look like in the interface. Every picture is an SVG of our own in src/icons,
 * drawn after docs/icon-style.md. Emojis and symbol characters are not used anywhere, a test looks for them.
 */
import type { Lang } from './i18n';
import { formAt, tierIn } from './sim/rung';
import type { AbilityId, Category, CharacterId, EnemyId, Feed, ItemId, PassiveId, WeaponId } from './sim/content';

/** Signs have one colour, that of the text around them */
export const SIGNS = [
  'blade', 'bolt', 'bullet', 'burst', 'check', 'closed', 'controller', 'copy', 'cross', 'crown', 'dead', 'demo', 'dice', 'down', 'erase', 'flame', 'flask', 'heal', 'heart', 'keyboard', 'left', 'locked', 'many', 'moment', 'moon', 'mouse',
  'move', 'one', 'open', 'pause', 'play', 'press-stick', 'ps-circle', 'ps-cross', 'ps-square', 'ps-triangle', 'push', 'reach', 'reset', 'right', 'shield', 'shift', 'space', 'sparkle', 'speed', 'spikes', 'swords', 'thumb-down', 'thumb-up', 'touch', 'unlocked', 'up', 'zombie',
] as const;
export type SignId = (typeof SIGNS)[number];
export const THINGS = ['barrel', 'coin', 'crate', 'generator', 'icebarrel', 'medcrate', 'medkit', 'supply', 'voltbarrel'] as const;

/** What each kind of picture is identified by. The file is called <kind>-<id>.svg. */
interface Ids {
  character: CharacterId; weapon: WeaponId; ability: AbilityId; passive: PassiveId; item: ItemId; enemy: EnemyId; ammo: Feed;
  thing: (typeof THINGS)[number]; flag: Lang; ui: SignId;
}
export type IconKind = keyof Ids;

const nameOf = (file: string) => file.replace(/^.*\/|\.svg$/g, '');
const byName = (files: Record<string, string>) => new Map(Object.entries(files).map(([file, content]) => [nameOf(file), content]));

/**
 * Colourful pictures are files of their own: more than a hundred would nearly double the code, and as part of the page each one
 * would be a hundred elements. The browser keeps the loaded picture and shows it again at once when a menu is rebuilt.
 */
const PICTURES = byName(import.meta.glob<string>(['./icons/*.svg', '!./icons/ui-*.svg'], { eager: true, query: '?url&no-inline', import: 'default' }));
/** Signs are part of the page, only there they can take on the colour of the text. All together they are 10 KB. */
const DRAWN = byName(import.meta.glob<string>('./icons/ui-*.svg', { eager: true, query: '?raw', import: 'default' }));

function find(files: ReadonlyMap<string, string>, name: string): string {
  const found = files.get(name);
  if (!found) throw new Error(`src/icons/${name}.svg is missing. Draw it as described in docs/icon-style.md.`);
  return found;
}

const picture = (name: string) => `<img class="icon" src="${find(PICTURES, name)}" alt="" draggable="false" decoding="sync">`;
const sign = (name: string) => find(DRAWN, name).replace('<svg ', '<svg class="icon sign" aria-hidden="true" ').trim();
/** The file of a level is called <kind>-<id>-<level>.svg, that of its second form <kind>-<id>-<level>b.svg. Levels without one look like the last one before that has it. */
function ofLevel(name: string, tier: number): string {
  for (let n = tierIn(tier); n > 1; n--) {
    const own = `${name}-${n}${(n === 2 || n === 3) && formAt(tier, n) ? 'b' : ''}`;
    if (PICTURES.has(own)) return own;
  }
  return name;
}
const made = new Map<string, string>();

/**
 * The icon of a thing as HTML, because all menus are built from strings. The style decides about the size: --icon, see
 * page.css. tier: the level of a weapon or an ability, or its rung. It is decoration for screen readers, so its name has to stand next to it.
 */
export function icon<K extends IconKind>(kind: K, id: Ids[K], tier = 1): string {
  const name = `${kind}-${id}`, asked = `${name} ${tier}`;
  let html = made.get(asked);
  if (!html) made.set(asked, html = kind === 'ui' ? sign(name) : picture(ofLevel(name, tier)));
  return html;
}

/** Keeps the pictures in memory as long as the page is open */
const loaded: HTMLImageElement[] = [];
/** Loads all pictures, so that none of them pops in later. A picture that fails or takes too long does not hold up the game. */
export async function loadIcons(patience = 4000): Promise<void> {
  const all = [...PICTURES.values()].map((src) => {
    const img = new Image();
    loaded.push(img);
    img.src = src;
    return img.decode().catch(() => {});
  });
  await Promise.race([Promise.all(all), new Promise((done) => setTimeout(done, patience))]);
}

/** A weapon that stands for its whole category */
const TYPICAL: Record<Category, WeaponId> = {
  gun: 'pistol', fire: 'flamer', bow: 'bow', magic: 'wand', thrown: 'shuriken', blade: 'sword', heavy: 'hammer', wire: 'monowire', shield: 'kite', tool: 'trap', crate: 'bazooka',
};
export const categoryIcon = (c: Category): string => icon('weapon', TYPICAL[c]);
