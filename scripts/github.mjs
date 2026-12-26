// For test-remote.mjs and measure.mjs: runs work on the machines of GitHub and waits for it. Needs the GitHub CLI (gh).
import { execFile } from 'node:child_process';
import { ROOT } from './tool.mjs';

/** Ends with 2: nothing is known about the tests then */
export function stop(text) { console.error(text); process.exit(2); }
const wait = (ms) => new Promise((done) => setTimeout(done, ms));

/** What a command says. It fails with what the command has complained about. */
const command = (name, args, input) => new Promise((done, failed) => {
  const child = execFile(name, args, { cwd: ROOT, encoding: 'utf8', maxBuffer: 256 << 20 }, (error, out, complaint) => (error ? failed(Object.assign(new Error(complaint.trim() || error.message), { code: error.code })) : done(out.trim())));
  // Whatever does not want to hear it may be gone already
  child.stdin.on('error', () => {}).end(input ?? '');
});
export const git = (...args) => command('git', args);
export const gh = (...args) => command('gh', args);
const api = async (path) => JSON.parse(await gh('api', `repos/{owner}/{repo}/${path}`));

/** GitHub only knows what is committed. Returns the commit. */
export async function committed() {
  const open = await git('status', '--porcelain');
  if (open) stop(`GitHub tests what is committed, and this is not:\n${open}`);
  await git('fetch', '--quiet', 'origin', 'main').catch((e) => stop(`GitHub does not answer: ${e.message}`));
  const behind = Number(await git('rev-list', '--count', 'HEAD..origin/main'));
  if (behind) console.log(`${behind} commits of origin/main are not in here yet.`);
  return git('rev-parse', 'HEAD');
}
/** Returns the name of the branch */
export async function push() {
  const branch = await git('branch', '--show-current');
  if (!branch || branch === 'main') stop('Only for a branch of its own, never for main.');
  await git('push', '--quiet', 'origin', `HEAD:refs/heads/${branch}`).catch((e) => stop(`The branch cannot be pushed:\n${e.message}`));
  return branch;
}

/** Starts a workflow and returns the id of exactly this run: others start some at the same time */
export async function start(workflow, ref, inputs) {
  const said = await command('gh', ['api', '-X', 'POST', `repos/{owner}/{repo}/actions/workflows/${workflow}/dispatches`, '--input', '-'], JSON.stringify({ ref, inputs, return_run_details: true }))
    .catch((e) => stop(e.code === 'ENOENT' ? 'This needs the GitHub CLI, https://cli.github.com' : `GitHub does not start ${workflow}, that needs "gh auth login" and the right to write:\n${e.message}`));
  const { workflow_run_id: id, html_url: url } = JSON.parse(said);
  console.log(`Run ${id}: ${url}`);
  return id;
}

/** Waits until it is over */
export async function finished(id) {
  for (let missed = 0; ; await wait(10_000)) {
    try {
      const run = await api(`actions/runs/${id}`);
      if (run.status === 'completed') return run;
      missed = 0;
    } catch (e) {
      // The connection may be gone for some minutes
      if (++missed > 30) stop(`GitHub does not answer any more, the run goes on: ${e.message}`);
    }
  }
}

const plain = (text) => text.replace(/\x1b\[[\d;]*m/g, '');
/** The beginning without colours, empty lines of a comparison and the name of the test between lines */
export const short = (text, lines = 12) => {
  const all = plain(text).split('\n').filter((l) => !/^\s*[+-]?\s*$|───/.test(l));
  return [...all.slice(0, lines), ...(all.length > lines ? ['...'] : [])].map((l) => `  ${l.slice(0, 300)}`).join('\n');
};
/** The last lines of a job before it failed */
export function tail(log, lines = 25) {
  const all = plain(log).split(/\r?\n/).map((l) => l.replace(/^\d{4}-\d\d-\d\dT[\d:.]+Z /, '')), end = all.findIndex((l) => /^##\[error\]Process completed with exit code/.test(l));
  return all.slice(0, end < 0 ? all.length : end).filter((l) => l.trim()).slice(-lines).map((l) => `  ${l.slice(0, 300)}`).join('\n');
}

const EXIT = /^Process completed with exit code \d+\.$/;
/** GitHub keeps so many of one step */
const MOST = 10;
/** What has failed in a run, as text: tests and types say it as annotations, for everything else it is the end of the log */
export async function failures(id) {
  const { jobs } = await api(`actions/runs/${id}/jobs?per_page=100`), texts = [];
  for (const job of jobs.filter((j) => !['success', 'skipped'].includes(j.conclusion))) {
    texts.push(`\n${job.name}: ${job.conclusion}`);
    const all = await api(`check-runs/${job.id}/annotations?per_page=100`).catch(() => []);
    const said = all.filter((a) => a.annotation_level === 'failure' && !EXIT.test(a.message));
    // A test that is tried twice fails twice
    const tests = new Map(said.map((a) => [a.title || `${a.path}:${a.start_line}`, a.message]));
    for (const [name, message] of tests) texts.push(`${name}\n${short(message)}`);
    if (said.length >= MOST) texts.push(`Maybe more: gh run view ${id} --log-failed`);
    if (!said.length) texts.push(tail(await gh('api', `repos/{owner}/{repo}/actions/jobs/${job.id}/logs`).catch((e) => `no log: ${e.message}`)));
  }
  return texts.join('\n');
}
