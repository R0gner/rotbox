// For scripts/release.sh and .github/workflows/release.yml: whether a commit on main is tested. Reads "<status> <conclusion> <address>"
// lines, one for each of its runs of test.yml, the conclusion is "-" as long as there is none.
// Says "green", "running", "red" or "none", and the address of the run that decides.
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

/** runs: [status, conclusion, address][]. none: nobody has tested it to the end, so the release has to. */
export function tested(runs) {
  const find = (is) => runs.find(is)?.[2];
  const green = find(([status, end]) => status === 'completed' && end === 'success');
  if (green) return ['green', green];
  const running = find(([status]) => status !== 'completed');
  if (running) return ['running', running];
  const red = find(([, end]) => !['cancelled', 'skipped', 'stale'].includes(end));
  return red ? ['red', red] : ['none'];
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const runs = readFileSync(0, 'utf8').split('\n').filter(Boolean).map((l) => l.split(' '));
  console.log(tested(runs).join(' '));
}
