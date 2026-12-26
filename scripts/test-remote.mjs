// npm run test:remote: pushes this branch, tests it on GitHub and says what has failed.
// Types, build and all unit tests, and the browser tests that matter for what is different from origin/main, like for a
// pull request. `npm run test:remote -- --all` runs all browser tests.
// Ends with 0 when everything is green, 1 when something has failed, 2 when there is no result.
import { committed, failures, finished, push, start, stop } from './github.mjs';

const args = process.argv.slice(2), all = args.includes('--all');
if (args.some((a) => a !== '--all')) stop('The only option is --all.');
const commit = await committed(), branch = await push();
const id = await start('test.yml', branch, { changed: !all });
const run = await finished(id), about = `run ${id}, ${all ? 'all tests' : 'the tests that matter'} for ${commit.slice(0, 7)}`;
if (run.head_sha !== commit) stop(`Somebody else has pushed to ${branch}, ${about} was for ${run.head_sha.slice(0, 7)}.`);
if (run.conclusion === 'cancelled') stop(`Cancelled, a newer run for ${branch} may have taken its place: ${about}.`);
if (run.conclusion === 'success') { console.log(`Everything is green: ${about}.`); process.exit(0); }
console.log(await failures(id));
console.log(`\nNot green: ${about}.`);
process.exit(1);
