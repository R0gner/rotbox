# Icon style

Every picture in the interface is an SVG drawn for this game. No emojis, no icon fonts, no pictures from elsewhere, no generated bitmaps.
There are three families:

| Family | For | File | How it is made |
|---|---|---|---|
| Things | characters, weapons, abilities, items, passives, enemies, coins, ammunition | `src/icons/<kind>-<id>.svg`, a level with a form of its own `src/icons/<kind>-<id>-<level>.svg`, a second form `src/icons/weapon-<id>-<level>b.svg` | drawn in code with the kit in `tools/icons` |
| Flags | the languages of the interface, in the outline of the things | `src/icons/flag-<language>.svg` | drawn with the same kit |
| Signs | arrows, check marks, play, copy and other marks on buttons and in lines of text | `src/icons/ui-<id>.svg` | written by hand |

The id is the one from `src/sim/content.ts`. A test fails when something in there has no icon.

## Things

The rules live in `tools/icons/kit.py`, so that they cannot drift apart. What it does by itself: outlines, colour ramps, direction of
the light, clipping, centring and size. What remains is up to the drawing:

- **One look.** A chunky toy with a sense of humour, seen in a grim place. Bold shapes, fat outline, flat colours with hard edges.
- **Grid** 128 x 128, the longest side fills 90 %. Line weights stay the same however much a drawing is scaled.
- **Outline** one near-black colour. `LINE` for parts, about 3 for small parts, `DETAIL` for folds, cracks and grooves.
- **Light** from the top left. Per volume: base, one core shadow with a hard edge at the bottom right (`lo`), one or two highlights near the upper left edge (`hi`).
- **Colours** only the ramps in `RAMP`, each with highlight (`'red+'`), base (`'red'`) and shadow (`'red-'`). No gradients, filters, transparency or text.
- **Colours with a meaning** `soul`: soul fire, souls and the eyes of the undead, a cold green as in the game. `green`: poison, plants, medicine. `violet`: magic and robes. `zombie`: their skin.
- **View** things from the side or the front. Long things lie diagonally with the business end at the top right, standing things are tilted by 3 to 5 degrees.
- **Proportions** the part that names the thing is much too big: the barrel of the bat, the teeth of the saw, the eye of the turret.
- **Characters** a box head on the same bust, from the front, with one feature that nobody else has and that shows in the silhouette. The expression says who it is.
- **Abilities** show what happens: a figure or an object in motion, or the effect itself, never an abstract symbol.
- **Passives** are a badge: the motif sits on a round, dark disc (`gun`) with a thick rim, so that they are not mistaken for abilities. The class `Badge` in `drawings/passives.py` draws it. Most of the rim stays visible.
- **One joke or trace of use** per icon, never needed to recognise it: a plaster on the clover, a fly on the steak.
- **Small parts** anything thinner than about 6 units is swallowed by the outline. Dark parts need something light next to them, because the menus are dark.
- **Tell apart** no two icons may be mistaken for each other at 24 px. Compare with the whole family, not only with the own drawing.

### Every size counts

The same file is shown between 14 px in a line and 96 px in the catalog, and may never look like mud. 24 px decides. At 14 px, colour and
silhouette have to be enough; ammunition is shown there all the time, so it gets two or three colours and nothing else.

The place where an icon is used sets its size with `--icon` in the style sheet. Signs are as high as the text.

### A new icon, step by step

1. Name the one feature that has to survive at 24 px, and look at what the thing looks like on the field (`src/render`).
2. Add a function to the module that fits in `tools/icons/drawings`, with `@icon('<kind>-<id>')`. It returns an `Icon`.
3. Draw the three to six big parts, back to front. Look at the black silhouette and at 24 px. Fix proportions first.
4. Only then add shadow, light and details. If a detail makes 24 px restless, it goes.
5. Compare with the whole set (`--row`): same weight, no twin.
6. Write the file with `build.py`. It should stay below 9 KB. Commit drawing and SVG together, and never edit the SVG by hand.

What the kit offers:

| For | Use |
|---|---|
| Shapes (path strings) | `poly`, `box`, `ell`, `blob` (smooth outline), `tube` (limb of varying width), `sweep` (motion streak), `star` (star, burst), `cross` (medicine), `FLAME`, `HEART` |
| Volumes | `k.part(shape, ramp, lo=, hi=)`, `k.limb(path, width, ramp)` |
| On the last volume, clipped | `k.on(shape, colour)`, `k.lo(shape)`, `k.hi(shape)`, `k.line(path, colour, width, clip=True)`. Without `clip` a line is free. A line without length is a dot |
| Place, turn, mirror | `with k.at(x, y, angle, sx, sy):` line weights stay the same |
| Finished motifs | `flame` (with `FIRE` or `SOULFIRE`), `cartridge` |

A helper that a second module needs moves into the kit.

```bash
python3 -m venv .venv-icons && .venv-icons/bin/pip install -r tools/icons/requirements.txt   # once, plus Google Chrome for the preview
.venv-icons/bin/python tools/icons/look.py /tmp/look.png melee:bat     # judge: large, silhouette, 48, 24 and 14 px, 24 px magnified
.venv-icons/bin/python tools/icons/look.py /tmp/row.png --row          # compare the whole set
.venv-icons/bin/python tools/icons/build.py melee:bat                  # write src/icons/weapon-bat.svg
```

The finished SVG has only plain paths: no ids, CSS, transforms, clip paths or fonts. The tools are not needed for building the game.

## Signs

- `viewBox="0 0 24 24"`, one colour: `currentColor`. They take on the colour of the text around them.
- Filled shapes or strokes of 3 with round ends and joins. Nothing thinner than 2, nothing smaller than 2.
- A new sign also goes into `SIGNS` in `src/icons.ts`.
- They must be clear at 12 px, so one shape, two at most. `look.py` does not show them: check them at 14 and 12 px in the page itself.
