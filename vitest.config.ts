import { defineConfig, mergeConfig } from 'vitest/config';
import { RUNS, turn } from './tests/memory.mjs';
import vite from './vite.config.ts';

// Whoever leaves it open to watch does not count as a run, others would wait for that forever
const once = process.argv.some((a) => a === 'run' || a === '--run');

export default defineConfig(async (env) => {
  const workers = once ? await turn('unit') : RUNS.unit.most;
  return mergeConfig(vite(env), {
    // More than the usual 8 at once only slow each other and everybody else down, with little memory it is fewer.
    // Nothing takes that long. On a busy machine 5 seconds are over although nothing is wrong.
    // ROTBOX_WORKERS is for tests that start threads themselves.
    test: { dir: 'tests/unit', testTimeout: 30_000, hookTimeout: 30_000, maxWorkers: workers, env: { ROTBOX_WORKERS: String(workers) } },
  });
});
