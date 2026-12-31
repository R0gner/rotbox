/** The keys below the four pictures of a player: only while somebody may not know them yet. In a pause they are always there. */

/** So many seconds of a wave after something new has come to a place */
export const NEW_KEYS = 10;

export class KeyCaps {
  private readonly places = new Map<string, { what: string; since: number }>();
  /** place: whose and which one, what: what lies there and on which button, now: the time of the run */
  shown(place: string, what: string, now: number, firstWave: boolean): boolean {
    let p = this.places.get(place);
    // The clock of a new run begins at zero
    if (!p || p.what !== what || now < p.since) this.places.set(place, p = { what, since: now });
    return firstWave || now - p.since < NEW_KEYS;
  }
}
