// Puts the files of src/effects/ together, for vite.config.ts: the page asks three times instead of 600 times, and after a change
// only the pack with it is loaded again. Before the first `npm run effects` they are empty, and everything is drawn.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

export const FOLDER = join(import.meta.dirname, '../../src/effects');
/** Name -> { print, file, always, takes }, see build.mjs */
export const readIndex = () => (existsSync(join(FOLDER, 'index.json')) ? JSON.parse(readFileSync(join(FOLDER, 'index.json'), 'utf8')) : {});

/** What is heard in every game, weapons, abilities */
const PACKS = [
  ['always', (name, { always }) => always],
  ['weapons', (name, { always }) => !always && name.startsWith('weapon/')],
  ['abilities', (name, { always }) => !always && !name.startsWith('weapon/')],
];
/** What open() in src/effectfiles.ts reads. prints: with the fingerprints, for development */
export function pack(which, prints = false) {
  const names = Object.entries(readIndex()).filter(([name, entry]) => PACKS[which][1](name, entry));
  const files = names.map(([name]) => readFileSync(join(FOLDER, `${name}.ogg`)));
  const list = Buffer.from(JSON.stringify(Object.fromEntries(names.map(([name, { takes, print }], i) => [name, [files[i].length, takes, ...(prints ? [print] : [])]]))));
  const length = Buffer.alloc(4);
  length.writeUInt32BE(list.length);
  return Buffer.concat([length, list, ...files]);
}

const ID = 'virtual:effects', OWN = `\0${ID}`, DEV = '/@effects/';
export function effectPacks() {
  let building = false;
  return {
    name: 'effect-packs',
    configResolved(config) { building = config.command === 'build' && !config.build.ssr; },
    resolveId: (id) => (id === ID ? OWN : null),
    load(id) {
      if (id !== OWN) return null;
      if (!building) return `export default ${JSON.stringify(PACKS.map((_, i) => `${DEV}${i}`))}`;
      // Ogg files behind a list. The home server refuses a whole build with an ending it does not know, and .bin is one of those.
      const urls = PACKS.map(([name], i) => `import.meta.ROLLUP_FILE_URL_${this.emitFile({ type: 'asset', name: `effects-${name}.ogg`, source: pack(i) })}`);
      return `export default [${urls.join()}]`;
    },
    configureServer(server) {
      server.middlewares.use((ask, answer, next) => {
        const which = ask.url?.startsWith(DEV) ? Number(ask.url.slice(DEV.length)) : -1;
        if (!PACKS[which]) { next(); return; }
        answer.setHeader('Cache-Control', 'no-store');
        answer.end(pack(which, true));
      });
    },
  };
}
