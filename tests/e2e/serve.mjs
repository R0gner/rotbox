// Builds the game for the browser tests and serves it. playwright.config.ts starts it once it is the turn of this run.
import { spawn } from 'node:child_process';
import { join } from 'node:path';
import { endWithParent, say, take, until } from '../memory.mjs';
import { ROOT, ports } from './ports.mjs';

const { web, game } = ports, OUT = join(ROOT, 'dist-test');
const wait = (ms) => new Promise((done) => setTimeout(done, ms));
const vite = join(ROOT, 'node_modules/vite/bin/vite.js');
/** Ends together with this process, even if that is killed: then the channel between them is gone */
const TOGETHER = "data:text/javascript,process.on('disconnect', () => process.exit(1)); process.channel.unref()";
const run = (args, env) => spawn(process.execPath, ['--import', TOGETHER, ...args], { cwd: ROOT, env: { ...process.env, ...env }, stdio: ['ignore', 'ignore', 'inherit', 'ipc'] });
const finished = (child) => new Promise((done, failed) => child.on('exit', (code) => (code ? failed(new Error(`build failed (${code})`)) : done())));

endWithParent();
const children = [];
process.on('exit', () => children.forEach((c) => c.kill()));
for (const signal of ['SIGTERM', 'SIGINT']) process.on(signal, () => process.exit(0));

// The servers of a run that was killed may need a moment to end
for (const port of [web, game]) (await until(async () => (await take(port)) ?? `port ${port} is still taken`)).close();
// Whoever wants pictures of the field needs it drawn
const env = { ROTBOX_BUILD: 'e2e', ROTBOX_VERSION: 'v0.0.0', ROTBOX_STILL: process.env.SHOTS ? '' : '1', ROTBOX_SERVER_PORT: String(game) };
// A mode of its own: vite refuses to do the same thing twice in a folder, and `npm run build` shall work meanwhile
const build = (out, ...args) => finished(run([vite, 'build', ...args, '--mode', 'e2e', '--outDir', join(OUT, out), '--emptyOutDir', '--logLevel', 'error'], env));
await build('web');
await build('server', '--ssr', 'server/index.ts');
// Nobody waits a whole minute for the end of a pause here. Games that were played stay for 3 minutes after everybody has left, a run makes more than the usual 20 in that time.
children.push(run([join(OUT, 'server/server.mjs')], { PORT: String(game), PAUSE_SECONDS: '12', MAX_ROOMS: '100' }));
children.push(run([vite, 'preview', '--mode', 'e2e', '--outDir', join(OUT, 'web'), '--host', '127.0.0.1', '--port', String(web), '--strictPort', '--logLevel', 'silent'], env));
for (const child of children) child.on('exit', (code) => { say(`a server has ended (${code})`); process.exit(1); });
const answers = (url) => fetch(url).then((r) => r.ok, () => false);
while (!(await answers(`http://127.0.0.1:${game}/healthz`)) || !(await answers(`http://127.0.0.1:${web}/`))) await wait(100);
console.log('READY');
