// Puts the files of src/effects/ together, for vite.config.ts: the page asks three times instead of 600 times, and after a change
// only the pack with it is loaded again. Before the first `npm run effects` they are empty, and everything is drawn.
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

export const FOLDER = join(import.meta.dirname, '../../src/effects');
/** Name -> { print, file, always, takes }, see build.mjs */
export const readIndex = () => (existsSync(join(FOLDER, 'index.json')) ? JSON.parse(readFileSync(join(FOLDER, 'index.json'), 'utf8')) : {});

/**
 * Recorded sounds that take the place of some drawn ones. They may be part of the game, but not lie in a public repository,
 * so they are in a private one and only publish.yml puts them here, see "Recorded sounds" in the README. Without them
 * everything is drawn. index.json there: name -> { file, takes }, for names of the index above.
 */
export const RECORDED = join(import.meta.dirname, '../../sounds/rotbox');
export function readRecorded(folder = RECORDED) {
  if (!existsSync(join(folder, 'index.json'))) return {};
  const all = JSON.parse(readFileSync(join(folder, 'index.json'), 'utf8')), drawn = readIndex();
  for (const [name, { file, takes }] of Object.entries(all)) {
    if (!drawn[name]) throw new Error(`${name} is recorded, but there is no such effect`);
    if (!takes?.length) throw new Error(`${name} is recorded, but has no takes`);
    if (createHash('sha256').update(readFileSync(join(folder, `${name}.ogg`))).digest('hex').slice(0, 12) !== file) throw new Error(`${name}: its recorded file is not the one of the list`);
  }
  return all;
}

/** What is heard in every game, weapons, abilities */
const PACKS = [
  ['always', (name, { always }) => always],
  ['weapons', (name, { always }) => !always && name.startsWith('weapon/')],
  ['abilities', (name, { always }) => !always && !name.startsWith('weapon/')],
];
/** What open() in src/effectfiles.ts reads. prints: with the fingerprints, for development. A recorded one has none, it belongs to no code. */
export function pack(which, prints = false, recorded = RECORDED) {
  const instead = readRecorded(recorded), names = Object.entries(readIndex()).filter(([name, entry]) => PACKS[which][1](name, entry));
  const files = names.map(([name]) => readFileSync(join(instead[name] ? recorded : FOLDER, `${name}.ogg`)));
  const list = Buffer.from(JSON.stringify(Object.fromEntries(names.map(([name, { takes, print }], i) => {
    const own = instead[name];
    return [name, [files[i].length, own?.takes ?? takes, ...(prints && !own ? [print] : [])]];
  }))));
  const length = Buffer.alloc(4);
  length.writeUInt32BE(list.length);
  return Buffer.concat([length, list, ...files]);
}

const ID = 'virtual:effects', OWN = `\0${ID}`, DEV = '/@effects/';
export function effectPacks() {
  let building = false, say = () => {};
  return {
    name: 'effect-packs',
    configResolved(config) { building = config.command === 'build' && !config.build.ssr; say = (text) => config.logger.info(text); },
    resolveId: (id) => (id === ID ? OWN : null),
    load(id) {
      if (id !== OWN) return null;
      if (!building) return `export default ${JSON.stringify(PACKS.map((_, i) => `${DEV}${i}`))}`;
      const recorded = Object.keys(readRecorded());
      // Whoever has the key gets them or no build at all, see publish.yml
      if (process.env.ROTBOX_RECORDED === 'true' && !recorded.length) throw new Error('The recorded sounds are missing in sounds/rotbox');
      say(recorded.length ? `Recorded sounds in this build: ${recorded.join(', ')}` : 'No recorded sounds in this build, all effects are the drawn ones');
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
