# Rotbox

A top-down zombie roguelike for 1 to 6 players, on one screen, online or both at once. Runs right in the browser. Inspired by Boxhead and Brotato.

**Play: https://rotbox.maxkroner.de**

![Rotbox: wave 10 with a boss](docs/screenshot.jpg)

## How it plays

- Survive 20 waves of zombies. Every fifth wave brings a boss. Whoever has made it can go on without an end.
- Running away forever does not work: when a wave takes too long, the zombies become faster than you.
- Moving and aiming are separate: you can walk sideways or backwards and keep shooting, but you are only at full speed towards where you look. Attacking slows you too, the more the heavier the weapon, and strong guns push you away from where you aim. If you do not aim, you face where you walk. Nobody aims for you, except for a little help when playing by touch.
- You carry two weapons (melee or ranged, depending on the character), a utility that gets you out of trouble and a special that does the damage, both with a cooldown. Each character also has a passive that works all the time.
- Pick a character under Play or in the online lobby with left and right. Each has its own strengths, weaknesses and start gear, see [Characters](#characters).
- The lower button (Space, or a tap on "Ready") says that you have chosen, the left one (Esc) takes it back. Once everybody is ready anybody holds the button to begin, and whoever is last or alone just keeps holding. Whoever leads, the first one at a screen or the host online, can begin without waiting, and decides about the mode, the difficulty and the bots.
- Free seats can go to bots, right where people join: click "Add a bot", or press up until the cursor is on the button and confirm. On the card of a bot, left and right change its character, confirm its skill, the button for the special removes it, and back returns to your own card. The keys are on the card. People come first: whoever joins when every seat is taken gets that of the last bot. Online, whoever created the game decides about the bots.
- Easy, medium or hard: chosen where people join, for everybody, online by whoever created the game. Easy has fewer and weaker zombies, more coins and more time in the shop. Medium begins a little harder than its later waves would suggest. Hard has more zombies at once, elites that come by themselves, fewer coins, and every boss can do one more thing: The Box charges twice, the furious Brood Mother jumps twice, and earth flies all around where the Gravedigger breaks out. Every difficulty has its own record. The numbers are `RULES` in `src/sim/content.ts`.
- Between waves you go shopping: health, new weapons and items, which are random every time, and the next levels of what you carry.
- The card of a player shows what one needs to choose a character: strengths and weaknesses, the weapons, abilities and passive by name, and three values to compare. Its button (R, or pressing the right stick in) turns to the details, which scroll: how everything works, its values and keys, and what the character may carry.
- The shop has three pages per player: the offers, your own stats explained, and the statistics of the last round and the whole run. New weapons and items stand below headings of their own. Every offer is one calm line that says in words whether a weapon is better than the one it would replace, and how many of an item you have already. Your gear is always in view next to the offers: weapons and abilities with the bar of what they have learnt, and items. Right leads there and left back, and that is where the next levels are bought. The guns, sword, bow, wand and the shields have two forms at levels II and III: both are shown next to each other, and the choice stays for the run. A new weapon asks before it replaces an old one: both side by side, what you lose and what you gain. R, or pressing the right stick in, turns to everything about what is selected, with every value before and after.
- Guns run empty, reserve ammunition never does: magazines, single shells, rounds or grenades, a fuel tank, an ammunition belt. Throwing weapons and magic staffs work the same way, with blades, bottles and mana; bows take their time with every arrow, and the giant shuriken has to come back first. An empty gun is reloaded by itself, the reload button does it at any time. Attacking, switching the weapon or using an ability cancels a reload, walking and aiming do not. A magazine, tank or belt then starts over; single rounds that are already in stay, and a new pull of the trigger fires them. The rare and expensive endless supply ends reloading for good.
- Health does not come back by itself.
- Weapons and abilities get better by being used. Every zombie a weapon hurts fills the bar below its picture, a shield learns by blocking, an ability by every use, whether it does damage or not. A full bar unlocks the next level, of four for a weapon and five for an ability, which coins buy in the shop after the wave or in any later one. An ability does not have to be pressed all the time: about a third of what would be possible brings everything, and one that was not needed for a while catches up. Tools need no practice, only coins. A new weapon comes at a level that fits the wave, but the one it replaces is gone with everything it had learnt. The arena is too short for all that: there, coins are enough.
- Coins heal whoever picks them up while the wave is on, and half of what still lies there at its end is gone. Collecting everything gives back up to 40 % of your health, in a team as well if you share the way.
- In co-op every coin counts for everyone, but only heals whoever walked. The fallen return after the wave with half their health.
- Melee swats acid balls away, barrels go off when they are shot.
- Not every barrel explodes. The one with a snowflake freezes everybody around it for a moment, the one with a bolt sends lightning from one to the next. Both do it to you, too.
- Now and then a loot runner shows up: it harms nobody, runs across the map with a sack and loses coins with every hit. After 15 seconds it is gone, and nobody has to catch it.
- Bosses ask for different things. The Box charges and has to be dodged. The Brood Mother of wave 10 keeps away and lays a handful of eggs all over the map, which send out one brood after the other: destroy them one by one, which takes a while, or go straight to her, because her eggs die with her. Without any eggs left she gets furious, comes after you and jumps, which makes her easier to hit. The Gravedigger of wave 15 digs in, cuts off the way and comes up below somebody's feet, sometimes three times in a row: watch the ground, change direction, and hit it while it is stuck in its own hole. Whoever keeps away gets earth and gravestones thrown at them. All three wait in wave 20.
- A boss is worth fighting for: it leaves a present that everybody can see from afar. Whoever walks over it picks it up for the team, and one of all players gets a rare item that suits them. After a wave with a boss there are ten seconds to collect everything before the shop opens, and nobody can be hurt in them.
- Crates give reasons to move. A weapon crate, shot open, leaves something with a question mark: whoever takes it has it on both buttons until it is empty, and it may be great or rubbish. A medical crate, now and then, leaves three hearts that heal whoever picks them up and are gone after ten seconds.
- Every wave is a little different: in about every third one from wave 4 on, the second weapon crate is a supply drop. Red smoke far away, a plane, and five seconds later a big crate crushes whoever stands below. It never holds rubbish, has a heart for everybody, and is gone after 20 seconds. From wave 6 on there may instead be a generator, in place of two barrels: stand next to it for 3 seconds without being hurt, and its tower shoots for 15.
- Mono-wires are glowing wires out of the wrist of an android: they sweep through a funnel and back again, and hit everybody in it both times. The hits are small, the fire after them is not. One short, one wide, one long and slow.
- The Knight carries only blades and shields. Holding the button of a shield raises it: it takes what comes from the front until it breaks, and refills while lowered. Raised just in time it costs nothing, stuns the biter and throws acid back.

### Arena

The other mode, chosen under Play or by whoever created an online game: everybody against everybody, 2 to 4 people or bots, no zombies.

- The last one standing wins the round, the most rounds win the match: 3, 5, 7 or 10, and more as long as there is a tie.
- Every round pays everybody some coins, a kill and winning the round pay more, and whoever is behind gets a little extra. Between rounds you go shopping as usual. Everybody starts the next round healthy.
- After 20 seconds a ring closes in. Outside of it you lose health, more and more.
- Weapons and abilities do less damage to players than to zombies, stuns are short. Fire burns, traps slow down, stabs from behind hurt more, and the Necromancer finds old graves to raise the dead from.
- Metal gets hot: armor softens every hit except fire, which hurts more. Dashing, rolling, ramming, leaping or hopping puts out the flames.
- Nobody plays for somebody who is gone: whoever loses the connection is out after 5 seconds and back in the next round.

### Characters

| Character | Utility | Special | Passive |
|---|---|---|---|
| All-Rounder | Dash | Grenade | Haggler: more coins |
| Acrobat | Dive Roll | Grenade | Nimble: avoids some hits |
| Bulldozer | Ram: knock over everything in the way | Shockwave | Spikes: whoever bites gets hurt |
| Gunner | Dive Roll, which also loads part of both guns | Bullet Storm: fire all around without using ammunition | Akimbo: fires both guns at once, one button each, and some kills bring back ammunition |
| Tinkerer | Teleporter: a jump through crowds and walls | Turret | Overcharge: kills recharge the abilities |
| Ninja | Vanish: unseen, but cannot attack | Shadow Clone: a decoy that bursts, press again to swap places | Ambush: double damage for a moment after the utility, blades hit harder from behind |
| Medic | First Aid Pack: heals the first hurt player who steps on it | Adrenaline: the medic and all friends nearby move, attack and reload faster for a few seconds. From level IV on it also blocks one killing blow for each of them | Bedside Manner: the medic and friends nearby slowly heal |
| Livewire | Swing: a wire pulls them to the pole that lights up and swings them around it for as long as the button is held, a press in the air catches the next one, and without a pole in reach they set one themselves | Pole: up to five may stand, six from level IV on. Whoever is in the ring around one attacks and reloads faster, nobody does in its middle or outside | Momentum: wires reach a quarter further while swinging and for a second afterwards |
| Knight | Shield Bash: rush forward, safe from the front | Challenge: every zombie around comes for you | Bulwark: plate armor |
| Builder | Wall Hop: a leap over own walls, building sites and zombies | Wall: one tough piece at a time, out of a stock that refills. Each takes a while to build, and only a finished one protects | Mason: structures nearby slowly repair themselves |
| Necromancer | Wraith Walk: untouchable ghost, heals the raised | Raise Dead: whatever died nearby a moment ago gets up again and fights along until its health, which runs down by itself, is gone | Souls: deaths nearby give souls, which make the raised stronger |
| Hunter | Leap: backwards, leaving caltrops | Fetch!: the dog holds down whoever you aim at | Companion: a dog that fights along |
| Pyromaniac | Fire Dash: leaves a trail of fire | Inferno: a spreading ring of fire | Fireproof: no harm from fire, more damage to burning zombies |
| Vampire | Bat Form: fly over everything | Blood Nova: costs health, drains everybody close by | Thirst: loses health in a wave, heals by hurting and killing |

Utility and special belong to the character and cannot be swapped. Both have five levels and start out feeble on purpose: their next level can be bought in every shop, which shows what it improves. Two characters have a fixed tool instead of a secondary weapon, which gets ready again by itself and is upgraded in the shop like the abilities. The Builder lays spike traps. The Medic has a defibrillator: pressed, a bolt jumps from zombie to zombie and stuns them; held next to a fallen friend, it revives them in the middle of a wave, even while being bitten. Both recharge separately. Items add passive effects.

Everything that burns has a value of its own, fire damage: a hit grows with ranged or melee damage, the burning after it with fire damage, whether a weapon, an ability or the ground has lit it. Four items are about it (Matches, Pitch Pot, Bellows, Hell Pepper). Only whoever carries something that burns gets them offered, as often as anything else, and only when it is worth its price to them: it takes the place of something else in the shop. At the first level most of what a flamethrower does is the hit, so the card says how much more damage each of their things does in all, and not only its burning. The shares are measured and stand in `BURNS` in `src/sim/content.ts`.

Now and then the shop has a sixth offer: an item with a catch. Some are bets on the next wave, some work for one wave only, some help you for good and make the waves harder. Two of them shift every wave between many weak zombies and few tough ones, and undo each other. What is good about them is yours alone, the zombies are for everybody. So the shop and the start of the wave tell everybody what is coming, and who bought it.

### Controls

| | Move | Aim | Primary weapon | Secondary weapon | Utility | Special | Reload | Menu | Shop pages |
|---|---|---|---|---|---|---|---|---|---|
| Controller | left stick | right stick | RT / A | LT / X | LB / B | RB / Y | click right stick | Start | Back |
| Keyboard | WASD | mouse or arrow keys | left mouse button / Space | right mouse button / left Alt / V | left Shift / Q | C / E | R | Esc | Tab |
| Touch | left thumb, anywhere on the left | drag any button, or the free area on the right | large button | button | button | button | button | top right | tap |

The shop between two waves has these buttons:

| | Buy | Details and back | Back | Pages | Reroll | Ready, hold it | To the gear and back, and which weapon goes |
|---|---|---|---|---|---|---|---|
| Keyboard | Enter / Space | R | Esc | Q / E, Tab | V | C | A / D |
| Xbox | A | R3 | X | LB / RB | RT | Y | left / right |
| PlayStation | Cross | R3 | Square | L1 / R1 | R2 | Triangle | left / right |
| Switch | B | R3 | Y | L / R | ZR | X | left / right |

A click or a tap on ready is enough. Whoever is ready can still read, and pressing ready again takes it back. R3 is the right stick, pressed in. LT, L2, ZL or T locks an offer. On a single Joy-Con the only stick is for details, its one trigger brings new offers and the small button next to it locks. The trigger only counts a moment after the shop has opened, because it was firing just before.

Play on the title screen leads to the cards of the players. Whoever confirms there has the first seat, pressing the same button once more starts the game. Everybody else joins on that screen, with the lower button of a controller or `Space` on the keyboard. Keyboard and mouse belong together, so one player per computer can use them, everybody else needs a controller.

On phones and tablets the thumbs play, best with the phone held sideways. The walking stick appears where the left thumb lands. Every button on the right is a stick as well: pressing it fires or uses the ability, dragging aims at the same time, and grenades and bows fly when the finger is lifted. Whoever holds fire without dragging fires where they walk. The buttons show ammunition and cooldowns. Settings → Controls → Touch controls has an aiming help (off at first; it slowly turns whoever holds fire without dragging towards the nearest zombie in sight, never towards other players), size and visibility of the buttons, a second fire button for the other hand, a left-handed layout, and "Arrange buttons" to drag and resize each of them. In the lab a button at the top opens the panels. One person per touch screen, others can join with a controller. The first game on a phone goes to fullscreen by itself. Whoever has left it finds a button for it in the pause menu.

Mouse and arrow keys both aim all the time, whatever was used last counts. Letting go of the arrow keys gives the aim back to the walking direction, the mouse keeps it. Every run starts with the keys until the mouse is moved or clicked, and a small bump does not count. The labels at the bottom show the mouse buttons while the mouse aims. On a controller they name the shoulder buttons, A, X, B and Y do the same.

Shift and C lie under fingers that do not walk, Q and E do the same. The keyboard can also use J, K, L and I. These are the defaults: every key and button except the one for the menu can be changed under Settings → Controls → Change keys, from the title screen and from the pause menu, and is remembered in this browser. A new key leaves the mouse button of the same action alone and the other way round. In menus the mouse clicks and the default keys always work, and Esc, Enter, Q, E, Tab and T mean the same for everybody. In the online lobby everybody sees what the others play with.

The pause menu and the settings below it belong to the player who opened it, nobody else at the screen can operate it. Its second entry switches to another device in the middle of a game. If a controller is missing, the keyboard and free controllers can step in for it.

Everyone can enter a name in their player slot, before a game or in the online lobby. It is remembered in the browser and online everybody sees it. On a controller the upper button opens a small keyboard in the own card, so several can type at once. Going back takes away the last letter there, and closes it when there is none.

All menus work with a controller alone: stick or d-pad select, the lower button confirms and the left one goes back on every controller, whatever is printed on them. The right one does what people of that controller are used to: it goes back on Xbox and PlayStation and confirms on Nintendo. The upper one is for the one special thing of a page. Going back never leaves the game, a lobby, a run or a seat without a question. The shoulder buttons turn tabs and pages, the right stick scrolls (Page up and Page down on the keyboard), pressing it in tells more: it turns to the details and back, and where there are none it explains what is selected. Where there are both, holding it explains. In the lab Back hands over the panels at the sides. Every screen shows what works at the moment, with the letters of the controller in use.

`M` toggles sound, `F` fullscreen, `F3` shows performance data. In Chrome and Edge `Escape` opens the menu in fullscreen as well, holding it leaves fullscreen. After `F11` and in other browsers it leaves right away. Under Settings → Graphics there are an FPS limit, the resolution and fewer effects, under Settings → Sound the volumes of music and effects. The interface is available in English and German, the flag in the corner of the title screen switches. Dev in the other corner has what helps with building the game: the lab, the sound lab, the catalog and an FPS counter.

Rest the mouse on a weapon, ability, item, stat or character to read what it is: on the cards before a game, in the lobby, on the pages with the statistics in the shop, in the lab and on your panel during a game, where it takes a little longer so that aiming never opens it.

On phones and tablets the menus work by tapping: everything is at least 44 pixels large, the button at the top right of the shop opens the menu. In the shop the first tap on an offer or on your gear selects it, the second one or the green button buys it, and a new weapon asks first. Hold a finger on a weapon, ability, item or character to read what it is, the next tap closes the box. Settings → Fullscreen also turns the screen to the side where the browser allows it. iPhones have no fullscreen for web pages: open the page in Safari and add it to the home screen, it starts without the bars of the browser from there.

The catalog under Dev lists every character, weapon, ability, item and enemy with its description and values, also per tier. Up and down scroll, left and right change the section, the mouse wheel works as well.

The lab under Dev is an open arena for trying every weapon, ability and item against every enemy, with a panel for the mouse that also measures the damage. Lab runs never count as a personal best. A showcase at the left (`B`) presents characters, weapons, abilities and items with pictures: one click tries them (Page up and Page down go through them), ready-made scenes put fitting enemies there, a demo lets the computer play, and thumbs and notes can be copied as text. The sound lab, opened from the panel or under Dev, plays every track and every effect the way the game does, for judging them in the same way.

## Playing online

1. Everyone sitting at your screen joins, one with the keyboard and the others with controllers.
2. Choose "Create online game" and share the four-letter code or the link.
3. Others join with the code, also with several players at their screen and also while the game is running.

Nobody has to choose where the game runs. Usually that is the server. If you are alone, or all devices are in the same network and find each other, one of the computers takes over without a break, because that answers faster, and the server goes on if it leaves. The online menu and the settings can turn that off ("Play directly"), and during a game the settings say how it runs right now, and phones and tablets never compute for others. If somebody drops out, a bot plays their character for 90 seconds. The browser reconnects by itself, a page that is loaded again comes back into its place (if several people sit there with the same kind of controller, it pauses and asks one after the other whose is whose), and joining again with the same code brings the character back. The shop closes after 60 seconds so that nobody blocks the others.

Opening the menu pauses the game for everybody. The others see who it was and can use their own menu meanwhile, but at first only that player can continue. After a minute anybody else can, too: the overlay counts down to that and then shows the button. Then a countdown from 3 runs for everybody.

"Other characters" in the menu and at the end of a run leads back to the choice of characters, with the same people, bots and options. Online the code stays the same. While a run could still go on only the host has it, after a defeat everybody.

## In the lobby of Couchgames

[Couchgames](https://couchgames.maxkroner.de) shows Rotbox in a frame and sends the people along: everybody in the lobby has a seat with their name, at the keyboard with the mouse, with a controller, or with their phone as a controller. The right stick of a phone aims and attacks at once, because one thumb cannot do both. Whoever comes late joins the run, whoever is away gets a bot until they are back. `npm run lobby` starts a pretended lobby to try that out.

It can also be played by everybody on their own device, one or several people at each, always over the server and without a code: the lobby gives every visit a long secret id, and the first device that brings it opens the room (`Visit` in `src/net/protocol.ts`). Names and colours come from the lobby. A place belongs to a person and the secret key that the lobby has given them, not to a device: loading the page again or going on with the phone brings it back. Whoever leaves the group is out at once, whoever only loses the line has the usual 90 seconds. The host of the lobby is the host of the room, or the next one while they are gone. Such a room has the limits of all others, and counts as playing only once somebody has done something in it. Who gets in is decided by `server/guests.ts`.

After every match that was played to its end the lobby hears the result (`src/result.ts`): in waves everybody has the same points, 50 for each wave, and has won at the goal. In the arena a round is 100 points for whoever wins it, and the others share what makes the average 50.

All of it goes through `src/lobby.ts`, what the lobby reads about the game is in `public/couchgame.json`. Opened directly nothing of this is there.

## Development

```bash
npm install
npm run dev          # client with hot reload
npm run dev:server   # game server on port 8080, only needed for online games
npm test             # game logic, protocol and netcode (Vitest)
npm run test:changed # quick, for what is different from origin/main: types, unit tests that matter, changed browser tests
npm run test:remote  # pushes the branch, tests everything that matters on GitHub and prints what has failed (needs the GitHub CLI)
npm run measure -- --within 0.5 --compare # how far bots get, played on GitHub and compared with origin/main, see "Measuring"
npm run test:e2e     # all of them, better on GitHub: real Chrome with simulated controllers and several online players (Playwright)
npm run effects      # after a change of a sound: makes its file again (needs Chrome and ffmpeg)
npm run build
```

For a pull request GitHub runs the browser tests that matter for what it changes (`tests/e2e/affected.mjs`), and all of them after every merge and before every release (`.github/workflows/test.yml`). Tests work in several checkouts at the same time. Tests and simulations share three quarters of the threads of the machine, whoever finds none waits. On Linux they also look at the memory that is available (`tests/memory.mjs`): with little of it they use fewer workers or wait for each other, a second browser run only starts if there is plenty, and there are never more than two. They do not draw the field, except for `tests/e2e/draws.spec.ts` and `smoke.spec.ts`: that is most of the work, and slow because the processor draws in the tests. `CHIP=1` lets the graphics chip do it, only for a computer that nothing else depends on.

### Measuring

`npm run measure` plays `tools/strategies/waves.ts` with computer players on five machines of GitHub, the same seeds for both versions. `±` is always one standard error: a difference counts from about two of them on. What to ask for:

| | |
|---|---|
| One player | `npm run measure -- --skills normal --within 0.5 --compare` |
| Teams of four | `npm run measure -- --team 4 --difficulty hard --skills normal --until 30 --within 0.4 --compare` |

- **Teams to wave 30, one player to wave 40.** Found out with differences that are certain, like zombies that grow twice as fast (#225): in teams, 30 takes about 450 runs on each side for a difference of one wave and 40 about 415, but each of them is a third less work. One wave at 40 is about 0.6 at 30, so ask for a smaller error there: 0.4 is as sure as 400 runs to 40 were, and 0.3 sees a single wave for certain but takes up to 75 minutes. With one player it is the other way around: what only adds up over a long run, like an item that pushes better ones out of the shop, took twice as many runs to 30. Whoever changes something like that plays teams to 40 as well.
- **How long it takes.** Teams of four on hard, 398 runs on each side to wave 30: 47 minutes, and the difference was off by 0.4 waves, which is about 0.6 at wave 40. To wave 40 it took 87 minutes for 400, off by 0.7. About half of it when the side of `main` is there already. Nearly all of the time is the game itself, so only fewer runs, more machines or a quicker simulation make it shorter.
- **Two steps.** With `--within` the first hundred runs only say how much the results scatter, and that says how many it takes until the difference is off by no more than that, at most `--runs`, 800 without it. Nobody looks at the difference in between. Going on until it looks clear would be quicker, but whoever looks often enough finds a difference where there is none. The other way, correcting for every look, needs more runs for the small differences that balance is about.
- **Runs that were stopped at the limit** are counted for each side, with a warning above 20 %: what they would have done is not seen. The report therefore counts defeats as well, which is fair to them (log-rank test): `x1.30` means that for every defeat of the other version there are 1.3 here.
- **What is no measure:** health lost. Who gets far loses more of it in every late wave, so a version that gets four waves further can look worse. And a growing handicap, so that nobody gets to the limit, took more runs and not fewer.
- What was played before is not played again, run by run: 400 after 100 are 300 more. Another simulation, tool or option is another name, so nothing is ever mixed.
- A commit has to know how its processes share their runs, older ones are refused: merge `main` first.

Useful URL parameters: `?stress=2000` (stress test), `?bot=1` (computer plays), `?seed=5` (fixed randomness), `?theme=underground` (the whole run on this map, whatever is chosen), `?renderer=webgpu` (WebGPU instead of WebGL), `?lab=knight` (the lab with this character right away), `?lag=150` (artificial ping for online games), `?lang=de`.

## Structure

| Path | Content |
|---|---|
| `src/sim/` | The complete game logic without browser or graphics. Fixed 60 Hz tick, the same seed and inputs give the same run. |
| `src/sim/content.ts` | **Balancing:** weapons, abilities, items, zombies, waves and prices |
| `src/sim/arena.ts`, `src/sim/duel.ts` | The arena: rounds, ring and gold, and what hits do to players of another side. Numbers in `ARENA` and `DUEL` in `content.ts`. |
| `src/sim/fields/`, `src/render/fields/` | What stands on a field and how it looks, one file per theme, see [docs/fields.md](docs/fields.md) |
| `src/render/` | Drawing with PixiJS 8 (WebGL or WebGPU). All graphics are drawn at startup. |
| `src/net/` | Online games: wire format, the client side, and the game as `couchgames-sdk/net` computes it on the server or in a page |
| `server/` | Game server, the room with its players, pauses and bots for whoever is away |
| `src/i18n/` | Texts. To add a language, copy `en.ts`, translate it and register it in `index.ts`. |
| `src/input.ts` | Controllers, keyboard and mouse |
| `src/look/fingers.css`, `src/phone.ts` | Menus for fingers: sizes and layouts under `body.touch`, fullscreen, sharing. The PNG icons for home screens come from `node tools/icons/app.mjs`. |
| `src/focus.ts`, `src/osk.ts`, `src/padmenu.ts` | Menus with a controller: moving the selection, typing, explanations, the panels of the lab |
| `src/audio.ts`, `src/mixer.ts` | What is heard when, and the volumes |
| `src/sounds.ts`, `src/synth.ts`, `src/voices.ts` | The effects, all synthesized: what everything sounds like, the building blocks, and the playback with the level plan. Sounds of characters are in `src/render/looks/`. |
| `src/effectfiles.ts`, `src/effects/`, `src/effectprint.ts`, `tools/effects/` | The same effects as finished files, so that nothing is computed while playing: loading them, what a game needs of them, the files with their list, the fingerprint that ties each to its code, and `npm run effects`, which makes them |
| `src/music.ts`, `src/music/` | The music: which track plays when, loops and crossfades, and the pieces that take turns in the menu. `tools/music/build.sh` exchanges tracks, authors are in [docs/credits.md](docs/credits.md) |
| `src/ui.ts`, `src/shop.ts` | Lobby, HUD, menus, and the shop: what an offer says is in `src/offers.ts`, the gear and the question before a weapon is replaced in `src/gear.ts`. `src/behind.ts` lets the HUD fade, `src/keycaps.ts` says when it shows keys |
| `src/waveend.ts`, `src/whirl.ts`, `src/purse.ts` | The end of a wave: the band, the coins on their way into the shop, and the numbers that count up meanwhile |
| `src/statinfo.ts` | Explains stats, weapons and abilities in concrete numbers, with the formulas of the game |
| `src/catalogue.ts` | The catalog: everything in `content.ts` as one long list |
| `src/values.ts`, `src/measure.ts` | The values of weapons and abilities for shop, showcase and catalog. What is not written down in `content.ts` is tried out in a small simulation. |
| `src/showcase/` | The showcase of the lab |
| `src/card.ts` | The two pages of the card of a character |
| `src/soundlab.ts`, `src/soundlablist.ts`, `src/soundlabfight.ts` | The sound lab: the screen, the list of all effects from the tables of `src/sounds.ts`, and the fight it plays |
| `src/info.ts`, `src/infobox.ts` | The info box at the mouse: elements are marked with `about(kind, id)`, everything else happens in one place |
| `src/icons.ts`, `src/icons/` | What every thing looks like in the interface: one SVG each, called `<kind>-<id>.svg`. Something new in `content.ts` needs one, the tests say which is missing. |
| `tools/icons/` | Draws these SVGs, see [the icon style](docs/icon-style.md) |
| `tools/fields/` | `npm run field`: pictures of a field, near and as a whole, to look at while painting one |
| `tools/check/`, `tests/plays/` | Finds what looks wrong without drawing it, see below, and the games it plays |
| `src/sim/tally.ts` | Statistics per wave and run, written by the simulation and never read by it |

### What looks wrong

`couchgames-check` plays the games in `tests/plays/` at 60, 75, 144 and 165 pictures per second and follows every player, zombie, bullet, coin, structure and whatever else moves: nothing may go back and forth, jump, flicker, or be suddenly there or gone. The rules themselves are in [docs/check.md](https://github.com/couchgames-gg/couchgames/blob/main/docs/check.md) of Couchgames.

- `src/render/` makes the picture as always, with everything that decides about places, sizes, turns and light. Only Pixi has a stand-in that draws nothing (`tools/check/pixi.ts`). `lens.ts` notices what is put into the picture and for whom, `happens.ts` says what the rules have done, `fine.ts` what looks wrong and is meant or known, `adapter.ts` puts it together.
- Places are those on a screen of 1920 x 1080, so something that is not blended shakes against the camera. Hands, heads and weapons are where they are on the screen, with all that their body does. Sparks, smoke, blood, shadows, light and the panels of the HUD are not followed, sparks and pictures are only counted. The shaking of the screen is switched off.
- A picture depends on the game alone, so the same game looks the same on a busy machine and after any other one: looks take their time from `r.time` and never from the clock, and what they keep in mind about a player or a thing is in a `memory()` (`src/render/memory.ts`), which every renderer has for itself.
- A game in `tests/plays/` is a seed, who plays, and from which wave. Computer players do everything, so there are no inputs. `skip`: so many steps are over before anybody looks. `gives`: what somebody has from the beginning, `[0, "scythe", 2]` is the first one with a scythe at level II, for what computer players hardly ever buy. With `demo` it is the game behind the menus, which begins and goes on in `src/sim/demo/` for the page as well: two who go from scene to scene (`scenes.ts`), without waves or a shop. Another scene is another entry in `SCENES`, and `tests/unit/demo.test.ts` says whether it ends and whether somebody gets stuck in it. Another game is another file and a name in `adapter.ts`.
- **`couchgames-check` in devDependencies is the package `couchgames-sdk` once more, under another name and newer:** the game itself stays with the version of its connection. Only `tools/`, `scripts/` and tests take something from it, never `src/` or `server/`. Once `couchgames-sdk` is at 1.0.0-beta.19 or later the second entry goes away.

### How online games work

- One computes: the server, or one of the pages if all others have a direct line to it. That is decided and done by [couchgames-sdk/net](https://github.com/couchgames-gg/couchgames/blob/main/docs/netcode.md), with the same code in both places (`src/net/rules.ts`). When somebody else takes over, the whole room goes there as one state (`src/net/checkpoint.ts`): right away if a line breaks, otherwise only in the lobby, the shop or a pause.
- Whoever computes runs the same simulation at 60 Hz and is the only one to decide about hits, money and health. Below it is called the server.
- Clients send their inputs 60 times per second and receive a compact snapshot 30 to 60 times per second, about 1 Mbit/s at most. It is less often when the server is busy or the line does not keep up.
- Own players are predicted immediately with the same code and corrected when the server answers. Everything else is interpolated and shown a little in the past: one interval between two snapshots plus what the line needs because it is irregular.
- Bullets, blood and coins are animated by each client itself, only the actions are sent.

## Recorded sounds

The shots of the pistol, the shotgun and the rifle come from finished recordings in the published game instead of being drawn in code (generated, see [docs/credits.md](docs/credits.md)). These files may be part of the game but not be public, so **they are never committed here**. They are in the folder `rotbox/` of a private repository, and `publish.yml` puts it into `sounds/`, which Git ignores. `tools/effects/packs.mjs` then packs them in place of the drawn ones; loudness, `room` and `gate` stay those of the effect in `src/sounds.ts`.

Everywhere else, in every checkout, pull request and test, they are missing and the drawn ones are heard, and a recorded one that a browser cannot decode is drawn as well. The build says which it was. `publish.yml` needs the secret `SOUNDS_KEY` for them, a key that can only read. If it is set and the files cannot be fetched, or do not fit their list, nothing is published. To hear them on your own machine, with access: `git clone git@github.com:couchgames-gg/couchgames-sounds.git sounds`, then build or start as always. How they are made is in the README over there.

## Versions

| Address | What is there |
|---|---|
| https://dev.rotbox.maxkroner.de | The current `main` branch. A merge by Max or Felix goes there by itself within two or three minutes, or after the last online game there. What somebody else merges goes along with the next one of theirs. |
| https://rotbox.maxkroner.de | The last release |

The title screen shows which version it is, `v0.1.0` or `dev` with the commit, and so does `/version.json`. Both keep their own saved games and settings in the browser.

Max and Felix can turn the current `main` branch into a release:

- on GitHub: Actions > Release > "Run workflow", or
- in a terminal: `npm run release` (needs the [GitHub CLI](https://cli.github.com))

The middle part of the number goes up, `npm run release -- patch` or `major` choose another one. The number comes from the tags, the one in `package.json` means nothing.

A release needs all tests green. They run with every merge (`.github/workflows/test.yml`) and are not repeated. While they are still running, `npm run release` waits for them on your machine and then starts the release; started on GitHub it stops at once and says so, and so it does if a test has failed. Then GitHub builds, the home server picks up the result within about a minute if nobody is playing, and the commit gets its tag and a [release](https://github.com/couchgames-gg/rotbox/releases) that lists the pull requests. The run turns red if a test fails or the new version does not start; in that case the old one stays online.

**Nothing is published into a running online game.** On both addresses a finished build waits until nobody is playing there any more, and only the newest one waits. Playing means:

- an online game or a lobby with somebody connected who has done something in the last 15 minutes, a forgotten tab does not count,
- a game that waits for somebody who was playing when they lost the connection, for as long as they can come back.

Bots alone do not count. Games on one screen do not need the server, and a page that is open keeps getting its files for a week after a newer version has replaced it.

The run of a merge is finished once the build is there and does not wait for it to go online. The run of a release waits up to 5 hours and only then makes the tag. If it takes longer, or the run is cancelled, the build is withdrawn and the old version stays. A newer release takes the place of one that still waits.

To go back to an older version, open its run and choose "Re-run all jobs" (possible for 30 days).

## Hosting

`npm run build` creates `dist/` (static files for any web server) and `dist-server/server.mjs` (a single file for Node 22 or newer). The web server has to forward `/ws` to the game server.

| Variable | Meaning | Default |
|---|---|---|
| `PORT`, `HOST` | Address of the game server | `8080`, `127.0.0.1` |
| `SOCKET` | Path of a Unix socket to use instead of a port | none |
| `ORIGINS` | Allowed page origins, comma separated | all |
| `MAX_ROOMS` | Maximum number of games at once | 20 |
| `PAUSE_SECONDS` | Age of an online pause from which anybody can end it, at most 255 | 60 |

One address outside the own network may have five rooms open, the one left longest ago makes room for a new one, and may enter thirty different wrong codes in ten minutes (`couchgames-sdk/net/server`). The server gets the address from the header `X-Forwarded-For`, so the web server has to set it itself. A room is gone once the last one has left it, or once nobody in it has done anything for half an hour, with a run that is not over for two hours: the pages say so then, and that it was closed. This does not apply to a visit from the lobby. If everybody has only lost the connection it waits for them for three minutes, and every place for 90 seconds, in a lobby with others for ten. After a restart of the server everybody meets in the lobby again, under the same code, and where a page computed the game, that page brings it along and it goes on.

`/healthz` reports status and load. `playing` is the number of games that a restart would take away from somebody (see [Versions](#versions)), restart the server only while it is 0.

## License

MIT, except for the music and the recorded sounds, see [docs/credits.md](docs/credits.md)
