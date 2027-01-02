/**
 * What a look keeps in mind from one picture to the next, by the number of a player or a thing. Every renderer has its own: the previews
 * in the shop have the same numbers as the game and another time, and so has the next game of the picture check.
 */
import type { Renderer } from './renderer';

export function memory<T>(): (r: Renderer) => Map<number, T> {
  const all = new WeakMap<Renderer, Map<number, T>>();
  return (r) => {
    let own = all.get(r);
    if (!own) all.set(r, (own = new Map()));
    return own;
  };
}
