import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { checkDescription, type Lobby } from 'couchgames-sdk';

vi.stubGlobal('location', { search: '' });
vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {} });
vi.stubGlobal('document', { documentElement: {}, querySelectorAll: () => [] });
const real = { id: 'Pro Controller (STANDARD GAMEPAD Vendor: 057e Product: 2009)', index: 2, connected: true, mapping: 'standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) };
const browser = { there: true };
vi.stubGlobal('navigator', { getGamepads: () => [null, null, browser.there ? real : null] });
const { Company, mayBeLobby } = await import('../../src/lobby');
const { Inputs, Pad } = await import('../../src/input');
const { PadPrefs } = await import('../../src/pads');
const { DEFAULTS } = await import('../../src/controls');
const { en } = await import('../../src/i18n/en');
const { de } = await import('../../src/i18n/de');
const { BTN_PRIMARY, BTN_SECONDARY, BTN_ABILITY1, BTN_ABILITY2, BTN_RELOAD } = await import('../../src/sim/sim');

type News = { t: string };
/** As much of a lobby as the game looks at */
function pretend() {
  const handlers: [string, (m: News) => void][] = [];
  const lobby = {
    start: { visit: 'v', shared: 'de' }, paused: false,
    group: { revision: 1, host: 'a', people: [{ id: 'a', name: 'Ada', here: true }, { id: 'b', name: 'Ben', here: true }] as { id: string; name: string; here: boolean; choosing?: boolean }[] },
    seats: [{ person: 'a', input: 'keyboard' }, { person: 'b', input: 'controller', pad: null }] as { person: string; input: string; pad?: number | null; padId?: string }[],
    on: (t: string, run: (m: News) => void) => { handlers.push([t, run]); return () => {}; },
  };
  const say = (m: News) => { for (const [t, run] of handlers) if (t === m.t) run(m); };
  const pad = (pressed: number[], axes = [0, 0, 0, 0]) => say({ t: 'pad', person: 'b', buttons: Array.from({ length: 17 }, (_, i) => Number(pressed.includes(i))), axes } as News);
  const gone = () => say({ t: 'pad', person: 'b', buttons: [], axes: [] } as News);
  return { lobby, pad, gone, company: new Company(lobby as unknown as Lobby) };
}
let at = pretend();
beforeEach(() => { at = pretend(); browser.there = true; });
vi.stubGlobal('addEventListener', () => {});
const phoneOf = () => new Pad(Number(at.company.members()[1]!.device.slice(3)), structuredClone(DEFAULTS), undefined, at.company);

describe('Whose frame it is', () => {
  const own = 'https://rotbox.maxkroner.de', real = 'https://couchgames.maxkroner.de', local = 'http://127.0.0.1:5173';
  it.each([
    ['the lobby', own, real, '', true], ['somebody else', own, 'https://example.com', '', false],
    ['the lobby, only the referrer says so', own, undefined, `${real}/`, true], ['somebody else, only the referrer says so', own, undefined, 'https://example.com/a', false],
    ['not known', own, undefined, '', true], ['loaded again inside of the frame', own, undefined, `${own}/`, true], ['a frame that hides who it is', own, 'null', `${real}/`, false],
    ['the lobby of the SDK', local, 'http://localhost:4100', '', true], ['a local page around the real game', own, 'http://localhost:4100', '', false],
  ])('%s', (_, page, around, referrer, may) => { expect(mayBeLobby(page, around, referrer)).toBe(may); });
});

describe('People from the lobby', () => {
  it('sit in its order, each with their device', () => {
    expect(at.company.members()).toEqual([
      { id: 'a', name: 'Ada', device: 'kb1', there: true, choosing: false }, { id: 'b', name: 'Ben', device: 'pad0', there: true, choosing: false },
    ]);
  });
  it('keep their number when they go from a phone to a real controller, which keeps its own name', () => {
    expect(at.company.all()).toEqual([0]);
    expect(at.company.of(0)?.id).toBe('Couchgames phone');
    at.lobby.seats[1]!.pad = 2;
    expect(at.company.members()[1]!.device).toBe('pad0');
    expect(at.company.of(0)).toBe(real);
  });
  it('are away when the phone sleeps or a figure is being chosen, but not because of a phone next to a real controller', () => {
    const [, ben] = at.lobby.group.people, there = () => at.company.members()[1]!.there;
    ben!.choosing = true;
    expect(there()).toBe(false);
    ben!.choosing = false; ben!.here = false;
    expect(there()).toBe(false);
    at.lobby.seats[1]!.pad = 2;
    expect(there()).toBe(true);
    at.company.of(0);
    ben!.here = true; browser.there = false;
    expect(there(), 'unplugged').toBe(false);
  });
  it('a real controller the browser has not shown yet counts as there', () => {
    at.lobby.seats[1]!.pad = 2;
    browser.there = false;
    expect(at.company.members()[1]!.there).toBe(true);
  });
  it('a real controller has its own signs before the first press in the frame, and they stay when it is unplugged', () => {
    Object.assign(at.lobby.seats[1]!, { pad: 2, padId: real.id });
    browser.there = false;
    const d = phoneOf(), signs = () => { d.poll(); return [d.connected, d.profile.model, d.sign('confirm'), d.sign('back')]; };
    expect(signs()).toEqual([false, 'switchPro', 'B', 'Y']);
    expect([d.button('confirm'), d.button('back')], 'the lower and the left one').toEqual(['A', 'X']);
    expect(at.company.members()[1]!.there).toBe(true);
    browser.there = true;
    expect(signs()).toEqual([true, 'switchPro', 'B', 'Y']);
    browser.there = false;
    expect(signs()).toEqual([false, 'switchPro', 'B', 'Y']);
  });
  describe('with a real controller that only the lobby can read, as in Firefox', () => {
    const passed = (id = real.id) => Object.assign(at.lobby.seats[1]!, { pad: null, padId: id });
    it('have its name, its signs and its layout', () => {
      passed();
      const d = phoneOf(), does = (b: number) => { at.pad([b]); d.poll(); d.consume(); return d.consume().buttons; };
      expect([7, 6, 0, 2, 4, 3, 11].map(does)).toEqual([BTN_PRIMARY, BTN_SECONDARY, BTN_PRIMARY, BTN_SECONDARY, BTN_ABILITY1, BTN_ABILITY2, BTN_RELOAD]);
      expect([d.isPhone, d.name, d.make, d.profile.model, d.sign('confirm'), d.sign('back')]).toEqual([false, 'Controller', real.id, 'switchPro', 'B', 'Y']);
      // The stick aims and does not shoot
      at.pad([], [0, 0, 1, 0]);
      d.poll(); d.consume();
      expect(d.consume()).toMatchObject({ ax: 1, ay: 0, buttons: 0 });
    });
    it('are there as long as it is plugged in, whatever their phone does', () => {
      passed();
      const ben = at.lobby.group.people[1]!, there = () => at.company.members()[1]!.there, d = phoneOf();
      at.pad([]);
      ben.here = false;
      at.company.of(0);
      expect(there()).toBe(true);
      ben.here = true;
      at.gone();
      d.poll();
      expect([there(), d.connected, d.sign('confirm')]).toEqual([false, false, 'B']);
      at.pad([]);
      expect(there()).toBe(true);
    });
    it('do not get what was taught for the buttons as the browser reports them, but what is printed on them', () => {
      passed();
      at.pad([7]);
      const prefs = new PadPrefs(), d = new Pad(0, structuredClone(DEFAULTS), prefs, at.company), does = () => { d.poll(); d.consume(); return d.consume().buttons; };
      at.company.members();
      prefs.set(real.id, { labels: 'xbox', taught: { buttons: { LB: { b: 7 } }, sticks: {} } });
      expect([does(), d.sign('confirm')]).toEqual([BTN_PRIMARY, 'A']);
      prefs.teach(d.raw!, { buttons: { Y: { b: 7 } }, sticks: {} });
      expect([does(), d.sign('confirm')]).toEqual([BTN_ABILITY2, 'A']);
      expect(prefs.of(real.id).taught).toEqual({ buttons: { LB: { b: 7 } }, sticks: {} });
    });
    it('alone at their device have it once, although the browser shows it here as well', () => {
      passed();
      Object.assign(at.lobby.start, { role: 'own' });
      at.lobby.seats.shift();
      expect(at.company.all()).toEqual([0]);
      at.lobby.seats[0]!.padId = 'Another one';
      expect(at.company.all()).toEqual([0, 102]);
    });
  });
  it('tell the lobby whether a run is going on, once for every change', () => {
    const said: boolean[] = [];
    Object.assign(at.lobby, { playing: (on: boolean) => { said.push(on); } });
    for (const on of [false, false, true, true, false]) at.company.playing(on);
    expect(said).toEqual([false, true, false]);
  });
  it('no more than six', () => {
    for (const id of ['c', 'd', 'e', 'f', 'g']) { at.lobby.group.people.push({ id, name: id, here: true }); at.lobby.seats.push({ person: id, input: 'controller', pad: null }); }
    expect(at.company.members()).toHaveLength(6);
  });
  it('hashes lobby seat keys per visit so raw keys never leave the page', () => {
    Object.assign(at.lobby.seats[0]!, { key: 'secret-lobby-key-a' });
    Object.assign(at.lobby.seats[1]!, { key: 'secret-lobby-key-b' });
    const [a, b] = at.company.members();
    expect(a!.key).toMatch(/^[0-9a-f]{16}$/);
    expect(b!.key).toMatch(/^[0-9a-f]{16}$/);
    expect(a!.key).not.toBe('secret-lobby-key-a');
    expect(a!.key).not.toBe(b!.key);
    // Stable across calls within the same visit
    expect(at.company.members()[0]!.key).toBe(a!.key);
  });
});

describe('A phone as a controller', () => {
  it('every button does what stands on it, in the fight', () => {
    const d = phoneOf(), does = (b: number) => { at.pad([b]); d.poll(); d.consume(); return d.consume().buttons; };
    expect([7, 0, 2, 4, 3, 11, 6, 1].map(does)).toEqual([BTN_PRIMARY, BTN_PRIMARY, BTN_SECONDARY, BTN_ABILITY1, BTN_ABILITY2, BTN_RELOAD, 0, 0]);
  });
  it('the right stick aims and attacks, and the aim stays for a moment after letting go', () => {
    const d = phoneOf();
    at.pad([], [0, 0, 1, 0]);
    d.poll();
    expect(d.consume()).toMatchObject({ ax: 1, ay: 0, buttons: BTN_PRIMARY });
    at.pad([]);
    d.poll(); d.consume();
    expect(d.consume()).toMatchObject({ ax: 1, ay: 0, buttons: 0 });
  });
  it('an ability right after aiming goes there as well, for as long as it is held', () => {
    const d = phoneOf(), clock = vi.spyOn(performance, 'now').mockReturnValue(1000);
    at.pad([], [0, 0, 0, -1]);
    d.poll();
    at.pad([]);
    for (const [ms, button, aims] of [[1200, 3, true], [1400, 3, true], [2000, 3, true], [2100, -1, true], [2400, -1, false]] as const) {
      clock.mockReturnValue(ms);
      at.pad(button < 0 ? [] : [button]);
      d.poll();
      expect(d.consume().ay, `${ms}`).toBe(aims ? -1 : undefined);
    }
    clock.mockRestore();
  });
  it('the buttons are called on the screen as on the phone, in both languages, and each one there has a name', () => {
    const file = JSON.parse(readFileSync(join(import.meta.dirname, '../../public/couchgame.json'), 'utf8')) as { pad: { rows: { button: number; name: { en: string; de: string } }[][]; look: unknown } };
    // The second stick has a name as well, the lobby would call it "Look around"
    expect(checkDescription(file)).toMatchObject({ problems: [], description: { pad: { look: { en: 'Aim and shoot', de: 'Zielen und schießen' } } } });
    const places = ['A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT', 'Back', 'Start', 'L3', 'R3'], all = file.pad.rows.flat();
    for (const [lang, t] of [['en', en], ['de', de]] as const) {
      const names = t.phonePad as Record<string, string>;
      expect(Object.fromEntries(all.map((b) => [places[b.button], b.name[lang]]))).toEqual(Object.fromEntries(Object.entries(names).filter(([k]) => !['A', 'B', 'Start'].includes(k))));
    }
    const d = phoneOf();
    d.poll();
    expect([d.sign('confirm'), d.sign('back'), d.sign('alt'), d.sign('next'), d.labels]).toEqual(['OK', 'Back', 'New', '', ['Weapon 1', 'Weapon 2', 'Utility', 'Special']]);
    // It has a button in place of the stick that is pressed in
    expect([d.sign('details'), d.sign('lock')]).toEqual(['Info', 'Lock']);
    // The left button goes back as on every controller, but the one that is called Back is the one in the hints
    const does = (b: number) => { at.pad([]); d.poll(); d.menu(0); at.pad([b]); d.poll(); return d.menu(0); };
    for (const b of [1, 2]) expect(does(b), `${b}`).toMatchObject({ back: true, confirm: false, alt: false });
    expect(does(7)).toMatchObject({ alt: true, confirm: false });
  });
  it('a tap that is over before the next picture counts once, and nothing but reading the input uses it up', () => {
    const d = phoneOf(), read = () => { d.poll(); return d.menu(performance.now()).confirm; };
    read();
    at.pad([0]); at.pad([]);
    d.rumble(1, 100);
    at.company.members();
    expect([read(), read(), read()]).toEqual([true, false, false]);
  });
  // A fast screen draws pictures without a step of the simulation, a slow one several steps in one picture
  it.each([30, 60, 144, 240])('20 short taps are 20 strikes at %i Hz', (hz) => {
    const timeline = { currentTime: 0 }, TICK = 1 / 60, d = phoneOf();
    vi.stubGlobal('document', { documentElement: {}, querySelectorAll: () => [], timeline });
    let acc = 0, before = 0, strikes = 0, empty = 0;
    /** One picture, in the order of frame() and advance() in main.ts */
    const picture = () => {
      timeline.currentTime += 1000 / hz;
      d.poll();
      acc += 1 / hz;
      if (acc < TICK) empty++;
      for (; acc >= TICK; acc -= TICK) {
        const now = d.consume().buttons & BTN_ABILITY2;
        if (now && !before) strikes++;
        before = now;
      }
    };
    picture();
    for (let i = 0; i < 20; i++) {
      at.pad([3]); at.pad([]);
      // Not always at the same place between two steps
      for (let n = Math.ceil(hz / 10) + (i % 5); n > 0; n--) picture();
    }
    expect(empty > 0).toBe(hz > 60);
    expect(strikes).toBe(20);
  });
  it('without a lobby nothing is different: the browser is asked', () => {
    vi.stubGlobal('document', { documentElement: {}, querySelectorAll: () => [], body: { classList: { toggle: () => {} } } });
    const inputs = new Inputs(structuredClone(DEFAULTS));
    inputs.poll([]);
    expect(inputs.devices.map((d) => d.id)).toEqual(['kb1', 'pad2']);
    expect(inputs.devices[1]!.name).toBe('Controller 3');
  });
});
