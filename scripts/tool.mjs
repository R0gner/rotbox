// Starts the tools of node_modules through node. What lies in node_modules/.bin is no program on Windows.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

export const ROOT = join(import.meta.dirname, '..');
/** tool('vite', 'vite'): the file that `npx vite` runs, for node */
export function tool(name, folder = name) {
  const { bin } = JSON.parse(readFileSync(join(ROOT, 'node_modules', folder, 'package.json'), 'utf8'));
  return join(ROOT, 'node_modules', folder, typeof bin === 'string' ? bin : bin[name]);
}
