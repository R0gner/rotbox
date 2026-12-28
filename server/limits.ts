/** What one address may have. No network and no clock in here. Couchgames has the same rules. */

/** Everybody behind one router is one address. With IPv6 every device has several of its own, the first half is what a household has. */
export function household(address: string): string {
  const plain = address.replace(/^::ffff:(?=\d+\.)/i, '').toLowerCase();
  if (!plain.includes(':')) return plain;
  const [head = '', tail] = plain.split('%')[0]!.split('::'), left = head ? head.split(':') : [], right = tail ? tail.split(':') : [];
  const all = tail === undefined ? left : [...left, ...Array.from({ length: Math.max(0, 8 - left.length - right.length) }, () => '0'), ...right];
  return all.slice(0, 4).map((p) => p.replace(/^0+(?=.)/, '')).join(':');
}

const OWN = /^(127|10|192\.168|169\.254|172\.(1[6-9]|2\d|3[01]))\.|^0:0:0:0$|^f[cd]|^fe[89ab]/;
/** Whose limits these are. Nobody's in the own network: tests and tools come from there, and everybody if the proxy cannot tell them apart. */
export const limited = (home: string): string => (OWN.test(home) ? '' : home);

const TRIES = 30, TRIES_MS = 10 * 60_000;
/** Codes that do not exist, by address. Every wrong code counts once, however often it comes. */
export class WrongCodes {
  private readonly all = new Map<string, Map<string, number>>();

  /** So many different ones were wrong lately that not even a right one is looked at */
  tooMany(address: string, now: number): boolean { return this.recent(address, now) >= TRIES; }
  add(address: string, code: string, now: number): void {
    if (!address) return;
    const codes = this.all.get(address) ?? new Map<string, number>();
    codes.set(code, now);
    this.all.set(address, codes);
  }
  private recent(address: string, now: number): number {
    const codes = this.all.get(address);
    if (!codes) return 0;
    for (const [code, at] of codes) if (now - at >= TRIES_MS) codes.delete(code);
    if (!codes.size) this.all.delete(address);
    return codes.size;
  }
  /** Now and then: forgets the addresses that nothing has come from for long */
  tidy(now: number): void { for (const address of [...this.all.keys()]) this.recent(address, now); }
  get size(): number { return this.all.size; }
}

export interface Owned {
  /** For how long nobody has been connected, 0 while somebody is */
  readonly emptyFor: number;
  /** Somebody is connected */
  readonly connected: boolean;
}
/** So many rooms can be open at the same time from one address */
export const MOST_OWN = 5;
/** Who has opened which room */
export class Owners {
  private readonly of = new WeakMap<Owned, string>();
  private readonly all: readonly Map<string, Owned>[];
  /** All kinds of rooms count together */
  constructor(...all: Map<string, any>[]) { this.all = all; }

  /**
   * Whether this address may open one more. The one that was left longest ago makes room for it, so nobody who begins anew again
   * and again notices anything. Only what somebody is in stays.
   */
  room(address: string): boolean {
    if (!address) return true;
    const mine = this.all.flatMap((rooms) => [...rooms].filter(([, one]) => this.of.get(one) === address).map(([name, one]) => ({ rooms, name, one })));
    if (mine.length < MOST_OWN) return true;
    const left = mine.filter(({ one }) => !one.connected).sort((a, b) => b.one.emptyFor - a.one.emptyFor)[0];
    return !!left && left.rooms.delete(left.name);
  }
  add(address: string, one: Owned): void { this.of.set(one, address); }
  /** The same room goes on as another one */
  pass(from: Owned, to: Owned): void { this.of.set(to, this.of.get(from) ?? ''); }
}
