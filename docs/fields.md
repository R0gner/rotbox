# Fields

A field is a **theme and a seed** (`Field` in `src/sim/fields/index.ts`), nothing else. These two are saved and sent, and everybody makes the same field out of them. Themes so far: the yard. The next ones and what they are for: issue #209.

## What is always true

- **A row of chance of its own.** A theme draws only from `site.rng`, which begins with the seed, never from `sim.rng`. The same seed is the same field on every device and in every later version, so **a theme that is out is never changed**: a saved game would stand on another field. `tests/unit/fields.test.ts` has a digest of the yard.
- **It ends.** Every loop in a theme has a largest number of tries. `buildField()` begins again up to 40 times if `isGood()` (`src/sim/fields/check.ts`) says no, and then takes an empty field, which is always a good one. A seed comes from a saved game or from another page, so anybody could have written it.
- **Good** means: every free tile can be reached, none of them has only one way in, nothing stands in the middle (people start there), and there is room for the supply drop, the generator, eggs and poles. A thousand seeds of every theme are tested.
- **Large bosses.** The widest one is 92, a tile is 50. In the yard one tile between two obstacles is enough, as it always was: bosses go around. A theme with rows of things needs gaps of two tiles between them, or none at all, otherwise a boss hangs in front of a gap that is open for everybody else.

## After a wave

With `fields: 'new'` (on the page before a run, "new after every wave") `moveOn()` in `src/sim/fields/move.ts` changes the field when the shop opens, after the coins were counted:

- Everybody stands in a circle in the middle, like at the beginning, and so does whoever walks by themselves (the dog). The raised dead do not last from wave to wave anyway.
- Turrets, spring plates, walls, poles and powder kegs stay behind, and whoever has built them has as many uses on top in the next wave, with nothing to wait for. Between `moveOn()` and `startWave()` that number is in `p.stock`, then it is a wait below zero in `p.abilityCd`. Placing them anew teaches nothing. Spike traps last only for seconds and are full in every wave.
- Barrels, fire, tar, the dead, shots and fuses are gone. `startWave()` brings new barrels.
- The seed of the next one comes from `sim.rng`, so a run with the same seed has the same fields.

With `fields: 'same'`, in the arena, in the lab and behind the menus nothing of this happens. The arena keeps one field for all rounds: no generator is the same from every corner, and `startSpots()` looks for fair places on the field there is.

Saves from before have a list of obstacles and no seed. They keep it (`GameMap.rebuild()`), and mostly the seed of their run turns out to be the one of their field (`GameMap.recognise()`).

Online the theme and the seed are in every snapshot: whoever was away while the field changed has the right one with the next picture. `dispatch()` in `src/net/client.ts` takes it over in the moment it is shown.

The next field is painted while the shop is open, about 3 ms in every picture, and shown when the shop covers everything (`follows()` in `src/render/renderer.ts`). Whoever is quicker than that gets it at once.

## How to add a theme

1. `src/sim/fields/<theme>.ts`: a `Theme` with `build(site)`. `site.hasRoom()` and `site.put()` keep the rules above, `site.lamps` are the lights. One line in `THEMES` in `index.ts`, **at the end**: its place is what is sent.
2. `src/render/fields/<theme>.ts`: `Paints` with `ground` and `props`, and one line in `LOOKS`. Say `yield` after every millisecond or so of painting. What all of them need is in `tools.ts`.
3. `tests/unit/fields.test.ts` tests it by itself. Add a digest.
4. `npm run measure -- --runs 800 --field new` plays it: no theme makes a run much easier or harder.
