import { defineConfig } from '@playwright/test';
import { ports } from './tests/e2e/ports.mjs';
import { RUNS, take, turn, until } from './tests/memory.mjs';

// Uses the installed Chrome. ROTBOX_URL tests a published version instead of the local build.
const url = process.env.ROTBOX_URL;
// The processes of the workers read this file as well, and a list of the tests needs no turn
const tests = process.argv[2] === 'test' && !process.argv.includes('--list');
if (tests && !url) await until(async () => (await take(ports.lock)) ?? 'this folder is already being tested');
// They mostly wait for frames, but more than the usual 4 disturb each other
const count = tests ? await turn('browser') : RUNS.browser.most;
export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 60_000,
  // So long an expect() looks again. Loading alone takes more than the usual 5 seconds on a busy machine, and only what fails waits for all of it.
  expect: { timeout: 20_000 },
  // GitHub's machines have 4 cores
  workers: process.env.CI ? 3 : count,
  fullyParallel: true,
  retries: process.env.CI ? 1 : 0,
  use: {
    baseURL: url ?? `http://127.0.0.1:${ports.web}`,
    channel: 'chrome',
    locale: 'en-US',
    viewport: { width: 1920, height: 1080 },
    launchOptions: {
      // Scrollbars are shown like in a real window, tests/e2e/viewport.spec.ts looks for them
      ignoreDefaultArgs: ['--hide-scrollbars'],
      // Putting the page together on the graphics card is slow where there is none, 1 instead of 60 frames per second on GitHub
      // Drawn by the processor everywhere: the driver of a graphics chip can take the whole machine down with it, and other things run
      // there as well. CHIP=1 uses the real one, for whoever sits in front of a machine of their own.
      args: ['--disable-gpu-compositing', ...(process.env.CHIP === '1' ? ['--use-angle=vulkan', '--enable-features=Vulkan', '--ignore-gpu-blocklist'] : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'])],
    },
  },
  webServer: url ? undefined : {
    // exec: otherwise the shell in between lives on when this is killed, and the servers with it
    command: `${process.platform === 'win32' ? '' : 'exec '}node tests/e2e/serve.mjs`,
    wait: { stdout: /READY/ }, timeout: 10 * 60_000, gracefulShutdown: { signal: 'SIGTERM', timeout: 3000 },
  },
});
