# The look of the interface

The drawn game goes on in its menus: dark ink around flat colours, everything straight, on one grid. `src/look/basics.css` has every
value, `src/look/parts.css` every part once. The gallery (Dev menu, or `#parts` behind the address) shows all of them in
all their states and both languages next to each other, made by the functions the game itself uses: `src/look/gallery.ts`. A new part or state gets its line there.
`hud.css`, `shop.css` and `shop-phone.css` say where the parts stand and hold what only exists there.

## Colours mean one thing each

| Name | Only for |
| --- | --- |
| `--coin` | coins and prices |
| `--better`, `--better-row`, `--better-fill` | better, can be made better now, go on |
| `--worse`, `--worse-row` | worse, too expensive, given up |
| `--life`, `--heal` | health, and what healing would bring |
| `--c` | what belongs to a player, and what they have selected |

Colour is never the only sign: better and worse have an arrow, what can be made better has the step it would take, what is locked a lock.

## Lines, spaces and corners

- **Ink** (`--thick`, `--heavy`) goes around what is an object: portraits, keys, buttons, tiles of the HUD, bars, and around whatever is selected.
- **A thin line** separates entries of a list and parts of a column. No gap, no box around each entry.
- A box never lies inside a box. Columns stand next to each other with only a line between them, lists use the whole width.
- Pictures are as large as their row.

## Selected, pressed

What is selected has its first line filled with the colour of the player and a frame of the same. Everything below stays dark, so better and worse
keep their colours for the red and the green player as well. What is pressed goes down by two pixels, and nothing moves for people who do not want that.

## Not here

Coloured stripes on boxes, glows, glass, gradients, tilted things, labels like pills, shadows on what moves.

## Letters

Rowdies for headlines, names and the large numbers of the HUD, Gabarito for everything else, see `tools/fonts/`. `--small` is the smallest size.
