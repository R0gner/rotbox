# Levels

What a level of a weapon or an ability is, what every one of them becomes, and who builds what.
The first three (turret, pistol, sword) serve as the model, the spring plate and bullet time came with all of their levels. Whatever else is done says finished. How a level is added in code is at the end.

## Principles

1. **No level is only a number.** Every level up brings at least one thing one can see and one thing one can feel in the fight.
2. **A rising line.** Level II teaches the item a habit, the middle level brings a new effect, the last level is a form of its own: a new shape, a new sound and an effect that nothing else in the game has.
3. **Still the same thing.** The last form is held, aimed and timed like the first. Whoever liked the pistol likes the Judge. And it keeps its name: it is "Pistol IV" everywhere, "The Judge" is only an addition where there is room (card, info box, level-up, catalogue). `src/levelwords.ts` takes care of that. A slow weapon stays slow, a short one stays short.
4. **It fits whoever carries it.** An effect should give the character something to do: refill the shield of the knight, bring the dead to the necromancer, set alight what the pyromaniac then hits harder.
5. **A rhythm beats a percentage.** "Every third cut" and "the last round" are things to play for. "15 % chance" is not. Chances are only used where nobody could plan anyway.
6. **One idea per level.** One sentence has to be enough in the shop: what is new. If it needs two, it is two levels.
7. **Two weapons never end up at the same effect.** Before a level is changed, look through the tables here.

### Balance

- The total power of a level stays near what it was, within about 10 %. `tools/levels/measure.ts` plays every level with a good computer player, and `tools/levels/baseline.json` has the values from before. What counts is the mean of `crowd` and `single`. When one goes up, the other has to pay.
- An effect is paid with plain damage. Instead of +35 % per level, start with a `power` of about 1 / 1.2 / 1.35 / 1.5 and measure from there.
- Whatever cannot be measured in damage (stuns, slowing, health, shields) is paid as well: a second of stun for a whole crowd is worth about as much as 10 % damage.
- Whatever counts kills in whole numbers takes `usual()` from the toolbox, and what a kill gives is multiplied by `shareOf(sim.omen, type)`. Otherwise a wave of many weak zombies (Watered-Down Soup) pays off twice. Not needed where one kill is enough and a limit follows, like Encore, Red Line or Feast.
- **Arena.** There one player is the whole crowd. An effect that needs a crowd (chains, ricochets, spreading) may do nothing there. One that stops somebody goes through `daze()`, which limits it. Extra damage from marks, combos and last rounds is at most half as much as against zombies. Where a table says nothing, that is the rule; exceptions are named below the table.

### Limits

- **Cheap.** Hundreds of zombies on a phone. An effect looks for its targets with `sim.forNear`, never through all zombies, and never touches more than 12 per use. No more than 8 new bullets per shot, and bullets made by bullets make no further ones. Looks go through `r.emit` and leave out half with `r.lowEffects`.
- **The field stays visible.** Whatever stays longer than half a second lies on the ground, below the zombies, and is no brighter than fire is today. Nothing covers a zombie that is winding up.
- **Who plays what.** Every last form has one colour of its own, shown on the weapon, on its shots and on its effect, so that friends can tell who did it.
- **Without sound.** Whatever a sound announces (last round, third cut, ready again) can also be seen on the weapon or on the character. **Without colour** as well: size, shape or movement changes too.
- **Without flicker.** Nothing flashes the whole screen. `r.shake` only for last forms and explosions.

### The moment itself

The shop says before buying what the next level brings: name with level, what the form is called, picture and one sentence. Buying it is a moment of about a second: the card flips over to the new picture, light runs over it, a chord sounds. The last level gets a longer chord, rays and its name in gold. It never blocks a button, and with `prefers-reduced-motion` only the picture changes.

## Weapons

Level I is always the weapon as it was. Numbers are where to start, the measurement decides.
**Sees** and **hears** only name what is new.

### Guns

**pistol**, finished

| Level | Name | Rules | Sees | Hears |
|---|---|---|---|---|
| II | Last Word | The last round of a magazine does five times the damage | a longer slide with a gold front sight; the last round glows in the muzzle before it is fired and flies as a gold bolt | the last shot is deeper and rings out |
| II B | Elbow Room | Reloading shoves everybody within 95 away | two padded bumpers on the sides; a ring and dust blown off the ground, as far as it reaches | a shoulder into a mattress |
| III | Twin Fangs | Every shot is two bullets, one 26 behind the other, each with 65 % of the damage | a compensator; two tracers in a row | two cracks, one right after the other |
| III B | Peacock | Every shot is a fan of three bullets with half of the damage each | two short barrels more, splayed like fingers; hot orange tracers | three cracks so close together that they tear |
| IV | **The Judge** | A hand cannon with 6 rounds, slow and hard. Whoever dies to it passes the bullet on: it turns to the next zombie within 220, once. The last round hits 2.6 times as hard and passes on up to 3 times | a big revolver in black and gold, thick gold tracers that bend at every kill, a drum that turns | a cannon, and a ping for every zombie the bullet moves on to, each a note higher |

Arena: nobody passes a bullet on. The last round does twice the damage at most, a bullet of a fan 40 %.

**smg**, finished

| Level | Name | Rules | Sees | Hears |
|---|---|---|---|---|
| II | Sewing Machine | Held down it gets steadier instead of wilder: after 10 rounds a third of the spread | folding stock, a grip for the second hand; the tracers move closer together | the rattle gets higher while it is held |
| II B | Hot Feet | Fires 35 % faster while its owner walks | a red strap that flutters; dust at the feet, an echo behind every tracer | a brighter rattle |
| III | Flip Side | Every second reload takes no time. Whoever never has to reload fires 12 % faster | two magazines taped together, the full one glints; half a circle of brass as they turn | a slap and a click |
| III B | Lawn Sprinkler | Points at four places one after the other, 20° to both sides at most, two rounds for each, to and fro | a rose like on a watering can; the muzzle flashes where the round goes | the pitch goes to and fro as well |
| IV | **Hornet** | Every tenth round is a hornet: it leaves the line, buzzes after whoever is closest within 230 for 2 s and stings three times for 1.5 times the damage | yellow and black, a round drum; small glowing hornets with a curved trail | a buzz under the fire that gets louder the more are in the air |

Arena: a hornet is a round that hits half as hard again and flies straight.

**shotgun**, finished

| Level | Name | Rules | Sees | Hears |
|---|---|---|---|---|
| II | Grand Opening | Loaded from empty to full, the first shell does double the damage | three red shells on the side, and light in the chamber until it is fired | both barrels at once |
| II B | Barn Door | The pellets fly much further apart | a ragged wide mouth, rays on both sides | a shorter, brighter boom |
| III | Rug Pull | Whoever is hit lies there for 0.5 s, but does not fall again before they are up | a steel boxing glove below the barrel; dust where they fall | a thud of the body, not of the gun |
| III B | Airmail | Flies 480 far | a thin steel tube along the barrel that goes on ahead of it, thin white streaks | a crack that carries |
| IV | **Thunderhead** | The pellets of one shot remember each other: a zombie hit by 5 bursts and throws 6 new ones on, away from the shooter. Once per shot, and the new ones burst nobody | four short barrels, blue steel, a shockwave in the shape of the fan | a clap of thunder with a rolling echo |

IV: with a sawn-off barrel 3 pellets are enough. Arena: the first shell does one and a half times the damage, nothing thunders.

**rifle**, finished

| Level | Name | Rules | Sees | Hears |
|---|---|---|---|---|
| II | Open Season | Whoever is hit first by a shot stays marked for 4 s; marked ones take 20 % more from everybody | a scope that glints; a thin red bracket around the marked one | a soft tick when the mark sits |
| II B | Next, Please | After a kill only 40 % of the wait for the next shot is left, once per shot | a bolt with a long brass handle; a stroke and a ring of brass along the rifle | a fast bolt |
| III | Snowball | The shot gets stronger with every body it goes through, 25 % each and up to four times | copper coils along the barrel; the ring behind every zombie gets wider | the hits climb a scale |
| III B | Deep Breath | Ready for 0.5 s without a shot, the next one hits 2.1 times as hard | a ring to look through on the barrel; a green dot at the muzzle as soon as it has settled, a wide green tracer | a deeper, longer crack |
| IV | **Longinus** | Standing still for 0.7 s braces it: the next shot is a beam of 1500 through up to 12 bodies, and its line hits again half a second later for 45 % | a rifle taller than its owner, legs that fold out when braced; the line stays as a white seam and tears open | silence for a moment, then a crack and the tear |

Arena: the second hit along the line does not happen, and nobody is marked. Snowball makes every shot hit 1.25 times as hard. The next shot comes sooner after every hit, 70 % of the wait are left. An aimed one hits 1.5 times as hard.

**launcher**, finished

| Level | Name | Rules | Sees | Hears |
|---|---|---|---|---|
| II | Skipping Stone | Grenades that hit nobody bounce once, off walls or off the ground after 300, and go on for another 330 | a green band; the grenade hops | a hollow clonk |
| II B | Knuckle Sandwich | Whoever the grenade itself runs into takes 60 % on top of the explosion | a red sight with a cross on top; a red cross on whoever was hit | a hard knock before the boom |
| III | Popcorn | The explosion throws out 4 small ones that fly over everybody and go off after 0.4 s, 20 % each | four small orange balls on the side of the tube, then in a square on the field | four pops after the boom |
| III B | Liftoff | The explosion throws up to 12 into the air for 0.7 s, but nobody who is up there already | two small wings at the back; a white ring and streaks that go up | a gust upwards |
| IV | **Hole in One** | Every fourth grenade is an implosion: it pulls up to 24 within 170 together for 0.6 s before it explodes, a fifth wider and without bomblets | a wide purple muzzle; a dark ball with a ring that shrinks | a sound running backwards, then the boom |

The hole is an exception to the 12 per use: it only pulls, and the explosion after it hits everybody in reach like any other. Arena: the hole pulls nobody, a direct hit does 40 % on top, and Liftoff stuns.

**minigun**, finished

| Level | Name | Rules | Sees | Hears |
|---|---|---|---|---|
| II | Hot Sauce | Every round sets alight for 1 s | glowing barrels, orange tracers | a second voice in the whirr |
| II B | Reverse Gear | Whoever walks backwards while firing does so 1.8 times as fast | two exhausts at the back that blow while walking backwards | a lower whirr |
| III | Headwind | Every round pushes 2.6 times as hard | an armoured shield on both sides; blunt tracers with a bow wave | heavy hammering |
| III B | Giant Killer | Every round hits harder the bigger somebody is, 80 % at most | an ivory tusk beside the barrels; broad tracers, chips fly off the big ones | a low hammering, and a thud on big ones |
| IV | **Hurricane** | Every 50 rounds without a pause a whirl of brass bursts out of it and cuts up to 12 within 110. From the first one on its owner walks at full speed until the next pause | six white barrels with a turbine; the brass flies as a visible ring | a turbine that howls up to the burst |

Arena: fire does half, and Giant Killer goes by the most health somebody can have: a quarter more against the usual 100, another quarter for every 100 above, 80 % at most.

The minigun of a crate is a weapon of its own and stays as it was. So does the smg of a turret: levels only do something for whoever holds the weapon.

### Heavy weapons

**bat**, finished

| Level | Name | Rules | Sees | Hears |
|---|---|---|---|---|
| II | Billiards | Up to 4 of a swing fly 75 and knock over the next one in their way, for half of the damage | white tape, a black ball on the wood; splinters of light where two meet | a wooden crack |
| II B | Tooth Fairy | Whoever is hit cannot bite for 0.6 s, a boss for 0.18 s | two teeth stuck to the bat; a tooth flies off | something small and hard that lands twice |
| III | Home Run | Every fifth swing is a home run: 2.5 times the damage, and the first one hit flies 400 far | nails, and a ball with red stitches stuck in the end; a glint runs up the bat and a bow of light stands ahead when it is ready | a rising whistle of the one who flies |
| III B | Rush Hour | The next swing comes 10 % faster for everybody who was hit, 50 % at most | three orange arrows along the bat; strokes run around whoever swings, more the more were hit | a short rising swoosh |
| IV | **Grand Slam** | Every fifth swing sends off a ball of light that jumps between 5, 1.4 times the damage of a swing, each hit a fifth harder than the one before | a glowing white bat with wings on the knob; the ball and its way | a stadium horn, very short, then a note per jump, each higher |

Arena: Billiards pushes 1.8 times as hard. Tooth Fairy does a fifth on top and stops for a moment. A home run does 1.5 times the damage, a hit makes the next swing 25 % faster, the ball does 40 %.

**sledge**, finished

| Level | Name | Rules | Sees | Hears |
|---|---|---|---|---|
| II | Pothole | Every blow leaves a crack straight ahead, 140 long and 3 at most: whoever steps on it in the next 2 s stumbles, once | a board with black and yellow stripes; a black crack in the ground, stones | stone splitting |
| II B | Tee Time | Every blow drives a rock ahead, from where the blow ends to 388, through 4, for 40 % of the damage | a golf ball on its tee; the rock rolls and trails dust | a dry knock in the swing |
| III | Nutcracker | The closest one takes 60 % more | steel jaws around a nut; two jaws of light close on the one it is for, shells fly | a shell that breaks |
| III B | Watermelon | Whoever dies to a blow bursts: 35 % for everybody within 85, 4 at most per blow. Who dies to that does not burst | a slice of melon; red all around, as far as it reaches | wet and wide |
| IV | **Meteor** | Every fifth blow calls a meteor where one looks, 70 to 220 away, 92 around | a head of glowing rock on a chain that gets brighter with every blow; a shadow on the ground shows where it lands | a roar from above, then the impact |

Arena: Nutcracker makes every blow hit 1.25 times as hard, Watermelon makes it reach 1.25 times as far, the meteor does half.

**chainsaw**, finished

| Level | Name | Rules | Sees | Hears |
|---|---|---|---|---|
| II | Bulldog | It holds up to 3 whom it saws: they cannot walk away, and neither can they bite. Bosses tear themselves loose | longer teeth and a red collar with studs; teeth close around whoever is held | the motor labours while it is in somebody |
| II B | Giraffe | It reaches 104 instead of 66 | a long yellow bar with brown spots; light runs out to its tip | a deeper motor |
| III | Red Line | Every kill makes it saw 30 % faster for 2 s, the next one starts them over | a dial with its needle in the red; the exhaust glows, three lights behind its owner | the motor climbs a gear |
| III B | Bear Hug | The closer somebody is, the harder it cuts: 80 % more right at the body, nothing at the tip | two brown paws; more flies off whoever is close, in a red ring | a labouring, wet motor |
| IV | **Butcher's Waltz** | Every third kill makes it spin for 1 s and cut all around | two blades, one on each side; a thin red circle | two motors out of tune |

Arena: opponents are neither held nor pushed away. A hit is enough for Red Line, Bear Hug does 40 % on top within half of its reach, and nothing starts the waltz.

**hammer**, finished

| Level | Name | Rules | Sees | Hears |
|---|---|---|---|---|
| II | Nail Gun | A blow that hits nobody drives a nail into the ground 46 ahead that holds the first one on it for 1.2 s, 3 at most and only one in a place | a nail gun at the side of the head; a big shining nail | a clean "tock" |
| II B | Dead Blow | A blow that hits only one enemy deals 75 % extra damage | a brass collar on the head; a heavy burst on the target | a heavy anvil clang |
| III | Foreman | A blow goes on for 90 behind an own wall at 0.8, without hurting the wall, and in the open for 90 behind whoever it hit at 0.3 | dust and splinters jump out behind | wood booming |
| III B | Jackhammer | Swings much faster (0.34 s instead of 0.55 s) | yellow pneumatic trim on the head; quick golden arcs | a rapid pneumatic clack |
| IV | **Master Builder** | Every fifth kill, of the builder with it or of anybody within 160 of an own wall, drops a plank: walking over it repairs the closest wall by 35 % and makes the next blow golden, which throws a whole row of 175 | a golden hammer with a level in the handle whose bubble moves | a gong of brass |

Arena: Dead Blow adds 35 % instead of 75 %. Nobody has time for planks: every fifth hit makes the next blow golden.

Level III only worked with a wall, so it goes on behind whoever is hit as well. Kills with the hammer count anywhere, or level IV would be nothing without walls.

### Blades

**sword**, finished

| Level | Name | Rules | Sees | Hears |
|---|---|---|---|---|
| II | Whirlwind | The third cut in a row goes all the way around | a broader blade with a red ribbon; the ribbon and a full ring of steel show the turn | a rising swoosh, three notes in all |
| II B | Heartseeker | The third cut in a row is a stab: 1.75 times as far, 2.6 times as hard, and only for the closest one | a long, slender point; a needle of light as far as it reaches, a star where it goes in | a short, sharp hiss |
| III | Crescent Moon | Every cut sends a crescent of light ahead, 170 far, through everybody | runes along the blade light up one after the other with every cut | a thin silver tone under the swing |
| III B | Iron Guard | A cut stops whoever is about to bite or winds up, 3 at most, for 0.9 s | two prongs on the guard; a cross of white light and sparks | blade against blade, high and clear |
| IV | **Dawnbringer** | The third cut, spin or stab, calls a great sword of light down ahead: it hits everybody within 95, throws them up, and leaves hallowed ground for 3 s that slows zombies and gives a shield its strength back | a blade of white and gold light, a sword that falls out of the sky, a sun on the ground | a choir of three voices when it falls |

Arena: against somebody who attacks, Iron Guard does a quarter of a cut on top. The great sword does 60 % and only dazes as long as `daze()` allows.

**machete**, finished

| Level | Name | Rules | Sees | Hears |
|---|---|---|---|---|
| II | Trailblazer | Every cut that hits makes one 5 % faster, up to 20 %. 0.8 s without a cut end it | a green cord and two leaves on the blade; a leaf circles the feet for every cut that counts | leaves rustle in the swing |
| II B | Quality Time | A cut that finds only one does 1.5 times the damage | a heart on the blade, one that rises where it hits | two heartbeats |
| III | Disarming | Whoever survives a cut loses an arm, and every bite of theirs does 40 % less from then on | a jagged back with a hand that still holds on; the arm flies off and stays on the ground | a wet chop |
| III B | Bulk Discount | For everybody else it hits the same cut does 12 % more to all of them, 60 % at most | a price tag on the blade; yellow strokes, more the more are hit | three chops and a small bell |
| IV | **Jungle King** | Every third cut goes twice as wide and reaches further. Whoever walks ahead leaps about 40 with it, whoever stands or walks back is never moved | a black blade with a green edge that leaves leaves of light | a drum with every leap |

Arena: everybody is alone there, so Quality Time and Bulk Discount do 15 % more with every cut. Nobody bites, so Disarming pushes 1.7 times as hard. The leap does 1.5 times the damage.

**katana**, finished

| Level | Name | Rules | Sees | Hears |
|---|---|---|---|---|
| II | Paper Cut | 0.5 s after the cut it hurts once more, 40 % of the first | a sheet of paper with a red line; snippets fly, then a thin white line opens | silence, then the cut |
| II B | Chop-Chop | After every first cut the second one follows after 35 % of the usual wait | two orange arrows on the blade; the second cut crosses the first | a short, higher swish for the second |
| III | Horizon | Every fourth cut reaches 2.6 times as far in a straight line, for 1.3 times the damage. Nobody is moved: the leap of before was the same as that of the machete | the sun at the tip; light at the guard when it is ready, a line on the ground for its owner, then a long white line | the draw |
| III B | Rear View | Every cut also strikes those behind, with 60 % of the damage | the mirror of a car on the blade; a bow of steel behind the back | a second, softer swish |
| IV | **Thousand Petals** | 0.35 s after every fifth cut petals cut everybody within 135, 60 % of a cut | blossoms that fall slowly and become the cuts | a flute note, then many small cuts |

Arena: Paper Cut and the petals do half.

**claws**, finished

| Level | Name | Rules | Sees | Hears |
|---|---|---|---|---|
| II | Open Wounds | The same victim bleeds more with every hit, up to 5 times; bleeding stops when it is left alone for 2 s | crimson beads on the wrist; drops that fall ever faster | the scratches get wetter |
| II B | Prowler | You move 28 % faster while slashing | gold feral bands on the wrist; speed streaks behind your feet while slashing | a brisk forward swipe |
| III | Feast | Killing any enemy makes the next 3 swings that hit certain criticals | fang-ring in the palm; red drops fly back into the claws | a gulp |
| III B | Shredder | Every swipe sweeps twice as wide (195°) | splayed outer spurs; wide sweeping crimson arcs across the front | four tearing swipes at once |
| IV | **Elder Blood** | The blood on the ground comes along: every hit pulls it together to a third claw that strikes 0.2 s later, or right with the next swing, twice as far, up to 6 of them at 40 % | four long cuts of blood in front of the real ones | an echo of every scratch, an octave lower |

Arena: opponents do not bleed (Open Wounds hits 25 % harder instead), Feast makes every third swipe critical, the third claw does half.

**scythe**, finished

| Level | Name | Rules | Sees | Hears |
|---|---|---|---|---|
| II | Harvest | The more it pulls in at once, the more the next swing does: 8 % per head, 6 at most | golden sheaf-band; ears of pale light on the blade, one per head | the pull gets a deeper voice |
| II B | Scarecrow | No longer pulls enemies in: sweeps them strongly away instead | pale wind-guard fins; bright outward sweep arcs | a crisp gust away |
| III | Reaper's Due | Whoever has less than 15 % health left after a swing dies, brutes and bosses excepted | pale bead near the grip; a thin skull over them for a moment | a bell, once per swing |
| III B | Grapple | Every swing casts a spectral hook 240 ahead that hurts up to 4 for 45 % and pulls them in | silver chain links near the grip; a hooked line shooting ahead and pulling back | a rattling chain snap |
| IV | **Last Harvest** | Every kill leaves a soul with the blade: with 5 of them the next swing sends a second blade once around its owner, over everybody within 168. The scythe itself stays in the hand | a blade of red moonlight with souls behind it, before that a small flame for every soul | wind, and the bell rung three times |

Arena: Reaper's Due hits 25 % harder instead of finishing off, Grapple pulls opponents closer, Last Harvest sends the moonlight blade on every fifth swing at half damage.

### Wires

The wire is built into the hand of an android and comes out of its wrist. A strike is a thread that sweeps through a funnel from right to left and back again, its end lagging behind.

Everybody in the funnel is hit twice, however many they are: in the step of the press, and when the wire turns (`sweep` in `WEAPONS`, 0.13 to 0.17 s, sooner for whoever attacks faster). Not when the thread passes somebody: a strike answers at once, and all that waits is one entry in `sim.due`, which a saved game and a room that moves know anyway. The thread never touches anybody before they are hit, and whoever it touches glows in that moment.

Each of the two hits does half the damage and has half the push. The second one only renews the burning. Whatever counts per strike counts with the first one only: what a level does, the abilities of whoever holds it, one use in the statistics. What made the strike harder when the button was pressed (an ambush) counts for both, and what goes by damage (lifesteal, experience) comes out the same.

Trucks and walls keep it off. The hits are little, about a fifth to a third of the damage, the rest burns (`BURN`). The hits grow with melee damage, the burning with fire damage, and every level reaches further: 130 / 150 / 170 / 190, the twins 105 / 120 / 136 / 152, the heavy one 245 / 280 / 315 / 350. Like all fire it does little to bosses, because what has been burning for long is charred (`FIRE.char`). That is the price of its crowds, and there is no rule against it.

How far a wire reaches in somebody's hands is `reachOf()` in `src/sim/levels/wires.ts`, for the rules, the looks and computer players alike. A kit that says `stretch: 1.25` gets a quarter more.

**monowire**, finished

| Level | Name | Rules | Sees | Hears |
|---|---|---|---|---|
| II | Hot Tip | The outermost quarter burns 1.6 times as hot | a fingertip glows white, and it flashes where the wire ends | it sings where the wire turns |
| II B | Deadline | Every strike leaves a curved line 72 % of the way out for 1 s: whoever steps over it burns | a bright diamond on the back of the hand; a thin glowing line on the ground | the line hisses |
| III | Merry-Go-Round | Every third strike goes all the way around, there and back | an arrow around the wrist; the thread runs in a full circle, sparks at the wrist when it is ready | deeper, with more air in it |
| III B | House Arrest | Ties the legs of everybody it hits for 0.7 s, then nobody can tie them for 2.4 s | a cuff at the wrist; two loops around whoever is held | wire being wound up, a click |
| IV | **Burnout** | Whoever burns already takes 35 % of what is left of it at once, and is out. The way back leaves every fire as it is, the next strike lights them again | red and gold; a burst, flames and then only smoke | a dull bang |

Arena: a line, the tip and the full circle do what they always do, fire is weaker there anyway. House Arrest holds for 0.4 s within the limits of `daze()`, Burnout takes 40 %.

**twinwire**, finished, one form per level

| Level | Name | Rules | Sees | Hears |
|---|---|---|---|---|
| II | Hot Gossip | Its fire jumps gaps of 34 and to 4 others at a time | copper, two bright knuckles; sparks fly from whoever is hit | a deeper sizzle |
| III | Hands Off | Whoever comes closer than 62 while it is in the hand catches fire, from behind as well | steel blue with two warning signs at the wrist; a faint ring as far as it burns | a hum under it |
| IV | **In It Together** | Every fourth strike ties up to 12 together for 3 s. If one of them dies, the others take 45 % of a hit with all of its fire | red and gold, a wire from port to port; glowing wires from one to the next, the one that goes off like a fuse | three notes, then one for every wire that burns through |

Arena: nobody stands close together, so Hot Gossip hits 1.1 times as hard, and every fourth strike 1.5 times as hard.

**longwire**, finished, one form per level

| Level | Name | Rules | Sees | Hears |
|---|---|---|---|---|
| II | Sonic Boom | The end of the wire bangs: 35 % of the hit and 0.5 s of stun for everybody within 60 | a white ring around the drum; another one and dust where it bangs | a bang from far away |
| III | Campfire | Whoever burns to death leaves a fire for 2.5 s that lights others | copper, flames on the drum; a small fire on the ground | flames that go up |
| IV | **Lighthouse** | Every fourth strike stays for 1 s, turns with its owner and cuts five times for 35 % | red and gold, a light in the drum; a beam that trembles | a hum that stays |

Arena: the boom does half, Campfire hits 1.1 times as hard, the beam does half.

### Shields

Against zombies every hit wears the shield down, also one that is not blocked or that comes during the bash (`SHIELD.wear`), and it refills only after 2.5 s without a hit (`SHIELD.rest`). A perfect block costs nothing. However hard one is, it never takes more than half (`SHIELD.most`): it stands up to a big blow, not to a crowd. The wear starts after wave 5 and counts in full from wave 10 on. In the arena a shield loses only the damage it blocks.

**buckler**, finished

| Level | Name | Rules | Sees | Hears |
|---|---|---|---|---|
| II | Riposte | After a perfect block the other hand strikes at once | a polished rim; light runs along the arm that is about to strike | a bright ring |
| II B | Tortoise | Raised, it blocks from every side. 0.93 of the strength of II | plates of a shell all around the knight; a spark on the side it was hit | a knock on a hollow shell |
| III | Discus | Letting go once it was up for half a second throws it: it hits up to 3 of those ahead and is back after 0.48 s, until then it cannot be raised. With nobody in reach it stays on the arm | it flies flat and spinning; a bow of light runs out as long as it can be thrown | a humming disc, the hand that takes it |
| III B | Right Hook | A perfect block hits whoever attacked and throws them back | a fist of iron in the middle, a wedge of light and a star where it lands | iron on a jaw |
| IV | **Echo** | A perfect block sends out a ring, 115 around, that stuns for 0.8 s and hurts a little. The next one after 2 s | a silver mirror that is bright when it can ring | a chord that fades |

Arena: the disc and the ring do half the damage, the punch 0.4. A shield that pays somebody back does not do it again for their thorns.

**kite**, finished

| Level | Name | Rules | Sees | Hears |
|---|---|---|---|---|
| II | Umbrella | Raised, whatever still gets through does a third less to the knight, from all sides, and a fifth less to friends within 150 | blue cloth on the arm, and a canopy of it over whoever is behind | the cloth cracks when it goes up |
| II B | Featherweight | Raised, it does not slow down | two feathers at the back, a breath of air when it goes up | a gust |
| III | Breakwater | Standing still with it raised for 0.5 s: nothing pushes any more, and biters fall back 2.5 times as far | feet grow out at the bottom and dig in | a dull ram into the ground |
| III B | Thunder Block | Every block hits up to 8 ahead, 120 far | a bolt of brass across the front, a front of pressure as wide as it hits | a clap that rolls away |
| IV | **Lionheart** | It stores what it blocks. Letting go or a broken shield sends a lion of light ahead, 260 far, the fuller the harder. Below 15 % there is none | a golden lion whose eyes fill up, a bow shows how far | a roar |

Arena: thunder and the lion do half the damage, and nobody falls back twice as far.

**spiked**, finished

| Level | Name | Rules | Sees | Hears |
|---|---|---|---|---|
| II | Fishhook | Biters keep a hook: 3 s of damage, up to 3 at once | hooks on the spikes; one sticks in them | a snap |
| II B | Jawbreaker | A blocked bite costs the shield 60 % less. The one that breaks it breaks it | a second plate riveted onto the first, teeth that fly off | something hard on something harder |
| III | Porcupine | Every sixth block shoots 7 spikes ahead as a fan | the spikes grow with every hit | a crossbow, many times |
| III B | Pressure Cooker | Raised, the spikes charge for up to 2 s. The next one who strikes the shield takes all of it | one long spike in the middle that fills up with red | a spring that lets go |
| IV | **Iron Maiden** | A perfect block shuts in whoever bit: held for 2 s, and whatever is done to them is done to 8 neighbours too, at a third. One at a time | two halves of black iron with a red glow inside | iron doors |

Arena: whoever strikes the shield from close by takes the damage of a hook once, or 0.35 of the charge. Jawbreaker saves 30 %. The iron maiden needs a crowd: there a perfect block hurts and stuns for a moment.

**tower**, finished

| Level | Name | Rules | Sees | Hears |
|---|---|---|---|---|
| II | Loophole | Behind the raised shield the other hand is not slowed any more | a slit with light in it, a flash when the hand strikes through it | a slide of metal |
| II B | Plan B | When it breaks, another one with 60 % of the strength is there at once. The next spare one after 20 s | the spare one, folded on the back as long as there is one | one is thrown away, the next one snaps into place |
| III | Drawbridge | Letting go once it was up for 0.7 s drops it ahead, 118 long: everybody under it lies there for 1 s. It is back after 0.5 s. With nobody under it, it stays on the arm | it falls over like a gate | chains, then a crash |
| III B | Plough | Walking forward with it raised pushes up to 4 of those ahead along, nobody big and no boss | the blade of a plough, dust to both sides | steel over gravel |
| IV | **Castle** | Raised for 2 s it grows walls to both sides, two pieces each. They stop zombies, shots of friends pass over them, and they stay up to 6 s after moving on | stones that fill up, then two wings with battlements | stone on stone, a horn |

Arena: the walls of the castle stay for 2 s, and the plough pushes opponents as well, a bit slower.

### Thrown weapons

**shuriken**, finished

| Level | Name | Rules | Sees | Hears |
|---|---|---|---|---|
| II | Boomerang | A star that has hit somebody comes back into the hand, its shot is not used up | a red bow; a curved way back | a small catch |
| II B | Pinball | A star passes on through 2 more | three coloured bumpers; a pink streak | a higher bell with every throw |
| III | Stragglers | Stars stay for 5 s where they end, 8 at most. A throw past them makes up to 4 fly at the same target, for 60 %. Those that come back to the hand do not stay | a small star beside the big one; they glitter on the ground | a chime when they come loose |
| III B | Circular Saw | The first one a star hits is cut twice more, 35 % each, while the star flies on | teeth all around; sparks where it saws | a short rasp |
| IV | **Constellation** | Every fifth throw draws lines between the last 6 places where stars have hit somebody in the last 3 s: whoever stands on a line is cut. It waits until there are two places | thin lines of blue light with the stars at their corners | a string plucked per line |

Arena: the lines do 40 %, the saw 20 % instead of 35 %, and every star of Pinball 20 % more.

**kunai**, finished

| Level | Name | Rules | Sees | Hears |
|---|---|---|---|---|
| II | Thumbtack | Every hit pins to the ground for 0.35 s, a boss for much less | the red head of a tack; they stick out of the zombie | a thud |
| II B | Money Back | A kill with the kunai in the hand puts all of them back at once | a coin on the handle; kunai fly back into the hand | two coins |
| III | Firecracker | The third one in the same body within 5 s blows up, 80 around | a fuse that burns; scraps of red and white paper | a hiss, then a pop |
| III B | Coffin Nail | The less health somebody has left, the harder it hits, up to twice | a small coffin on the blade; a violet stroke once it is more than half | a hammer on wood |
| IV | **Dandelion** | Every fourth throw flies out to all sides, 9 more than usual. Flying Thunder of before needed an ability that not everybody has | yellow seals; a ring of seeds | a gust, then many small whistles |

Arena: a hit holds for 0.4 s as often as `daze()` allows, the firecracker does 90 %, Coffin Nail adds 50 % at most, and every hit gives back one kunai, since nobody dies twice.

**axe**, finished

| Level | Name | Rules | Sees | Hears |
|---|---|---|---|---|
| II | Egg Hunt | It stays in the ground for 7 s where it ends, 6 at most. Walking over it puts it back into the hand | a painted egg on the handle; it sticks out of the ground and shakes | wood humming |
| II B | Cartwheel | Where its flight ends it rolls 190 further through everybody, for 35 % of the damage. Only walls stop it | two wheels on the handle; a blue ring and dust as long as it rolls | four bumps, each softer |
| III | Empty Pockets | Every axe missing in the hand makes the next one 25 % harder. Whoever never runs out goes round in threes | a patch on the handle; the axe burns, more the fewer are left | a deeper breath with every throw |
| III B | Belly Flop | Where it ends everybody within 80 gets 15 % of the damage and is pushed | drops on the blade; a ring of water | a splash |
| IV | **Ragnarok** | Every third axe is as big as its owner and rolls through everybody | a giant axe of ice and iron, a furrow in the ground | a horn, then many whistles |

Arena: the splash does half.

**fuma**, finished

| Level | Name | Rules | Sees | Hears |
|---|---|---|---|---|
| II | Blender | It stays at its farthest point for 0.6 s and cuts three times there, 40 % each | the red knob of a blender; a grey disc that stands still | the hum holds its note |
| II B | Yo-Yo | It comes home 1.3 times as fast, and whoever catches it can throw again at once | a string around the hub; a ring when it is caught | a hand on wood |
| III | Walkies | It follows the steps of its owner: to the side while it flies out, everywhere while it stands | a leash with a tag; its trail shows the curve | the hum follows the curve |
| III B | Ferris Wheel | It is 1.6 times as wide | a coloured cabin on every arm, four lights that go around | slow, deep swooshes |
| IV | **Black Moon** | While it is out, a shadow of it circles its owner, 70 away, and does 28 % to whoever is close | black with a white rim like an eclipse | two hums that beat against each other |

Arena: the cuts on the spot and the shadow do half, the Ferris Wheel does 30 % more.

**molotov**, finished

| Level | Name | Rules | Sees | Hears |
|---|---|---|---|---|
| II | Family Size | Every pool of fire is half as wide again: 102 instead of 68 | a measuring stripe on the bottle; the fire spreads further | a deep "whoomp" |
| II B | Quarterback | It is thrown half as far again, up to 500, and flies faster | the laces of a football on the bottle | a long whistling throw |
| III | Tar Pit | Every second bottle is tar: 130 wide, for 6 s, slows down by 85 % and does not hurt. Bosses are slowed half as much | tar runs down the neck; a wide black pool | dull glass, something thick |
| III B | Headache | Whoever is closest to where it breaks, 30 away at most, takes 1.3 times its damage on top | a plaster on the bottle; stars around a head | glass on a skull |
| IV | **Last Orders** | The third bottle is a whole crate: 6 bottles burst in a row, away from the one who threw it | a crate with a burning rag | a crate of glass, then a run of flames |

Arena: a bottle on the head does 40 %, the crate half.

### Fire

Everything that burns goes through `src/sim/burn.ts`: of several fires only the strongest one counts, however many patches lie on top of each other. A player has 32 burning patches on the ground at most (`FIRE.patches`), and one right on top of another of its kind only feeds it. On screen no two flames of burning ground stand in the same place, and barrels are drawn above it.

The longer a zombie burns, the less any fire does to it, no matter whose it is (`FIRE.char`, what counts as fire is at `isFire()`): fire is for many, not for one that lasts. Without flames it recovers just as fast. It starts after wave 5 and counts in full from wave 10 on, never in the arena, where only players burn.

**torch**, finished

| Level | Name | Rules | Sees | Hears |
|---|---|---|---|---|
| II | Breadcrumbs | A burning drop falls for every 60 walked: a trail of small fires | burning drops | dripping and hissing |
| II B | Branding Iron | Whoever burns already takes 1.5 times the damage | a glowing iron; embers where it hits | the iron sizzles |
| III | Fire Eater | Every fifth swing is a breath of fire, 138 far | a bottle on the grip; a stream of fire from the mouth | a sharp breath out |
| III B | Fire Wheel | Every swing goes all the way around | a small wheel with spokes; a ring of flames around the owner | the flame goes around once |
| IV | **Phoenix Feather** | Every eighth swing a bird of fire rises that flies one circle around the owner, 110 away | a feather of fire in the hand, the bird | a cry, wings |

Arena: the breath and the bird do half. The iron does 20 % more to everybody, burning or not, the drops and the wheel make every swing a little harder.

**flaregun**, finished

| Level | Name | Rules | Sees | Hears |
|---|---|---|---|---|
| II | Like Moths | Zombies turn towards the flare for 1.5 s, bosses do not | a moth on the gun; a flare that stands in the air and flickers | a whistle |
| II B | Sparkler | The flare sticks to the one closest to where it lands and sprays five times, 18 % of its damage each, in 1.25 s | a sparkler in the barrel; sparks that go along with them | spraying sparks |
| III | Limelight | Whoever stands in the light of a flare, 120 wide and for 3 s, takes 15 % more from everybody. Two lights at most, they do not add up | a spotlight below the barrel; a soft red circle of light on the ground | a fuse burning |
| III B | Rapid Fire | A third less between two shots, and a round is in after 0.32 s instead of 0.5 s | rounds in three colours, sparks in the same | a rocket that whistles off |
| IV | **Fire Mission** | Every third flare calls in 5 shells from off the field | rings where the shells will land | a radio click, whistling, impacts |

Arena: nobody runs to a light and the light changes nothing, both make the flare burn 10 % hotter instead. The sparkler does 40 %, the shells a fifth.

**sprayer**, finished

| Level | Name | Rules | Sees | Hears |
|---|---|---|---|---|
| II | Slow Burn | It wets for 4 s: whoever is wet burns twice as long, whoever lights them | a candle on the tank; dark, shining zombies | a thick gurgle |
| II B | Caramel | Every tenth shot is caramel that holds whoever it hits for 0.5 s, bosses for a share of it | golden drops that hang from the nozzle; a puddle of caramel around the feet | a sticky smack |
| III | Geyser | Letting go for 1 s builds up pressure: then 16 shots of a jet, twice as far and 1.45 times as hard | a gauge on the tank, its needle trembles | a valve |
| III B | Watering Can | Three streams side by side, each with 45 % of the damage | the rose of a watering can at the nozzle | three hisses, one above the other |
| IV | **Hellhound** | The flames turn towards zombies by themselves, 95 far | three nozzles shaped like dog heads | three voices that snarl |

Arena: wet clothes do nothing, the flames do 12 % more instead. The three streams do 75 % each.

**flamer**, finished

| Level | Name | Rules | Sees | Hears |
|---|---|---|---|---|
| II | Wildfire | Whoever dies while burning, with the flamer in the hand of its owner, flares up and lights up to 6 within 66, every 0.25 s at most | a ball of fire where they fell | a gulp of air |
| II B | Fire Lance | The flame reaches 210 and strays little | the point of a lance; a long thin flame | a higher, thinner roar |
| III | Blue Flame | Held on the same one for 1 s it turns blue: 1.7 times the damage for as long as it stays on somebody | a blue core | the roar becomes a hiss |
| III B | Firewall | The flames push 13 times as hard | a piece of a brick wall; waves that run ahead | a deeper roar with a thump |
| IV | **Dragon's Lung** | The last shot of the tank is a wall of fire that walks 250 ahead | a tank with ribs that move; a wall of flames across | a long breath, the roar of the wall |

Arena: nobody is there to spread to, so the wildfire burns 12 % hotter instead. The flame turns blue after a second of steady fire, whoever it hits. The wall does half.

**dragon**, finished

| Level | Name | Rules | Sees | Hears |
|---|---|---|---|---|
| II | Big Mouth | Two balls circle around each other: one shot, twice as wide, that hits everybody once on its way | big lips; two balls like a double helix | a pair of roars |
| II B | Heartburn | The first one it hits takes 1.7 times the damage | a heart that glows through the scales; a small, white-hot ball | a dull thud with a hiss |
| III | Hoard | Every third kill gives a shot back | coins below the belly; one that flies back | a coin |
| III B | Cold Feet | Whoever stands within 70 of a hit runs away for 1.2 s, bosses do not | two blue footprints; drops of sweat fly off whoever runs | a squeal that gets higher |
| IV | **Ancient One** | Every sixth shot is the dragon itself: it winds from zombie to zombie for 2 s and leaves napalm behind | a dragon of fire with a body of flames | a deep roar |

Arena: nobody runs away, so Cold Feet pushes 1.8 times as hard instead. Hoard and Heartburn make every shot harder, Big Mouth a little.

### Magic

**wand**, finished

| Level | Name | Rules | Sees | Hears |
|---|---|---|---|---|
| II | Shooting Star | A bolt grows on its way: at the end of its range it hits 1.9 times as hard as at the start | a bolt that gets bigger and brighter the further it flies | the same glass note with breath around it |
| II B | Bogeyman | Every fourth bolt frightens whoever it hits, who runs away for 1.8 s | a small skull on the wand; a pale face with streaming hair flies ahead of the bolt | a scream that gets lower |
| III | Evil Eye | Every hit on the same one adds 20 % to all further ones, three times at most. 4 s without one and it is gone | a violet eye; a sign on the ground below the cursed one that gets fuller with every hit | a word spoken backwards when it is full |
| III B | Forked Lightning | A bolt that hits somebody goes on as two weaker ones that look for others, 190 far. They split no more | a red split tongue at the tip; two thin red bolts that wriggle | two hisses, one after the other |
| IV | **Bone Conductor** | Every bolt leaves a note where it ends, 5 at most, for 7 s. The sixth bolt plays them one after the other, each flies at whoever is closest to it | a conductor's baton, notes with small skulls as heads | a short tune that depends on how many there are |

Arena: nobody runs away in fear, that bolt hits 1.35 times as hard and throws back. Nobody is cursed, instead Evil Eye makes every bolt hit 1.3 times as hard.

**skullstaff**, finished

| Level | Name | Rules | Sees | Hears |
|---|---|---|---|---|
| II | Chatterer | The skull bites everybody it passes a second time, for 30 % | brass jaw-clasp on the shaft; a jaw that moves | teeth |
| II B | Bloodhound | Skulls fly 740 far and turn sharply to hunt targets down | amber collar and fangs; warm gold tracking streak | a higher hunting howl |
| III | Company | The skull of a killed zombie joins the flying one, up to 3 per shot, a quarter as strong | small side skulls near the grip; a row of skulls | the teeth of all of them |
| III B | Grasping Hands | Every skull leaves skeletal hands in the ground (3 at most, 3.5 s, radius 78) that slow by 50 % | bone fingers on the collar; a cold grave ring with reaching hands | gravel and clacking bones |
| IV | **Lich Lord** | The skulls come back instead of being lost: up to 6 keep watch and bite whoever comes close, the next shot sends all of them | a crown of skulls that circles the owner | a low choir that gets fuller |

Arena: nobody joins (Company hits 25 % harder instead), Grasping Hands hits 20 % harder and slows opponents.

**soulstorm**, finished

| Level | Name | Rules | Sees | Hears |
|---|---|---|---|---|
| II | Undertow | Souls that find nobody come back and wait around the caster, 8 at most. They leave by themselves for whoever comes within 210 | teal soul beads on the shaft; souls going round | a sigh |
| II B | Will-o'-Wisp | Souls stream 820 far in a tight focused jet | lantern prongs on the shaft; long pale cyan streaks | a higher focused choir |
| III | Lament | Four souls in one body make it scream: everybody within 95 is hurt and stops for 0.6 s | screaming skull medallion; rings of sound, a face that is all mouth | a scream, not loud |
| III B | Soul Eater | All four souls fuse into one giant soul with 3.4 times the damage and heavy knockback | violet devourer ring; one massive glowing soul | a deep heavy chord |
| IV | **Eye of the Storm** | Every fifth shot in a row, about 2 s of holding the button, opens an eye: a whirl that moves slowly ahead for 3 s, pulls at everybody and spits a soul every 0.3 s | a green whirl with an eye | wind that keeps growing |

Arena: Lament hits 25 % harder instead of screaming.

### Bows

**bow**, finished

| Level | Name | Rules | Sees | Hears |
|---|---|---|---|---|
| II | Hawkeye | Letting go within 0.28 s after the full draw hits 1.5 times as hard. A quick shot never does | the tip flashes, rays run together there; a long line of light behind the arrow | a clean high note |
| II B | Windrunner | Drawing no longer slows down | two feathers on the bow, wind behind the feet while it is drawn | the string and a gust after it |
| III | Third Strike | Every arrow sticks for 20 s, also a quick one. The third one in the same body hits three times as hard | steel thorns on the bow, arrows in the zombie | a snap as the third one goes in |
| III B | Shatterstar | Every arrow bursts where its way ends: 5 splinters all around, 135 far, each with 30 % of the damage | split wood on the grip; splinters that turn as they fly | dry wood that breaks |
| IV | **Wild Hunt** | Every third full draw calls a spirit stag that runs 430 along the arrow's way and throws up to 12 aside for a quarter of the damage | a bow of antlers, a white stag | hooves, a horn far away |

Arena: no arrows stick, instead Third Strike makes every arrow hit 1.5 times as hard. The stag does half.

**crossbow**, finished

| Level | Name | Rules | Sees | Hears |
|---|---|---|---|---|
| II | Harpoon | The bolt takes the first one it hits along and nails them to the second one or to a wall: 1.2 s, and a quarter of the damage again. Brutes and bosses are too heavy | a rope drum on the stock, a barbed bolt that sticks in both | a chain that tightens |
| II B | Clockwork | Drawn again 35 % faster, including the ballista | a brass crank wheel on the stock; warm golden bolt streak | a snappy shot followed by ratchet clicks |
| III | Tripwire | Every bolt strings a wire from where it hits or stops at a wall back to the shooter for 3 s: whoever crosses it falls for 0.7 s and limps afterwards, 12 at most | steel wire spools on the limbs; a thin shining line with a glint that runs along it | a twang per fall |
| III B | First Blood | Whoever is still unhurt takes twice the damage, on the ballista too | a gleaming gold broadhead on the nose; a gold-white starburst flash on an unhurt target | a sharp crack with a bright steel chime |
| IV | **Ballista** | For crowds: a bolt as long as its owner carries up to 6 along to the end of its way, a brute, a boss or a crate, and explodes there, 85 around. Who is left is nailed there. 1.8 s from one to the next | huge, on a wooden frame, a bundle of zombies at its tip | a rope under load, a boom |

Arena: nobody is nailed, Clockwork is drawn again faster, Tripwire trips once, First Blood does half as much damage again to an unhurt opponent, and the ballista explodes in front of an opponent.

**tribow**, finished

| Level | Name | Rules | Sees | Hears |
|---|---|---|---|---|
| II | Crossfire | The three arrows fly in an arc and meet at the distance of whoever is aimed at, with quick shots as well | teal sight prongs on the limbs; three ways that cross, a small ring where they meet | three whistles that end on the same note |
| II B | Chain Lightning | Every arrow hit arcs a spark to a nearby enemy within 130 for 55 % of the damage, up to twice per arrow | gold spark coils on the limbs; lightning arcs and yellow sparks | a snappy electric shot and a crackle per jump |
| III | Cold Snap | Every arrow chills whoever it hits for 2.5 s, slowing them down | frosted limb tips and pale blue arrowheads; an icy burst on hit | a crisp glass chime |
| III B | Shish Kebab | Heavy steel arrows fly 1050 far and pierce up to 6 bodies | steel lance fins on the grip; long gleaming white-cyan streaks | a sharp metallic whistle and ring per pass |
| IV | **Rain of Heaven** | A shot at full draw also goes up: 9 arrows come down around the target 0.8 s later, each on up to 3 | wings on the bow, the shadow of every arrow on the ground | nothing for a moment, then rain |

Arena: sparks need a crowd, frost does nothing on top, Shish Kebab flies further, the rain does 40 %.

### Tools

**trap**, finished

| Level | Name | Rules | Sees | Hears |
|---|---|---|---|---|
| II | Spring | The first one on it is thrown onto the thickest crowd within 140 and stuns for 0.5 s where it comes down. It is ready again after 5 s. A boss is only held | a coil under the spikes that is up while it is ready | a spring, then a thud |
| II B | Wolf Trap | Steel jaws snap shut on the first one for 19 damage and hold it for 1.5 s, ready again after 4 s | toothed steel jaws around the rim that open and shut | a heavy iron snap |
| III | Clothesline | A wire between two own traps within 160 cuts whoever crosses it | a wire between them that trembles | a hum |
| III B | Booby Trap | Every 1.2 s it fires an iron dart at the nearest enemy within 175 for 8 damage | a small brass launcher on the plate; iron darts flying out | a sharp twang |
| IV | **Assembly Line** | Every trap sends a saw along its wire and back, or around its rim when alone or without a wire | a round blade on a rail | a sawmill |

Arena: nobody is thrown, Spring holds the opponent for a moment; Wolf Trap, Booby Trap and Assembly Line deal half damage (Wolf Trap holds for 0.4 s).

Wires, jaws, darts and saws wear a trap down like its spikes do, and the spikes do less from level II on than they did: 1.05, 1.2 and 1.3 instead of 1.25, 1.7 and 2.3 (`TRAP_POWER`). There is no limit to the number of traps.

**defib**, finished

| Level | Name | Rules | Sees | Hears |
|---|---|---|---|---|
| II | Live Wire | Whoever was shocked passes it on once, at 0.3, to somebody within 10 who is not stunned, within 1.4 s | small sparks jump along | a crackle that travels |
| II B | Heartstopper | The first target takes 50 % extra shock damage and is stunned for 0.5 s | a heavy red charge; a bright gold bolt on the target | a deep heavy jolt |
| III | Clear! | Every shock throws back whoever is within 85 of the medic, and a friend who is brought back stands in one of 175 that stuns for 1 s | a white ring | a heartbeat, then the shock |
| III B | Pacemaker | Recharges much faster (4 s instead of 5 s) | a blue pulse ring on discharge | a crisp recharge chime |
| IV | **Lazarus Machine** | The shock leaves a heart for 5 s, one at a time. It beats once a second and shocks 3 close to it. A killing blow against the medic or a friend within 110 of it leaves 1 health instead, once every 30 s | a heart of light on the ground with waves, pale while it cannot hold anybody | a heartbeat that everybody hears |

Arena: Live Wire chains onto the opponent at 0.25 without stun, Heartstopper adds 40 % without extra stun, and the heart only shocks at half strength.

Level III was only about reviving and did nothing for a medic alone. Without the 30 s the heart would have made immortal: the defibrillator is ready again long before it stops beating.

## Abilities

Level III is what the ability was made for. I is weak on purpose, so levels I and II are allowed to be small forms.

### Turret, finished

**turret**

| Level | Name | Rules | Sees | Hears |
|---|---|---|---|---|
| I | Turret | single shots, 340 far | as before | as before |
| II | Flame Tower | a cone of fire, 165 far, burns up to 4 at a time and sets them alight; sweeps across the crowd | a tank and a wide nozzle with a pilot light, flames | a roar as long as it burns |
| III | Rocket Tower | a rocket every 2.4 s, 430 far, area of 85; it aims where most of them stand | a rack with two tubes, rockets with a tail of smoke | a hiss and a boom |
| IV | Storm Tower | lightning every 1.35 s into 5 of them, each jump a bit weaker, stops them for 0.35 s; a broken tower discharges once more | a coil with rings, sparks that run up it before every strike | humming that rises to the strike |
| V | **Bastion** | all of it at once: fire for whoever is close, a gun for whoever is far, 3 rockets every 4 s for the crowd, lightning back at whoever bites it | a fortress on feet with a double gun, tubes on the shoulders and a coil in the middle, white and gold | the gun with a deep second voice, a horn before the salvo |

Arena: lightning goes through `daze()`, the salvo is one rocket.

**springplate** (finished)

Tapping slams it down where the tinkerer stands: everybody within 115 flies away. Then it stays, as many as one likes but each makes the next one recharge more slowly, and throws whoever steps on it where the tinkerer was aiming: up to 3 at once, every 0.75 s, brutes half as far, bosses not at all. Its lamps show what is left. Players on the own side are thrown where they walk, unhurt in the air, and wear nothing down.

| Level | Name | Rules | Sees | Hears |
|---|---|---|---|---|
| I | Spring Plate | throws 220 far; 8, 12, 15, 17 and 19 times from level to level | a sheet of metal with yellow angles, a coil that jumps out | a slam and a loose spring |
| II | Domino Plate | 260 far; whoever comes down hits up to 4 below, who fall as well | an orange bumper, a ring where they land | pieces falling one after the other |
| III | Quake Plate | 300 far; a friend who lands makes the ground quake, 105 around, 0.6 s of stun | blue rubber, a crater and a wide ring | a deep rumble with stones |
| IV | Clay Pigeons | they stay up for 0.9 s, the own turrets aim at them first and do double damage. There is no limit to how many join in: all of them shoot at the same one, so with 10 turrets it is less than a fifth more | a target in red and white | the arm of a throwing machine and a whirr |
| V | **Launch Pad** | they fly to where most of the others stand within 430 and burst there, 85 around | a white and pink pad with running lights, a trail of sparks, fireworks | a rocket going up, a bang that crackles |

Arena: the slam pushes and stuns through `daze()`. Opponents who walk onto it fly 130 where the tinkerer was aiming, then no plate throws them for 2 s; from II on the landing hurts, from IV on it stuns for a moment.

### Movement

**dash**, finished

| Level | Name | Rules | Sees | Hears |
|---|---|---|---|---|
| II | Slipstream | For 0.5 s after it attacks do 25 % more: shots fly 1.6 times as fast through one more, blades reach 22 further | streaks along the weapon while it lasts | a whip |
| III | Shoulder | Whoever is in the way is thrown aside, takes a little damage and is stunned for 0.5 s | dust and sparks at everybody it meets | a bump for each |
| IV | Encore | A kill within 1 s after it gives it back, not twice in a row | a second shadow waits at the feet | a finger snap |
| V | **Afterimage** | An image stays at the start for 1.5 s after it. It draws them, and repeats every attack of its owner at half strength at whoever is closest to it | a blue likeness of its owner that turns to whoever it attacks | the attack once more, as if through a wall |

Arena: shoulder and image do half.

**roll**, finished

| Level | Name | Rules | Sees | Hears |
|---|---|---|---|---|
| II | Rolling Start | Getting up costs no time any more: the roll ends in a run, 15 % faster for 1 s | dust and lines at the heels | quick steps after the thud |
| III | Low Profile | Acid and bites that miss during it make the next shot or blow within 2.5 s critical | a glint at the muzzle, a bow around the player runs out | a "tsk" |
| IV | Bowling | Whoever is rolled into falls for 0.45 s | a white pin flies off | pins |
| V | **Human Cannonball** | After a hit the next one within 230 in the direction of the roll is marked for 0.8 s. A second press bounces there, 4 times at most, and strikes each 30 % harder than the one before. Without a press it is over. Nothing hurts for 0.24 s after a bounce, and the next roll waits at least 0.4 s | a ball in red and white stripes; dots and a ring that closes show where a press would lead | a cannon, then a drum per bounce |

Arena: one bounce, off an opponent and 190 away from them, to where the ring is; the blow does half.

**ram**, finished

| Level | Name | Rules | Sees | Hears |
|---|---|---|---|---|
| II | Snowplough | Up to 8 who are hit are pushed along and lie there in a heap for 0.9 s at the end. Whoever was stunned before is taken along, too | a plough in front of the tank, then the heap | bodies that fall on each other |
| III | Wrecking Ball | A wall, a brute or a boss ends it in a quake: 120 around, 0.8 s of stun | stones break out, a thin ring | a wall falling |
| IV | Second Gear | Pressing again turns once in the middle of it, to where the feet go, and starts over | sparks at the feet | brakes |
| V | **Juggernaut** | A train: twice as long, brutes too, and the heap explodes at the end, 130 around | horns of light, steam like a locomotive | a steam whistle |

From level I on only a quarter of the damage gets through during it, like in a bullet storm, also in the second gear and in the train. Nothing pushes or stuns the tank meanwhile, and flames go out. At its end that is over at once.

Arena: nobody is pushed along, the quake and the explosion do half, and half the damage gets through.

**blink** (on hold: nobody carries the teleporter since the tinkerer has the spring plate, so it belongs to no work package)

| Level | Name | Rules | Sees | Hears |
|---|---|---|---|---|
| II | Static | Leaves a spark at the start that shocks the first one to touch it | a small blue ball | a crackle |
| III | Swap Meet | Aiming at an own turret swaps places with it | two flashes | two pops, high and low |
| IV | Return Ticket | The key again within 2 s goes back | a ring stays at the start and runs out | a clock |
| V | **Wormhole** | Both ends stay open for 3 s: friends, shots and rockets go through | two round windows that show the other side | a low hum in two places |

**hop**, finished

| Level | Name | Rules | Sees | Hears |
|---|---|---|---|---|
| II | Hard Hat | Landing on somebody does 26 and throws them flat for 0.7 s, 6 at most | a yellow helmet of light | a bonk |
| III | Scaffold | Taking off within 52 of an own wall goes half as far again and gives it back 10 % | dust and planks off the wall | a spring board |
| IV | Double Jump | The key again in the air jumps once more, 0.6 as far, in any direction | a second puff in the air | the same note a fifth higher |
| V | **Crane Drop** | The second jump comes down with a load of bricks: 85 around, half as hard again, and a piece of wall is left behind the builder for 4 s, 2 at most | the hook of a crane, the shadow of the load, bricks | a winch, then the load |

Arena: landing on an opponent does half.

The second jump is predicted like the first. Holding the key does not do it.

**leap**, finished

| Level | Name | Rules | Sees | Hears |
|---|---|---|---|---|
| II | Barbed | The caltrops stay in the feet: slow for 2 s after leaving them | spikes at their feet | small clinks |
| III | Parting Shot | An arrow is loosed at the closest one while in the air | an arrow backwards | string and flight |
| IV | Bait | It leaves a piece of meat among the caltrops that draws them for 2.2 s. The caltrops do 30 % less for it | a bone with meat, flies above it | something wet, then flies |
| V | **Owl's Flight** | The time in the air doubles, to the same place. The hunter can turn meanwhile, and 5 arrows go at whoever is close to the aim | wings of light, a line where the arrows go | soft wings, five strings |

Arena: nobody limps or wants the bait, arrows do 60 %.

**firedash**, finished

| Level | Name | Rules | Sees | Hears |
|---|---|---|---|---|
| II | Rocket Boots | It starts with a small explosion that pushes away and lights whoever is within 88 | a ring and a black star on the ground | a rocket |
| III | Burning Circle | The feet go on burning for 1.8 s. Closing a circle with the trail burns everybody inside, 14 at most | burning feet; the circle fills with fire | a "whoomp" |
| IV | Smoke Screen | The trail smokes for 3.2 s: it slows down by 35 % and swallows acid | pale smoke on both sides of the trail | a long hiss |
| V | **Comet** | The dash can be bent while it lasts, and right after it the trail explodes from start to end | a comet with a tail | a run of explosions |

Arena: smoke only slows down, the boots and the circle do half. The trail gets weaker from level to level, because more and more comes on top of it.

**vanish**, finished

| Level | Name | Rules | Sees | Hears |
|---|---|---|---|---|
| II | Smoke Bomb | Everybody within 115 of the start is stunned for 0.8 s | a purple ball of smoke | a soft pop |
| III | Footsteps | Walking past somebody marks them, up to 3: the first blow out of hiding hits all of them, whatever weapon it is and wherever they are | a small blade over them, and over the ninja one for each | a heartbeat per mark |
| IV | Borrowed Time | A kill out of hiding hides again for 1 s, twice at most. Attacking ends it early | a shadow closes and opens | a reversed breath |
| V | **Night Falls** | It becomes night where the ninja vanishes, for 3.6 s: whoever stands within 220 sees nobody, neither friends nor clones, and every blade of the ninja hits them as from behind | a dark circle with stars, zombies as outlines | crickets, muffled steps |

Arena: the circle is 120, and smoke stuns nobody.

**wraith**, finished

| Level | Name | Rules | Sees | Hears |
|---|---|---|---|---|
| II | Cold Touch | Whoever is passed through shivers: 35 % slower for 2 s | breath turning to frost | glass |
| III | Collector | Passing through the living takes a soul from every fourth who was still warm. Only the necromancer has a use for them | a soul torn out | a sigh |
| IV | Possession | Ending it inside a zombie, bosses excepted, takes it along: it fights for the caster for 5 s, without a second life | green eyes in it | two voices |
| V | **Banshee** | The end is a scream: everybody within 260 who was passed through during the last 5 s runs away for 2 s, brutes for 1 s, and gives a second soul when dying meanwhile | a white face as big as the field of the scream, thin enough to see through | a scream that sinks |

Arena: only the scream works, it stuns for 0.4 s.

**bats**, finished

| Level | Name | Rules | Sees | Hears |
|---|---|---|---|---|
| II | Blood Trail | The bats bite whoever they pass, once. No health for it, not even lifesteal | red eyes | squeaks |
| III | Scatter | They fly as three swarms, 92 apart, and all of them bite; the key again lands at the one on the side looked to | three swarms, a ring where the key would land | wings from three sides |
| IV | Roost | Two bats stay and circle for 6 s, biting | two small bats | a squeak per bite |
| V | **Night Court** | The roost stays for the whole wave and grows by one with every tenth own kill, up to 6 | up to 6 bats in a ring | a flutter that gets fuller |

Arena: the roost is 2 bats.

**bash**, finished

| Level | Name | Rules | Sees | Hears |
|---|---|---|---|---|
| II | Follow Through | The first strike within 1 s after it goes all the way around and does 15 % more. A sword that has a row ends it with that | light around the blade until it is made | a drum roll |
| III | Domino | Whoever is hit falls against others, up to 3 rows deep, for 0.4 of the damage | they tip over row by row | blows one after the other |
| IV | Bounce Back | Pressing again within 1 s leaps back to where it began. Ending at a wall, a brute, a boss or an opponent makes the shield whole, also a broken one | a dotted line and a ring show where it would lead; a spring of light | a rebound |
| V | **Siege Ram** | The bash drives a ram of light ahead, 200 beyond the knight, and leaves a lane on which friends are 30 % faster | a ram's head | a gate being broken |

Arena: nobody falls against anybody. The ram does half the damage.

The way back of Bounce Back is a second press and never happens by itself: thrown back without wanting it, one ends up in the crowd one has just left. Follow Through is worth more the better the third cut of the sword is, so bash IV with a sword IV is about 13 % above what it was.

**medpack**, finished

| Level | Name | Rules | Sees | Hears |
|---|---|---|---|---|
| II | Good Throw | It flies straight to the most hurt friend ahead within 280, or right next to the medic. If there is none and the medic is below half, it is for them, at once. Otherwise it lies there as before. 0.9 of the contents | it flies in an arc | a clip |
| III | Second Dose | What is too much becomes a shield of 30 at most that fades by 6 a second. 0.75 of the contents | a white rim around them | a bubble |
| IV | House Call | On the ground it has legs: it runs to the most hurt of the team, 135 a second. 0.55 of the contents | small feet | hurried steps |
| V | **Field Hospital** | It unfolds to a tent of 90 for 8 s: those inside share what a whole pack holds, stop burning, and every 2.6 s zombies in it fall asleep for 1 s | a small tent with a red cross | a zip, calm breathing |

Arena: the tent heals half as much and nobody falls asleep.

A pack that finds whoever needs it is hardly ever wasted, so there is less in it (`packShare` in `content.ts`). Friends in a tent share it: it is as much for one as for four.

### Specials

**grenade**, finished

| Level | Name | Rules | Sees | Hears |
|---|---|---|---|---|
| II | Pineapple | 8 splinters fly out from the edge of the explosion, 130 far, through one | yellow with grooves, small bright splinters | a splitting on top of the blast |
| III | Cooked | The longest throw flies twice as fast, goes off on arrival and reaches 15 % further | a ring in the hand that closes; it glows red on its way, and the circle on the ground turns white | ticking |
| IV | Pocketful | The key again within 0.8 s throws a second one after it, three quarters the size | the next one waits at the belt, then a small one behind the big one | two pins |
| V | **Holy Ordnance** | It hovers for 1 s and counts to three: every ring pulls 12 at most closer, then it goes off. The small one does not hover | gold with a cross, three rings that run together, each narrower | three rising bells |

Arena: the rings pull nobody.

**knives**

| Level | Name | Rules | Sees | Hears |
|---|---|---|---|---|
| II | Cold Steel | They stay in the ground at the end for 4 s; walking over them takes them back, each shortens the wait | knives in the ground | a clink each |
| III | Full Circle | All around instead of ahead when the key is held | a ring of blades | one long hiss |
| IV | Magnet | The key again calls them back through everybody | lines back to the hand | a steel hum |
| V | **Blade Dancer** | They do not fall any more: for 5 s they circle and fly out one by one at whoever comes close | a crown of knives | a rhythm of steel |

**shockwave**, finished

| Level | Name | Rules | Sees | Hears |
|---|---|---|---|---|
| II | Aftershock | A second one follows after 0.6 s from wherever the tank stands by then: 80 % as wide, 60 % of the damage | a second ring | the same an octave lower |
| III | Upheaval | Those in the inner third are thrown up. The first 6 come down on others, up to 3 each, who are hurt and stunned | bodies in the air | a drum skin |
| IV | Fault Line | Cracks run out to 4 sides, 300 far. Whoever stands on one is hit once more and stunned | cracks with a blue light in them | stone tearing |
| V | **Tectonic** | The ground stays broken for 4 s and slows a little: every 55 the tank walks on it sends out a small wave, 88 around | plates that stand up at an angle | the ground breaking, a rumble with every step |

Arena: nobody is thrown onto anybody. The second one does half, the cracks 40 %, the steps 30 %.

**mine**

| Level | Name | Rules | Sees | Hears |
|---|---|---|---|---|
| II | Jumping Jack | It jumps up first, nobody is behind cover | it hops | a click |
| III | Cluster | It throws 3 small mines around itself | small ones with a light | three clicks |
| IV | Magnetised | Zombies slide towards it for 0.5 s before it goes off | field lines | a magnet's hum |
| V | **Minefield** | It buries 6 at once that know each other: the next one waits until the first crowd has gone | lights that blink in turn | a sonar |

**rage**

| Level | Name | Rules | Sees | Hears |
|---|---|---|---|---|
| II | Adrenal | Kills make it longer, 0.2 s each | the veins glow with every kill | a pulse |
| III | Thick Skin | The first bite of every second does nothing | a red skin that flares | a growl |
| IV | War Cry | Friends who hear it get half of it | a red wave | a shout |
| V | **Avatar** | Twice as big for its time: steps shake the ground, blows reach further | the character grows, eyes of fire | every step a drum |

**bullettime** (finished)

Tapping loads both guns, and for a moment time runs slower for everything hostile around the gunner: zombies walk, charge and bite at 40 % of their speed, acid flies as slowly, the Box is at 70 %. The circle goes where the gunner goes. The gunner and friends stay as fast as ever. The circles of two gunners do not add up. Time does not stand still for the wave: its fury comes as early as always and takes away half of the slowing. Burning, stuns and whoever is in the air run on as usual. After the end there are at least 5 s until the next one, whatever shortens the cooldown.

| Level | Name | Rules | Sees | Hears |
|---|---|---|---|---|
| I | Bullet Time | 2.4 s, 190 around; then 2.5, 2.6, 2.8 and 3 s, 210, 230, 255 and 280 around. Time comes back bit by bit across the last 24 of the edge | a dial on the ground whose marks go out one by one, zombies in it turn pale violet | everything drops in pitch, the music sounds as if through a wall |
| II | Light Feet | neither shooting nor walking sideways slows the gunner down | echoes that lag behind the gunner | a soft double step |
| III | Cut | the beginning breaks off every charge and drops acid and hostile shots | a wave that runs outwards, a clapperboard | the clap |
| IV | Freeze Frame | at the end everybody in the circle stands still for 0.7 s | the four corners of a photo | a shutter |
| V | **High Noon** | at the end everybody in the circle loses a quarter of the health they are missing once more, 120 at most in the first wave | the hands of a clock meet at twelve, rays of a low sun | a bell |

Arena: opponents are a fifth slower for 0.6 s and nothing else. Freeze Frame goes through `daze()` with 0.3 s, High Noon takes half.

**storm**, finished

| Level | Name | Rules | Sees | Hears |
|---|---|---|---|---|
| II | Brass Rain | The storm covers 150 around the gunner with shells, until 3 s after its end. Whoever walks over them stumbles for 0.35 s every 2.2 s, everybody at a time of their own | a carpet of brass | tinkling |
| III | Crescendo | It gets faster until the end, by 40 % | the muzzle flashes become a ring | rising |
| IV | Encirclement | Everybody hit is driven around the gunner, the short way to where the gunner looks | streaks that run around the gunner | a wind |
| V | **Grand Finale** | Rounds that hit nobody stop in the air, 60 per gunner at most. After the storm there are 0.4 s of silence, then all of them fly back to the gunner for 30 % of their damage and hit on the way | still rounds all around | silence, then all of it |

The storm fires the gun in the hand, but none of what the levels of that gun do: `LevelNumbers.plain` keeps their lower `power` from making it weaker. A gun that cannot fire any faster hits harder instead. Grenades never wait in the air.
Arena: no missed rounds come back, and the crescendo keeps 84 % of the damage per round.

**taunt**, finished

Against zombies the armour of the challenge is worth as much as is left of the shield, and calling it mends a fifth of the shield (`TAUNT.mends`), in the arena all of it.

| Level | Name | Rules | Sees | Hears |
|---|---|---|---|---|
| II | Insult | Challenged ones bite each other in passing | sparks where they bite | angry voices |
| III | Duel | The strongest one is marked, in the arena the opponent: when it falls, whoever did it, the shield is whole again | a gauntlet over it | a trumpet |
| IV | Hold the Line | Every challenged one gives a point of armour, 10 at most | a plate around the knight for each | as before |
| V | **King's Challenge** | A banner stays where it was called: friends near it share the armour of the challenge, and everybody there does 10 % more | a banner that stands in the ground | a whole brass section |

Arena: nobody bites anybody, and one opponent is one point of armour.

**clone**, finished

| Level | Name | Rules | Sees | Hears |
|---|---|---|---|---|
| II | Shadow Boxing | It strikes when its owner strikes, at a quarter, whatever is in the hand. Of thrown weapons it throws one | a black twin that moves along | an echo |
| III | Parting Gift | It bursts into 6 stars | stars in a ring | paper and steel |
| IV | Two Places | Swapping works twice, and it strikes a little harder | a thread between both, two of them while it still works twice | two breaths |
| V | **Three Shadows** | Three of them, each with the blade of its owner at a fifth and 4 stars. Together they burst like one. The swap goes to the one closest to where one looks | three twins with red eyes | whispering all around |

Arena: one shadow, at a quarter.

**wall**, finished

| Level | Name | Rules | Sees | Hears |
|---|---|---|---|---|
| II | Barbed Wire | Whoever is at it is hurt, until half their health is gone | wire along the top | scratching |
| III | Reinforced | Joined pieces even out what they take. A piece holds 0.7 of what it did | iron clamps | a beam settling |
| IV | Gate | Friends walk through, nobody else. A piece holds 0.5 | a door that swings | hinges |
| V | **Fortress** | Four joined pieces or more get one small tower with an archer, 300 far, one arrow in 1.3 s. A piece holds 0.42 | a tower with a flag | a bowstring now and then |

Arena: opponents do not get through a gate, and barbs and archer do about a third.

Walls have no limit, so they must not become stronger: barbs that could kill made a closed ring of walls unbeatable, which is why they stop at half, and what sharing gives is taken off every single piece (`sturdy`).

**raise**, finished

| Level | Name | Rules | Sees | Hears |
|---|---|---|---|---|
| II | Pallbearers | The dead share what they carry: 20 % less from every bite for each other one within 62, 3 at most | a black cloth on their backs, threads of light from one to the next | steps in time |
| III | Old Habits | They keep what they were: runners leap, brutes charge, the bolts of spitters leave pools (6 at most) | the colour of their kind in the eyes | their old voices, lower |
| IV | Again | Whoever falls gets up once more at half, bloaters burst both times | dust and splinters run backwards, paler afterwards | bones |
| V | **King of Graves** | Pressing the key again turns the six with the least time left into a hydra of bones that bites with six heads at once, 3 per victim. Only one at a time, and raising goes first when it is ready | gold runs between those who could become one; a body with six heads | all voices in one |

Arena: a hydra bites its opponent once. All levels are measured with graves on the field (`tools/levels/measure.ts`), without them there is nobody to raise.

**sic**, finished

| Level | Name | Rules | Sees | Hears |
|---|---|---|---|---|
| II | Good Boy | With nobody to bite it runs to coins within 320 of its owner, and they fly to whoever is closest, mostly the owner, and heal like coins somebody walked to; coins that are going out it leaves alone | a red scarf with a coin | a proud bark |
| III | Hamstring | Whoever it has bitten walks at 60 % for good, brutes and bosses at 80 % | a collar with spikes, a red muzzle | a snap |
| IV | Pack Call | Two ghost wolves jump at those next to the prey, or at the prey if there is nobody else, and vanish | a grey wolf, two see-through ones | three howls |
| V | **Cerberus** | Three heads: it holds three at once and breathes fire at a fourth. A single one is bitten by all of them. No wolves any more | black, three heads, glowing eyes, embers | three voices, deep |

Arena: all wolves and heads bite the same opponent.

**inferno**, finished

| Level | Name | Rules | Sees | Hears |
|---|---|---|---|---|
| II | Kindling | It gets bigger for everybody around already burning, 5 % each and 10 at most | sparks run from them into the ring | wood catching |
| III | Firestorm | The ring comes back inward and pulls them along, the heavy ones less | a second ring inward | wind being sucked in |
| IV | Ash | Whoever dies in it stays as a statue of ash for 3 s that blocks the others, 6 at most. Players walk through | grey figures | crumbling |
| V | **Sunrise** | A small sun stands over the pyromaniac for 5 s and throws a ray at burning ones every 0.25 s. Rays do not light anew | a sun with slow rays | a deep, warm chord |

Arena: the storm does a quarter, the rays almost nothing.

**bloodnova**, finished

| Level | Name | Rules | Sees | Hears |
|---|---|---|---|---|
| II | Clot | What it heals too much becomes clots, one for every 6 % of the maximum health and 2 at most; each one stops a hit | drops that circle | a drop |
| III | Red Tide | A pool stays for 5 s in which the vampire is 25 % faster and zombies 25 % slower | a red pool with waves | surf |
| IV | Transfusion | A second heartbeat after 0.7 s pulls and hurts everybody again at 40 %, the first one does 58 %. What it heals too much goes to hurt friends within it first, only the rest becomes clots | rings that run inwards, red threads to the friends | two hearts |
| V | **Blood Moon** | For 6 s everybody who dies within 620 sends their blood to the vampire, and each time it strikes the closest one within 280 | a red moon's light on the ground | a bell and a heartbeat |

Arena: one clot, the moon stands for 2 s and finds no blood. It heals as much as without levels of its own: what is new is about how, not about how much.

**adrenaline**, finished

| Level | Name | Rules | Sees | Hears |
|---|---|---|---|---|
| II | Shared Needle | Friends touched during it get it as well, for half the time. A medic without friends has it a quarter longer | yellow threads | a click per friend |
| III | Overdose | At its end the first ability is ready, of the medic it is the defibrillator | a burst of yellow | a deep breath |
| IV | Second Life | It blocks a killing blow, as before, and throws everybody within 150 back | a white heart | one heartbeat |
| V | **Code Red** | Every kill of anybody under its effect makes it 0.12 s longer for all, 3 s at most | everybody pulses in the same rhythm | a monitor that beeps in time |

Arena: it does not last longer. At level V the second life throws back 30 % harder.

At the end of it the medic does not get another pack: it would only be more healing.

**swing**, finished

The rules are in `src/sim/kits/livewire.ts`, those of the levels in `src/sim/levels/livewire.ts`. Everybody swings on exactly the middle of the ring in which one attacks faster, `RING.radius`.

| Level | Name | What is new | Looks | Sound |
|---|---|---|---|---|
| I | | The wire pulls them onto the ring and around it for as long as the button is held, 2.5 s at most. A press in the air catches the next pole, as often as there are poles | a blue wire, bent while it pulls, and a ring at the lamp that runs out | the reel, and the wire sings |
| II | **Hot Line** | Whoever the wire sweeps over catches fire | the wire glows orange | it hums |
| III | **Grand Exit** | Letting go throws them nearly twice as far, and on landing the wire cracks 120 around them | a ring of sparks | a crack |
| IV | **Wrecking Ball** | Whoever is in the way is hit, flies aside and lies there for 0.5 s. Nobody is hit twice while they lie there | wind in front of them | a dull hit |
| V | **Ring of Fire** | One whole round, and the ring burns for 3 s | flames all around the ring | a fire starts |

Level IV was to be that one can turn around once. With keys alone the same keys aim at the next pole, so everybody would have turned around by mistake.

How one holds on:

- The button comes with the input, so letting go is nothing but an input without it, and a lost one is repeated by the next. A tap pulls onto the ring and flies off from there.
- The pole that the next press takes is part of the state (`markX`, `markY`), because it stays until another one fits clearly better (`SWING.keep`). It lights up in the colour of the player, with a thin line to it. While they swing it is the one for the press after letting go.
- The way round follows from how they were moving, standing still from where they look.
- Without a pole in reach they set one of theirs beside them, so that they are on its ring at once and go on in the direction of their feet (`ownPlace()`). With none ready it is one for this swing only (`spare`): it has no ring, and it can only be the first of a chain. In the air it costs one of the wires like any other, so a chain always ends.
- For `SWING.late` after coming down a press still counts as one in the air.

It learns by the seconds of swinging with somebody within 150, not by being used: going on to the next pole costs nothing.

**pylon**, finished

| Level | Name | What is new | Looks | Sound |
|---|---|---|---|---|
| I | | A ring, 120 to 180 around the pole, in which everybody on this side attacks and reloads a quarter faster. Rings do not add up | a broken line that turns slowly, pale while nobody is near | |
| II | **Afterglow** | It stays for 1 s after leaving the ring | a rim around them that runs out | |
| III | **Electric Fence** | A hot wire joins two own poles that are no more than 360 apart, so their rings touch | the wire | it hums when it is put up |
| IV | **Half a Dozen** | A sixth pole | two arms | |
| V | **Timber** | A pole that falls cracks its wire 175 around it, the oldest one as well when there is one too many | a coil at the top, then a ring of sparks | a crack |

It learns by the seconds in which anybody on this side attacks in one of the rings with zombies close, counted once however many they are: alone it is as fast as with friends.

## Work packages

Nine packages, the first eight of about the same size. Everything a package needs is in files that nobody else touches. The files exist already and are wired up.

| Package | Weapons | Abilities |
|---|---|---|
| `guns`, finished except mine | smg, shotgun, rifle, launcher, minigun | storm, mine |
| `heavy`, finished except rage | bat, sledge, chainsaw | ram, shockwave, dash, grenade, rage |
| `shields` | buckler, kite, spiked, tower | bash, taunt |
| `blades` | machete, katana, shuriken, kunai, axe, fuma | vanish, clone |
| `fire`, finished | flamer, torch, flaregun, sprayer, molotov, dragon | firedash, inferno |
| `undead` | wand, skullstaff, soulstorm, claws, scythe | wraith, raise, bats, bloodnova |
| `hunt`, finished except knives | bow, crossbow, tribow | leap, sic, knives, roll |
| `wires`, finished | monowire, twinwire, longwire | |
| `livewire`, finished | | swing, pylon |
| `support`, finished | hammer, trap, defib | hop, wall, medpack, adrenaline |

The files of a package `x`:

| File | What is in it |
|---|---|
| `src/sim/levels/x.ts` | rules and numbers of every level |
| `src/render/levels/x.ts` | the weapon in the hand, shots, hits, swings, units, effects and sounds of every level |
| `src/i18n/levels/en/x.ts`, `src/i18n/levels/de/x.ts` | name of the level and the sentence about what is new |
| `tools/icons/drawings/levels_x.py`, `src/icons/<kind>-<id>-<level>.svg` | pictures |
| `tests/unit/levels/x.test.ts` | the list of what is still open, and the tests of the rules |

All pictures of the field share one texture, 4096 wide and as high as they need (`src/render/pack.ts`), never higher than 4096. `npx vitest run tests/unit/atlas.test.ts --reporter=default` says how full it is, and fails above 3072. Draw a picture as large as it is shown; empty borders cost room too.

Shared places that a package may have to touch, one line each: a new kind of ground in `ZONES`, a new ally in `UNITS` (both in `content.ts`), when a bot uses something in `src/sim/bot.ts`. The kits of the characters stay where they are; what a level changes in them goes through the hooks.

What several packages need and what is therefore built centrally: numbers per level with the level before as the default, the hooks of the rules, special shots (`mode`) and combos (`beat`) that clients can predict, marks and chill on zombies, splash, chains, throwing up, splitting and turning shots, the `form` event for effects, art per level on the atlas, sounds per level with their place in the sound lab, texts, icons, the cards of the shop, and the moment of the level up.

## Two forms to choose from

A weapon has two forms at levels II and III, the first one (A) and the second one (B), and one last form at IV for all four ways there. Every weapon in the game has two forms at II and III, except the twin and the heavy mono-wire, which have one form per level.

### A choice at a glance

Two people played the first forms. They liked having two, but not choosing: too much to read, names that did not say what happens, several things changing at once. So this is the measure: **somebody who has never seen either form knows within five seconds which one they want.** "Ah, this one hits many, that one hits one hard."

1. **A form changes one thing.** Not "faster, and further, and 18 % harder after a run-up". If the rule needs an "and", take half of it away. If it needs an "only if", take that away as well.
2. **Everybody knows the opposite.** Many or one. Close or far. Safe or on the move.
3. **It stands alone.** No form needs another ability, another weapon or another form to make sense, and IV works the same on all four ways.
4. **Every form has a purpose** out of the fixed set below, the two of a choice never the same. The card shows it as a tag with sign and colour right under the name, so that "many or one" is seen in the first second. If two would be `many`, one of them is the wrong idea, not the wrong word.
5. **The name is a picture, not a description,** and it is the large title of the card. Name alone: one guesses the direction. Name and line together: "of course". Not a manual (Fan Shot, Long Shot), not a riddle (Whisper). One or two words, 20 characters at most, and the German one is a name of its own, not a translation. Nothing else in the game has it. IV is no choice, so it may be a saying of three words (Hole in One). Name and line never say the same twice: a splinter star does not burst into splinters.

   | Manual | Riddle | Name | With its line |
   |---|---|---|---|
   | Fan Shot | Plumage | Peacock, Pfauenrad | Every shot is a fan of three bullets. |
   | Far Bolt | Whisper | Shooting Star, Sternschnuppe | The further a bolt flies, the harder it hits. |
   | Reload Shove | Breathing Space | Elbow Room, Platz da! | Reloading shoves away everybody close by. |
   | Fear Bolt | Old Acquaintance | Bogeyman, Butzemann | Every fourth bolt makes one run away. |
   | Sawn Off | Vista | Barn Door, Scheunentor | The pellets fly much further apart. |
   | Strong Push | Low Tide | Headwind, Türsteher | Every round pushes them back. |
   | Big Game Rounds | Goliath | Giant Killer, Riesentöter | The bigger they are, the harder it hits. |

6. **One line,** 45 characters at most in both languages, one sentence, no numbers. What it does, not how it feels.
7. **Numbers are for the details**, together with `what`, the longer text. There they are complete: what changes with the value before and after, how often, how far, how long, and for whom not. All of them come from `facts` in the rules, none is typed into a text.

Everything else that is read between two waves keeps to the same: one line, what it does for me, the rest in the details. Names keep their character, only the line below them is short.

- **Items** have no text to write for it. `glanceOf()` in `src/omentext.ts` builds the line out of the entry in `ITEMS`: the good half green, the catch red, each thing with its picture (`STAT_SIGNS`, `OMEN_SIGNS`) and the words of `t.glance`. Together they have 60 characters at most (`GLANCE_MOST`). Where the built halves are longer, `glance.items` has shorter ones. In a narrow column the same is said in single words, `glance.brief`, and where not even those fit, with the pictures. The catch is never only in the details.
- **Abilities** have `short` beside `desc`, 60 characters at most, and a `line` for every level, 45 at most.
- **Whatever a line leaves out is in the details, complete and exact**: values before and after, how long, how often, for whom not. `tests/unit/glance.test.ts` holds the lengths.

| Purpose | Card says | Means | Example |
|---|---|---|---|
| `many` | Many | hits more of them at once | Whirlwind, Barn Door |
| `one` | One | hits the same one harder | Heartseeker, Third Strike |
| `reach` | Reach | gets to them from further away, or through a row | Crescent Moon, Shooting Star |
| `safe` | Safety | keeps them away, stops them, or lets less through | Elbow Room, Iron Guard |
| `speed` | Speed | attacks, reloads or comes back faster | Flip Side; Next, Please |
| `moment` | Timing | better for whoever does something at the right time | Hawkeye |
| `move` | Moving | rewards or allows walking while attacking | Windrunner |

No eighth one without asking: a set that grows is a set nobody knows by heart.

| Not like this | Like this | Why |
|---|---|---|
| Whisper: Bolts take strength from your own dead they pass | Shooting Star: The further a bolt flies, the harder it hits. | needed another ability to be worth anything |
| Pin Cushion: Arrows stick until the third one or your dog tears them out | Third Strike: The third arrow in the same one hits triple. | two ways to set it off, and a name that says nothing |
| Light Foot: Draw while walking, and after a run-up shots fly further and hit harder | Windrunner: Drawing no longer slows you down. | four things at once |
| Half Empty: Reloading after half a magazine shoves | Elbow Room: Reloading shoves away everybody close by. | a condition nobody remembers in a fight |
| Fan Fire: The second half of the magazine is faster and a fan | Peacock: Every shot is a fan of three bullets. | "every" is easier than "the second half" |
| Last Shot: Hits harder. | Last Word: The last round hits far harder. | the name is a picture, and the line says when |
| Fear Bolt: Every fourth bolt causes fear. | Bogeyman: Every fourth bolt makes one run away. | the name described it, and the line said it again |

`tests/unit/levels/choice.test.ts` holds what can be counted: length, no numbers, one sentence, a purpose, never the same one twice in a choice, a name of one or two words and 20 characters at most that nothing else has, exact values for every form, and a small picture on which somebody is hit. Whether it is understood it cannot say. Read both cards aloud to somebody, or at least to yourself the next morning.

### The small picture

The card shows the real weapon at work: `src/sim/preview.ts` puts somebody with it into an empty field with a few zombies and plays two and a half seconds of the real rules again and again, `src/previews.ts` draws them with the real looks. **Nobody draws anything for it.** Only the chosen one moves; the other stands still at its best moment, and so do all for whoever wants no movement on their screen.

Who stands there follows from the purpose. `preview` in the entry of the form changes it where that does not show the point:

| Field | Meaning | Default |
|---|---|---|
| `who` | `crowd` ahead, one `big` one, a `row` one behind the other, or `around` from all sides | `many`, `speed`, `move`: crowd. `one`, `moment`: big. `reach`: row. `safe`: around |
| `far` | how far away the first one is | 62 with a blade, 44 with a shield, otherwise 130 |
| `seconds` | how long one round takes, 3.5 at most | 2.4 |
| `after` | attacks that have gone before, with a shield hits it has blocked. For "every third": 1, so that the third one comes soon | 0 |
| `rounds` | rounds left in the magazine, for last rounds and reloading. Strength left of a shield: 1, and the first bite breaks it | full |
| `walks` | they walk away from them the whole time. Somebody whom nothing slows down leaves them all behind: then `ahead` | only with `move` |
| `ahead` | they walk towards them instead (`walks` has to be off for that) | off |
| `guard` | only shields, which a knight holds who strikes back with a sword: `taps` raises it right before a bite, `lowers` holds it and lets go again and again, `up` never lets go | `taps` |
| `sturdy` | how many hits of this weapon a small one survives | by damage per second |

The best moment is found by itself: first a `form` event of this level, then a shot or a swing with one of its bits in `mode`, then any hit. A form that shows its point with `show()` or `mode` therefore needs nothing else. Two things to know: hooks of II and III still run at later levels, so their `show()` gets the rung of their own level (`own()` in `src/sim/levels/guns.ts`), otherwise the picture of IV stops at them. And the picture ends a little behind the last zombie, so what happens further away is only on it with a larger `far`.

To look at all five of a weapon at once: `SHEET=smg OUT=<folder> npx playwright test pictures` writes `<folder>/pictures.png`. In motion: open the lab (`?lab=gunner`), give yourself the weapon and level and change between the forms with the buttons below the level.

**What makes a good pair in the rules**

- **For different things, never better or worse.** If nobody would ever take one of them, it is not a choice.
- **Small on purpose.** One rule, one effect, one sound, one small thing on the weapon, one icon. The big change of shape stays with IV.
- **What is there already comes first.** Most weapons have one good form at II and III. Make it simpler until it fits the rules above, then look for its opposite.
- No effect twice, as everywhere: look through all tables first, second forms included.

**What the details can say.** `Facts` in `src/sim/levels/types.ts`, one set for all groups. At most about eight lines per form, the ones that explain it first (the order stands in `src/facts.ts`). Whatever `stats` changes stands there by itself. Those that most weapons can use:

| Field | For | Example |
|---|---|---|
| `often` | every so many attacks, or the occasion: `kill`, `hit`, `miss`, `reload`, `second` reload, `loaded`, `walking`, `back`wards, `still`, `burning`, for shields `perfect`, `letgo`, `breaks` | Hornet: 10, Longinus: `still` |
| `kills` | every so many kills | Butcher's Waltz |
| `after` | attacks in a row before it begins | Sewing Machine |
| `wait` | seconds of waiting, standing still or holding something up first | Deep Breath |
| `hit`, `extra`, `deals` | damage of this attack, on top of it, and of what is no share of an attack | Grand Opening, Popcorn |
| `burns` | fire: damage per second, and for how long. Both, never one alone | Slow Burn |
| `rate`, `next` | faster meanwhile, and the share of the wait for the next attack that is left | Hot Feet; Next, Please |
| `push` | factor on how hard it pushes back | Headwind |
| `walk` | factor on the walking speed as long as the occasion lasts; `move` is the speed while drawing | Reverse Gear |
| `spread`, `strikes`, `weak` | factor on the spread, hits up to so many times, takes more from everybody | Lawn Sprinkler, Hornet, Open Season |
| `below` | below this share of health | Reaper's Due |
| `stun`, `bosses` | seconds, and what is left of it on bosses, `'none'` if nothing | Rug Pull |
| `guard`, `through`, `friends`, `wears`, `shares`, `rest`, `strength`, `full`, `blocks` | shields only | |

Another one is a line each in `types.ts`, `src/facts.ts`, `en.ts` and `de.ts`. `Change` takes the value alone, or before and after.

**How it is written.** The second form is `or` inside the entry of its level, in rules, looks and texts. There is no shared place to touch: shop, catalogue, lab, computer players, saves and the online mode find it there.

```ts
sword: { levels: [
  {},
  { purpose: 'many', facts: { often: 3, arc: SPIN.arc }, preview: { after: 1 }, power: 1.22, attack: ..., or: { purpose: 'one', facts: ..., power: 1.07, attack: ..., shape: ... } },
  // Two numbers at III: after II A, after II B
  { purpose: 'reach', power: [1.3, 1.1], swung: ..., or: { purpose: 'safe', power: [1.14, 1.08], cut: ... } },
  // Four at IV: AA, BA, AB, BB, the letter of level II first
  { purpose: 'many', power: [1.28, 1.2, 1.12, 1.1], swung: ... },
] }
```

What travels through the code instead of the level is the rung (`src/sim/rung.ts`): the level in the lowest three bits, and a bit each for a second form at II (8) and at III (16). As long as there are only first forms it is the level itself. Ask `tierIn(rung)` before comparing levels and `formAt(rung, 2)` for the form. Never write `tier >= 3` where a rung may come in.

**How somebody chooses.** In the gear of the shop, as soon as the next level is unlocked: both cards next to each other with name, purpose, small picture and line (`choosePage()` in `src/gear.ts`). The button "Exact values" below them, with its key cap, turns both to the longer text and the exact values (`src/facts.ts`), and the way back is the same button. None is chosen at first, `Sim.levelUp()` refuses a level with two forms if nobody says which, and what was chosen stays for the run. IV is one step like any other. The gear panel, offers and the moment of the level-up use the same name, the same tag and the same line, in this order. New weapons in the shop come with forms drawn through `sim.rng`, computer players choose with `drawNext()`.

**Rules that differ from a weapon with one form**

- **Hooks are joined, not replaced.** At a rung all hooks of its way run, one after the other. So a level says only what it adds and never repeats what the one before does. `null` still switches off.
- **`mode` is a set of bits.** 1 and 2 belong to level II, 4 and 8 to III, 16 and 32 to IV. Set with `|=`, ask with `&`, never `===`.
- **`beat` is one number for the whole weapon.** Two levels of one way must not write the same part of it. Either they share one counter that level I or II counts and the others only read (sword, wand), or each takes its own five bits with `beatOf()` and `setBeat()` of the toolbox (bow). Two forms of the same level may use the same bits, they never meet.
- **Marks on zombies belong to one level**, so far always III.
- `or` in the rules takes over `stats` and `power` of the first form, and nothing else. In the looks it takes over art, shot, bullet, strike, trail and sounds.
- What is special about a shot is drawn by `special: { [bit]: { shot, bullet, strike } }`, on top of everything else, so that two levels can both show something. Of the sounds in `modes` the highest bit is heard.
- `gear` is the small thing on the weapon. It stays on up to IV, on the art of the last form: that is how one sees which way somebody went. Leave the places free that the other level uses.

`tests/unit/levels/clash.ts` plays every way for a while and fails if two levels change the same bits of `beat`, set a bit of `mode` that is not theirs, or both mark zombies. It cannot see what never happens in its game, so a rule that needs something unusual gets a test of its own.

### Building forms for a weapon, from beginning to end

1. **Numbers of today first**, before anything is changed: `npx vite build --ssr tools/levels/measure.ts --outDir dist-levels --logLevel error`, then `node dist-levels/server.mjs <id> --today`. It writes `tools/levels/oneform.json`, commit that.
2. **The pair on paper.** One row per form: name, purpose and line in both languages, rule in half a sentence. Check it against the seven rules above. Do not go on before each row is clear without the next one.
3. **Rules**, `src/sim/levels/<group>.ts`: `purpose` at II, III and IV and `or` at II and III. Bits, `beat` and marks as above. `facts` next to each `purpose` says what the details show, `duel` what is different in the arena (`null` leaves a value out). They take the constants the rule itself uses, never a number of their own; what each field means stands at `Facts` in `types.ts`. Constants needed there may only come from the same file, `../content` or `./limits`: `sim.ts` and the toolbox are not read yet at that moment.
4. **Looks and sounds**, `src/render/levels/<group>.ts`: `gear` for all four forms of II and III, `special` or `forms` for the effect. It has to be seen without sound and without colour. `sounds`, `modes` or `formSounds`, each with a name in both languages (`mode<bit>`, `form<kind>`).
5. **Texts**, `src/i18n/levels/{en,de}/<group>.ts`: `{ name, line, what, or: { name, line, what } }`. `lineArena` and `arena` if it is something else there.
6. **Icons**: `weapon-<id>-2b` and `weapon-<id>-3b` in `tools/icons/drawings/levels_<group>.py`, and II and III again if their picture no longer says what they do. Look at them once with `tools/icons/look.py --row`.
7. **Tests**, `tests/unit/levels/<group>.test.ts`: one per form, one for IV on all four ways. `check.ts`, `clash.ts` and `choice.test.ts` find the weapon by themselves. In `scene.ts` a zombie is found by the rules only after one tick (`run(1)`), and what happens outside of `run()` is not in `events`.
8. **Balance**: the same measurement without `--today` plays every way. Every way within 10 % of the level as it was in `power`, so that all are close to each other, and `crowd` and `single` apart where the purposes are `many` and `one`. Turn only `power`. What cannot be measured (safety, walking) is paid for as above. Three processes at a time at most.
9. **Look at it**: the sheet of pictures, then once in the lab.
10. **The rows in the tables of this file**, `II B` and `III B`, and whatever changed in II and III.

### Several at the same time

Every group is one name for all of its files, and nobody else writes there. All weapons across all groups now have two forms at levels II and III (none is left with only one form).

- A group owns `src/sim/levels/<group>.ts`, `src/render/levels/<group>.ts`, `src/i18n/levels/en/<group>.ts` and `de/<group>.ts`, `tools/icons/drawings/levels_<group>.py`, its icons, and `tests/unit/levels/<group>.test.ts`. One agent per group, never two.
- **Shared, one line each, merged by hand if need be:** `tools/levels/oneform.json` (own ids only), the tables of this file (own rows only), `tests/unit/levels/duels.test.ts` (own tests at the end), and `ZONES`, `UNITS` and `src/sim/bot.ts` where a rule needs them.
- **Not to be touched:** `src/gear.ts`, `src/facts.ts`, `src/previews.ts`, `src/sim/preview.ts`, `src/sim/rung.ts`, `src/sim/forms.ts`, `src/sim/levels/index.ts` and `types.ts`, the set of purposes and the limits in `choice.test.ts`. If a weapon does not get by without it, that is a change of its own, merged first, so that everybody has it.
- In the kits of the characters nothing changes for a form: a form that needs that is not alone.

## How a level is added in code

One level is one entry at the same place of the list in each file of its package. Level I is the first entry and mostly empty; whatever a level leaves out is as on the one before, `null` switches it off.

1. Rules, `src/sim/levels/guns.ts`. The numbers stand at the head of the file, `stats` and `power` replace those of `WEAPONS`:

   ```ts
   const HAIL = { every: 4, damage: 2 };

   export const weapons: Partial<Record<WeaponId, WeaponLevels>> = {
     smg: {
       levels: [
         {},
         {
           stats: { cooldown: 0.08 }, power: 1.25,
           attack(s) { const { beat } = s.p; if (!(beat[s.slot] = (beat[s.slot] + 1) % HAIL.every)) s.mode = 1; },
           shape(s) { if (s.mode === 1) s.boost *= HAIL.damage; },
         },
       ],
     },
   };
   ```

   `src/sim/levels/types.ts` lists all hooks with what they may do as prediction, `toolbox.ts` has splash, chain, toss, chill, mark, extra shots and `show()` for the `form` event. What happens a moment later goes through `later()` and comes back in `due`; `sever()` cuts along a line, `placeOf()` finds a zombie again. `stride` is how fast one walks with it, `bulk` makes a shot roll through everybody, `meets` is a hit on an opponent. `strikes` tells an ability that its owner has attacked, `lapses` ends hiding early. `lies` is asked every tick for whatever of it lies on the ground, `gentle` spares own walls, `shocks` and `revives` belong to the defibrillator, `spare` and `spared` to what is healed too much and to a blocked killing blow, `gate` lets friends through a wall and `sturdy` is the health of a single piece.
2. Looks and sounds, `src/render/levels/guns.ts`: `smg: [{}, { art: (g) => ..., bullet: (r, b) => ..., modes: { 1: { shot: effect(...) } } }]`, see `src/render/levels/types.ts`. Every sound shows up in the sound lab by itself.
3. Texts, `src/i18n/levels/en/guns.ts` and `de/guns.ts`: `smg: [{}, { name: 'Hail', what: '...', sounds: { mode1: '...' } }]`. `arena` if it is something else there. `line` is what the menus show at a glance, 45 characters at most; without it they show `what`.
4. Icon: a drawing in `tools/icons/drawings/levels_guns.py`, built as `src/icons/weapon-smg-2.svg`. Without a picture of its own a level shows the one before.
5. `tests/unit/levels/guns.test.ts`: take the id off the list there once all of its levels are done, and test the rules with `scene.ts`. `check.ts` then wants a text in both languages, a picture and a difference besides damage for every level.
6. Balance: `npx vite build --ssr tools/levels/measure.ts --outDir <somewhere>` and `node <somewhere>/server.mjs smg`. `power` should stay within 10 % of `baseline.json`, which holds the numbers before there were forms (of the spring plate, which never was without them: those it came with); `power` of the level is what to turn. Better than the baseline is `main` as it is now: build the same `measure.ts` there and compare. Shields, bash and taunt are carried by a knight with a sword of the same level, next to a friend and with spitters among the zombies: `lost` is what the knight loses, `kept` what the shield blocked, `mate` what the friend loses, `stops` how many are stunned. `--forms` counts how often each effect happens. What vanish and clone are worth to a whole ninja, `lost` and `alive` included, says `tools/levels/ninja.ts`. The same for a whole builder or medic, alone or with a `--mate`, says `tools/levels/support.ts`, and `tools/strategies/waves.ts --chars builder,medic --team 2` how far they get.

The first three show all of it: `pistol.ts` marks, last rounds and shots that fly on, `sword.ts` combos, extra shots and ground, `turret.ts` structures that change what they do.
