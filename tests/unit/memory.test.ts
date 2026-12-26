import { execFile, spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createServer, type AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { afterAll, describe, expect, it } from 'vitest';
// @ts-expect-error a plain script, node runs it as it is
import { GROWTH, KEEP, PLACES, RUNS, SIMULATIONS, endWithParent, need, take, takeSome, workers } from '../memory.mjs';

const MODULE = join(import.meta.dirname, '../memory.mjs');
const folder = mkdtempSync(join(tmpdir(), 'rotbox-memory-'));
afterAll(() => rmSync(folder, { recursive: true }));

describe('The number of workers', () => {
  it('is the usual one with plenty of memory or without a limit', () => {
    for (const kind of ['browser', 'unit']) for (const free of [30_000, Infinity]) for (const testing of [[], ['unit'], ['browser']])
      expect(workers(kind, free, testing), `${kind} ${free} ${testing}`).toBe(RUNS[kind].most);
  });

  it('never makes a run wait that is alone', () => {
    for (const kind of ['browser', 'unit']) {
      expect(workers(kind, 0, [])).toBe(1);
      expect(workers(kind, KEEP + need(kind, 3), [])).toBe(3);
    }
  });

  it('is at least two next to others, otherwise it waits', () => {
    expect(workers('unit', KEEP + need('unit', 2), ['browser'])).toBe(2);
    expect(workers('unit', KEEP + need('unit', 1), ['browser'])).toBe(0);
    expect(workers('browser', KEEP + need('browser', 1), ['unit'])).toBe(0);
  });

  it('lets a second browser run start only if there is plenty', () => {
    expect(workers('browser', KEEP + GROWTH + need('browser') - 1, ['browser'])).toBe(0);
    expect(workers('browser', KEEP + GROWTH + need('browser'), ['browser'])).toBe(4);
  });
});

describe('The threads', () => {
  it('limit the number of workers like the memory', () => {
    expect(workers('unit', Infinity, [], 3)).toBe(3);
    expect(workers('unit', Infinity, ['browser'], 1)).toBe(0);
    expect(workers('browser', Infinity, ['browser'], 3)).toBe(0);
  });

  it('are never all taken by simulations', () => {
    expect(SIMULATIONS.length).toBeGreaterThan(0);
    expect(PLACES.length).toBeGreaterThan(SIMULATIONS.length);
    expect(PLACES.slice(0, SIMULATIONS.length)).toEqual(SIMULATIONS);
  });

  it('are free again when a process is killed', async () => {
    // Ports of our own, the real places belong to everybody on this machine
    const free = async () => { const it = createServer().listen(0, '127.0.0.1'); await once(it, 'listening'); const { port } = it.address() as AddressInfo; it.close(); await once(it, 'close'); return port; };
    const ports = [await free(), await free()];
    const child = spawn(process.execPath, ['--input-type=module', '-e', `import { takeSome } from ${JSON.stringify(pathToFileURL(MODULE).href)}; await takeSome(${JSON.stringify(ports)}, 1); console.log('taken'); for (;;);`], { stdio: ['ignore', 'pipe', 'inherit'] });
    await once(child.stdout, 'data');
    expect(await take(ports[0])).toBeNull();
    const second = await takeSome(ports, 2);
    expect(second.length).toBe(1);
    second[0].close();
    child.kill('SIGKILL');
    await once(child, 'close');
    const both = await takeSome(ports, 2);
    expect(both.length).toBe(2);
    for (const it of both) it.close();
  });
});

describe('The memory that is available', () => {
  const ask = (env: Record<string, string>) => new Promise<string>((done, failed) =>
    execFile(process.execPath, ['--input-type=module', '-e', `import { available } from ${JSON.stringify(MODULE)}; console.log(available())`],
      { env: { PATH: process.env.PATH, ...env } as unknown as NodeJS.ProcessEnv }, (error, out) => (error ? failed(error) : done(out.trim()))));

  it.runIf(process.platform === 'linux')('comes from the system, and GitHub does not care', async () => {
    const file = join(folder, 'meminfo');
    writeFileSync(file, 'MemTotal:       30529536 kB\nMemAvailable:    4096000 kB\n');
    expect(await ask({ ROTBOX_MEMINFO: file })).toBe('4000');
    expect(await ask({ ROTBOX_MEMINFO: file, CI: 'true' })).toBe('Infinity');
  });
});

it.runIf(process.platform !== 'win32')('a run ends when whoever started it is killed', async () => {
  expect(endWithParent).toBeTypeOf('function');
  const child = `import { endWithParent } from ${JSON.stringify(MODULE)}; endWithParent(); console.log(process.pid); setInterval(() => {}, 1000);`;
  const parent = spawn(process.execPath, ['-e', `require('child_process').spawn(process.execPath, ['--input-type=module', '-e', ${JSON.stringify(child)}], { stdio: 'inherit' })`], { stdio: ['ignore', 'pipe', 'inherit'] });
  const pid = Number(await new Promise((done) => parent.stdout.once('data', done)));
  const lives = () => { try { process.kill(pid, 0); return true; } catch { return false; } };
  expect(lives()).toBe(true);
  parent.kill('SIGKILL');
  await expect.poll(lives, { timeout: 10_000 }).toBe(false);
});
