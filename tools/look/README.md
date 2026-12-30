# Look samples

Directions for a look of the menus, for [issue #146](https://github.com/R0gner/rotbox/issues/146). Pictures to choose from: the game does not use any of this.

## Third round: h, j, k

The middle between `a` ("Ink and toy") and `e` ("Today with a character of its own"): straight and easy to survey, and at the same glance clearly this drawn game. Six players next to each other on 1920 x 1080 decide.

`facts3.js` holds the shared content of all six pages (`MENU`, `CHOICE`, `PLAYERS`, `SHOP2`, `ALONE`, `FIGHT6`, `COLORS`, `SHOP`, `SHEET`) without any looks. Each direction brings its own page at `tools/look/<look>/index.html?page=<page>` with its own style sheet and script, and sets `document.body.dataset.ready = '1'` once fonts and images are loaded.

```bash
node tools/look/shoot.mjs --assets <folder> --out <folder> --look h,j,k --page menu,choice6,shop6,shop2,fight6,phone
```

The same checks as in the second round run on every page: cut off text, elements outside of the window, rows running into each other, letters below 13 px (12 px on the phone), texts lying on each other, buttons below 44 px on the phone, and contrast below 4.5:1 on flat colours.

## Second round: d to g

Dense, straight, close to the look of today. The shop with four players at 1920 x 1080 decides. One meaning for each colour: green is better or can be upgraded, red is health, worse or too expensive, yellow is coins and prices only, the colour of a player is what is theirs and what they have selected.

| | Arrangement | What is its own | Font |
|---|---|---|---|
| `d` Today, in order | columns as today, exact values in the gap in the middle | nothing, only cleaned up | Encode Sans |
| `e` Today with a character of its own | as `d` | front side of the crates, ribs of the containers, ring and triangle of the players | Asap |
| `f` Equipment | a grid of slots, everything exact in one place below | also shows for which of my things something is good | Archivo |
| `g` The sheet | a corner of the screen for each player | all own values always visible, the selection writes its change into them | IBM Plex Sans Condensed |

`facts.js` has texts and numbers from the game, `pieces.js` the pieces and pages, `tight.css` places, spaces and sizes. A skin (`d.js` to `g.js`) may bring its own arrangement of the shop. Rerolling is on the right trigger here, as the left button goes back.

## First round: a to c

Not chosen: too playful, too large, too little text.

| | Made of | Selected | Health |
|---|---|---|---|
| `a` Ink and toy | fat ink outline, flat plastic pieces with a hard side | lifted, filled with the colour of the player | the face loses its colour from the top |
| `b` Road and barrier | enamelled signs on posts, paint on asphalt, red and white for closed | white in the headlights | a striped barrier that breaks off |
| `c` Supply crate | paper tags with a stub to tear off, stencil on metal | a fresh white tag, pulled out | a bag of blood |

`content.js` has the pages and texts of the first round, the same for all three. `base.css` has places, one scale of spaces and the sizes of letters. Each direction is one style sheet with its variables at the top, and a small skin (`a.js`, `b.js`, `c.js`) that draws the wave, the health and the boss.

```bash
node tools/look/shoot.mjs --assets <folder> --out <folder> --look d,e,f,g --page shop4,shop1,choice,fight,phone,parts
node tools/look/shoot.mjs --assets <folder> --out <folder> --look a,b,c --page shop,choice,fight,parts,phone
```

For the second round it also finds letters below 13 px (12 on the phone) and texts that lie on each other. The tool also names text that is cut off or runs out of its box, contrast below 4.5:1 on flat colours, and buttons below 44 px on the phone. It does not check text on the picture of the field or the numbers on the tiles of the weapons.

## What belongs into the assets folder

Not in the repository: `field.png` (the field in a fight with four players, 1920 x 1080, without HUD), `field6.png` (the field in a fight with six players and a boss, 1920 x 1080, without HUD), `shot.png` and `push.png` (a frame of the previews `pistol 2` and its second form), and these fonts. All of them have the SIL Open Font License 1.1.

| File | Font | Source |
|---|---|---|
| `Rowdies.ttf` | Rowdies Bold (a) | https://github.com/google/fonts/tree/main/ofl/rowdies |
| `Gabarito.ttf` | Gabarito, variable (a) | https://github.com/google/fonts/tree/main/ofl/gabarito |
| `DINish-Medium.ttf`, `-Bold`, `-Heavy` | DINish (b) | https://github.com/playbeing/dinish |
| `Stardos.ttf` | Stardos Stencil Bold (c) | https://github.com/google/fonts/tree/main/ofl/stardosstencil |
| `SofiaSemi.ttf` | Sofia Sans Semi Condensed, variable (c) | https://github.com/google/fonts/tree/main/ofl/sofiasanssemicondensed |
| `EncodeSans.ttf` | Encode Sans, variable (d) | https://github.com/google/fonts/tree/main/ofl/encodesans |
| `Asap.ttf` | Asap, variable (e) | https://github.com/google/fonts/tree/main/ofl/asap |
| `Archivo.ttf` | Archivo, variable (f) | https://github.com/google/fonts/tree/main/ofl/archivo |
| `Plex-500.ttf`, `-600`, `-700` | IBM Plex Sans Condensed Medium, SemiBold, Bold (g) | https://github.com/google/fonts/tree/main/ofl/ibmplexsanscondensed |
