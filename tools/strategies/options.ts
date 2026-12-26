/** Command line options shared by the measuring tools */
import * as content from '../../src/sim/content';

/** Every tool that plays waits for this first: the threads are for everybody on this machine */
// @ts-expect-error a plain script, node runs it as it is
export { simulation } from '../../tests/memory.mjs';

export const arg = (name: string, fallback: string) => { const i = process.argv.indexOf(`--${name}`); return i < 0 ? fallback : process.argv[i + 1]!; };
export const listed = <T extends string>(name: string, all: T[]) => { const want = arg(name, '').split(',').filter(Boolean); return want.length ? all.filter((x) => want.includes(x)) : all; };

/** --set CHARACTERS.tank.stats.maxHp=40,ABILITIES.vanish.cooldown=14 tries out other numbers from content.ts without changing the file */
export function applyChanges(): void {
  arg('set', '').split(',').filter(Boolean).forEach(change);
}
function change(text: string): void {
  const [path, value] = text.split('=') as [string, string], keys = path.split('.'), last = keys.pop()!;
  const at = keys.reduce<any>((o, k) => o?.[k], content);
  if (!at || keys.length < 1) throw new Error(`No such number: ${path}`);
  at[last] = Number(value);
}
