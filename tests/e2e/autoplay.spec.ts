import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { expect, test, type Page } from '@playwright/test';
import { openLobby } from 'couchgames-sdk/playwright';

/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * Whatever Playwright asks a page counts as user input there, and then the browser allows sound. So the page tells by
 * itself what is heard, and nobody may look into it before the first real click: no evaluate(), no expect(locator).
 */
async function listen(page: Page): Promise<() => string> {
  let latest = '';
  page.on('console', (m) => { if (m.text().startsWith('sound: ')) latest = m.text().slice(7); });
  await page.addInitScript(() => {
    const made: AudioContext[] = [], Real = AudioContext;
    (window as any).AudioContext = class extends Real { constructor() { super(); made.push(this); } };
    setInterval(() => {
      const r = (window as any).__ROTBOX__;
      if (r) console.log(`sound: ${made.map((c) => c.state).join()} ${Object.values(r.music.playing).filter((v: any) => v.position > 0.2).length}`);
    }, 50);
  });
  return () => latest;
}

test('on its own page the game asks for sound, is refused, and the first click starts the music', async ({ page }) => {
  const sound = await listen(page);
  await page.goto('/');
  await expect.poll(sound).toBe('suspended 0');
  await page.waitForTimeout(500);
  expect(sound()).toBe('suspended 0');
  await page.mouse.click(5, 5);
  await expect.poll(sound, { timeout: 15_000 }).toBe('running 1');
});

test('in the frame of somebody else the game waits for no lobby, and with sound allowed the music of the menu begins without a touch', async ({ page, baseURL }) => {
  // A real server on a port that is free: Chrome lets no page from route.fulfill() show one of this machine
  // It has another name because another port of the same address would be the same site, which may play sound without "allow". And a name
  // that is no lobby: for one the game would wait 10 seconds.
  const lobby = createServer((_, answer) => answer.setHeader('Content-Type', 'text/html').end(`<!doctype html><script>addEventListener('message', (e) => console.log('told: ' + JSON.stringify(e.data)))</script><button style="position:fixed;inset:0;width:100%" onclick="
    const f = document.createElement('iframe'); f.allow = 'autoplay'; f.src = '${baseURL}'; f.style = 'position:fixed;inset:0;width:100%;height:100%'; document.body.replaceChildren(f)">Play</button>`));
  await new Promise<void>((done) => { lobby.listen(0, '127.0.0.1', done); });
  try {
    const sound = await listen(page);
    await page.goto(`http://elsewhere.localhost:${(lobby.address() as AddressInfo).port}/`);
    const told: string[] = [];
    page.on('console', (m) => { if (m.text().startsWith('told: ')) told.push(m.text()); });
    await page.mouse.click(200, 10);
    await expect.poll(sound, { timeout: 15_000 }).toBe('running 1');
    expect(told.filter((m) => m.includes('couchgames'))).toEqual([]);
  } finally {
    lobby.closeAllConnections();
    lobby.close();
  }
});

test('in the lobby of Couchgames the music of the menu begins without a touch in the game', async ({ browser, baseURL }) => {
  const at = await openLobby(browser, { game: `${baseURL}/`, shared: 'en', people: [{ name: 'Cem', input: 'controller' }], sizes: { screen: { width: 1280, height: 720 } } });
  try {
    const page = at.page(), sound = await listen(page);
    // Back and in again with a click in the lobby, so that the game is loaded with something listening. Nobody touches the game.
    at.end();
    await page.getByRole('button', { name: 'Into the game' }).click();
    await expect.poll(sound, { timeout: 15_000 }).toBe('running 1');
    at.check();
  } finally { await at.close(); }
});
