import { expect, type Browser, type Page } from '@playwright/test';
import { Room, type Link, type Member } from '../../server/room';

/** A real room of the server, only that it lives in here, where the test can put something into the shop */
export function host(code: string, watch: (page: Page) => void) {
  const room = new Room(code, () => 4242), pages: Page[] = [], sent: string[] = [];
  let token = 0;
  let next = performance.now();
  const loop = setInterval(() => { for (; next <= performance.now(); next += 1000 / 60) room.tick(); }, 4);
  const open = async (browser: Browser): Promise<Page> => {
    const page = await (await browser.newContext()).newPage();
    watch(page);
    await page.routeWebSocket(/\/ws/, (ws) => {
      const link: Link = { send: (d) => ws.send(typeof d === 'string' ? d : Buffer.from(d)), backlog: 0 };
      let member: Member | null = null;
      ws.onMessage((data) => {
        if (typeof data !== 'string') { if (member) room.input(member, data); return; }
        const msg = JSON.parse(data);
        sent.push(msg.t);
        if (member) { room.message(member, msg); return; }
        const joined = room.join(link, String(token++), msg.players ?? 1, msg.chars, msg.profiles);
        if (joined !== 'full') member = joined;
      });
    });
    await page.goto('/');
    await expect(page.locator('body')).toHaveClass(/loaded/);
    pages.push(page);
    return page;
  };
  return { room, sent, open, close: async () => { clearInterval(loop); for (const p of pages) await p.context().close(); } };
}
