# Look samples

Three directions for a look of the menus, for [issue #146](https://github.com/R0gner/rotbox/issues/146). Pictures to choose from: the game does not use any of this.

| | Made of | Selected | Health |
|---|---|---|---|
| `a` Ink and toy | fat ink outline, flat plastic pieces with a hard side | lifted, filled with the colour of the player | the face loses its colour from the top |
| `b` Road and barrier | enamelled signs on posts, paint on asphalt, red and white for closed | white in the headlights | a striped barrier that breaks off |
| `c` Supply crate | paper tags with a stub to tear off, stencil on metal | a fresh white tag, pulled out | a bag of blood |

`content.js` has the pages and texts, the same for all. `base.css` has places, one scale of spaces and the sizes of letters. Each direction is one style sheet with its variables at the top, and a small skin (`a.js`, `b.js`, `c.js`) that draws the wave, the health and the boss.

```bash
node tools/look/shoot.mjs --assets <folder> --out <folder> --look a,b,c --page shop,choice,fight,parts,phone
```

The tool also names text that is cut off or runs out of its box, contrast below 4.5:1 on flat colours, and buttons below 44 px on the phone. It does not check text on the picture of the field or the numbers on the tiles of the weapons.

## What belongs into the assets folder

Not in the repository: `field.png` (the field in a fight, 1920 x 1080, without HUD), `shot.png` and `push.png` (a frame of the previews `pistol 2` and its second form), and these fonts. All of them have the SIL Open Font License 1.1.

| File | Font | Source |
|---|---|---|
| `Rowdies.ttf` | Rowdies Bold (a) | https://github.com/google/fonts/tree/main/ofl/rowdies |
| `Gabarito.ttf` | Gabarito, variable (a) | https://github.com/google/fonts/tree/main/ofl/gabarito |
| `DINish-Medium.ttf`, `-Bold`, `-Heavy` | DINish (b) | https://github.com/playbeing/dinish |
| `Stardos.ttf` | Stardos Stencil Bold (c) | https://github.com/google/fonts/tree/main/ofl/stardosstencil |
| `SofiaSemi.ttf` | Sofia Sans Semi Condensed, variable (c) | https://github.com/google/fonts/tree/main/ofl/sofiasanssemicondensed |
