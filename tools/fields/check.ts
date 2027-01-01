/** Makes many fields of every theme and says what they are like, or shows one as text: npx vite build --ssr tools/fields/check.ts --outDir <folder>, then node <folder>/server.mjs 1000 or 1 forest 3 */
import { COLS } from '../../src/sim/map';
import { THEMES, check, planField, type Theme } from './plan';

const many = Number(process.argv[2] ?? 1000), show = process.argv[3] as Theme | undefined;
if (show) {
  const p = planField(show, Number(process.argv[4] ?? 1)), sign = (i: number): string => ['.', '#', 'o'][p.solid[i]!]!;
  const line = (r: number): string => Array.from({ length: COLS }, (_, c) => (p.solid[r * COLS + c] ? sign(r * COLS + c) : ['.', '.', '~', '=', '-', ','][p.flat[r * COLS + c]!])).join('');
  console.log(Array.from({ length: p.solid.length / COLS }, (_, r) => line(r)).join('\n'));
} else for (const theme of THEMES) {
  let tries = 0, most = 0, narrow = 0, room = 1e9, free = 0;
  for (let seed = 1; seed <= many; seed++) {
    const p = planField(theme, seed), c = check(p.solid);
    tries += p.tries; most = Math.max(most, p.tries); narrow = Math.max(narrow, c.narrow / c.free); room = Math.min(room, c.room); free += c.free;
  }
  console.log(`${theme}: ${many} fields, ${(tries / many).toFixed(2)} tries each, ${most} at most, free ${(free / many / 15.36).toFixed(0)} %, too narrow for a boss ${(narrow * 100).toFixed(1)} % at most, ${room} places with room at least`);
}
