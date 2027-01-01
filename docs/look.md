# The look of the interface

The drawn game goes on in its menus: dark ink around flat colours, everything straight, on one grid. `src/look/basics.css` has every
value, `src/look/parts.css` every part once. The gallery (Dev menu, or `#parts` behind the address) shows all of them in
all their states and both languages next to each other, made by the functions the game itself uses: `src/look/gallery.ts`. A new part or state gets its line there.
The other files say where the parts stand and hold what only exists there. No other style sheet exists, and none has a colour, size, space
or line of its own: `tests/unit/look.test.ts` finds them.

| File | What |
| --- | --- |
| `page.css` | the page, the column of a menu, lists, the main menu, the code of a room, notices, the pause of somebody else |
| `seats.css` | the choice of characters, the seats of the lobby, the keyboard on the screen |
| `hud.css` | what is seen during a wave |
| `shop.css`, `shop-phone.css` | the shop, and the shop for fingers |
| `waveend.css` | the band at the end of a wave, and how the panels of the shop come and leave |
| `levelup.css` | the moment in which something gets its next level |
| `over.css` | the end of a run or a match |
| `fingers.css`, `thumbs.css` | menus for fingers, and the controls on the field |
| `pads.css`, `soundlab.css`, `catalogue.css`, `lab.css`, `gallery.css` | the test of the controllers, the sound lab, the catalogue, the laboratory, the gallery |

## A menu

A menu is a column at the left (`.screen.side`, its width is `--side`), the field stays bright and visible next to it, and the HUD is gone as long as a menu is open. Only the pause ends above it, because
everything in the HUD can be asked about there.
Behind the menus two people show how it is done (`src/sim/demo/`). They are in the middle of what the column leaves free, a little closer than in a game, and always both in the picture:
`besideMenu()` in `src/main.ts` measures the column, `Renderer.stage` follows it.
Its list has the whole width of the column: a line for each entry, thin lines between them, the selected one filled. On phones and in narrow windows
the column is the whole window. What has a column for everybody (the choice of characters, the shop) uses the whole window everywhere, from edge to edge.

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

## Too expensive

Yellow is only a price that can be paid right now. Every other one is red, and never by its colour alone: what is missing stands in front of it ("12 short"),
the picture is half as strong and the name is grey. So it is with offers, first aid, new offers and the next level in the gear, which says in words what is missing.
Where there is no room for it next to a long name only the price is left, and the line above the buttons says how many coins are missing for what is selected. All of it is `.poor` in
`src/look/parts.css` and `priceFor()` in `src/markup.ts`, and it is worked out again for every picture, so it changes together with the coins.

## The way through the shop

Down goes one round through everything, as it stands there from top to bottom: first aid, new weapons, items, the own gear, and from its end to first aid again.
Up is the same way back. Right and left are only a short cut to the gear and back. The line before and after the selected one stay in sight.

## The end of a wave

One movement of about three seconds, `src/waveend.ts`. What flies hangs in the air for 0.28 seconds and a ring of light runs out from the last zombie. A light
band comes by with "Wave 7 survived", 1.55 seconds, after a boss and after the last wave a larger one, 1.8 seconds: people still walk around then, so it
comes low if somebody is high up, and whoever gets behind it is seen through it. The coins that come along fly
into the middle and turn there (`src/whirl.ts`), and when the shop opens they stream to the numbers of everybody, which count up as they
arrive (`src/purse.ts`). Meanwhile the panels come in from the edges in 0.42 seconds, and leave in 0.38. The shop listens once they stand, after
half a second, and only to what is pressed after that. Nothing of it is a rule: the simulation goes on as if it was not there. With
reduced motion there is only the band, which fades. A duel has the band with who has won, without coins.

## Held

Held is only what would take a choice away from somebody: beginning from the choice of characters, here and online, 0.6 seconds, all of it in `src/hold.ts`.
Ready in the shop looks the same but is quicker (0.4), it concerns one person and can be taken back. Everything else in a menu is a press.

- The key stands on the button itself with the word "hold" behind it, only while the button is selected and somebody here may begin. The line of hints does not say it once more.
- A bar in the colour of the letters, at a third of their strength, fills the button from the left, so it is seen on light and dark buttons. Letting go empties it.
- A short press begins nothing: the bar falls back and the key with its word shakes once, so everybody sees what is wanted.
- Only a new press counts. Whoever still holds the button from the page before has to let go first.
- The mouse and a finger only click, but not within half a second after the page or the button has appeared or moved.

There is one such entry on each of these pages, made with `begins()` in `src/main.ts`.

The screen at the end comes by itself while everybody is still firing. Its entries are ordinary ones, going on, playing again and other characters as well,
but they only count after 0.8 seconds (`LATE`), for every button, the mouse and fingers. Until then they are pale, and nothing moves or changes its size.

## Ready, where everybody chooses

The same rules as in all games of Couchgames (`docs/controls.md` over there), before a local game and in the lobby. Everybody is at their own card at the same time.

- The lower button makes ready and never changes the character, the left one takes it back. Only from there does going back lead out. Meanwhile left and right change nothing.
- The button for it stands next to the one for the details, with its key. Ready, a check mark takes the place of the key, the button and a frame around the card have the colour of the player, and the arrows are gone. Nothing moves and nothing changes its size. At another device only the button is seen, without a key.
- The button that begins says whom it waits for: one or two names, otherwise how many. Once all are ready anybody holds it, from their own card. Whoever was the last one, or is alone, just keeps holding the same press.
- Whoever leads has the cursor of the menu, for what counts for all and the bots: the host of the lobby, otherwise the first one at this screen. Ready themselves, they hold it once more to begin without waiting, and the line above the menu says for whom it would have. Online that is only the host.
- Nobody waits for a bot, or for somebody whose controller, phone or line is gone. What the leader changes takes nobody's ready away. Back from a run or from the title nobody is ready.
- It belongs to the person and not to the place. Here `chose` in `src/main.ts` has it, online the room (`Room.missing`), and a room that moves takes it along.
- A click or a tap on the button that begins makes ready first, and begins if that was the last one.

## Whose controller it is

After the page was loaded again the browser may number the controllers differently (`src/sorting.ts`). Only those whose controllers cannot be told apart are asked, one after the other, while the game stands still: portrait and name large, and one thing to do.

- Any button answers, apart from the cross and the upper one, which says that this person is not here. Nothing is held. It counts after 0.8 seconds (`LATE`), for every next person as well: they have to read first who is meant.
- Whoever has theirs already stands below, small. Going back on their controller, or the button for it, asks all of them again.
- The last one gets what is left. Whoever was left out just presses later.

## During a wave

The field comes first. A block of a player says what is needed while running, everything else is in the pause.

- Portrait, health with its number on the bar, coins, four pictures. The pictures are the largest thing there and stay so, what is around them is flat.
- Nothing is said twice: no name (portrait and colour, and it is above the figure), no maximum, no level, only what is left in the magazine.
- Keys stand below the pictures only while somebody may not know them (`src/keycaps.ts`): in the first wave, for ten seconds after something new has come to a place, and in the pause.
- Computer players and people at other devices are a portrait and a bar.
- The field shines through the ground. As soon as somebody who is played here, a boss, or something to fetch is behind a block or the bar of a boss, all of it fades to a quarter,
  and it comes back 0.3 seconds after they are out (`src/behind.ts`). Little health and little ammunition do not fade.
- A boss has one bar: at the upper edge, or above it where the page has none there.

Six blocks cover less than 9 % of the picture (at 1280 x 720 in the first wave, with all keys, 11 %), `tests/e2e/viewport.spec.ts` measures it. The camera leaves room for them at the lower edge of the map (`camera()` in `src/render/renderer.ts`).

## Not here

Coloured stripes on boxes, glows, glass, gradients, tilted things, labels like pills, shadows on what moves.

## Letters

Rowdies for headlines, names and the large numbers of the HUD, Gabarito for everything else, see `tools/fonts/`. `--small` is the smallest size.
