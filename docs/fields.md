# Fields

A field is a **theme and a seed** (`Field` in `src/sim/fields/index.ts`), nothing else. These two are saved and sent, and everybody makes the same field out of them. Themes so far: the yard, the graveyard, the supermarket, the forest and the underground. What they are for: issue #209.

## What is always true

- **A row of chance of its own.** A theme draws only from `site.rng`, which begins with the seed, never from `sim.rng`. The same seed is the same field on every device and in every later version, so **a theme that is out is never changed**: a saved game would stand on another field. `tests/unit/fields.test.ts` has a digest of the yard.
- **It ends.** Every loop in a theme has a largest number of tries. `buildField()` begins again up to 40 times if `isGood()` (`src/sim/fields/check.ts`) says no, and then takes an empty field, which is always a good one. A seed comes from a saved game or from another page, so anybody could have written it.
- **Good** means: every free tile can be reached, none of them has only one way in, nothing stands in the middle (people start there), and there is room for the supply drop, the generator, eggs and poles. A thousand seeds of every theme are tested.
- **Large bosses.** The widest one is 92, a tile is 50. In the yard one tile between two obstacles is enough, as it always was: bosses go around. Every other theme says `wide: true`: gaps of two tiles between things, or none at all, and `narrow()` checks it.

## Tall and low

`GameMap.solid` has 0, `TALL` or `LOW`. Nobody walks through either, and everything flies over what is low: bullets, grenades, acid, looks. So there are two questions, and a new rule has to ask the right one:

- **Somebody stands or walks:** `isSolid()`, `collide()`, and `way()` for a straight line.
- **Something flies, hits or sees:** `stops()`, and `lineOfSight()` for a straight line.

Zombies who see somebody over a stone walk around it, and big ones do not charge at it. Bots with a blade do the same. Whoever is in the air gets over it, on the wire, in a hop or thrown by a spring plate (`glide()` in `src/sim/flight.ts`), and in a dash or a roll, which last until there is ground again (`clearLow()`). Nobody comes down on it. The dog jumps over it and the raised dead climb over it (`collide(…, true)`): whoever follows prey in a straight line would waver between two ways otherwise. In the yard nothing is low, and both questions have the same answer.

A tile says nothing about looks: `Prop.kind` does, and `Prop.low`.

## Which theme

A player reads "map" everywhere, here and in the code it is a field. On the page before a run stands "Map": random (`theme: 'mixed'`, the usual one) or one of the themes, and next to it "New map", see "After a wave". Both are `MatchSettings`: the device remembers them, online they are settings of the room, and a run keeps its own in `sim.theme` and `sim.fields`. With a certain theme every new field is another one of the same.

With `theme: 'mixed'` `themeAt()` draws the themes from the seed of the run: every theme once before one comes again, never the same twice in a row. How long it stays in one is in `STAY`: the five waves up to a boss with a new field after every boss, two or three waves with a new one after every wave. So it is the same for everybody and after loading. With the same field for the whole run it is the theme of the first wave. The arena is always in the yard, its fair places are looked for there. `?theme=graveyard` does the same as choosing it, for a game at one screen, and nothing remembers it.

When the next wave is on another field (`sim.movesAfter()`), the shop says where, and shows a plan of it where there is room and little is announced (`src/fieldplan.ts`). On the same field it says neither.

## The graveyard

Four quarters with rows of stones, two wide avenues between them, a crypt in two of the quarters, dead trees. Nearly everything is low: one shoots over it, and everybody has to walk around it. A fence from one row to the next closes the lane between them. `CLIMB` of a wave comes out of the open graves (`Site.exits`), never close to somebody.

## The supermarket

Two halves with long shelves, a wide aisle between them, tills in front and a store room at the back. The shelves stand along the aisles or across them, and the tills are on either side. Along an aisle one sees far, across it not at all. A quarter of them are freezers, and those are low, like the tills and what is on offer in the middle.

**Shelves fall over** (`Prop.tips`, `src/sim/fields/shelves.ts`, numbers in `SHELF`): an explosion of some size beside one tips it away from there, and the zombies on the other side are hurt and lie there for a moment. Nobody who plays is hurt. It stays in its place, so no way opens or closes, but it is low from then on. Which ones lie there, and on which side, is one number, `GameMap.tipped`, with two bits for each of at most `MOST_TIPS`: it is saved and in every snapshot. In the next wave all of them stand again.

Any theme can have something like that: `tips: true` in the rules, and `tip()` in its look. What falls over is in neither of the two large pictures, it has a small one of its own (`src/render/tips.ts`).

## The forest

Trees in groups of up to eight, a hut or two, logs and rocks that are low. There are no straight lines, so one sees zombies late. A creek runs from edge to edge, left or right of the middle, with three fords.

**Water** (`Site.wet`, `GameMap.wades()`, `WADE`) is flat: nothing stands in its way, but whoever walks in it is slower, people, zombies and companions alike, large bosses half as much. Whoever flies, dashes or rolls is not, and neither is anybody on a ford. It comes out of the seed like everything else, so nothing of it is saved or sent. Zombies do not look for a way around it. Any theme can have water.

## The underground

Three platforms and two tracks between them. The barriers along the tracks are low: one shoots over them, but only gets across at three crossings each. Pillars, stairs and kiosks stand on the platforms. It is the darkest field, so its floor is the calmest one.

**Trains** (`Site.tracks`, `src/sim/fields/trains.ts`, numbers in `TRAIN`) pass every 22 seconds, first on one track, then on the other. Red lamps along the track, a light on the rails and a gong announce each of them three seconds before. Whoever is on the track then is hit: zombies mostly die, bosses lose a tenth, people lose two fifths of their health and are thrown out of the way, structures break. Whoever flies or rolls is not hit. Computer players leave the track in time, zombies do not.

When and from where one comes is worked out from the seed and `Sim.rail`, the seconds since the wave began. That is the only number saved and sent. The picture of it is in `src/render/trains.ts`. Any theme can have tracks.

## After a wave

"New map" on the page before a run is `fields`:

- `'boss'`, "after every boss", is the usual one: one theme and one seed for wave 1 to 5, the next ones for 6 to 10, and so on without an end.
- `'new'`, "after every wave".
- `'same'`, "never".

A run keeps what it began with, also when it is saved or computed somewhere else. What a device remembers of its last choice is read by `fromDevice()` in `src/setup.ts`.

When the next wave is on another field, `moveOn()` in `src/sim/fields/move.ts` changes it as soon as the shop opens, after the coins were counted:

- Everybody stands in a circle in the middle, like at the beginning, and so does whoever walks by themselves (the dog). The raised dead do not last from wave to wave anyway.
- Turrets, spring plates, walls, poles and powder kegs stay behind, and whoever has built them has as many uses on top in the next wave, with nothing to wait for. Between `moveOn()` and `startWave()` that number is in `p.stock`, then it is a wait below zero in `p.abilityCd`. Placing them anew teaches nothing. Spike traps last only for seconds and are full in every wave.
- Barrels, fire, tar, the dead, shots and fuses are gone. `startWave()` brings new barrels.
- The seed of the next one comes from `sim.rng`, so a run with the same seed has the same fields.

Between two waves on the same field, in the arena, in the lab and behind the menus nothing of this happens. The arena keeps one field for all rounds: no generator is the same from every corner, and `startSpots()` looks for fair places on the field there is.

Saves from before have a list of obstacles and no seed. They keep it (`GameMap.rebuild()`), and mostly the seed of their run turns out to be the one of their field (`GameMap.recognise()`).

Online the theme and the seed are in every snapshot: whoever was away while the field changed has the right one with the next picture. `dispatch()` in `src/net/client.ts` takes it over in the moment it is shown.

The next field is painted while the shop is open, about 3 ms in every picture, and shown when the shop covers everything (`follows()` in `src/render/renderer.ts`). Whoever is quicker than that gets it at once.

## How to add a theme

1. `src/sim/fields/<theme>.ts`: a `Theme` with `build(site)`. `site.hasRoom()` and `site.put()` keep the rules above, `site.lamps` are the lights. `low: true` for what one shoots over. One line in `THEMES` in `index.ts`, **at the end**: its place is what is sent. Runs that are saved go on with the new list, so their next theme may be another one.
2. `src/render/fields/<theme>.ts`: `Paints` with `ground`, `props` and the colours of the `plan` in the shop, one line in `LOOKS`, and one in `t.shop.where` and `t.setup.maps` of every language. What one walks over has no ink around it. Say `yield` after every millisecond or so of painting. What all of them need is in `tools.ts`: `standing()` paints each obstacle by its kind, `shade()` its shadow, `edge()` what is around the field.
3. `npm run field -- 'theme=<theme>&seed=2&near' 'theme=<theme>&seed=2'` makes pictures of it with four people and a hundred zombies, one as in the game and one of the whole field. People, zombies and coins have to stand out on it. With `--contrast` it measures how far coins, bullets, zombies and people are from the floor in the light: coins 43 in the yard, 37 in the graveyard, 36 in the supermarket, 42 in the forest, 44 in the underground, and below 35 one looks for them. Zombies are between 45 and 50, people between 48 and 59.
4. `tests/unit/fields.test.ts` tests it by itself, `-u` adds its digest. A game for the picture check goes into `tests/plays/`.
5. Balance, each against the yard of `main` and within about two waves: one player with `npm run measure -- --runs 800 --skills hard --theme <theme> --compare`, and teams with `npm run measure -- --runs 200 --team 4 --difficulty hard --skills normal --theme <theme> --compare`. Runs are stopped after wave 40, and good bots in a team nearly all get there, which hides a difference: the report says how many were stopped (`stopped after 40`), and that number belongs next to every result.
