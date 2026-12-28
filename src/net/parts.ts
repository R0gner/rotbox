/** One message of the connection holds 16 KB. Hardly anything of ours is longer, and what is goes in parts, one after the other. */
import { LONGEST } from 'couchgames-sdk/net';

type Data = string | Uint8Array<ArrayBuffer>;
/** What comes before the parts, with their number. Everything else that is text is JSON. */
const TEXT = 'text ', BYTES = 'bytes ';
const encoder = new TextEncoder(), decoder = new TextDecoder();

export function split(data: Data): Data[] {
  // A character has three bytes at most
  if (data.length * (typeof data === 'string' ? 3 : 1) <= LONGEST) return [data];
  const all = typeof data === 'string' ? encoder.encode(data) : data, parts: Data[] = [];
  if (all.length <= LONGEST) return [data];
  for (let at = 0; at < all.length; at += LONGEST) parts.push(all.slice(at, at + LONGEST));
  return [(typeof data === 'string' ? TEXT : BYTES) + parts.length, ...parts];
}

/** Puts them together again. Only for what arrives reliably, everything else is always whole. */
export class Parts {
  private missing = 0;
  private text = false;
  private all: Uint8Array[] = [];

  /** null: there is more to come */
  add(data: Data): Data | null {
    if (typeof data === 'string') {
      const kind = [TEXT, BYTES].find((k) => data.startsWith(k));
      if (!kind) return data;
      this.missing = Number(data.slice(kind.length));
      this.text = kind === TEXT;
      this.all = [];
      return null;
    }
    if (!this.missing) return data;
    this.all.push(data);
    if (--this.missing) return null;
    const whole = new Uint8Array(this.all.reduce((sum, p) => sum + p.length, 0));
    let at = 0;
    for (const p of this.all) { whole.set(p, at); at += p.length; }
    this.all = [];
    return this.text ? decoder.decode(whole) : whole;
  }
  /** Whoever has sent the rest does not send any more */
  clear(): void { this.missing = 0; this.all = []; }
}
