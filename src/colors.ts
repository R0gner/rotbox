/** The colours of the players, by player id. Everybody reads them from here in the moment they draw. */
const USUAL = ['#4aa8ff', '#ff6b57', '#5fd66b', '#ffc845', '#ff8fd0', '#a8fff5'] as const;
/** For whoever finds none of them free, because somebody out of the lobby has one that is close to two of these */
const MORE = ['#be8c00', '#00e6be'] as const;
export const PLAYER_CSS: string[] = [...USUAL];
export const PLAYER_COLORS: number[] = USUAL.map((c) => parseInt(c.slice(1), 16));

type Rgb = readonly [number, number, number];
const rgb = (c: string): Rgb => { const n = parseInt(c.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
const css = (c: Rgb) => `#${c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`;
/** 0 to 1, as bright as it looks */
const brightness = (c: Rgb): number => { const [r, g, b] = c.map((v) => (v / 255) ** 2.2) as unknown as Rgb; return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
/** Names stand on dark cards, and figures walk over a dark field: as bright as the usual colours are at least */
const BRIGHT = 0.3;
/** Two colours closer than this look like the same one */
const APART = 110;

/** The same colour, only so bright that it can be read. The colours of the lobby are made for a white page. */
export function readable(color: string): string {
  let now = rgb(color);
  const peak = Math.max(...now);
  // First as strong as it gets, then towards white
  if (brightness(now) < BRIGHT && peak > 0) now = now.map((v) => (v * Math.min(255, peak * 1.6)) / peak) as unknown as Rgb;
  while (brightness(now) < BRIGHT) now = now.map((v) => v + (255 - v) * 0.06) as unknown as Rgb;
  return css(now);
}
const near = (a: string, b: string): boolean => { const [p, q] = [rgb(a), rgb(b)]; return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) < APART; };

/** wanted: the colour of a person by player id, undefined for bots and for whoever has none of their own. They get one that nobody else has. */
export function paint(wanted: readonly (string | undefined)[]): void {
  const people = USUAL.map((_, i) => (wanted[i] ? readable(wanted[i]) : null)), taken = people.filter((c) => c !== null);
  USUAL.forEach((own, i) => {
    const free = (c: string) => !taken.some((x) => near(x, c)), color = people[i] ?? (free(own) ? own : [...USUAL, ...MORE].find(free) ?? own);
    if (!people[i]) taken.push(color);
    PLAYER_CSS[i] = color;
    PLAYER_COLORS[i] = parseInt(color.slice(1), 16);
  });
}
