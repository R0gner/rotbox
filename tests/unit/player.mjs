// Plays games in a thread of its own, see "get further the more skilled they are" in bots.test.ts
import { parentPort } from 'node:worker_threads';
import { runnerImport } from 'vite';

const { module } = await runnerImport(new URL('play.ts', import.meta.url).pathname, { configFile: false, logLevel: 'error' });
parentPort.on('message', (game) => {
  if (!game) { parentPort.close(); return; } // none left
  parentPort.postMessage({ ...game, wave: module.play(game.skill, game.seed, game.cap) });
});
parentPort.postMessage(null); // ready for the first one
