/** Which key does what. No DOM in here, reading the devices is up to input.ts. */

export const ACTIONS = ['up', 'left', 'down', 'right', 'aimUp', 'aimLeft', 'aimDown', 'aimRight', 'primary', 'secondary', 'ability1', 'ability2', 'reload'] as const;
export type Action = (typeof ACTIONS)[number];
/** The keyboard together with the mouse, and all controllers together */
export type LayoutId = 'keyboard' | 'pad';
/** Actions that are missing cannot be changed there, e.g. walking with a stick. The first key is the one on display. */
export type Layout = Readonly<Partial<Record<Action, readonly string[]>>>;
export type Layouts = Record<LayoutId, Layout>;

export const LAYOUT_IDS: readonly LayoutId[] = ['keyboard', 'pad'];
/** Mouse buttons are kept with the keys under these names */
export const MOUSE_KEYS = ['MouseLeft', 'MouseMiddle', 'MouseRight'] as const;
export const PAD_KEYS = ['A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT', 'L3', 'R3', 'Back'] as const;
export const ARROWS = { up: 'ArrowUp', left: 'ArrowLeft', down: 'ArrowDown', right: 'ArrowRight' } as const;

export const DEFAULTS: Layouts = {
  keyboard: {
    up: ['KeyW'], left: ['KeyA'], down: ['KeyS'], right: ['KeyD'], aimUp: [ARROWS.up], aimLeft: [ARROWS.left], aimDown: [ARROWS.down], aimRight: [ARROWS.right],
    // Shift and C lie under fingers that do not walk. Q takes one off A, E one off D.
    primary: ['MouseLeft', 'Space', 'KeyJ'], secondary: ['MouseRight', 'AltLeft', 'KeyV', 'KeyK'], ability1: ['ShiftLeft', 'KeyQ', 'KeyL'], ability2: ['KeyC', 'KeyE', 'KeyI'], reload: ['KeyR'],
  },
  // The right thumb is on the stick while aiming, so the shoulder buttons come first. A, X, B and Y do the same.
  pad: { primary: ['RT', 'A'], secondary: ['LT', 'X'], ability1: ['LB', 'B'], ability2: ['RB', 'Y'], reload: ['R3'] },
};

/** Turns the pages of the shop. Cannot be changed. */
export const PAGE_KEYS: Record<LayoutId, string> = { keyboard: 'Tab', pad: 'Back' };

/** The page before and after in menus, as the shoulder buttons of a controller. Cannot be changed. */
export const TURN_KEYS = { prev: 'KeyQ', next: 'KeyE' } as const;

/** Locks the selected offer of the shop, next to the key for its details. Cannot be changed. */
export const LOCK_KEY = 'KeyT';

/** Move long texts in menus, as the right stick does. Cannot be changed. */
export const SCROLL_KEYS = { up: 'PageUp', down: 'PageDown' } as const;

export const actionsOf = (l: Layout): Action[] => ACTIONS.filter((a) => l[a]);
export const isMouse = (key: string) => (MOUSE_KEYS as readonly string[]).includes(key);

/** Escape and Enter always open and operate the menus. The others belong to the browser or the system. Left Alt is fine, see input.ts. */
const RESERVED = /^(Escape|Enter|NumpadEnter|F\d+|(Control|Meta|OS)(Left|Right)|AltRight|ContextMenu|PrintScreen|Pause|ScrollLock|NumLock)$/;

export function allowed(id: LayoutId, key: string): boolean {
  if (id === 'pad') return (PAD_KEYS as readonly string[]).includes(key);
  return isMouse(key) || (/^[A-Z][A-Za-z0-9]{2,24}$/.test(key) && !RESERVED.test(key));
}

/**
 * Gives an action a new key. A key leaves the mouse button of the action alone and the other way round.
 * An action that would lose its only key gets an old one in return.
 */
export function rebind(layout: Layout, action: Action, key: string): Layout {
  const same = (k: string) => isMouse(k) === isMouse(key), old = layout[action]!, next: Partial<Record<Action, readonly string[]>> = { ...layout };
  let kept = old.filter((k) => !same(k));
  for (const other of actionsOf(layout)) {
    if (other === action || !layout[other]!.includes(key)) continue;
    const rest = layout[other]!.filter((k) => k !== key), swap = old.find(same) ?? old[0]!;
    next[other] = rest.length ? rest : [swap];
    if (!rest.length) kept = kept.filter((k) => k !== swap);
  }
  next[action] = isMouse(key) ? [key, ...kept] : [...kept, key]; // the mouse button comes first
  return next;
}

/** What these keys do in menus is the same for everybody, or nothing: left Alt alone belongs to the browser there */
const FIXED: readonly string[] = [PAGE_KEYS.keyboard, LOCK_KEY, 'AltLeft', ...Object.values(TURN_KEYS), ...Object.values(SCROLL_KEYS)];
/**
 * The keys of an action in the menus of the keyboard: the usual ones always work, whatever has been changed, so nobody can
 * lock themselves out. Changed keys work as well, unless they already mean something else there. The first ability does nothing
 * in menus: going back is Escape, which nobody can change.
 */
export function menuKeys(layout: Layout, action: Action): string[] {
  const usual = DEFAULTS.keyboard;
  if (action === 'ability1') return [];
  const taken = (k: string) => actionsOf(usual).some((a) => a !== action && a !== 'ability1' && usual[a]!.includes(k));
  return [...new Set([...layout[action]!.filter((k) => !taken(k)), ...usual[action]!])].filter((k) => !isMouse(k) && !FIXED.includes(k));
}

/** Reads saved layouts. One that is damaged or does not fit any more falls back to the defaults, unknown ones are dropped. */
export function readLayouts(saved: string | null): Layouts {
  let data: unknown;
  try { data = JSON.parse(saved ?? 'null'); } catch { data = null; }
  const all = (data && typeof data === 'object' ? data : {}) as Record<string, unknown>;
  const read = (id: LayoutId, from: unknown): Layout => {
    const l = from as Record<string, unknown> | null | undefined, actions = actionsOf(DEFAULTS[id]);
    if (!l || typeof l !== 'object') return DEFAULTS[id];
    const keys = actions.flatMap((a) => (Array.isArray(l[a]) && l[a].length ? (l[a] as unknown[]) : [null]));
    if (!keys.every((k) => typeof k === 'string' && allowed(id, k)) || new Set(keys).size !== keys.length) return DEFAULTS[id];
    const own = Object.fromEntries(actions.map((a) => [a, l[a]])) as Layout;
    return id === 'pad' ? shouldersFirst(own) : withAdded(own);
  };
  return { keyboard: all.keyboard ? read('keyboard', all.keyboard) : merged(all, read), pad: read('pad', all.pad) };
}

/** Keys that have become usual ones later */
const ADDED = { secondary: 'AltLeft', ability1: 'ShiftLeft', ability2: 'KeyC' } as const;
/** Layouts saved before that get them, unless somebody has changed the action or uses the key for another one. */
function withAdded(l: Layout): Layout {
  const usual = DEFAULTS.keyboard, used = Object.values(l).flat();
  const added = (Object.keys(ADDED) as (keyof typeof ADDED)[]).filter((a) => !used.includes(ADDED[a]) && String(l[a]) === String(usual[a]!.filter((k) => k !== ADDED[a])));
  return { ...l, ...Object.fromEntries(added.map((a) => [a, usual[a]!])) };
}

/** Layouts saved when A, X, B and Y were the ones on display: whatever nobody has changed now shows the shoulder buttons. */
function shouldersFirst(l: Layout): Layout {
  const usual = DEFAULTS.pad, same = (a: Action) => String([...l[a]!].sort()) === String([...usual[a]!].sort());
  return Object.fromEntries(actionsOf(l).map((a) => [a, same(a) ? usual[a]! : l[a]!]));
}

/** Older versions had two layouts for the keyboard, with and without the mouse. A changed one lives on, and gets what only the other one had. */
function merged(all: Record<string, unknown>, read: (id: LayoutId, from: unknown) => Layout): Layout {
  const usual = DEFAULTS.keyboard;
  const old = ['kbm', 'kb1'].map((id) => {
    const l = { ...read('keyboard', { ...usual, ...(all[id] as object | undefined) }) }, used = Object.values(l).flat();
    for (const a of ['primary', 'secondary'] as const) if (!used.includes(usual[a]![0]!)) l[a] = [usual[a]![0]!, ...l[a]!];
    return withAdded(l);
  });
  return old.find((l) => actionsOf(l).some((a) => String(l[a]) !== String(usual[a]))) ?? usual;
}
