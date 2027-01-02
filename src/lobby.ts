/** The only place that talks to the lobby of Couchgames. What it says and expects: docs/platform.md in couchgames-gg/couchgames. */
import { LOBBIES, connect, pads, realPad, type Lobby, type Result } from 'couchgames-sdk';
import { t } from './i18n';
import type { PadSource, SeenPad } from './input';
import { MAX_PLAYERS, cleanName, type GuestList } from './net/protocol';
import { PHONE } from './pads';

const isLocal = (origin: string) => ['localhost', '127.0.0.1'].includes(new URL(origin).hostname);
/**
 * Whether the page around this one can be the lobby. connect() waits 10 seconds for an answer, and in the frame of anybody else that
 * would be 10 seconds without a game. Browsers say whose frame it is, or at least where the page was opened from. Not known: it may be.
 */
export function mayBeLobby(own: string, around: string | undefined, referrer: string): boolean {
  const said = around || referrer, origin = URL.canParse(said) ? new URL(said).origin : own;
  // After a reload or a link inside of the frame the referrer is this page itself, which says nothing
  if (!around && origin === own) return true;
  return LOBBIES.includes(origin) || (isLocal(own) && URL.canParse(origin) && isLocal(origin));
}
/** null: the page was opened directly, or by somebody who is no lobby. Then nobody is asked and nothing is waited for. */
export async function findLobby(): Promise<Company | null> {
  if (!mayBeLobby(location.origin, location.ancestorOrigins?.[0], document.referrer)) return null;
  const lobby = await connect();
  return lobby && new Company(lobby);
}

/** From this number on it is a controller that the lobby has given to nobody */
const SPARE = 100;

export interface Member {
  id: string;
  name: string;
  /** Like #2463d6 */
  color: string;
  /** Secret: with it the server gives them their place, see Guest in protocol.ts */
  key: string;
  /** As Inputs.device() knows it */
  device: string;
  /** Can play right now. false: asleep, unplugged, or still choosing a figure on the phone. */
  there: boolean;
  choosing: boolean;
}

/** 64 bits of a text, always the same ones. Far fewer than a key has, so nobody can get back to it. */
export function shortOf(text: string): string {
  let a = 0xdeadbeef, b = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) { const c = text.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return [a, b].map((v) => (v >>> 0).toString(16).padStart(8, '0')).join('');
}

/** Everybody the lobby has sent to this screen, with what they play with. Real controllers and phones look the same to the game. */
export class Company implements PadSource {
  private readonly controllers;
  /** The number of a controller belongs to the person: it stays when they change from a phone to a real one, or plug it in somewhere else */
  private readonly owners: string[] = [];
  /** Real controllers that this page has seen. A browser shows one only after something was pressed on it. */
  private readonly seen = new Set<string>();
  /** For each lobby key what stands for it here. Another page may compute the room, so raw lobby keys never leave this page. */
  private readonly keys = new Map<string, string>();
  constructor(private readonly lobby: Lobby) { this.controllers = pads(lobby); }

  private keyOf(key: string): string {
    if (!key) return key;
    let short = this.keys.get(key);
    if (short === undefined) this.keys.set(key, short = shortOf(`${this.lobby.start.visit} ${key}`));
    return short;
  }

  get visit(): string { return this.lobby.start.visit; }
  /** Everybody plays on their own device, over the server. Only the people of this one are at this screen. */
  get own(): boolean { return this.lobby.start.role === 'own'; }
  /** A screen for all is read by all */
  get language(): string { const { language, shared } = this.lobby.start; return this.own ? language : shared; }
  /** The whole group, for the server. Somebody who is not there does not decide for the others. */
  get group(): GuestList {
    const { revision, host, people } = this.lobby.group, there = people.filter((p) => p.here);
    return { revision, host: there.some((p) => p.id === host) ? host : there[0]?.id ?? host, people: people.map((p) => p.id) };
  }
  /** Somebody came, left or sits somewhere else */
  onChange(run: () => void): void { this.lobby.on('group', run); }
  result(result: Result): void { this.lobby.result(result); }
  /** The lobby shows something over the game */
  get paused(): boolean { return this.lobby.paused; }
  get host(): string { return this.lobby.group.host; }
  ready(): void { this.lobby.ready(); }
  private running: boolean | null = null;
  /** Whether there is a run to lose. Without one the lobby goes back without asking. It only hears what has changed. */
  playing(on: boolean): void {
    if (on === this.running) return;
    this.running = on;
    this.lobby.playing(on);
  }
  /** The lobby asks whatever has to be asked */
  leave(): void { this.lobby.leave(); }

  members(): Member[] {
    const { group, seats } = this.lobby;
    return group.people.flatMap((p): Member[] => {
      const seat = seats.find((s) => s.person === p.id);
      if (!seat) return [];
      const device = seat.input === 'controller' ? `pad${this.numberOf(p.id)}` : seat.input === 'touch' ? 'touch' : 'kb1';
      return [{ id: p.id, name: cleanName(p.name), color: p.color, key: this.keyOf(seat.key), device, there: this.isThere(seat, p.here, !!p.choosing), choosing: !!p.choosing }];
    }).slice(0, MAX_PLAYERS);
  }
  /** `here` is about the phone. Whoever plays with something else may have it in their pocket. */
  private isThere(seat: Lobby['seats'][number], here: boolean, choosing: boolean): boolean {
    if (seat.input !== 'controller') return true;
    if (!realPad(seat)) return here && !choosing;
    return !!this.controllers.of(seat.person)?.connected || (here && !this.seen.has(seat.person));
  }

  // ── Controllers ──────────────────────────────────────────────────

  private numberOf(person: string): number {
    const at = this.owners.indexOf(person);
    return at < 0 ? this.owners.push(person) - 1 : at;
  }
  private seatOf(index: number) { return this.lobby.seats.find((s) => s.person === this.owners[index] && s.input === 'controller'); }
  all(): readonly number[] { return [...this.lobby.seats.filter((s) => s.input === 'controller').map((s) => this.numberOf(s.person)), ...this.spare()]; }
  /** Whoever is alone at their own device takes whatever is there. The lobby only knows what they came with. */
  get alone(): boolean { return this.own && this.lobby.seats.length === 1; }
  private spare(): number[] {
    if (!this.alone) return [];
    const { pad, padId } = this.lobby.seats[0]!;
    // One that the lobby reads for us is seen in here as well, under a number that nobody knows. It must not be there twice.
    const taken = (g: Gamepad): boolean => g.index === pad || (pad === null && g.id === padId);
    return navigator.getGamepads().flatMap((g) => (g?.connected && !taken(g) ? [SPARE + g.index] : []));
  }
  of(index: number): SeenPad | null {
    if (index >= SPARE) return (this.alone && navigator.getGamepads()[index - SPARE]) as SeenPad | null || null;
    const seat = this.seatOf(index), pad = seat && this.controllers.of(seat.person);
    if (!seat) return null;
    // Before the first press in here, and while it is unplugged, the lobby still knows which one it is: enough for its signs
    const passed = typeof seat.pad !== 'number';
    if (!pad?.connected) return seat.padId ? { ...pad!, id: seat.padId, connected: false, passed } : null;
    if (!realPad(seat)) return { ...pad, id: PHONE };
    this.seen.add(seat.person);
    // In Firefox only the lobby can read it, and has put its buttons into their usual places
    if (typeof seat.pad !== 'number') return { ...pad, id: seat.padId!, passed };
    // The original also has its name, by which its buttons are recognised, and its motor
    return navigator.getGamepads()[seat.pad] as SeenPad | null;
  }
  name(index: number): string {
    const seat = this.seatOf(index);
    return seat && !realPad(seat) ? t.lobby.phone : t.devices.pad;
  }
}
