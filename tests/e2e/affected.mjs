/**
 * Which browser tests matter when a file changes, for `npm run test:changed` and for pull requests on GitHub. The first line that fits counts.
 * What is not in here means all of them: main.ts, ui.ts, input.ts, look/page.css, index.html and everything new.
 */
const LAYOUT = ['six', 'viewport', 'phone', 'icons', 'characters', 'levels', 'forms'];
/** Everything that runs over the server */
const ONLINE = ['online', 'ready', 'direct', 'visit', 'passed', 'goal', 'others', 'pause', 'sorting', 'medic', 'builder', 'livewire', 'arena', 'idle', 'six', 'difficulty'];
/** [files, specs without .spec.ts] */
export const TABLE = [
  // Before the line for all other tools: the page is built with it
  [/^tools\/effects\/packs\.mjs$/, ['effects', 'soundlab', 'music']],
  // Nothing that a browser shows
  [/^(docs|tools)\/|\.md$|^LICENSE$|^\.github\/|^\.gitignore$|^scripts\/|^tests\/(unit|plays)\/|^vitest\.config\.ts$/, []],
  // A changed spec runs itself, see affected()
  [/^tests\/e2e\/[\w-]+\.spec\.ts$/, []],
  [/^tests\/e2e\/affected\.mjs$/, []],
  [/^tests\/e2e\/tour\.ts$/, ['controller']],
  [/^tests\/e2e\/host\.ts$/, ['levels', 'forms', 'goal', 'idle']],

  [/^src\/lobby\.ts$|^public\/couchgame\.json$/, ['lobby', 'visit', 'passed', 'six', 'pads', 'autoplay']],
  [/^src\/result\.ts$/, ['lobby', 'visit']],
  [/^src\/(behind|keycaps)\.ts$/, ['viewport', 'six', 'touch', 'pads', 'pause']],
  [/^src\/sorting\.ts$/, ['sorting', 'pause', 'viewport', 'phone', 'controller']],
  [/^src\/look\/hud\.css$/, ['six', 'viewport', 'touch', 'icons', 'ammo', 'crates', 'medic', 'spoils', 'bosses', 'local', 'online', 'pads', 'pause', 'bots', 'levels']],
  [/^src\/look\/shop(-phone)?\.css$/, ['six', 'shop', 'forms', 'info', 'controller', 'phone', 'viewport', 'icons', 'touch', 'local']],
  [/^src\/look\/gallery\./, ['controller', 'phone', 'viewport', 'icons']],
  // Everything that is made of the parts
  [/^src\/look\/(parts|basics)\.css$|^src\/look\/fonts\//, [...LAYOUT, 'shop', 'info', 'controller', 'touch', 'local', 'settings', 'bots', 'pads', 'catalogue', 'soundlab', 'lab', 'pause', 'menus', 'lobby']],
  // The choice of characters, the end of a round, the pages that are their own
  [/^src\/look\/seats\.css$/, ['ready', 'six', 'viewport', 'phone', 'icons', 'characters', 'controller', 'bots', 'pads', 'lobby', 'visit', 'arena', 'local', 'online', 'menus']],
  [/^src\/look\/over\.css$/, ['six', 'viewport', 'phone', 'icons', 'arena', 'lobby', 'local', 'controller']],
  [/^src\/look\/lab\.css$/, ['lab', 'controller', 'phone', 'viewport', 'icons']],
  [/^src\/look\/catalogue\.css$/, ['catalogue', 'controller', 'phone', 'viewport', 'icons']],
  [/^src\/look\/soundlab\.css$/, ['soundlab', 'controller', 'phone', 'viewport', 'icons']],
  [/^src\/look\/pads\.css$/, ['pads', 'controller', 'lobby', 'phone', 'viewport', 'icons']],
  [/^src\/look\/levelup\.css$/, ['shop', 'forms', 'viewport']],
  [/^src\/look\/(fingers|thumbs)\.css$/, ['touch', 'phone', 'viewport', 'back', 'soundlab', 'icons', 'controller', 'characters', 'menus']],
  [/^src\/colors\.ts$/, ['six', 'visit', 'draws', 'shop', 'local']],
  [/^src\/i18n\//, [...LAYOUT, 'shop', 'info', 'controller', 'touch', 'local', 'settings', 'arena', 'bots', 'pads', 'catalogue', 'soundlab', 'lab', 'back', 'online', 'goal', 'others', 'pause', 'sorting', 'menus', 'lobby', 'difficulty']],
  [/^src\/icons(\.ts|\/)/, ['icons', 'viewport', 'phone']],

  [/^src\/render\/looks\/coins\.ts$|^src\/sim\/coins\.ts$/, ['coins', 'draws', 'lab', 'local', 'online']],
  [/^src\/render\/looks\/spoils\.ts$|^src\/sim\/spoils\.ts$/, ['spoils', 'coins', 'draws', 'lab', 'local', 'online']],
  [/^src\/render\/looks\/bosses\.ts$|^src\/sim\/bosses\//, ['bosses', 'spoils', 'draws', 'lab', 'local', 'online']],
  [/^src\/render\/looks\/crates\.ts$|^src\/sim\/(crates|levels\/crates)\.ts$/, ['crates', 'drop', 'draws', 'lab', 'local', 'online']],
  [/^src\/render\/looks\/(supply|generator)\.ts$|^src\/sim\/(supply|generator)\.ts$/, ['drop', 'crates', 'draws', 'lab', 'local', 'online']],
  [/^src\/render\/looks\/field\.ts$|^src\/sim\/(barrels|looter)\.ts$/, ['field', 'crates', 'draws', 'lab', 'local', 'online']],
  [/^src\/render\/(ground\.ts|fields\/)|^src\/sim\/fields\/|^src\/fieldplan\.ts$/, ['fields', 'field', 'draws', 'shop', 'lab', 'local', 'online', 'direct']],
  [/^src\/render\//, ['draws', 'fields', 'crates', 'drop', 'field', 'coins', 'spoils', 'bosses', 'lab', 'characters', 'levels']],
  [/^src\/graphics\.ts$/, ['draws', 'local', 'viewport']],

  [/^src\/(audio|mixer|sounds|synth|voices|effectfiles|effectprint|virtual\.d)\.ts$|^src\/effects\/|^src\/music(\.ts|\/)/, ['autoplay', 'effects', 'music', 'soundlab', 'settings']],
  [/^src\/soundlab/, ['soundlab', 'controller', 'phone', 'viewport', 'icons']],

  [/^src\/catalogue\./, ['catalogue', 'controller', 'phone', 'viewport', 'icons']],
  [/^src\/(showcase\/|labpanel\.ts$)/, ['lab', 'controller', 'phone', 'viewport', 'icons']],
  [/^src\/(shop|offers|gear|compare|omentext|levelwords)\.ts$/, ['six', 'shop', 'forms', 'ammo', 'info', 'controller', 'phone', 'viewport', 'icons', 'touch', 'local']],
  [/^src\/(info|infobox|statinfo|values|measure|words)\.ts$/, ['info', 'shop', 'catalogue', 'lab', 'controller', 'phone', 'viewport', 'icons', 'characters']],

  // The end of a wave: the way into every shop, and out of it
  [/^src\/(waveend|whirl|purse)\.ts$|^src\/look\/waveend\.css$|^src\/render\/looks\/waveend\.ts$/, ['waveend', 'coins', 'spoils', 'goal', 'shop', 'arena', 'six', 'phone', 'touch', 'local', 'online', 'lobby', 'draws']],
  // Holding begins every game, and the shop has it as well
  [/^src\/hold\.ts$/, ['ready', 'controller', 'menus', 'shop', 'others', 'goal', 'arena', 'lobby', 'visit', 'phone', 'six', 'local', 'online']],
  [/^src\/card\.ts$/, ['six', 'characters', 'controller', 'info', 'bots', 'phone', 'viewport', 'icons']],
  [/^src\/pad(art|teach|test)\.|^src\/pads\.ts$/, ['pads', 'controller', 'lobby', 'passed', 'phone', 'viewport', 'icons']],
  [/^src\/(padmenu|focus|osk)\.ts$/, ['controller', 'pads', 'bots', 'shop', 'lab', 'soundlab', 'catalogue', 'info', 'local', 'online', 'viewport', 'characters', 'menus']],
  [/^src\/controls\.ts$/, ['settings', 'local', 'controller', 'info', 'lab', 'bots', 'pads', 'touch', 'characters', 'menus']],
  [/^src\/(sim\/preview|previews)\.ts$/, ['forms', 'pictures', 'shop', 'draws', 'phone']],
  [/^src\/xpbar\.ts$/, ['touch', 'local', 'viewport', 'phone']],
  [/^src\/touch|^src\/phone\.ts$/, ['touch', 'phone', 'viewport', 'back', 'soundlab', 'icons', 'controller', 'characters', 'menus']],
  [/^src\/(back|fullscreen)\.ts$/, ['back', 'phone', 'touch', 'settings', 'viewport', 'menus']],

  [/^src\/net\/|^server\//, [...ONLINE, 'levels', 'forms', 'bots', 'back', 'touch', 'controller']],
  [/^src\/sim\/lab\.ts$|^src\/sim\/scenes\.ts$/, ['lab', 'controller', 'soundlab', 'draws']],
  [/^src\/sim\/save\.ts$/, ['six', 'difficulty', 'local', 'goal', 'others', 'back', 'characters']],
  [/^src\/sim\/(arena|duel)\.ts$/, ['arena', 'online', 'music', 'draws']],
  // The game behind the menus
  [/^src\/sim\/demo\//, ['menus', 'draws']],
  [/^src\/sim\/bot\.ts$/, ['bots', 'arena', 'lab', 'local']],
  // Rules are the matter of the unit tests. Here: the abilities, prices and texts that the browser shows, and the prediction.
  [/^src\/sim\/kits\//, ['characters', 'medic', 'builder', 'livewire', 'lab', 'draws', 'info', 'catalogue', 'online', 'levels']],
  [/^src\/sim\//, [...LAYOUT, ...ONLINE, 'local', 'ammo', 'shop', 'info', 'lab', 'draws', 'catalogue', 'bots', 'touch', 'music', 'crates', 'drop', 'field', 'fields', 'coins', 'spoils', 'bosses']],
];
/** Quick, and says at once if nothing works at all */
const ALWAYS = ['smoke'];

/** specs: all that there are. Returns those that matter, and the files that nobody has thought of, which mean all. */
export function affected(files, specs) {
  const wanted = new Set(), unknown = [];
  for (const file of files) {
    const found = TABLE.find(([what]) => what.test(file));
    if (!found) { unknown.push(file); continue; }
    for (const spec of found[1]) wanted.add(spec);
    const own = /^tests\/e2e\/([\w-]+)\.spec\.ts$/.exec(file)?.[1];
    if (own) wanted.add(own);
  }
  if (unknown.length) return { run: specs, unknown };
  if (wanted.size) for (const spec of ALWAYS) wanted.add(spec);
  return { run: specs.filter((s) => wanted.has(s)), unknown };
}
