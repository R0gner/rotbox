/** The only place that talks to the lobby of Couchgames. What it says and expects: docs/platform.md in R0gner/couchgames. */
import { LOBBIES, connect, pads, type Lobby } from 'couchgames-sdk';
import { t } from './i18n';
import type { PadSource, SeenPad } from './input';
import { MAX_PLAYERS, cleanName } from './net/protocol';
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

export interface Member {
  id: string;
  name: string;
  /** As Inputs.device() knows it */
  device: string;
  /** Can play right now. false: asleep, unplugged, or still choosing a figure on the phone. */
  there: boolean;
  choosing: boolean;
}

/** Everybody the lobby has sent to this screen, with what they play with. Real controllers and phones look the same to the game. */
export class Company implements PadSource {
  private readonly controllers;
  /** The number of a controller belongs to the person: it stays when they change from a phone to a real one, or plug it in somewhere else */
  private readonly owners: string[] = [];
  /** Real controllers that this page has seen. A browser shows one only after something was pressed on it. */
  private readonly seen = new Set<string>();
  constructor(private readonly lobby: Lobby) { this.controllers = pads(lobby); }

  get visit(): string { return this.lobby.start.visit; }
  /** Everybody reads the same screen */
  get language(): string { return this.lobby.start.shared; }
  /** The lobby shows something over the game */
  get paused(): boolean { return this.lobby.paused; }
  get host(): string { return this.lobby.group.host; }
  ready(): void { this.lobby.ready(); }
  /** The lobby asks whatever has to be asked */
  leave(): void { this.lobby.leave(); }

  members(): Member[] {
    const { group, seats } = this.lobby;
    return group.people.flatMap((p): Member[] => {
      const seat = seats.find((s) => s.person === p.id);
      if (!seat) return [];
      const device = seat.input === 'controller' ? `pad${this.numberOf(p.id)}` : 'kb1';
      return [{ id: p.id, name: cleanName(p.name), device, there: this.isThere(seat, p.here, !!p.choosing), choosing: !!p.choosing }];
    }).slice(0, MAX_PLAYERS);
  }
  /** `here` is about the phone. Whoever plays with something else may have it in their pocket. */
  private isThere(seat: Lobby['seats'][number], here: boolean, choosing: boolean): boolean {
    if (seat.input !== 'controller') return true;
    if (typeof seat.pad !== 'number') return here && !choosing;
    return !!this.controllers.of(seat.person)?.connected || (here && !this.seen.has(seat.person));
  }

  // ── Controllers ──────────────────────────────────────────────────

  private numberOf(person: string): number {
    const at = this.owners.indexOf(person);
    return at < 0 ? this.owners.push(person) - 1 : at;
  }
  private seatOf(index: number) { return this.lobby.seats.find((s) => s.person === this.owners[index] && s.input === 'controller'); }
  all(): readonly number[] { return this.lobby.seats.filter((s) => s.input === 'controller').map((s) => this.numberOf(s.person)); }
  of(index: number): SeenPad | null {
    const seat = this.seatOf(index), pad = seat && this.controllers.of(seat.person);
    if (!seat) return null;
    // Before the first press in here, and while it is unplugged, the lobby still knows which one it is: enough for its signs
    if (!pad?.connected) return seat.padId ? { ...pad!, id: seat.padId, connected: false } : null;
    if (typeof seat.pad !== 'number') return { ...pad, id: PHONE };
    this.seen.add(seat.person);
    // The original also has its name, by which its buttons are recognised, and its motor
    return navigator.getGamepads()[seat.pad] as SeenPad | null;
  }
  name(index: number): string {
    const seat = this.seatOf(index);
    return seat && typeof seat.pad !== 'number' ? t.lobby.phone : t.devices.pad;
  }
}
