/** What the server believes of a room that a page computes. It only knows what that page says. No network and no clock in here. */
import { IDLE_SECONDS } from './room';

/** So many of the people who were in the room can come back with their token, those who came last */
export const MOST_TOKENS = 32;
export class Tokens {
  private readonly all = new Set<string>();
  add(token: string): void {
    this.all.delete(token);
    this.all.add(token);
    if (this.all.size > MOST_TOKENS) this.all.delete(this.all.values().next().value!);
  }
  has(token: string): boolean { return this.all.has(token); }
}

/**
 * Whether somebody is playing in there, see Room.playing. The page says so with every state that it sends. It counts for as
 * long as a person may do nothing in a room of the server, measured here: the time of a page in the background stands still.
 */
export class Claim {
  private until = -Infinity;
  say(playing: boolean, now: number): void { this.until = playing ? now + IDLE_SECONDS * 1000 : -Infinity; }
  counts(now: number): boolean { return now <= this.until; }
}

/** The largest message of each kind of connection in bytes. Only whoever computes a room has a state to send, the others say short things. */
export const LARGEST = { none: 8_192, server: 8_192, peer: 32_768, host: 640 * 1024 } as const;
