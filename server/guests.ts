/** Who belongs to a visit from the lobby of Couchgames, see "A visit" and `start` in docs/platform.md of couchgames-gg/couchgames. No network in here. */
import type { ErrorCode, Guest, GuestList, Visit } from '../src/net/protocol';

/** So many different people in one visit. Their keys count for as long as the room is there. */
export const MOST_KNOWN = 64;

export interface SavedGuests {
  keys: [string, string][];
  list: GuestList;
}

export class Guests {
  /** Of everybody who ever sat here: an id belongs to the first key that came with it */
  private readonly keys = new Map<string, string>();
  /** The newest list of the lobby that a device has brought. They do it at different times. */
  private list: GuestList = { revision: -1, host: '', people: [] };

  get host(): string { return this.list.host; }
  has(id: string): boolean { return this.list.people.includes(id); }

  save(): SavedGuests {
    return { keys: Array.from(this.keys), list: { revision: this.list.revision, host: this.list.host, people: [...this.list.people] } };
  }
  static restore(saved: SavedGuests): Guests {
    const g = new Guests();
    for (const [id, key] of saved.keys) g.keys.set(id, key);
    g.list = { revision: saved.list.revision, host: saved.list.host, people: [...saved.list.people] };
    return g;
  }

  /** Who of them gets a place, or why nobody does. sitting: who has one now. news: this was the newest list. */
  admit({ seats: all, group }: Visit, sitting: readonly string[]): { seats: Guest[]; news: boolean } | ErrorCode {
    const { keys, list } = this;
    if (all.some((s) => (keys.get(s.id) ?? s.key) !== s.key)) return 'taken';
    // Whoever left while this device had an older list does not come back with it. They sit down with its next one.
    const seats = group.revision < list.revision ? all.filter((s) => this.has(s.id)) : all;
    if (!seats.length) return 'lost';
    if (keys.size + seats.filter((s) => !keys.has(s.id)).length > MOST_KNOWN) return 'full';
    // A list only counts from somebody who has been here before and stands in the one before it, as long as there is such a person
    const trusted = seats.some((s) => keys.has(s.id) && this.has(s.id)) || !sitting.some((id) => this.has(id));
    const news = group.revision > list.revision && trusted && seats.every((s) => group.people.includes(s.id));
    if (news) this.list = group;
    for (const s of seats) keys.set(s.id, s.key);
    return { seats, news };
  }
}
