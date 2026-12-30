// npm run effects: draws the effects whose code has changed in the installed Chrome, writes them to src/effects/ as Opus and
// compares each file with what was drawn. The files of all others are not touched. Needs ffmpeg with libopus.
//   npm run effects -- --all     makes all of them again
//   npm run effects -- --check   makes none, compares all that there are
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { chromium } from '@playwright/test';
import { createServer } from 'vite';
import { FOLDER, effectPacks, readIndex } from './packs.mjs';

const has = (name) => process.argv.includes(`--${name}`), CHECK = has('check');
/** Pages at the same time */
const PAGES = 4;
/**
 * At 48 kbit/s the codec changes the loudness of some by more than 1 dB, and noise gets another colour. Short frames smear
 * less in front of a blow, and here they are even smaller.
 */
const OPUS = ['-c:a', 'libopus', '-b:a', '64k', '-vbr', 'on', '-frame_duration', '10', '-application', 'audio'];
/** ms, dB, samples: how far a file may be from what was drawn. The end is where hardly anything is left, so it is not sharp. */
const LIMITS = { late: 2, loudness: 0.5, end: 1200 };

function encode(pcm) {
  return new Promise((done, failed) => {
    // bitexact: otherwise the same sound would give another file every time
    const child = spawn('ffmpeg', ['-v', 'error', '-f', 'f32le', '-ar', '48000', '-ac', '1', '-i', '-', ...OPUS, '-map_metadata', '-1', '-fflags', '+bitexact', '-flags:a', '+bitexact', '-f', 'ogg', '-']), out = [], said = [];
    child.stdout.on('data', (d) => out.push(d));
    child.stderr.on('data', (d) => said.push(d));
    child.on('error', () => failed(new Error('ffmpeg is missing')));
    child.on('close', (code) => (code ? failed(new Error(String(Buffer.concat(said)))) : done(Buffer.concat(out))));
    child.stdin.on('error', () => {});
    child.stdin.end(pcm);
  });
}
const digest = (data) => createHash('sha256').update(data).digest('hex').slice(0, 12);
const pathOf = (name) => join(FOLDER, `${name}.ogg`);

const old = readIndex(), next = {}, wrong = [], seen = [];
const server = await createServer({ configFile: false, root: join(import.meta.dirname, '../..'), logLevel: 'error', plugins: [effectPacks()], server: { host: '127.0.0.1', port: 5390, hmr: false, watch: null }, define: { __BUILD__: '""', __VERSION__: '""', __STILL__: 'false' } });
await server.listen();
// The processor draws, see playwright.config.ts
const browser = await chromium.launch({ channel: 'chrome', args: ['--disable-gpu-compositing', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
try {
  const open = async () => {
    const page = await browser.newPage();
    const failed = new Promise((_, no) => { page.on('pageerror', no); });
    failed.catch(() => {});
    await page.goto(`${server.resolvedUrls.local[0]}tools/effects/page.html`);
    await Promise.race([page.waitForFunction(() => window.effects, null, { timeout: 60_000 }), failed]);
    return page;
  };
  const first = await open(), list = await first.evaluate(() => window.effects.list()), left = [];
  for (const { name, print, always } of list) {
    const had = old[name], fits = had?.print === print && existsSync(pathOf(name)) && digest(readFileSync(pathOf(name))) === had.file;
    if (fits) next[name] = { ...had, always };
    if (CHECK && !fits) wrong.push(`${name}: its file does not belong to its code any more, run npm run effects`);
    if (CHECK ? fits : !fits || has('all')) left.push({ name, print, always });
  }
  console.log(`${list.length} effects, ${left.length} to ${CHECK ? 'compare' : 'make'}`);
  async function work(page) {
    for (let one = left.shift(); one; one = left.shift()) {
      const { name, print, always } = one, pcm = Buffer.from(await page.evaluate((n) => window.effects.paint(...n), [name, CHECK ? old[name].takes : null]), 'base64');
      const data = CHECK ? readFileSync(pathOf(name)) : await encode(pcm);
      const all = await page.evaluate(([n, file, takes]) => window.effects.compare(n, file, takes), [name, data.toString('base64'), CHECK ? old[name].takes : null]);
      for (const [i, r] of all.entries()) {
        seen.push(r);
        const bad = [
          Math.max(Math.abs(r.late), Math.abs(r.late44), r.onset) > LIMITS.late && `begins ${r.late.toFixed(2)} ms late, ${r.late44.toFixed(2)} at 44.1 kHz, ${r.onset.toFixed(2)} until it is loud`,
          r.missing && `${r.missing} samples are missing`, Math.abs(r.other) > LIMITS.end && `its length is ${r.other} samples off`,
          Math.abs(r.heard) > LIMITS.loudness && `${r.heard.toFixed(2)} dB louder`, r.peak >= 1 && `clipped, the peak is ${r.peak.toFixed(2)}`,
        ].filter(Boolean);
        if (bad.length) wrong.push(`${name}, variant ${i}: ${bad.join(', ')}`);
      }
      if (CHECK) continue;
      mkdirSync(dirname(pathOf(name)), { recursive: true });
      writeFileSync(pathOf(name), data);
      next[name] = { print, file: digest(data), always, takes: all.map((r) => r.take) };
    }
  }
  const pages = [first, ...(await Promise.all(Array.from({ length: Math.min(PAGES, left.length) - 1 }, open)))];
  await Promise.all(pages.map(work));
} finally {
  await browser.close();
  await server.close();
}

if (!CHECK) {
  // One line for each, so that a change is a change of that line
  const names = Object.keys(next).sort();
  writeFileSync(join(FOLDER, 'index.json'), `{\n${names.map((n) => `${JSON.stringify(n)}: ${JSON.stringify(next[n])}`).join(',\n')}\n}\n`);
  for (const file of readdirSync(FOLDER, { recursive: true, encoding: 'utf8' })) {
    if (file.endsWith('.ogg') && !next[file.slice(0, -4).replaceAll('\\', '/')]) { rmSync(join(FOLDER, file)); console.log(`${file} is gone`); }
  }
}
const most = (of) => seen.reduce((m, r) => Math.max(m, Math.abs(of(r))), 0).toFixed(2);
if (seen.length) console.log(`${seen.length} variants, the furthest from what was drawn: beginning ${most((r) => r.late)} ms (${most((r) => r.late44)} at 44.1 kHz), length ${most((r) => r.other)} samples, loudness ${most((r) => r.heard)} dB, highest peak ${most((r) => r.peak)}`);
if (wrong.length) console.error(wrong.join('\n'));
process.exit(wrong.length ? 1 : 0);
