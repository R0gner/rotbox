import { expect, type Browser, type BrowserContextOptions, type Page } from '@playwright/test';
import { CODE_ALPHABET, Rooms, type Connection } from 'couchgames-sdk/net/server';
import { PAUSE_SECONDS, Room } from '../../server/room';
import { Load, OnlineGame, rules } from '../../src/net/rules';
import { fakePads } from './helpers';
import type { ClientMessage } from '../../src/net/protocol';

/** The server, only that it lives in here, where the test can put something into the shop. The first one to open a room gets this one. */
export function host(code: string, watch: (page: Page) => void) {
  const now = () => performance.now(), seed = () => 4242, place = { seed, now, load: new Load(), near: false };
  const room = new Room(seed, PAUSE_SECONDS, null), pages: Page[] = [], sent: string[] = [];
  const letters = Array.from(code, (c) => (CODE_ALPHABET.indexOf(c) + 0.5) / CODE_ALPHABET.length);
  const says: { refuses: string | null } = { refuses: null };
  const rooms = new Rooms({
    ...rules(place),
    make: (out) => {
      const game = new OnlineGame(out, place), { message } = game;
      game.room = room;
      const { join } = game;
      game.join = (from, hello) => says.refuses as ReturnType<typeof join> | null ?? join.call(game, from, hello);
      game.message = (from, data) => { if (typeof data === 'string') sent.push((JSON.parse(data) as ClientMessage).t); message.call(game, from, data); };
      return game;
    },
  }, { build: '', random: () => letters.shift() ?? Math.random() });
  const loop = setInterval(() => rooms.turn(now()), 4);
  const open = async (browser: Browser, pads = 0, options: BrowserContextOptions = {}): Promise<Page> => {
    const page = await (await browser.newContext(options)).newPage();
    watch(page);
    if (pads) await fakePads(page, pads);
    await page.routeWebSocket(/\/ws/, (ws) => {
      const at: Connection = rooms.connect({ send: (d) => ws.send(typeof d === 'string' ? d : Buffer.from(d)), close: () => ws.close(), backlog: 0 }, '', now());
      // Whatever version of the page it is
      ws.onMessage((data) => { at.message(typeof data === 'string' ? data.replace(/"build":"[^"]*"/, '"build":""') : new Uint8Array(data), now()); });
      ws.onClose(() => at.closed(now()));
    });
    // Never computes itself: the room stays in here
    await page.goto('/?score=0');
    await expect(page.locator('body')).toHaveClass(/loaded/);
    pages.push(page);
    return page;
  };
  return { room, sent, says, open, close: async () => { clearInterval(loop); for (const p of pages) await p.context().close(); } };
}
