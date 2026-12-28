/**
 * An online game for couchgames-sdk/net, which decides who computes it: the server, or the page of somebody in it. Both make it with
 * this and hand it to each other as bytes. A place is a device, with one player or several.
 */
import type { Data, Game, Out, Rules } from 'couchgames-sdk/net';
import { Guests } from '../../server/guests';
import { PAUSE_SECONDS, Room, SILENT, type Link, type Member } from '../../server/room';
import { decodeCheckpoint, encodeCheckpoint } from './checkpoint';
import { split } from './parts';
import { MAX_PLAYERS, readVisit, type ClientMessage, type ErrorCode, type Visit } from './protocol';

const STEP = 1000 / 60;
/** More devices than players: some are away, and in a visit some wait for a place */
const PLACES = 12;
/** Minutes without anybody doing anything until a room is closed: the 30 of the SDK, and that much longer with a run that is not over. Somebody may be having dinner. */
const LONGER = 90;
/** Bytes. With more zombies than there ever are it is less than half of it. */
export const MOST_STATE = 640 * 1024;

/** How long all games at one place take for one step, in ms on average */
export class Load {
  ms = 0;
  private spent = 0;
  private since: number | null = null;
  add(ms: number, now: number): void {
    this.since ??= now;
    this.spent += ms;
    if (now - this.since < 1000) return;
    this.ms = (this.spent * STEP) / (now - this.since);
    this.spent = 0;
    this.since = now;
  }
}

export interface Place {
  seed(): number;
  now(): number;
  load: Load;
  /** In a page: everybody is in the same network */
  near: boolean;
  pauseSeconds?: number;
}

export const rules = (place: Place): Rules => ({ make: (out) => new OnlineGame(out, place), step: STEP, places: PLACES, state: MOST_STATE });

const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const count = (v: unknown): number => (typeof v === 'number' && v >= 1 ? Math.min(MAX_PLAYERS, Math.floor(v)) : 1);

export class OnlineGame implements Game {
  /** Made by the first device: it says whether it is a visit */
  room: Room | null = null;
  /** Why they have no seat, by place */
  private readonly refused = new Map<number, ErrorCode>();
  constructor(private readonly out: Out, private readonly at: Place) {}

  private member(place: number): Member | undefined { return this.room?.members.find((m) => m.token === String(place)); }
  private link(place: number): Link {
    const { out, at } = this;
    return {
      fast: at.near,
      get backlog() { return out.backlog(place); },
      send: (data, quick = false) => { const parts = split(data); for (const part of parts) out.send(place, part, quick && parts.length === 1); },
    };
  }

  join(place: number, hello: unknown): boolean | ErrorCode {
    const visit = readVisit(hello), { players, chars, profiles } = (hello ?? {}) as Record<string, unknown>;
    this.room ??= new Room(this.at.seed, this.at.pauseSeconds ?? PAUSE_SECONDS, visit && new Guests());
    // A visit has no code that anybody could know
    if (this.room.visited !== !!visit) return 'notFound';
    // Whoever comes too early in a visit waits in here until somebody has left
    if (visit) { this.arrive(place, visit, SILENT); return true; }
    return this.room.join(SILENT, String(place), count(players), list(chars), list(profiles)) !== 'full';
  }
  private arrive(place: number, visit: Visit, link: Link): void {
    const arrived = this.room!.arrive(link, String(place), this.member(place) ?? null, visit);
    if (typeof arrived !== 'string') { this.refused.delete(place); return; }
    this.refused.set(place, arrived);
    link.send(JSON.stringify({ t: 'error', code: arrived }));
  }
  here(place: number): void {
    const link = this.link(place);
    if (!this.room?.resume(link, String(place))) link.send(JSON.stringify({ t: 'error', code: this.refused.get(place) ?? 'lost' }));
  }
  away(place: number): void { this.with(place, (m) => this.room!.disconnect(m)); }
  leave(place: number): void { this.refused.delete(place); this.with(place, (m) => this.room!.leave(m)); }
  private with(place: number, what: (m: Member) => void): void { const m = this.member(place); if (m) what(m); }

  message(place: number, data: Data): void {
    if (typeof data !== 'string') { this.with(place, (m) => this.room!.inputs(m, data)); return; }
    let message: ClientMessage;
    try { message = JSON.parse(data) as ClientMessage; } catch { return; }
    switch (message?.t) {
      case 'visit': {
        const visit = this.room?.visited && readVisit(message);
        if (visit) this.arrive(place, visit, this.link(place));
        return;
      }
      case 'aside': if (this.room?.visited) this.away(place); return;
      default: if (message) this.with(place, (m) => this.room!.message(m, message));
    }
  }

  tick(): void {
    const { at } = this, from = at.now();
    this.room?.tick(at.load.ms);
    const now = at.now();
    at.load.add(now - from, now);
  }

  save(): Uint8Array {
    if (!this.room || this.room.visited) throw new Error('this room stays where it is');
    return encodeCheckpoint(this.room);
  }
  load(state: Uint8Array): void {
    this.room = decodeCheckpoint(state, this.at.seed);
    if (!this.room) throw new Error('no room looks like that');
  }
  /** A visit stays on the server: the keys of its people are nobody else's business */
  get quiet(): boolean { return !!this.room && !this.room.visited && this.room.quiet; }
  get playing(): boolean { return !!this.room?.playing; }
  /** What the SDK closes the room by, not the time itself: that is Room.unused. The lobby of a visit knows how long it is there, and its pages would come back at once by themselves. */
  get idle(): number {
    const { room } = this;
    if (!room || room.visited) return 0;
    return room.sim && room.sim.phase !== 'over' ? Math.max(0, room.unused - LONGER * 60 * 60) : room.unused;
  }
}
