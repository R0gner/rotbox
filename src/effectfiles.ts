/**
 * The effects as finished files. `npm run effects` draws them with the code there is and writes them to src/effects/, one
 * file for each with all its variants. tools/effects/packs.mjs puts them together, so that the page only asks a few times.
 * Compressed they all stay in memory, what is decoded is up to voices.ts. Drawing remains the way for whatever has no file.
 */
import PACKS from 'virtual:effects';
import { effectsOf, samples } from './soundlablist';
import { COMMON, soundsOf } from './sounds';
import { ABILITIES, WEAPONS } from './sim/content';
import { EFFECTS, RATE, type Effect, type Filed, type Files } from './voices';

/** Samples of silence in front of the first variant and behind each one. Whatever a codec does at the ends stays in there. */
export const LEAD = 960, GAP = 1920;

/** The end of the address it has in the sound lab. That never changes, whatever is imported first. */
let named: Map<Effect, string> | null = null;
function names(): Map<Effect, string> {
  const all = new Map<Effect, string>();
  for (const s of samples()) {
    // A blow is heard on top of the swing, which has an entry of its own
    const e = effectsOf(s).at(-1)!, name = `${s.group}/${s.id.replaceAll(':', '-')}`, had = all.get(e);
    if (had === undefined || name < had) all.set(e, name);
  }
  return all;
}
/** What the file of an effect is called, without its ending */
export const nameOf = (e: Effect): string | undefined => (named ??= names()).get(e);

let always: readonly Effect[] | null = null;
/** What can be heard in every game: all that belongs to no weapon and no ability, and the common ones */
export function alwaysHeard(): readonly Effect[] {
  if (!always) {
    const owned = new Set([...Object.keys(WEAPONS), ...Object.keys(ABILITIES)].flatMap(soundsOf));
    always = [...new Set([...COMMON, ...EFFECTS.filter((e) => !owned.has(e))])];
  }
  return always;
}
/** What can be heard while somebody carries these weapons and abilities */
export const heardWith = (ids: Iterable<string>): ReadonlySet<Effect> => new Set([...alwaysHeard(), ...[...ids].flatMap(soundsOf)]);

/** By name: bytes in the pack, samples, loudness and peak of each variant, and in development its fingerprint */
type Contents = Record<string, readonly [size: number, takes: readonly (readonly [length: number, db: number, peak: number])[], print?: string]>;
type Entry = Filed & { print?: string };
/** A pack: the length of its list in four bytes, the list, the files one after the other */
export function open(pack: ArrayBuffer): Map<string, Entry> {
  const length = new DataView(pack).getUint32(0), all = new Map<string, Entry>();
  let from = 4 + length;
  for (const [name, [size, takes, print]] of Object.entries(JSON.parse(new TextDecoder().decode(new Uint8Array(pack, 4, length))) as Contents)) {
    if (from + size > pack.byteLength) throw new Error('cut off');
    let at = LEAD;
    const places = takes.map(([n, db, peak]) => { const place = { at: at / RATE, length: n / RATE, db, peak }; at += n + GAP; return place; });
    all.set(name, { data: new Uint8Array(pack, from, size), takes: places, print });
    from += size;
  }
  return all;
}

export class EffectFiles implements Files {
  private readonly files = new Map<string, Entry>();
  private readonly left = [...PACKS];
  private readonly broken = new Set<Effect>();
  private loading = false;
  /** This browser cannot decode them, like older Safari. Then no more are fetched, and everything is drawn. */
  refused = false;

  constructor(private readonly get: (url: string) => Promise<ArrayBuffer> = async (url) => {
    const answer = await fetch(url, { priority: 'low' });
    if (!answer.ok) throw new Error(`${url}: ${answer.status}`);
    return answer.arrayBuffer();
  }, private readonly decode: (data: ArrayBuffer) => Promise<unknown> = (data) => new OfflineAudioContext(1, 1, RATE).decodeAudioData(data)) {}

  /** Fetches one pack after the other, as long as they are wanted. more: another one is there. What fails is tried again with the next call. */
  async load(wanted: () => boolean, more: () => void): Promise<void> {
    if (this.loading) return;
    this.loading = true;
    try {
      while (this.left.length && !this.refused && wanted()) {
        const pack = open(await this.get(this.left[0]!));
        // Before the first one is needed, one is tried
        if (!this.files.size) await this.tryOne([...pack.values()][0]);
        if (this.refused) break;
        for (const [name, file] of pack) this.files.set(name, file);
        this.left.shift();
        more();
      }
    } catch { /* what is missing is drawn */ }
    this.loading = false;
  }

  private async tryOne(file?: Entry): Promise<void> {
    try { if (file) await this.decode(file.data.slice().buffer); } catch { this.refused = true; }
  }
  get complete(): boolean { return !this.left.length; }

  of(e: Effect): Filed | null | Promise<Filed | null> {
    const file = this.broken.has(e) ? undefined : this.files.get(nameOf(e) ?? '');
    if (!file) return null;
    // While developing, whatever has been changed since its file was made is drawn
    if (import.meta.env.DEV && file.print) return import('./effectprint').then(({ printOf }) => (printOf(e) === file.print ? file : null));
    return file;
  }
  bad(e: Effect): void { this.broken.add(e); }
}
