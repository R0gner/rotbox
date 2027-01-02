/** English texts. This file defines the shape every other language has to follow. */
import { levels } from './levels/en';
import type { BotSkill } from '../sim/bot';
import type { Action } from '../controls';
import type { AbilityId, CharacterId, Difficulty, Feat, Feed, ItemId, OmenId, PassiveId, Stats, WeaponId } from '../sim/content';
import type { FieldChoice, ThemeChoice, ThemeId } from '../sim/fields';

interface Described { name: string; desc: string }
/** short: one sentence for the card of a character, at most 60 characters */
interface Trait extends Described { short: string }
interface Profile extends Described { plus: string[]; minus: string[] }
/** reloading: shown while it happens, amount: what a full weapon holds */
interface FeedText { reloading: string; amount: (full: string) => string }

const feeds: Record<Feed, FeedText> = {
  magazine: { reloading: 'Reloading', amount: (n) => `${n} rounds` },
  shells: { reloading: 'Loading shells', amount: (n) => `${n} shells` },
  rounds: { reloading: 'Loading rounds', amount: (n) => `${n} rounds` },
  grenades: { reloading: 'Loading grenades', amount: (n) => `${n} grenades` },
  tank: { reloading: 'Changing tank', amount: (n) => `${n} l` },
  belt: { reloading: 'New belt', amount: (n) => `${n}-round belt` },
  blades: { reloading: 'Drawing blades', amount: (n) => `${n} throws` },
  bottles: { reloading: 'Getting bottles', amount: (n) => `${n} bottles` },
  mana: { reloading: 'Gathering magic', amount: (n) => `${n} spells` },
  traps: { reloading: 'Making a trap', amount: (n) => `${n} traps` },
};

const nth = (n: number) => `${n}${{ 1: 'st', 2: 'nd', 3: 'rd' }[n] ?? 'th'}`;

const actions: Record<Action, string> = {
  up: 'Walk up', left: 'Walk left', down: 'Walk down', right: 'Walk right', aimUp: 'Aim up', aimLeft: 'Aim left', aimDown: 'Aim down', aimRight: 'Aim right',
  primary: 'Primary weapon', secondary: 'Secondary weapon', ability1: 'Utility', ability2: 'Special', reload: 'Reload',
};

const skills: Record<BotSkill, string> = { easy: 'easy', normal: 'normal', hard: 'hard' };

/** short: in the question before a swap, where desc is longer than GLANCE_MOST */
const weapons: Record<WeaponId, Described & { short?: string }> = {
  pistol: { name: 'Pistol', desc: 'Reliable and precise.' },
  smg: { name: 'Submachine Gun', desc: 'Fast, but it spreads.' },
  shotgun: { name: 'Shotgun', desc: 'Clears the way. Strongest up close.' },
  rifle: { name: 'Hunting Rifle', desc: 'Punches through whole rows.' },
  flamer: { name: 'Flamethrower', short: 'Short range, but burns everybody in front of you.', desc: 'Short range, goes through everything and leaves it burning.' },
  launcher: { name: 'Grenade Launcher', desc: 'Explodes on impact.' },
  minigun: { name: 'Minigun', desc: 'A hail of lead. Slows you down.' },
  bat: { name: 'Baseball Bat', desc: 'Slow. Pushes zombies back from tier II on.' },
  machete: { name: 'Machete', desc: 'Quick, short slashes.' },
  sledge: { name: 'Sledgehammer', desc: 'Slow, wide and heavy.' },
  chainsaw: { name: 'Chainsaw', desc: 'Constant damage right in front of you.' },
  katana: { name: 'Katana', desc: 'Wide cut, high damage.' },
  monowire: { name: 'Mono-Wire', desc: 'Glowing wire. Everybody in front of you burns.' },
  twinwire: { name: 'Twin Mono-Wire', desc: 'Two wires. Short, but very wide.' },
  longwire: { name: 'Heavy Mono-Wire', desc: 'Slow and narrow. Reaches far and burns long.' },
  sword: { name: 'Longsword', desc: 'A wide, strong cut.' },
  buckler: { name: 'Buckler', short: 'Hold the button to block from the front.', desc: 'A small shield. Hold the button to block from the front. Raised at the last moment, it blocks for free and stuns.' },
  kite: { name: 'Kite Shield', desc: 'Blocks more, but it is heavier.' },
  spiked: { name: 'Spiked Shield', desc: 'Whoever bites into it gets hurt.' },
  tower: { name: 'Tower Shield', desc: 'A wall you carry with you.' },
  shuriken: { name: 'Shuriken', desc: 'Quick throwing stars that bounce to a second zombie.' },
  kunai: { name: 'Kunai', desc: 'Three blades at once.' },
  axe: { name: 'Throwing Axe', desc: 'One heavy hit that throws them back.' },
  fuma: { name: 'Giant Shuriken', desc: 'Cuts through everything and comes back.' },
  hammer: { name: 'Claw Hammer', desc: 'For nails and for heads.' },
  wand: { name: 'Bone Wand', desc: 'Small bolts that turn towards enemies.' },
  skullstaff: { name: 'Skull Staff', short: 'A heavy bolt that finds enemies and pierces them.', desc: 'A heavy bolt that turns towards enemies and goes through several of them.' },
  soulstorm: { name: 'Soul Storm', desc: 'Releases several souls that hunt down enemies.' },
  bow: { name: 'Bow', short: 'Hold to draw, let go to shoot.', desc: 'Hold to draw, let go to shoot. A full draw hits much harder.' },
  crossbow: { name: 'Crossbow', desc: 'Slow, but it goes through whole rows.' },
  tribow: { name: 'Triple bow', short: 'A bow that shoots three arrows at once.', desc: 'Drawn like a bow, shoots three arrows in a fan.' },
  torch: { name: 'Torch', desc: 'Hits and sets on fire.' },
  flaregun: { name: 'Flare Gun', desc: 'Sets its target and the ground on fire.' },
  sprayer: { name: 'Fire Sprayer', desc: 'A small flamethrower. Everything it licks keeps burning.' },
  molotov: { name: 'Molotov', short: 'A bottle that leaves a burning puddle.', desc: 'A bottle in an arc that leaves a burning puddle.' },
  dragon: { name: 'Dragon Cannon', desc: 'Balls of fire that fly through everything and leave napalm.' },
  claws: { name: 'Claws', desc: 'Very fast, very close.' },
  scythe: { name: 'Scythe', desc: 'A wide sweep that drags enemies towards you.' },
  trap: { name: 'Spike Trap', desc: 'Every press lays spikes at your feet that hurt and slow down whoever walks over them. They only wear out with use. Laying one onto another renews it. The more there are, the longer the next one takes.' },
  defib: { name: 'Defibrillator', desc: 'Press: a bolt hits whoever is in front of you, jumps on from zombie to zombie and stuns them all. Hold next to a fallen friend: brings them back, even while you are bitten. Both recharge separately.' },
  vulcan: { name: 'Vulcan Cannon', desc: 'Two hundred rounds, and they are gone before you know it.' },
  bazooka: { name: 'Rocket Launcher', desc: 'Eight rockets. Whatever they hit is not there any more.' },
  railgun: { name: 'Railgun', desc: 'Goes through everything as far as you can see.' },
  firehose: { name: 'Fire Hose', desc: 'A flamethrower for people without neighbours.' },
  tesla: { name: 'Tesla Gun', desc: 'Lightning that jumps on from one to the next.' },
  buzzsaw: { name: 'Saw Blade Launcher', desc: 'The blades go through some and bounce on to others.' },
  blunderbuss: { name: 'Blunderbuss', desc: 'Loaded with scrap metal. Close by, it clears the street.' },
  waterpistol: { name: 'Water Pistol', desc: 'Makes whoever it hits wet, and a little slower. That is all.' },
  chicken: { name: 'Rubber Chicken', desc: 'Squeaks. Hardly hurts anybody, but it does push them back.' },
};

const abilities: Record<AbilityId, Trait> = {
  dash: { name: 'Dash', short: 'A quick leap in which nothing can hurt you.', desc: 'A lightning-fast leap where you are walking. You are invulnerable meanwhile.' },
  roll: { name: 'Dive Roll', short: 'A long, safe roll, but you have to get up after it.', desc: 'A long tumble where you are walking. Invulnerable at first, then you need a moment to get up.' },
  ram: { name: 'Ram', short: 'Charges ahead, hurts and stuns everybody in the way.', desc: 'Charge straight ahead, hurt and stun everything in the way. You are invulnerable meanwhile.' },
  blink: { name: 'Teleporter', short: 'Jumps ahead, right through crowds and walls.', desc: 'Jump to another place in the direction you are walking, right through crowds and walls.' },
  vanish: { name: 'Vanish', short: 'Nobody sees you, but you cannot attack.', desc: 'Zombies cannot see you and you walk faster, but you cannot attack. Press again to show up earlier.' },
  knives: { name: 'Throwing Knives', short: 'Throws a fan of knives.', desc: 'A fan of seven knives. Counts as melee.' },
  grenade: { name: 'Grenade', short: 'An explosion, thrown further the longer you hold.', desc: 'Tap for a short throw, hold the key to throw further.' },
  shockwave: { name: 'Shockwave', short: 'Knocks back and stuns everybody around you.', desc: 'Knocks everything around you back and stuns it briefly.' },
  mine: { name: 'Powder Keg', short: 'A barrel that explodes when shot and hurts you, too.', desc: 'Drops a barrel that explodes when you shoot it. It hurts you and your friends, too! Higher tiers only recharge faster, and items do not make it stronger. The more there are, the longer the next one takes.' },
  rage: { name: 'Rage', short: 'You move and attack faster for a few seconds.', desc: 'Move and attack faster for a few seconds.' },
  storm: { name: 'Bullet Storm', short: 'You stand still and shoot in all directions.', desc: 'Stand still and fire all around for a few seconds, without using ammunition. Only a quarter of the damage gets through to you meanwhile, and both weapons come out full.' },
  turret: { name: 'Turret', short: 'A turret that shoots until it is destroyed.', desc: 'Sets up a turret that stays until it is destroyed. Zombies attack it, and your own shots hit it, too. The more there are, the longer the next one takes.' },
  bullettime: { name: 'Bullet Time', short: 'Slows down enemies around you and loads both guns.', desc: 'Time runs slower for everything hostile around you, even for acid in the air, and both weapons are loaded at once. You and your friends stay as fast as ever. Bosses are slowed less.' },
  springplate: { name: 'Spring Plate', short: 'Throws everybody away from you and stays there.', desc: 'Throws everybody close by away from you and stays there. Zombies that step on it fly where you were aiming, you and your friends where you are walking. It wears out with every zombie. The more there are, the longer the next one takes.' },
  bash: { name: 'Shield Bash', short: 'Rushes where you aim and stuns whoever is in the way.', desc: 'Rush to where you are aiming and stun whoever is in the way. Nothing can hurt you from the front meanwhile.' },
  hop: { name: 'Wall Hop', short: 'A leap over your own walls and over the crowd.', desc: 'A leap where you are walking, over your own walls and building sites and over zombies. One piece of wall is always possible. Nothing can hurt you in the air, but trucks and the walls of others are too high.' },
  wraith: { name: 'Wraith Walk', short: 'Faster and untouchable, but you cannot attack.', desc: 'Become a ghost: faster and untouchable, but you cannot attack. Heals the dead you have raised close to you, so they last longer, but only up to half their health altogether. Press again to end it.' },
  leap: { name: 'Leap', short: 'Jumps back and leaves caltrops that slow them down.', desc: 'Jump backwards, away from your aim, and leave caltrops behind that hurt and slow down. You are invulnerable meanwhile.' },
  firedash: { name: 'Fire Dash', short: 'A safe dash that leaves fire behind.', desc: 'A dash that leaves fire behind. You are invulnerable meanwhile.' },
  bats: { name: 'Bat Form', short: 'You fly over everything unhurt, but cannot attack.', desc: 'Scatter into bats and fly over everything. Nothing can hurt you, but you cannot attack. Press again to land.' },
  taunt: { name: 'Challenge', short: 'Draws all zombies to you and mends your shield.', desc: 'All zombies around come for you, even off your friends. A part of your shield comes back, and the more is left of it, the less damage you take.' },
  clone: { name: 'Shadow Clone', short: 'A copy of you draws the zombies, then bursts and stuns.', desc: 'A copy of you draws the zombies, then bursts and stuns. Press again to swap places once.' },
  wall: { name: 'Wall', short: 'Builds a wall that keeps them out.', desc: 'Hold to aim, let go to build, any other button calls it off. An unfinished piece protects from nothing: zombies wreck it and shots fly over it. Nobody shoots or hits through a finished wall. It stays until zombies tear it down, because the way around is long, or your own attacks do. The more pieces there are, the longer the next one takes.' },
  raise: { name: 'Raise Dead', short: 'The dead close to you get up and fight for you.', desc: 'Whatever died close to you a moment ago glows, rises where it fell and fights for you, as what it was. Its health runs down by itself, and faster when it is attacked. At zero it crumbles. Runners are fast, brutes hit hard, bloaters burst. A boss returns as a bone colossus.' },
  sic: { name: 'Fetch!', short: 'The dog holds and bites whoever you aim at.', desc: 'The dog leaps at whoever you are aiming at, holds them down and mauls them.' },
  inferno: { name: 'Inferno', short: 'A ring of fire spreads out around you.', desc: 'A ring of fire spreads outwards from you, and the ground at your feet keeps burning. The longer a zombie burns, the less fire does to it.' },
  bloodnova: { name: 'Blood Nova', short: 'Costs health, then heals you for everybody it hits.', desc: 'Costs 15% of the health you have left. Then it hurts everybody close by, pulls them closer and heals you for each.' },
  medpack: { name: 'First Aid Pack', short: 'A pack that heals whoever steps on it.', desc: 'Drops a pack that heals the first hurt player who steps on it. Yourself only half as much.' },
  adrenaline: { name: 'Adrenaline', short: 'You and friends close by are faster for a while.', desc: 'You and all friends close by move, attack and reload faster for a few seconds. From level IV on it also blocks one killing blow for each of you. Several medics do not add up.' },
  swing: { name: 'Swing', short: 'A wire pulls you to a pole and around it.', desc: 'A wire pulls you to the lit pole and swings you around it for as long as you hold the button. Let go to fly off, and press again in the air for the next pole. With no pole in reach you set one yourself. Nothing can hurt you while the wire pulls.' },
  pylon: { name: 'Pole', short: 'Whoever stands in the ring around it attacks faster.', desc: 'Puts up a pole. In the ring around it you and your friends attack and reload faster, in the middle and outside you do not. Five may stand at once, and several rings do not add up. Zombies leave it alone, bosses knock it down.' },
};

const characters: Record<CharacterId, Profile> = {
  survivor: { name: 'All-Rounder', desc: 'A bit of everything.', plus: ['Gun and bat', 'Gets more coins'], minus: ['No special strength'] },
  acrobat: { name: 'Acrobat', desc: 'Never stands still.', plus: ['Very fast', 'Dodges some hits'], minus: ['Less health', 'Pushes zombies back less'] },
  tank: { name: 'Bulldozer', desc: 'Walks right into the crowd.', plus: ['Lots of health and armor', 'Whoever bites gets hurt'], minus: ['Slow', 'No guns'] },
  gunner: { name: 'Gunner', desc: 'Why get close?', plus: ['Fires two guns at once', 'Slows down everything hostile'], minus: ['Only guns'] },
  engineer: { name: 'Tinkerer', desc: 'Lets the machines do the work.', plus: ['Spring plate and turret', 'Kills recharge abilities'], minus: ['Weak in melee'] },
  ninja: { name: 'Ninja', desc: 'Now you see me.', plus: ['Fast, strong in melee', 'Strikes hard after vanishing'], minus: ['Little health', 'Only blades, wires and throwing weapons'] },
  knight: { name: 'Knight', desc: 'Sword and shield, nothing else.', plus: ['Shield blocks from the front', 'Tough'], minus: ['Only blades and shields', 'Slow'] },
  builder: { name: 'Builder', desc: 'Builds a wall and hops over it.', plus: ['Tough walls only they can hop over', 'Spike traps at any time'], minus: ['Only one weapon besides the traps', 'Building takes time'] },
  necromancer: { name: 'Necromancer', desc: 'The dead work for them.', plus: ['Raises the fallen to fight along', 'Deaths nearby give souls'], minus: ['Little health', 'Only magic and blades'] },
  hunter: { name: 'Hunter', desc: 'Never alone.', plus: ['A dog that fights along', 'Strong shots from afar'], minus: ['Slow shots', 'No firearms'] },
  pyro: { name: 'Pyromaniac', desc: 'Everything burns.', plus: ['Fire spreads from zombie to zombie', 'Fire cannot hurt them'], minus: ['Only fire and throwing weapons', 'Short range'] },
  medic: { name: 'Medic', desc: 'Nobody gets left behind.', plus: ['Revives friends during a wave', 'Adrenaline for themselves and friends'], minus: ['A little less damage', 'Better with friends than alone'] },
  livewire: { name: 'Livewire', desc: 'Always well connected.', plus: ['Swings from pole to pole', 'Rings in which everybody attacks faster'], minus: ['A little less health', 'Slow to start without poles'] },
  vampire: { name: 'Vampire', desc: 'Lives off others.', plus: ['Heals by hurting and killing', 'The less health, the stronger'], minus: ['Loses health during a wave', 'First aid kits hardly work'] },
};

const passives: Record<PassiveId, Trait> = {
  haggler: { name: 'Haggler', short: 'You get 12% more coins.', desc: 'You get 12% more coins.' },
  nimble: { name: 'Nimble', short: 'You avoid 15% of all hits.', desc: 'You avoid 15% of all hits.' },
  spikes: { name: 'Spikes', short: 'Whoever hurts you gets hurt, too.', desc: 'Whoever hurts you gets hurt, and everybody next to them.' },
  overcharge: { name: 'Overcharge', short: 'Every kill shortens the cooldown of your abilities.', desc: 'Every kill takes 4% off the full cooldown of both abilities, also the kills of your machines.' },
  ambusher: { name: 'Ambush', short: 'Double damage for a moment after your utility.', desc: 'Double damage for 1.5 seconds after your utility, after vanishing from the moment you show up again. Blades do 2.5 times the damage from behind, next to your clone and right after vanishing.' },
  bulwark: { name: 'Bulwark', short: 'Every hit does less damage to you.', desc: 'You wear plate armor: every hit does less. Every hit you block wears your shield down, and it only refills once nothing has hit you for a moment.' },
  akimbo: { name: 'Akimbo', short: 'One button per gun, hold both to fire both.', desc: 'One button per gun, hold both to fire both: that slows you more and spreads more. Each reloads on its own, bullet time loads both at once. Some kills bring back ammunition.' },
  mason: { name: 'Mason', short: 'Structures close to you slowly repair themselves.', desc: 'Your structures slowly repair themselves while you stand close and no zombie is at them.' },
  souls: { name: 'Souls', short: 'Zombies dying near you give souls for stronger raised dead.', desc: 'Every zombie that dies near you gives a soul, up to 6. Raise Dead uses them up, and each one makes the raised 10% stronger.' },
  companion: { name: 'Companion', short: 'A dog follows you and fights for you.', desc: 'A dog follows you and fights for you. If it dies, it is back after 12 seconds.' },
  fireproof: { name: 'Fireproof', short: 'Fire and explosions hardly hurt you.', desc: 'Explosions and fire do not hurt you, barrels and bloaters only a little. 30% more damage to burning zombies, but the longer one burns, the less fire does to it.' },
  bedside: { name: 'Bedside Manner', short: 'You slowly heal, and so do friends close to you.', desc: 'You slowly heal, and so do friends close to you.' },
  momentum: { name: 'Momentum', short: 'Your wires reach further while you swing.', desc: 'While you swing, and for a second afterwards, your wires reach a quarter further.' },
  thirst: { name: 'Thirst', short: 'Your health drains, but fighting heals you.', desc: 'Your health drains in a wave. The damage you do heals you a little, every kill close by a bit more. The less health, the faster and stronger you are.' },
};

const items: Record<ItemId, string> = {
  steak: 'Old Steak', boots: 'Running Shoes', scope: 'Scope', gloves: 'Boxing Gloves', coffee: 'Cold Coffee', magnet: 'Magnet',
  plate: 'Tin Plate', plaster: 'Box of Plasters', clover: 'Clover', dice: 'Loaded Dice', watch: 'Pocket Watch', leech: 'Leech',
  piggy: 'Piggy Bank', gunpowder: 'Gunpowder', spring: 'Steel Spring', vest: 'Body Armor', apbullets: 'Steel Core', energy: 'Energy Drink',
  heart: 'Second Heart', berserk: 'Berserker Mask', sniper: 'Sniper Diploma', glass: 'Glass Cannon', exo: 'Exoskeleton', brain: 'Brain in a Jar', cactus: 'Cactus', feather: 'Lucky Feather', pouch: 'Ammo Pouch', mask: 'Theater Mask', battery: 'Car Battery', phoenix: 'Phoenix Feather', supply: 'Endless Supply',
  matches: 'Matches', pitch: 'Pitch Pot', bellows: 'Bellows', chili: 'Hell Pepper',
  bell: 'Dinner Bell', socks: 'Smelly Socks', iou: 'IOU', card: 'Loyalty Card', serum: 'Dubious Shot', target: 'Bullseye', fuse: 'Blown Fuse', megaphone: 'Megaphone', slip: 'Betting Slip',
  timer: 'Egg Timer', oath: 'Blood Oath', tooth: 'Gold Tooth', mushroom: 'Strange Mushroom', metronome: 'Metronome', hourglass: 'Cracked Hourglass', invite: 'Invitation to The Box', crown: 'Bone Crown', soup: 'Watered-Down Soup', gym: 'Gym Membership', pandora: 'Tin of Pandora',
};

/** Shown in the catalogue */
const itemDescs: Record<ItemId, string> = {
  steak: 'Past its date, but filling. The extra health is there at once.',
  boots: 'You walk faster. Mostly away.',
  scope: 'Ranged weapons and turrets hit harder.',
  gloves: 'Melee weapons, shields and throwing knives hit harder.',
  coffee: 'You attack faster, but slowly lose health.',
  magnet: 'Coins come to you from further away. Each one heals you a little, and half of what is left lying after a wave is gone.',
  plate: 'Softens every hit. Weighs a bit.',
  plaster: 'Heals you slowly, all the time during a wave.',
  clover: 'The shop has rare things more often.',
  dice: 'More weapon hits deal double damage.',
  watch: 'Abilities recharge faster, so you wait less.',
  leech: 'A little of the damage you deal comes back as health.',
  piggy: 'Coins and wave bonuses are worth more to you.',
  gunpowder: 'Weapons and abilities hit harder, only the Powder Keg does not.',
  spring: 'Your weapons push zombies back further, and melee hits harder.',
  vest: 'Less damage from every hit, and more health.',
  apbullets: 'Shots hit harder and go through one more zombie, except for flames and whatever explodes.',
  energy: 'You walk and attack faster. Costs some health.',
  heart: 'A lot more health, and it slowly grows back.',
  berserk: 'For those who like it close. Ranged weapons get weaker.',
  sniper: 'Keep your distance. Melee gets weaker.',
  glass: 'Hits very hard, breaks very easily.',
  exo: 'Tougher, faster, stronger. No catch.',
  brain: 'Thinks along: abilities recharge much faster, attacks are quicker, the shop gets better.',
  cactus: 'Whoever hurts you gets hurt, and everybody next to them.',
  feather: 'Now and then a hit simply misses you.',
  pouch: 'Some kills put ammunition back into the gun in your hands.',
  mask: 'A strong entrance: more damage for a moment after your utility.',
  battery: 'Every kill recharges both abilities a little.',
  phoenix: 'Once per wave you survive a hit that should have killed you.',
  supply: 'Your guns never run empty again. One is enough.',
  matches: 'Whatever you set on fire burns hotter.',
  pitch: 'It sticks. Whoever you set on fire walks slower.',
  bellows: 'A little wind: your fire jumps to one more at a time.',
  chili: 'Your fire burns much hotter. Your mouth does too, but that passes.',
  bell: 'Dinner is ready, and it is you. You attack much faster for one wave, but a lot more guests turn up.',
  socks: 'You run from your own feet. The fast zombies cannot wait to meet them, for one wave.',
  iou: 'Coins right away. You pay them back with every coin you earn from now on.',
  card: 'Rerolling gets cheaper. The good things are for new customers, though.',
  serum: 'You hit extremely hard for one wave. A bit of your health never comes back.',
  target: 'Much more to hit, and everybody does. You have more health, but every hit hurts you more.',
  fuse: 'You learn to aim in the dark: more critical hits for good, but one wave without light for everybody.',
  megaphone: 'Loud advertising. You earn more, and from now on more zombies come to every wave.',
  slip: 'Get through the next wave without a single hit and it pays off. Otherwise the stake is gone.',
  timer: 'Clear the next wave in time and you attack faster for good. Otherwise it was only a timer.',
  oath: 'Nobody may go down in the next wave, while every hit hurts you more. Alone, your health must never be below a quarter. Then you get a lot more health for good.',
  tooth: 'You earn much more for one wave. The zombies want gold teeth, too: some of them are elite and worth three times as much.',
  mushroom: 'Grows on you. With every wave you get through without going down you do more damage, but every hit hurts you more.',
  metronome: 'Sets the pace for you and for them: you attack faster, all zombies walk faster from now on.',
  hourglass: 'Your abilities recharge much faster. But the sand runs out of the next wave, so it comes all at once.',
  invite: 'You do more damage for good. In return, The Box drops by in the next wave.',
  soup: 'Stretched until there is enough for everybody. Your abilities recharge faster. From now on more zombies come, but there is less in each of them, and less of a bite.',
  gym: 'Hardly anybody really goes. You land more critical hits. From now on fewer zombies come, but those have been training, and bite a little harder.',
  crown: 'You are far stronger. The dead rise for their king: all zombies are tougher from now on, and bite harder.',
  pandora: 'Open it, and one terrible wave is let loose. Whoever opened it and does not go down gets all that was at the bottom.',
};

const stats: Record<keyof Stats, string> = {
  maxHp: 'Max health', regen: 'Regeneration', armor: 'Armor', speed: 'Speed', damage: 'Damage', ranged: 'Ranged damage', melee: 'Melee damage', fire: 'Fire damage',
  attackSpeed: 'Attack speed', crit: 'Crit chance', cooldown: 'Recharge speed', lifesteal: 'Lifesteal', pickup: 'Pickup radius', greed: 'Coins',
  luck: 'Luck', knock: 'Pushing power', pierce: 'Piercing', endless: 'Never reload',
  dodge: 'Dodge chance', thorns: 'Thorns', ambush: 'Damage after the utility', recharge: 'Recharge per kill', refund: 'Ammunition from kills', secondWind: 'Deadly hits survived per wave',
  mire: 'Burning slows', leap: 'Fire jumps further',
  bulk: 'Health bonus', taken: 'Damage taken', reroll: 'Price of rerolling',
};

/** For the table in the shop, where the full names are too long */
const statsShort = {
  taken: 'Damage taken', reroll: 'Reroll price', ranged: 'Ranged', melee: 'Melee', fire: 'Fire', mire: 'Burning slows', leap: 'Fire jumps', ambush: 'Ambush', secondWind: 'Extra lives', refund: 'Ammo/kill', cooldown: 'Recharge', recharge: 'Recharge/kill', endless: 'Never reload',
} satisfies Partial<Record<keyof Stats, string>>;

const some = (n: string, one: string, many: string) => `${n} ${n === '1' ? one : many}`;
/** What the value of a stat does. n: how much, up: more instead of less */
const effects = {
  maxHp: (bites: string) => `In the next wave, a walker has to bite you ${bites} times to bring you down.`,
  regen: (n: string, up: boolean) => (up ? `You heal ${n} health per minute.` : `You lose ${n} health per minute. It cannot kill you.`),
  armor: (n: string, up: boolean) => `Hits do ${n} ${up ? 'less' : 'more'} damage to you.`,
  speed: (n: string, up: boolean) => `You walk ${n} ${up ? 'faster' : 'slower'}.`,
  damage: (n: string, up: boolean) => `Your weapons and abilities do ${n} ${up ? 'more' : 'less'} damage.`,
  ranged: (n: string, up: boolean) => `Ranged weapons and your turret do ${n} ${up ? 'more' : 'less'} damage.`,
  melee: (n: string, up: boolean) => `Melee weapons, shields, throwing knives and ramming do ${n} ${up ? 'more' : 'less'} damage.`,
  fire: (n: string, up: boolean) => `Burning does ${n} ${up ? 'more' : 'less'} damage, whether a weapon, an ability or the ground has lit it. The hit itself does not.`,
  mire: (n: string) => `Whoever you set on fire walks ${n} slower. Bosses do not care, and with other things that slow only the strongest counts.`,
  leap: (n: string) => `Your fire jumps to ${n} more at a time.`,
  attackSpeed: (n: string, up: boolean) => `Your weapons attack ${n} ${up ? 'faster' : 'slower'}.`,
  crit: (n: string) => `${n} of the hits with your weapons do double damage.`,
  cooldown: (n: string, up: boolean, utility: string, special: string) => `Abilities recharge ${n} ${up ? 'faster' : 'slower'}. Waiting time: ${utility}, ${special}.`,
  lifesteal: (n: string) => `In the next wave, you heal ${n} health for every 1000 damage you do. The more the zombies endure, the less it is.`,
  pickup: (n: string, up: boolean) => `Coins come to you from ${n} ${up ? 'further away' : 'closer'}. They heal you while the wave is on, and half of what is left lying after it is gone.`,
  greed: (n: string, up: boolean) => `You get ${n} ${up ? 'more' : 'fewer'} coins.`,
  luck: (rare: string, epic: string, legendary: string) => `Offers right now: ${rare} rare, ${epic} epic, ${legendary} legendary.`,
  knock: (n: string, up: boolean) => `Your weapons push zombies back ${n} ${up ? 'harder' : 'less'}.`,
  pierce: (n: string) => `Shots fly on through ${some(n, 'more zombie', 'more zombies')}. This does nothing for flames and whatever explodes.`,
  endless: (has: boolean): string => (has ? 'Your guns never run empty.' : 'Your guns run empty and have to be reloaded.'),
  dodge: (n: string) => `You avoid ${n} of all hits.`,
  thorns: (n: string) => `In the next wave, everybody close by takes ${n} damage whenever a zombie hurts you.`,
  ambush: (n: string, seconds: string) => `For ${seconds} s after your utility, you do ${n} more damage.`,
  recharge: (n: string) => `Every kill takes ${n} off the full cooldown of both abilities.`,
  refund: (n: string, share: string) => `${n} of your kills put ${share} of a full load back into the gun in your hands.`,
  secondWind: (n: string, health: string) => `Per wave, you survive ${some(n, 'deadly hit', 'deadly hits')} and go on with ${health} health.`,
  bulk: (n: string, up: boolean) => `You have ${n} ${up ? 'more' : 'less'} health than usual. It is already counted.`,
  taken: (n: string, up: boolean) => `Every hit hurts you ${n} ${up ? 'more' : 'less'}.`,
  reroll: (n: string, up: boolean) => `Rerolling costs you ${n} ${up ? 'more' : 'less'}.`,
};

/** Items that change the waves. n is a percentage, unless it says otherwise */
const omens = {
  next: 'Next wave:', every: 'Every wave:',
  /** Next to what ends with the wave */
  brief: 'for one wave',
  /** Stands in front of what everybody gets */
  all: 'for everybody',
  grows: 'Per wave survived:',
  wins: {
    survived: (_: string) => 'If you do not go down in the next wave:',
    unhurt: (_: string) => 'If nothing hurts you in the next wave:',
    fast: (seconds: string) => `If the next wave is over within ${seconds} s:`,
    standing: (_: string) => 'If nobody goes down in the next wave (alone: if you never have less than a quarter of your health):',
  },
  /** Where the wave is not known yet. s: seconds after the last zombie should have appeared */
  fastAnywhere: (s: string) => `If the next wave is over ${s} s after the last zombies come:`,
  now: 'now',
  full: 'The next wave is full',
  count: (n: string) => `${n} more zombies`, speed: (n: string) => `zombies ${n} faster`, health: (n: string) => `zombies ${n} tougher`, damage: (n: string) => `bites ${n} harder`,
  rush: (n: string) => `they come ${n} faster`, elites: (n: string) => `${n} elite zombies`, runners: (n: string) => `${n} more sprinters`, bosses: (times: string) => (times === '1' ? 'The Box drops by' : `The Box drops by ${times} times`), dark: (_: string) => 'no light',
  /** Both sides of a trade: how many come, and what each of them endures */
  shift: (count: string, health: string) => `${count} zombies with ${health} health each`,
  won: (what: string) => `${what}: you have won!`, lost: (what: string) => `${what}: lost`,
};

/**
 * Items at a glance, for the line of an offer: what they do for me in a few words, without numbers. omentext.ts builds the line out of the
 * entry in ITEMS, GLANCE_MOST is how long all of it may be. up: more of the stat, much: a lot of it
 */
interface Glance {
  stats: Record<keyof Stats, (up: boolean, much: boolean) => string>;
  omens: Record<OmenId, (more: boolean) => string>;
  /** In front of what has a time. always: only where something else in the same item has another one */
  when: Record<'always' | 'next' | 'every' | 'grows', string>;
  /** What has to happen for the good half. alone: with nobody else who could fall */
  wins: Record<Feat | 'alone', string>;
  coins: (n: string) => string; now: (n: string) => string;
  /** Where the built halves would be too long, or say less than one word does */
  items: Partial<Record<ItemId, { good?: string; bad?: string; alone?: string }>>;
  /** The same next to its picture where there is room for a word only. A stat gets a plus or a minus in front of it, so all of them are named by what somebody wants more of. */
  brief: { stats: Record<keyof Stats, string>; omens: Record<OmenId, (more: boolean) => string>; bet: string; next: string };
}
const glance: Glance = {
  stats: {
    maxHp: (up, much) => `${much ? 'much ' : ''}${up ? 'more' : 'less'} health`, bulk: (up, much) => `${much ? 'much ' : ''}${up ? 'more' : 'less'} health`,
    regen: (up) => (up ? 'heals you slowly' : 'slowly costs health'),
    armor: (up) => (up ? 'hits hurt less' : 'hits hurt more'), taken: (up) => (up ? 'hits hurt more' : 'hits hurt less'),
    speed: (up) => (up ? 'walk faster' : 'walk slower'),
    damage: (up, much) => `${much ? 'much ' : ''}${up ? 'more' : 'less'} damage`,
    ranged: (up, much) => `ranged ${much ? 'much ' : ''}${up ? 'stronger' : 'weaker'}`, melee: (up, much) => `melee ${much ? 'much ' : ''}${up ? 'stronger' : 'weaker'}`,
    fire: (up, much) => `fire ${much ? 'much ' : ''}${up ? 'hotter' : 'weaker'}`, mire: () => 'whoever burns walks slower', leap: () => 'fire jumps to one more',
    attackSpeed: (up, much) => `${much ? 'much ' : ''}${up ? 'faster' : 'slower'} attacks`,
    crit: (up) => (up ? 'more critical hits' : 'fewer critical hits'),
    cooldown: (up, much) => `abilities ready ${much ? 'much ' : ''}${up ? 'sooner' : 'later'}`,
    lifesteal: (up) => (up ? 'attacks heal you' : 'attacks heal you less'),
    pickup: (up) => (up ? 'draws coins to you' : 'draws fewer coins'), greed: (up, much) => `${much ? 'many ' : ''}${up ? 'more' : 'fewer'} coins`,
    luck: (up) => (up ? 'better offers' : 'worse offers'), reroll: (up) => (up ? 'dearer rerolls' : 'cheaper rerolls'),
    knock: (up) => (up ? 'pushes them further' : 'pushes them less'),
    pierce: () => 'shots go through one more', endless: () => 'never reload again',
    dodge: () => 'some hits miss you', thorns: () => 'hurts whoever hurts you',
    ambush: () => 'more damage after your utility', recharge: () => 'kills recharge abilities', refund: () => 'kills bring ammunition',
    secondWind: () => 'survive one deadly hit per wave',
  },
  omens: {
    count: (much) => (much ? 'many more zombies' : 'more zombies'), speed: () => 'faster zombies', health: () => 'tougher zombies', damage: () => 'harder bites',
    rush: () => 'all at once', elites: () => 'elite zombies', runners: () => 'many sprinters', bosses: () => 'with The Box', dark: () => 'no light',
    shift: (more) => (more ? 'more, weaker zombies' : 'fewer, stronger zombies'),
  },
  when: { always: 'for good', next: 'next wave', every: 'from now on', grows: 'every wave' },
  wins: {
    survived: 'if you survive the next wave', unhurt: 'if nothing hits you for one wave', fast: 'if you clear the next wave fast',
    standing: 'if nobody falls for one wave', alone: 'if you never get low for one wave',
  },
  coins: (n) => `${n} coins`, now: (n) => `${n} coins at once`,
  brief: {
    stats: {
      maxHp: 'Health', bulk: 'Health', regen: 'Healing', lifesteal: 'Healing', secondWind: 'Extra life', armor: 'Armor', taken: 'Armor', dodge: 'Dodging', thorns: 'Thorns', speed: 'Speed',
      damage: 'Damage', ranged: 'Ranged', melee: 'Melee', fire: 'Fire', mire: 'Slowing', leap: 'Jumping', ambush: 'Ambush', attackSpeed: 'Attacks', crit: 'Crits', pierce: 'Piercing', knock: 'Push', endless: 'Ammo', refund: 'Ammo',
      cooldown: 'Abilities', recharge: 'Abilities', luck: 'Luck', reroll: 'Rerolls', greed: 'Coins', pickup: 'Coins',
    },
    omens: {
      count: () => 'More zombies', speed: () => 'Fast zombies', health: () => 'Tough zombies', damage: () => 'Hard bites', rush: () => 'All at once', elites: () => 'Elites', runners: () => 'Sprinters',
      bosses: () => 'The Box', dark: () => 'No light', shift: (more) => (more ? 'More, weaker' : 'Fewer, stronger'),
    },
    bet: 'A bet', next: 'One wave',
  },
  items: {
    brain: { good: 'abilities, attacks and offers get better' },
    crown: { good: 'much stronger, faster attacks', bad: 'from now on stronger zombies' },
    oath: { good: 'more health', bad: 'if nobody falls while hits hurt more', alone: 'if you never get low while hits hurt more' },
    pandora: { good: 'more health, damage and luck', bad: 'if you survive a terrible wave' },
  },
};

/** What is different in the arena: things that work in another way there, and texts about zombies. words() puts them in place of the usual ones. */
interface ArenaWords {
  weapons: Partial<Record<WeaponId, Partial<Described>>>;
  abilities: Partial<Record<AbilityId, Partial<Trait>>>;
  characters: Partial<Record<CharacterId, Partial<Profile>>>;
  passives: Partial<Record<PassiveId, Partial<Trait>>>;
  itemDescs: Partial<Record<ItemId, string>>;
  stats: Partial<Record<keyof Stats, string>>;
  effects: Partial<typeof effects>;
  traits: { seek: string; ricochet: string; lob: string; pull: string };
  tally: { wave: (n: number) => string; run: string };
  omens: { next: string; brief: string };
  glance: { stats: Partial<Glance['stats']>; when: Partial<Glance['when']> };
}
const arenaWords: ArenaWords = {
  weapons: {
    bat: { desc: 'Slow. Pushes opponents back from tier II on.' },
    buckler: { desc: 'A small shield. Hold the button to block from the front. Raised at the last moment, it blocks for free.' },
    spiked: { desc: 'Shield Bash hurts more with it.' },
    shuriken: { desc: 'Quick throwing stars that bounce to a second opponent.' },
    trap: { desc: 'Every press lays spikes at your feet that hurt and slow down opponents who step on them. They only wear out with use. Laying one onto another renews it. The more there are, the longer the next one takes.' },
    defib: { desc: 'Every press sends out a bolt that hits whoever is in front of you, jumps on from one opponent to the next and stuns them. Walls stop it.' },
  },
  abilities: {
    dash: { desc: 'A lightning-fast leap where you are walking. You are invulnerable meanwhile, and it puts out the flames on you.' },
    roll: { desc: 'A long tumble where you are walking that puts out the flames on you. Invulnerable at first, then you need a moment to get up.' },
    ram: { desc: 'Charge straight ahead, hurt and stun everybody in the way. You are invulnerable meanwhile, and it puts out the flames on you.' },
    blink: { desc: 'Jump to another place in the direction you are walking, right through opponents and walls.' },
    vanish: { desc: 'Opponents cannot see you and you walk faster, but you cannot attack. Press again to show up earlier.' },
    mine: { desc: 'Drops a barrel that explodes when you shoot it. It hurts you, too! Higher tiers only recharge faster, and items do not make it stronger. The more there are, the longer the next one takes.' },
    turret: { desc: 'Sets up a turret that stays until it is destroyed. Opponents can shoot it, and your own shots hit it, too. The more there are, the longer the next one takes.' },
    bullettime: { desc: 'Both weapons are loaded at once, and opponents around you walk slower for a moment.' },
    springplate: { desc: 'Throws everybody close by away from you and stays there. Opponents who step on it fly where you were aiming, you where you are walking, and it puts out the flames on you. It wears out with every opponent. The more there are, the longer the next one takes.' },
    bash: { desc: 'Rush to where you are aiming and stun whoever is in the way. Nothing can hurt you from the front meanwhile, and it puts out the flames on you.' },
    wall: { desc: 'Hold to aim, let go to build, any other button calls it off. An unfinished piece protects from nothing: opponents can knock it down and shots fly over it. Nobody shoots or hits through a finished wall. It stays until somebody tears it down, you included. The more pieces there are, the longer the next one takes.' },
    hop: { desc: 'A leap where you are walking, over your own walls and building sites and over opponents. One piece of wall is always possible. Nothing can hurt you in the air, and it puts out the flames on you. Trucks and the walls of others are too high.' },
    leap: { desc: 'Jump backwards, away from your aim, and leave caltrops behind that hurt and slow down. You are invulnerable meanwhile, and it puts out the flames on you.' },
    storm: { desc: 'Stand still and fire all around for a few seconds, without using ammunition. Only half the damage gets through to you meanwhile, and both weapons come out full.' },
    inferno: { desc: 'A ring of fire spreads outwards from you, and the ground at your feet keeps burning.' },
    taunt: { short: 'Slows opponents down and makes your shield whole.', desc: 'Opponents around you walk slower. Inside the circle you take less damage, and your shield is whole again.' },
    clone: { short: 'A copy of you that bursts and stuns.', desc: 'Leaves a copy of you behind that bursts and stuns. Press again to swap places once.' },
    raise: { short: 'Graves open, and the dead fight for you.', desc: 'Graves open around you as soon as this is ready, and the dead in them fight for you. Their health runs down by itself, and faster when they are attacked. Higher levels raise more of them, and stronger ones.' },
    medpack: { desc: 'Drops a pack that heals you when you step on it.' },
    adrenaline: { short: 'You move, attack and reload faster for a while.', desc: 'You move, attack and reload faster for a few seconds. From level IV on it also blocks one killing blow, but then you have hardly any health left.' },
    pylon: { short: 'A ring around the pole makes you attack faster.', desc: 'Puts up a pole. In the ring around it you attack and reload faster, in the middle and outside you do not. Three may stand at once, and opponents can knock them down.' },
    swing: { desc: 'A wire pulls you to the lit pole and swings you around it for as long as you hold the button. Let go to fly off, and press again in the air for the next pole. With no pole in reach you set one yourself. Nothing can hurt you while the wire pulls.' },
  },
  characters: {
    acrobat: { minus: ['Little health', 'Pushes opponents back less'] },
    tank: { desc: 'Walks right up to you.', plus: ['Lots of health and armor', 'Whoever hits from close by gets hurt'], minus: ['Slow, no guns', 'Metal gets hot: fire hurts more'] },
    knight: { minus: ['Only blades and shields, slow', 'Metal gets hot: fire hurts more'] },
    necromancer: { plus: ['Raises the dead to fight along', 'Opponents who fall nearby give souls'] },
    pyro: { plus: ['Sets opponents on fire', 'Fire cannot hurt them'] },
    medic: { desc: 'Knows where it hurts.', plus: ['A bolt that stuns', 'Adrenaline makes them faster'], minus: ['Less damage', 'Only one gun'] },
    livewire: { plus: ['Swings from pole to pole', 'Attacks faster in the ring'], minus: ['Less health', 'Three poles at most'] },
    vampire: { minus: ['Loses health during a round'] },
  },
  passives: {
    spikes: { desc: 'Whoever hurts you from close by gets hurt.' },
    overcharge: { desc: 'Every kill takes 32% off the full cooldown of both abilities, also the kills of your machines.' },
    ambusher: { desc: 'Double damage for 1.5 seconds after your utility, after vanishing from the moment you show up again. Blades do 1.5 times the damage from behind, next to your clone and right after vanishing.' },
    bulwark: { short: 'Every hit does less damage, but fire does more.', desc: 'You wear plate armor: every hit does less, only fire hurts more.' },
    mason: { desc: 'Your structures slowly repair themselves while you stand close.' },
    souls: { short: 'Opponents falling near you make your raised dead stronger.', desc: 'Every opponent who falls near you gives a soul for the rest of the round. Raise Dead uses them up, and each one makes the raised 10% stronger.' },
    fireproof: { desc: 'Explosions and fire do not hurt you, barrels only a little. 30% more damage to burning opponents.' },
    bedside: { short: 'You slowly heal.', desc: 'You slowly heal.' },
    thirst: { desc: 'Your health slowly drains during a round. The damage you do heals you a little, every kill close by a bit more. The less health, the faster and stronger you are.' },
  },
  itemDescs: {
    magnet: 'Coins come to you from further away.',
    plate: 'Softens every hit except fire, that hurts more. Weighs a bit.',
    plaster: 'Heals you slowly, all the time during a round.',
    piggy: 'Everything you earn is worth more.',
    spring: 'Your weapons push opponents back further, and melee hits harder.',
    vest: 'Less damage from every hit, and more health. Only fire hurts more.',
    apbullets: 'Shots hit harder and go through one more opponent, except for flames and whatever explodes.',
    exo: 'Tougher, faster, stronger. Only fire hurts more.',
    serum: 'You hit extremely hard for one round. A bit of your health never comes back.',
    cactus: 'Whoever hurts you from close by gets hurt.',
    battery: 'Every kill recharges both abilities by a good part.',
    phoenix: 'Once per round you survive a hit that should have killed you.',
  },
  stats: { secondWind: 'Deadly hits survived per round' },
  effects: {
    pickup: (n, up) => `Coins come to you from ${n} ${up ? 'further away' : 'closer'}.`,
    lifesteal: (n: string) => `You heal ${n} health for every 100 damage you do.`,
    maxHp: (damage: string) => `With your armor, it takes ${damage} damage to bring you down.`,
    knock: (n: string, up: boolean) => `Your weapons push opponents back ${n} ${up ? 'harder' : 'less'}.`,
    pierce: (n: string) => `Shots fly on through ${some(n, 'more opponent', 'more opponents')}. This does nothing for flames and whatever explodes.`,
    thorns: (share: string) => `Whoever hurts you from close by takes ${share} of that damage, too.`,
    secondWind: (n: string, health: string) => `Per round, you survive ${some(n, 'deadly hit', 'deadly hits')} and go on with ${health} health.`,
  },
  traits: { seek: 'turns towards opponents', ricochet: 'bounces on to another opponent', lob: 'flies over opponents', pull: 'pulls opponents closer' },
  tally: { wave: (n: number) => `Round ${n}`, run: 'Whole match' },
  omens: { next: 'Next round:', brief: 'for one round' },
  glance: { stats: { armor: (up) => (up ? 'hits hurt less, only fire more' : 'hits hurt more'), secondWind: () => 'survive one deadly hit per round' }, when: { next: 'next round' } },
};

export const en = {
  levels,
  locale: 'en-US',
  languageName: 'English',
  languageShort: 'EN',
  weapons, abilities, characters, passives, items, itemDescs, stats, statsShort, effects, omens, glance, feeds,
  actions,
  rarity: ['Common', 'Rare', 'Epic', 'Legendary'],
  categories: { gun: 'Guns', fire: 'Fire', bow: 'Bows', magic: 'Magic', thrown: 'Thrown', blade: 'Blades', heavy: 'Heavy', wire: 'Wires', shield: 'Shields', tool: 'Tools', crate: 'Out of crates' },

  title: {
    play: 'Play',
    best: (wave: number) => `Personal best: wave ${wave}`, goal: (waves: number) => `all ${waves} waves survived`,
    language: 'Language',
  },
  /** How hard a run is: its name, and what that means in one short line */
  difficulty: {
    title: 'Difficulty',
    names: { easy: 'Easy', medium: 'Medium', hard: 'Hard' } as Record<Difficulty, string>,
    means: { easy: 'Fewer zombies, more coins.', medium: 'Just right for most people.', hard: 'More zombies, meaner bosses.' } as Record<Difficulty, string>,
  },
  setup: {
    different: 'Different from normal',
    title: 'Who is playing?',
    go: 'Go',
    free: 'Free',
    name: 'Your name',
    leave: 'leave',
    pads: (n: number) => (n === 1 ? '1 controller detected' : `${n} controllers detected`),
    noPads: 'Controller? Press any button once so the browser can see it.',
    tap: 'Tap here to join',
    othersJoin: 'Anybody else at this screen can join now.',
    hold: 'Hold your finger on a picture to read about it.',
    friendlyFire: 'Friendly fire',
    /** A theme: where it takes place */
    map: 'Map',
    maps: { mixed: 'Random', yard: 'Yard', graveyard: 'Graveyard', supermarket: 'Supermarket', forest: 'Forest', underground: 'Underground' } as Record<ThemeChoice, string>,
    newMap: 'New map',
    newMaps: { boss: 'after every boss', new: 'after every wave', same: 'never' } as Record<FieldChoice, string>,
    skills,
    addBot: 'Add a bot',
    character: 'character',
    skill: 'skill',
    remove: 'remove',
    change: 'change this bot',
    back: 'back to you',
    joinInstead: 'joins instead',
    undo: 'change again',
    /** who: one name, two, or only how many */
    waitsFor: (who: string) => `Waiting for ${who}`,
    and: ' and ',
    anyway: 'Begin without waiting',
    summary: (difficulty: string, map: string, newMap: string, friendlyFire: string) => `Difficulty: ${difficulty}. Map: ${map}. New map: ${newMap}. Friendly fire ${friendlyFire}. Whoever created the game chooses that and the bots.`,
  },
  keys: {
    move: 'Move', aim: 'Aim', menu: 'Menu', leftStick: 'Left stick', rightStick: 'Right stick', mouse: 'Mouse',
  },
  /** Keys that carry a word instead of a letter, by their name in the browser */
  keyNames: {
    Space: 'Space', MouseLeft: 'Mouse L', MouseMiddle: 'Mouse wheel', MouseRight: 'Mouse R', ShiftLeft: 'Shift', AltLeft: 'Alt', ShiftRight: 'Right Shift', Tab: 'Tab', CapsLock: 'Caps Lock', Backspace: 'Backspace',
    Insert: 'Ins', Delete: 'Del', Home: 'Home', End: 'End', PageUp: 'Page up', PageDown: 'Page down',
  },
  /** Read out where a key is drawn instead of written */
  signNames: { ArrowUp: 'Arrow up', ArrowLeft: 'Arrow left', ArrowDown: 'Arrow down', ArrowRight: 'Arrow right', PsCross: 'Cross', PsSquare: 'Square', PsCircle: 'Circle', PsTriangle: 'Triangle', L3: 'Press the left stick in', R3: 'Press the right stick in' },
  devices: { pad: 'Controller', keyboard: 'Keyboard', touch: 'Touch', padNumber: (n: number) => `Controller ${n}` },

  /** What is written on a phone that is a controller, by the place of the button. The same names stand in public/couchgame.json. */
  phonePad: { A: 'OK', B: 'Back', Start: 'Menu', X: 'Weapon 2', LB: 'Utility', Y: 'Special', RT: 'Weapon 1 / New', R3: 'Reload / Info', LT: 'Lock' },
  /** Opened by the lobby of Couchgames */
  lobby: {
    back: 'Back to the lobby', phone: 'Phone', seat: 'Whoever comes into the lobby plays here.',
    note: 'Everybody chooses with left and right. People can come and go at any time.',
    choosing: 'Choosing a figure', away: 'Away, a bot plays',
    dropped: (who: string) => `${who} is away, a bot takes over`,
    full: 'There is no place yet. Trying again …',
  },

  online: {
    title: 'Online',
    create: 'Create a game',
    joinByCode: 'Join with a code',
    joinInvited: (code: string) => `Join game ${code}`,
    enterCode: 'Enter the game code',
    codeHint: 'Type it, or pick the letters with a controller.',
    join: 'Join',
    back: 'Back',
    lobby: 'Online game',
    share: 'Share this code or the link. Friends can also join while the game is running.',
    copy: 'Copy link',
    copied: 'Link copied',
    shareLink: 'Share link',
    codeTap: 'Tap the four letters.',
    start: 'Start game',
    leave: 'Leave game',
    remote: 'online',
    away: 'disconnected',
    addHint: 'Another player at this screen:',
    connecting: 'Connecting …',
    stalled: 'No connection …',
    reconnecting: 'Connection lost. Reconnecting …',
    joined: (who: string) => `${who} joined`,
    left: (who: string) => `${who} left`,
    dropped: (who: string) => `${who} lost connection, a bot takes over`,
    returned: (who: string) => `${who} is back`,
    pausedForAll: 'Paused for everybody. The game goes on when you continue.',
    pausedBy: (who: string) => `Paused by ${who}`,
    hasToContinue: (who: string) => `The game goes on as soon as ${who} continues.`,
    closeAndWait: 'Close your menu and wait.',
    closeToContinue: 'Close your menu, then you can continue.',
    continueIn: (time: string) => `You can continue in ${time}.`,
    continue: 'Continue',
    othersIn: (time: string) => `The others can do so in ${time}.`,
    othersNow: 'The others can do so now, too.',
    continued: (who: string) => `${who} continued the game`,
    others: (who: string) => `${who} wants to play with other characters`,
    goesOn: 'Get ready',
    errors: {
      notFound: 'There is no game with this code.',
      full: 'This game is full.',
      version: 'A new version is available. Please reload the page.',
      busy: 'The server is full right now. Please try again later.',
      unreachable: 'The game server cannot be reached.',
      lost: 'The connection to the game was lost.',
      closed: 'The game was closed.',
      taken: 'Somebody else is already playing in this place.',
      moved: 'You are playing on another page now.',
      refused: 'This game does not let you in.',
      idle: 'Nobody has done anything for a long time, so the game was closed.',
    },
  },

  hud: {
    dodged: 'Dodged!',
    frozen: 'Frozen!',
    escaped: 'Got away!',
    standHere: 'Stay here to start it',
    perfect: 'Perfect!',
    shieldBroken: 'Shield broken!', shieldBack: 'Shield is back',
    seconds: (v: string) => `${v} s`,
    wave: (n: number) => `Wave ${n}`, waveOf: (n: number, goal: number) => `Wave ${n} / ${goal}`,
    left: (n: number) => `${n} left`,
    cleared: 'Cleared!', coinsLost: (n: string) => `${n} ${n === '1' ? 'coin' : 'coins'} left lying and lost`,
    claim: 'Pick up what is left!', claimLeft: (s: number) => `Collect: ${s} s`,
    /** Both are HTML */
    award: (who: string, what: string) => `${who} gets ${what}`,
    down: 'Down, back after the wave', downMedic: 'Down, a medic can help', revived: 'Back on their feet!', spared: 'Still standing!',
    zombies: (n: number) => `${n} zombies`,
    boss: (names: string, many: boolean) => `${names} ${many ? 'are' : 'is'} coming!`, /** Another one behind those before. last: nobody follows */
    bossAnd: (names: string, next: string, last: boolean) => `${names}${last ? ' and' : ','} ${next}`,
    shopOpens: 'The shop is opening', fury: 'They have had enough', furyHint: 'Zombies are getting faster',
    player: (n: number) => `Player ${n}`,
    short: (n: number) => `P${n}`,
    bot: 'Bot',
  },

  /** Everybody against everybody */
  arena: {
    mode: 'Mode',
    modes: { waves: 'Zombies', arena: 'Arena' },
    rounds: (n: number) => `Rounds: ${n}`,
    about: 'Arena: everybody against everybody. The last one standing wins the round, the most rounds win the match.',
    needTwo: 'The arena needs at least two players. Let somebody join or add a bot.',
    summary: (rounds: number) => `Arena, everybody against everybody, ${rounds} rounds. Whoever created the game chooses that and the bots.`,
    round: (n: number, of: number) => `Round ${n} of ${of}`,
    extra: 'Tiebreaker',
    ringIn: (s: number) => `The ring closes in ${s} s`,
    ringCloses: 'The ring is closing', stayInside: 'It hurts outside. Stay in!',
    wins: (who: string) => `${who} wins the round`, nobody: 'Nobody wins the round',
    lastStanding: 'The last one standing wins',
    down: 'Out, back in the next round',
    out: 'is out',
    next: (n: number, of: number) => `Up next: round ${n} of ${of}`, nextExtra: 'It is a tie. Up next: one more round for everybody.',
    champion: (who: string) => `${who} wins`, after: (rounds: number, time: string) => `after ${rounds} rounds and ${time} minutes of fighting`,
    /** What armor does, with the share of its damage that fire does on top */
    armor: (n: string, fire: string) => `Hits do ${n} less damage to you, but fire does ${fire} more: metal gets hot.`,
    words: arenaWords,
    won: 'Rounds', rematch: 'Rematch',
    dropped: (who: string) => `${who} lost connection and is out for now`,
  },

  /** What the details say about a form, see src/facts.ts */
  facts: {
    otherwise: 'Damage otherwise',
    labels: {
      burns: 'Burns', often: 'How often', same: 'How often', blocks: 'How often', kills: 'How often', draws: 'How often', after: 'Begins after', wait: 'Wait first', window: 'Time for it', shots: 'Shots at once', hit: 'Damage then', strikes: 'Hits up to', rate: 'Attack speed then', next: 'Next attack after', spread: 'Spread then', extra: 'Extra damage', deals: 'Damage of it', grows: 'More per hit', most: 'At most', far: 'At full range',
      weak: 'Takes more from all', below: 'Below this health', passes: 'Flies on', passesLast: 'With the last round', arc: 'Swing angle', range: 'Range then', reach: 'Gets as far as', radius: 'Radius', targets: 'Enemies at most', push: 'Pushes back', stun: 'Stuns for', flees: 'Runs away for', lasts: 'Lasts',
      slow: 'Slows by', guard: 'Blocks an angle of', through: 'Gets through to you', friends: 'Gets through to friends', wears: 'A bite costs the shield', shares: 'Passed on to those around', rest: 'Works again after', strength: 'Comes back with', full: 'Full after', mends: 'Mends the shield', move: 'Speed while drawing', walk: 'Walking speed then', bosses: 'Against bosses',
    },
    each: 'Damage of each',
    when: { burning: 'whoever burns already', last: 'last round', reload: 'every reload', kill: 'every kill', moment: 'at the flash', second: 'every second reload', loaded: 'first shot after a full reload', hit: 'every hit', miss: 'if it hits nobody', full: 'most of a shot hits one', walking: 'while you walk', back: 'while you walk backwards', still: 'while you stand still', perfect: 'every perfect block', letgo: 'when you let go', breaks: 'when it breaks' },
    blocks: (n: number) => (n === 1 ? 'every block' : `every ${nth(n)} block`),
    inARow: (n: number) => `${n} attacks in a row`,
    every: (n: number) => (n === 1 ? 'every attack' : `every ${nth(n)} attack`),
    same: (n: number) => `every ${nth(n)} hit on the same one`,
    kills: (n: number) => `every ${nth(n)} kill`,
    draws: (n: number) => (n === 1 ? 'every full draw' : `every ${nth(n)} full draw`),
    times: (n: number) => (n === 1 ? 'once' : `${n} times`),
    perSecond: (v: string) => `${v} per second`,
    burning: (v: string, long: string) => `${v} per second for ${long}`,
    only: (v: string) => `only ${v}`, none: 'no effect',
  },
  /** What a form of a weapon is for, in one word that is understood at a glance */
  purposes: { many: 'Many', one: 'One', reach: 'Reach', safe: 'Safety', speed: 'Speed', moment: 'Timing', move: 'Moving' },
  shop: {
    title: (wave: number) => `Wave ${wave} survived`,
    /** where: null on the same field */
    next: (wave: number, where: string | null) => `Up next: wave ${wave}${where ? ` ${where}` : ''}`,
    nextBoss: (names: string, where: string | null) => `Up next: ${names}${where ? ` ${where}` : ''}`,
    /** Where the next wave takes place */
    where: { yard: 'in the yard', graveyard: 'in the graveyard', supermarket: 'in the supermarket', forest: 'in the forest', underground: 'in the underground' } as Record<ThemeId, string>,
    timeLeft: (s: number) => `${s} s left`,
    health: (now: number, max: number) => `${now} / ${max} health`,
    reroll: 'Reroll',
    /** In place of rerolling, when there is nothing to reroll */
    allLocked: 'Everything is locked',
    lock: 'Lock', unlock: 'Unlock', heal: 'Heal',
    ready: 'Ready',
    waiting: 'Waiting for the others …',
    sold: 'Sold',
    buy: 'Buy', poor: 'Not enough coins', short: (coins: string) => `${coins} short`,
    useless: 'No use to you',
    /** Next to the button that has to be held */
    hold: 'hold',
    /** Headings: what is for sale, and what this player has */
    groups: { weapon: 'New weapon', item: 'Items', gear: 'Your gear' },
    instead: (what: string) => `replaces ${what}`,
    /** An item is always one more, whether there are some already or not */
    first: 'new for you', firstShort: 'new', have: (n: string) => `have ${n}×`,
    gear: {
      place: (n: string) => `Weapon ${n}`, goes: 'Would be replaced', level: (n: string) => `Level ${n}`,
      unlocked: (level: string) => `Level ${level} unlocked`,
      /** Behind the number of coins that somebody does not have yet */
      lacking: 'missing',
      /** waves: about how many more, if that can be said */
      onTheWay: (percent: string, level: string, waves: number | null) => `${percent} to level ${level}${waves ? `, about ${waves === 1 ? 'one wave' : `${waves} waves`}` : ''}`,
      perfect: 'Highest level', improve: (level: string) => `Upgrade to ${level}`, improveIt: 'Upgrade', locked: 'Use it more first',
      learning: 'Use it until the bar is full.',
    },
    swap: {
      title: 'Swap weapon?', have: 'yours', lose: 'You lose', gain: 'You gain', which: 'Which weapon do you give up?', keep: 'Keep', go: 'Swap',
      /** The next level can be one of two */
      choose: (level: string) => `Which level ${level}?`,
      stays: 'Your choice stays for this run.', first: 'Choose one', missing: (coins: string) => `${coins} coins missing`,
      /** The button that turns the two cards over, and back */
      exact: 'Exact values', glance: 'Back to the pictures',
      progress: (what: string, percent: string, level: string) => `${what} and ${percent} to level ${level}`,
    },
    /** Above the numbers */
    heads: { value: 'Value', before: 'before', after: 'after', now: 'now', next: 'new', by: 'difference' },
    /** What one of a class is called, see categories for all of them */
    classes: { gun: 'Gun', fire: 'Fire', bow: 'Bow', magic: 'Magic', thrown: 'Thrown', blade: 'Blade', heavy: 'Heavy', wire: 'Wire', shield: 'Shield', tool: 'Tool', crate: 'Out of a crate' },
    /** Labels of an offer: at most three, so they are short */
    brief: { crowds: 'Better against crowds', singles: 'Better against one target', notCrowds: 'Worse against crowds', notSingles: 'Worse against one target' },
    versus: (what: string) => `Compared to ${what}`,
    changes: 'What changes', works: 'How it works', values: 'Values', waves: 'Waves, coins and bets',
    newAt: (level: string) => `New at level ${level}`, nextLevel: (level: string) => `Level ${level} brings`, lastLevel: 'This is the last level.',
    nextOffer: 'Next offer', lastOffer: 'Offer before',
    fullHealth: 'Health is full',
    shield: 'Shield',
    medkit: { name: 'First Aid Kit', tag: 'Health', desc: 'Restores 35% of your health.' },
    medkitWeak: (percent: string) => `Dead blood does little for you: restores only ${percent}% of your health.`,
    tool: 'Tool',
    melee: 'Melee', ranged: 'Ranged',
    kicks: 'pushes you back',
    reloadTime: (s: string) => `${s} s reload`,
    perRound: (s: string) => `${s} s each`,
    pages: { offers: 'Offers', stats: 'My stats', round: 'Last round' },
    dps: 'Damage per second',
    cooldownName: 'Cooldown',
    level: (n: string, of: string) => `Level ${n} of ${of}`,
    seconds: (s: string) => `${s} s`,
    perSecond: (v: string) => `${v}/s`,
    table: { stat: 'Stat', base: 'Base', change: 'Items', total: 'Total', min: 'min.', max: 'max.' },
    compare: {
      single: 'Damage/s, one target', crowd: 'Damage/s, crowd', move: 'Speed while attacking', overall: 'Overall', damage: 'Damage', toughness: 'Toughness', pace: 'Pace',
      muchMore: 'Much more damage', more: 'More damage', equal: 'About the same damage', less: 'Less damage', muchLess: 'Much less damage',
      forCrowds: 'Better against crowds, worse against one target', forSingles: 'Better against one target, worse against crowds',
      farther: 'more range', closer: 'less range', faster: 'faster while attacking', slower: 'slower while attacking', noRanged: 'nothing left for long range', but: 'but',
      blocksMore: 'blocks more', blocksEqual: 'blocks about the same', blocksLess: 'blocks less', lighter: 'lighter', heavier: 'heavier',
      /** Above the things of the buyer that an item makes better */
      helps: 'Gets better', hotter: (n: string) => `${n} damage in all`,
    },
  },

  /** Statistics of a wave or of the whole run */
  tally: {
    wave: (n: number) => `Wave ${n}`,
    run: 'Whole run',
    damage: 'Damage', kills: 'Kills', dps: 'per second',
    sources: { thorns: 'Thorns', barrel: 'Barrels', bloater: 'Burst bloaters', generator: 'Generators' },
    killed: (n: string) => some(n, 'kill', 'kills'),
    shots: (n: string) => some(n, 'shot', 'shots'),
    swings: (n: string) => some(n, 'swing', 'swings'),
    used: (n: string) => `used ${n}×`,
    blocks: (n: string) => some(n, 'block', 'blocks'),
    blocked: (n: string) => `${n} damage kept away`,
    hitRate: (n: string) => `${n} hit`,
    nothing: 'No damage done.',
    taken: 'Damage taken', takenValue: (damage: string, hits: string) => `${damage} (${some(hits, 'hit', 'hits')})`,
    dodged: 'Hits avoided',
    lifesteal: 'Healed by lifesteal', regen: 'Healed by regeneration', medkit: 'Healed by first aid', gathered: 'Healed by coins',
    crits: 'Critical hits', biggest: 'Biggest hit', coins: 'Coins earned',
    alive: 'Time alive', aliveValue: (alive: string, all: string) => `${alive} of ${all}`,
    downs: 'Times down', revived: 'Friends revived',
  },

  /** What everybody plays with, below the settings */
  steering: { title: 'Controls' },
  /** For trying things out */
  dev: { title: 'Dev', lab: 'Lab' },

  settings: {
    title: 'Settings',
    plays: (player: string) => `${player} plays with`,
    keys: 'Change keys',
    back: 'Back',
    keysTitle: 'Keys',
    keysFor: 'Keys for',
    hint: 'Pick a line, then press the new key or button. Esc or Start cancels. In menus the usual keys keep working. Hold the button of a swing for as long as you want to hang on, a tap is a short one.',
    press: 'press a key or mouse button …',
    pressPad: 'press a button …',
    reset: 'Reset these keys',
    refused: 'The menus or the browser need this key.',
    openMenu: 'Open the menu',
  },

  /** Playing with the fingers */
  touch: {
    title: 'Touch controls',
    help: 'Aiming help', size: 'Size', opacity: 'Visibility', second: 'Second fire button', mirrored: 'Left-handed', arrange: 'Arrange buttons', back: 'Back',
    hint: 'Hold the fire button and drag to aim. If you only hold it, you fire where you walk. With the aiming help it slowly turns you towards the nearest zombie instead, never towards other players. Hold the button of a swing for as long as you want to hang on: your thumb may slip off it.',
    arrangeHint: 'Drag any button to where you want it. Tap it to change its size.',
    smaller: 'Smaller', larger: 'Larger', reset: 'Reset', done: 'Done',
    stick: 'Walking stick', secondShort: 'Second fire button',
    turn: 'There is more to see if you hold it sideways.',
  },

  /** The controller test */
  pads: {
    title: 'Test controllers',
    hint: 'Press every button and move the sticks: whatever arrives lights up. Holding a button for a second does what is written next to it.',
    none: 'No controller to be seen',
    connect: 'Connect it with a cable or by Bluetooth, then press any button on it. Browsers only show a controller after that.',
    press: 'Press a button to see what it does in menus and in the game.',
    leaveHeld: (buttons: string) => `Back: hold ${buttons}, Esc or click`,
    models: {
      xbox: 'Xbox', playstation: 'PlayStation', dualsense: 'PlayStation 5', switchPro: 'Switch Pro Controller', joyconPair: 'Joy-Con, both', joyconLeft: 'Joy-Con, left', joyconRight: 'Joy-Con, right',
      nintendo: 'Nintendo Switch', bitdo: '8BitDo', phone: 'Phone', unknown: 'Unknown kind',
    },
    families: { xbox: 'Xbox', playstation: 'PlayStation', nintendo: 'Nintendo' },
    /** What the buttons do in menus */
    menu: { move: 'Move the selection', confirm: 'Confirm', back: 'Back', alt: 'New offers', extra: 'Hold: ready. Type a name, remove a bot', details: 'Details and overview, or explain', lock: 'Lock an offer', prev: 'Previous page', next: 'Next page', start: 'Open or close the menu', page: 'Turn the page' },
    nothing: 'nothing',
    rumble: 'Vibrate', noRumble: 'This browser cannot make this controller vibrate.',
    labels: 'Labels', auto: 'automatic',
    teach: 'Teach', taught: 'taught', learned: 'Learned. From now on this controller works like this.', reset: 'Back to automatic', forgotten: 'The controller is recognised automatically again.',
    step: (n: number, of: number) => `${n} of ${of}`,
    firstLesson: 'Go by the place of the button, not by what is printed on it.',
    skipHint: 'Not there? Press the lower button again. Holding it stops.',
    skip: 'Skip', stop: 'Stop',
    used: 'This one already stands for something else.',
    lessons: {
      A: 'Press the lower one of the four buttons', B: 'Press the right one of the four buttons', X: 'Press the left one of the four buttons', Y: 'Press the upper one of the four buttons',
      LB: 'Press the shoulder button at the left', RB: 'Press the shoulder button at the right', LT: 'Pull the trigger at the left, below the shoulder button', RT: 'Pull the trigger at the right, below the shoulder button',
      Back: 'Press the small button left of the middle', Start: 'Press the small button right of the middle', L3: 'Press the left stick down', R3: 'Press the right stick down',
      Up: 'D-pad: press up', Down: 'D-pad: press down', Left: 'D-pad: press left', Right: 'D-pad: press right',
      lx: 'Push the left stick to the right', ly: 'Pull the left stick towards you', rx: 'Push the right stick to the right', ry: 'Pull the right stick towards you',
    },
    raw: (id: string, mapping: string, buttons: number, axes: string, pressed: string) => `${id} | mapping: ${mapping} | buttons: ${buttons} | axes: ${axes} | pressed: ${pressed}`,
    noMapping: 'none',
    copy: 'Copy these data', copied: 'Data copied',
  },

  graphics: {
    title: 'Graphics',
    limit: 'FPS limit', display: 'display',
    resolution: 'Resolution',
    effects: 'Effects', levels: { high: 'high', low: 'low' },
    hint: 'Too slow? Lower the resolution first. A limit makes slow computers steadier and saves battery.',
  },

  sound: {
    title: 'Sound',
    music: 'Music', effects: 'Effects', all: 'Sound',
    credits: 'Music:',
  },

  /** The gallery: every part of the menus in every state, in all languages next to each other */
  gallery: {
    title: 'Parts of the look',
    parts: {
      button: 'Button', menu: 'Menu', key: 'Key', panel: 'Panel', owner: 'Head of a column', health: 'Health', offer: 'Line of a list', gear: 'Line of the gear', option: 'Card to choose', tag: 'Tag',
      gauge: 'Bar', tabs: 'Pages', question: 'Question', notice: 'Notice', seat: 'Slot of a player', hud: 'Player in the HUD', sure: 'Ready, before a game', table: 'Table of values', swap: 'Comparison',
    },
    states: {
      normal: 'normal', selected: 'selected', pressed: 'pressed', held: 'held', go: 'goes on', off: 'not possible', poor: 'too expensive', locked: 'locked', open: 'can be upgraded', kept: 'kept for later', sold: 'sold', useless: 'no use',
      goes: 'would make way', perfect: 'as good as it gets', full: 'full', ready: 'ready', front: 'front', details: 'details', taken: 'taken', free: 'free', bad: 'bad news', low: 'hardly any health', dead: 'down', far: 'somewhere else', better: 'better', worse: 'worse',
    },
  },

  /** The sound lab: listening to the music and every effect, and judging them */
  soundlab: {
    title: 'Sound lab',
    sections: { music: 'Music', fight: 'Fight', weapon: 'Weapons', ability: 'Abilities', enemy: 'Enemies', player: 'Players', arena: 'Waves and arena', menu: 'Menus' },
    tracks: { menu: 'Menu, shop and lab', wave: 'Waves', boss: 'Bosses, and the ring in the arena' },
    play: 'Play', pause: 'Pause',
    seam: (seconds: number) => `Hear the loop point (${seconds} s before)`,
    changes: 'How the game changes the music',
    intensity: 'Intensity', muffled: 'Muffled as in a pause', menuSame: 'The intensity does not change the music of the menu.',
    fights: { wave: 'A wave', boss: 'A wave with The Box' },
    fightHint: (seconds: number) => `The computer plays a real fight with three players, the same ${seconds} seconds again and again. The music follows it until you change the intensity.`,
    heads: { levels: 'Higher levels', blasts: 'Explosions and fire', broken: 'Repaired and destroyed' },
    parts: { shot: 'Shot', used: 'Used', swing: 'Swing', strike: 'Swing and hit', reload: 'Start', insert: 'One piece', reloaded: 'Ready', again: 'Pressed again', broken: 'Destroyed', unfinished: 'Destroyed while building', kill: 'Dies' },
    effects: {
      hit: 'Hit', crit: 'Critical hit', stab: 'Stab in the back', spit: 'Spits', splash: 'Acid lands', windup: 'Winds up to charge', broodLay: 'Lays an egg', broodHatch: 'A brood hatches', broodCrack: 'An egg cracks', shell: 'Hit on an egg', broodBreath: 'Takes a breath', broodScream: 'Screams', broodRage: 'Gets furious', broodCrouch: 'Gets ready to jump', broodLand: 'Comes down', graveDig: 'Digs in', graveRumble: 'Moves through the earth', graveCrack: 'The ground cracks', graveUp: 'Breaks out of the ground', graveSwing: 'Lifts the shovel', graveBlow: 'Hits with the shovel', graveRaise: 'Raises the dead', graveToss: 'Throws earth', graveThud: 'Earth comes down', acid: 'Bloater bursts',
      smallBlast: 'Small explosion', blast: 'Explosion', bigBlast: 'Big explosion', fire: 'Catches fire', bigFire: 'Big fire', dry: 'Empty weapon', drawn: 'Bow fully drawn', chip: 'Repaired',
      hurt: 'Hurt', down: 'Goes down', revived: 'Revived', healed: 'Healed', spared: 'Adrenaline blocks a deadly hit', touchdown: 'Lands after a jump', saved: 'Survives a deadly hit', dodge: 'Dodges', appear: 'Visible again', leech: 'Drinks blood',
      block: 'Shield blocks', perfect: 'Perfect block', shieldBroken: 'Shield breaks', shieldBack: 'Shield is back', coin: 'Coin', gathered: 'Coins heal',
      wave: 'A wave begins', bossWave: 'A boss is coming', fury: 'Zombies get faster', cleared: 'Wave cleared', goal: 'All waves survived', over: 'Overrun', trophy: 'A boss leaves a present', claim: 'Time to collect', award: 'A present is opened',
      freeze: 'Ice barrel', discharge: 'Electric barrel', topple: 'A shelf falls over', trainComes: 'A train is announced', trainPasses: 'A train passes', looterComes: 'A loot runner shows up', looterGone: 'A loot runner gets away', crate: 'A weapon crate arrives', medical: 'A medical crate arrives', crateOpen: 'A crate breaks open', plane: 'A plane brings a supply drop', supply: 'A supply drop lands', supplyGone: 'A supply drop is gone', generatorStarts: 'A generator starts', generatorStopped: 'Starting it is interrupted', generatorOut: 'A generator burns out', reel: 'Takes the question mark', prizeGreat: 'Lucky find', prizeFine: 'Decent find', prizeRubbish: 'Bad luck', spent: 'The found weapon is empty',
    },
    ui: {
      move: 'Selection moves', ok: 'Confirmed', no: 'Refused', buy: 'Bought', gather: 'A coin reaches the others', panels: 'The shop opens or closes', level: 'Level up', lastLevel: 'Last level', start: 'Game starts', count: 'Countdown', fight: 'Round begins', ring: 'The ring closes', frag: 'Opponent beaten',
      won: 'Round won', lost: 'Round lost', champion: 'Match won', beaten: 'Match lost',
    },
    nothing: 'Play something, then you can judge it here.',
    up: 'Good', down: 'Bad',
    where: 'Where it happens', places: { near: 'Near', far: 'Far', left: 'Left', right: 'Right' },
    placeless: 'This is heard the same everywhere.',
    again: 'Play again', series: 'Series', perSecond: (n: string) => `${n} per second`,
    volume: 'Volume',
    off: 'Sound is switched off, so nothing can be heard.', noMusic: 'The music is at 0 %, so it cannot be heard.', noEffects: 'The effects are at 0 %, so they cannot be heard.',
    missing: 'This track could not be loaded.',
    loudness: 'Loudness', now: 'now', loudest: 'loudest', decibel: (n: string) => `${n} dB`, silent: 'silent',
    heading: (music: number, effects: number) => `Rotbox sound verdicts (music ${music} %, effects ${effects} %)`,
  },

  menu: {
    pause: 'Paused', whose: (who: string) => `Menu of ${who}`, device: 'Play with', resume: 'Resume', shake: 'Screen shake', fps: 'FPS counter', ping: 'Latency', direct: 'Play directly', computes: { me: 'This device computes', page: 'Another device computes', server: 'The server computes' },
    /** How the game runs right now, and how long the way there and back is. ms null: none, or not measured yet */
    line: (how: string, ms: number | null) => `Connection: ${how}${ms === null ? '' : `, ${ms} ms`}`,
    lines: { me: 'direct, the game runs on this device', page: 'direct to one of your other devices', server: 'over the server' },
    fullscreen: 'Fullscreen', noFullscreen: 'The browser only allows this with a click or a key. F11 works, too.', homeScreen: 'To fill the screen, open this page in Safari, tap Share, then "Add to Home Screen", and start the game from there.', toTitle: 'Main menu',
    on: 'on', off: 'off', again: 'Play again', others: 'Other characters',
  },

  /** Before the app ends, or an online game goes on without us */
  /** After the page was loaded again: whose controller is whose */
  sort: {
    title: 'Whose controller is it?', press: 'Press a button on your controller, the others wait.',
    notHere: (who: string) => `${who} is not here`, again: 'That was wrong, ask again',
  },
  ask: {
    quit: 'Quit Rotbox?', quitText: 'Going back once more quits as well.', saved: 'Your run is saved.',
    last: 'Go back once more to quit.', lastText: 'Your phone or browser does not let the game close itself.',
    leave: 'Leave the online game?', leaveText: 'The others stay in it.', leaveAlone: 'Nobody else is in it.',
    seat: 'Give up your seat?', seatText: 'The others stay where they are.', giveUp: 'Give up the seat',
    table: 'Back to the title screen?', tableText: 'Everybody gives up their seat.',
    stop: 'End this run?', stopText: 'It could still go on, without an end.',
    others: 'Play with other characters?', othersText: 'This run ends, then you choose again.',
    all: 'Play with other characters?', allText: 'The run ends for everybody, then all of you choose again.',
    stay: 'Stay', yes: 'Quit', close: 'Close',
  },

  over: {
    title: 'Overrun', made: 'You made it',
    record: 'New personal best: ',
    summary: (wave: number, time: string) => `wave ${wave} after ${time} minutes of fighting`,
    allWaves: (waves: number, time: string) => `all ${waves} waves survived in ${time} minutes of fighting`, goal: (waves: number) => `All ${waves} waves survived`,
    goOn: 'Keep going without an end', decide: 'Does it go on?', hostDecides: 'The host decides whether it goes on.',
    kills: 'Kills', damage: 'Damage',
  },

  /** Same order as ZOMBIES in src/sim/content.ts */
  enemies: ['Walker', 'Runner', 'Spitter', 'Bloater', 'Brute', 'The Box', 'Loot Runner', 'The Brood Mother', 'Egg', 'Hatchling', 'The Gravedigger'],
  enemyDescs: [
    'Slow and simple, but never alone.',
    'Fast. Zigzags as soon as it sees you.',
    'Keeps its distance and spits acid. Melee weapons swat it away.',
    'Bursts when it dies and hurts everybody close by, zombies too.',
    'Stops, takes aim and charges. Hard to push back.',
    'Charges like a Brute, then sprays acid all around.',
    'Harms nobody and runs. Every hit costs it coins, its death the rest of the sack. After 15 seconds it is gone.',
    'Slow, but she keeps away and lays a handful of eggs all over the map as soon as she comes. Come too close and she takes a breath: her scream throws you back. Once all her eggs are gone she gets furious, comes after you and jumps: get out of the circle.',
    'Stays where it is and sends out four hatchlings every 6 seconds. It can take a lot, but once destroyed it is gone for good. When the Brood Mother dies, her eggs die with her.',
    'Small, quick and hungry. Carries no coins.',
    'Digs in and cuts off your way as a mound of earth. When the ground cracks, get away. It may come up two or three times in a row, then it is stuck and takes 50% more damage. Keep away and it throws earth at where you are heading. Every third blow of its shovel raises the dead.',
  ],

  catalogue: {
    title: 'Catalog',
    back: 'Back',
    hint: 'Up and down scroll, left and right change the section.',
    sections: { characters: 'Characters', weapons: 'Weapons', abilities: 'Abilities', items: 'Items', enemies: 'Enemies' },
    groups: { utility: 'Utilities', special: 'Specials' },
    /** Weapons that only come out of crates, and how lucky somebody is to get one */
    finds: { great: 'Lucky find', fine: 'Decent find', rubbish: 'Bad luck' },
    carries: 'Can carry', nothingElse: 'Nothing else',
    notes: {
      characters: (health: string, crit: string) => `Everybody starts with ${health} health and a crit chance of ${crit}%. The values show what is different.`,
      weapons: (width: string) => `Against one target with every pellet hitting, without items, critical hits and burning. Explosions are weaker at their edge. Distances are measured from the character, who is ${width} wide. Prices are those of the first shop, they go up with the waves.`,
      abilities: 'Everybody has one utility and one special. Values without items, in the first wave. Explosions are weaker at their edge. Prices are those of the first shop, they go up with the waves.',
      items: 'Whoever buys something several times gets the values several times. Prices are those of the first shop, they go up with the waves.',
      enemies: 'Values of the first wave. Health and damage grow with every wave.',
    },
    tier: 'Tier',
    plain: 'All values normal',
    all: 'everything',
    never: 'none',
    ofYours: (share: string) => `${share} of yours`,
    values: {
      dps: 'Damage/s', dpsReloading: 'with reloading', rate: 'Attacks/s', supply: 'Ammunition', range: 'Range', spread: 'Spread', arc: 'Swing angle', blast: 'Blast radius', move: 'Speed while attacking',
      duration: 'Lasts', radius: 'Radius', stun: 'Stuns for', distance: 'Distance', invulnerable: 'Invulnerable', throwing: 'Throwing distance', revive: 'Reviving takes', revived: 'Health after reviving', again: 'Next revival after', targets: 'Hits at most', mends: 'Heals', stock: 'Pieces saved up', hoard: 'Saved up', builds: 'Time to build', crowding: 'Recharging per one there', another: 'One more every', window: 'Dead for at most', reload: 'Reload speed', lifeline: 'Health after a killing blow',
      health: 'Health', coins: 'Coins', knocked: 'Pushed back', from: 'From wave', waves: 'Waves',
      slow: 'Slows by', count: 'Number', weapons: 'Damage of your weapons', heal: 'Heals up to', draw: 'Time to draw', block: 'Blocks', guard: 'Covers', raised: 'Speed while raised', biters: 'Damage to biters',
      burning: 'Burning/s', burns: 'Burns for', ground: 'Burning ground/s', groundTime: 'Ground burns for', special: 'Special', throws: 'Throws',
    },
    traits: { seek: 'turns towards zombies', ricochet: 'bounces on to another zombie', returns: 'comes back', lob: 'flies over zombies', pull: 'pulls zombies closer', trail: 'leaves fire on its way' },
  },

  lab: {
    player: 'Player',
    character: 'Character',
    weapon: (n: number) => `Weapon ${n}`,
    ability: (n: number): string => (n === 1 ? 'Utility' : 'Special'),
    enemies: 'Add enemies',
    wave: 'Wave strength',
    items: 'Items',
    invulnerable: 'Invulnerable',
    frozen: 'Freeze enemies',
    endless: 'Endless respawn',
    unlimited: 'Unlimited ammunition',
    clear: 'Clear enemies',
    refill: 'Heal and recharge',
    reset: 'Reset all',
    dps: 'Damage per second (5 s)',
    total: 'Total damage',
    kills: 'Kills',
    killTime: 'Last kill took',
    alive: 'Enemies alive',
    down: 'Down, back in a moment',
    seconds: (s: string) => `${s} s`,
    opponents: 'Computer opponents',
    addOpponent: 'Add opponent',
    removeOpponent: 'Remove opponent',
    opponent: (n: number) => `CPU ${n}`,
    score: 'Kills: players : opponents',
    opponentDamage: 'Damage to opponents',
    note: 'All players together. Overkill does not count.',
    allWeapons: 'All weapons',
    show: {
      open: 'Showcase',
      close: 'Close',
      tabs: { character: 'Characters', weapon: 'Weapons', ability: 'Abilities', item: 'Items' },
      scenes: { crowd: 'Crowd', spitters: 'Spitters', brute: 'Brute', mixed: 'Mix', targets: 'Dummies', rescue: 'Rescue', graveyard: 'Graveyard', together: 'With a friend', poles: 'Poles', duel: 'Opponent' },
      tryIt: (scene: string) => `Try it: ${scene}`,
      demo: 'Demo',
      demoHint: 'The computer is playing. Press any key to take over.',
      reset: 'Reset',
      invulnerable: 'Invulnerable',
      isNew: 'NEW',
      reworked: 'REWORKED',
      browse: (which: string) => `${which} previous and next character`,
      hand: (n: number) => `Hand ${n}`,
      passive: 'Passive',
      live: 'In the game',
      carriers: 'Carried by',
      notForYou: 'Your character could not buy this. Here you can try it anyway.',
      owners: 'Starts with it',
      nobody: 'Nobody',
      usefulFor: 'Of use for',
      useless: 'No use to your character',
      have: (n: number) => `You have ${n}`,
      clearItems: 'Drop all items',
      tier: 'Tier',
      damage: 'Damage', rate: 'Attacks per second', dps: 'Damage per second', ammo: 'Loaded', reload: 'Reload', range: 'Range', arc: 'Swing',
      pierce: 'Goes through', blast: 'Explosion radius', block: 'Shield strength', move: 'Speed while used', recoil: 'Recoil', recoils: { light: 'light', heavy: 'heavy, pushes you back' }, cooldown: 'Cooldown', price: 'Price',
      note: 'Note: what do you think?',
      copy: (n: number) => `Copy verdicts (${n})`,
      copied: 'Verdicts copied',
      notCopied: 'The browser does not allow this without a mouse or a keyboard.',
      heading: 'Rotbox lab verdicts',
    },
  },

  /** The box next to the mouse */
  info: {
    everybody: 'Everybody',
    refill: 'One more piece every',
    plain: 'Your items are only counted in the waiting time.',
    scene: 'Clears the arena, heals you and brings these enemies. Killed ones come back.',
    patient: 'A friend lies there and needs a medic.',
    friend: 'A friend fights at your side.',
    notes: {
      skill: 'How well the next opponent you add plays: how fast it reacts and how precisely it aims.',
      amount: 'How many enemies a click on one of the names below brings.',
      wave: 'Enemies get the health, damage and speed they have in this wave, also those already there.',
      frozen: 'Enemies stand still and do not attack.',
      endless: 'Killed enemies come back, so there are always as many as now.',
      unlimited: 'Your weapons stay full, so you never have to reload.',
      refill: 'Full health and ammunition, all abilities ready.',
      resetLab: 'Removes all enemies and opponents, switches everything off and goes back to wave 1. You get back the start gear, without items.',
      allWeapons: 'Also lists the weapons this character could never buy.',
      demo: 'The computer plays your character and shows what it can do. Any key takes over again.',
      resetScene: 'Starts the scene that fits the selected card from the beginning.',
      vote: 'Your verdict. It is only kept in this browser, the button at the bottom copies all of them as text.',
      copy: 'Copies all your thumbs and notes as text, ready to paste into a message.',
    },
  },

  /** The keyboard on the screen for controllers. letters: three rows of ten */
  osk: { letters: ['qwertyuiop', 'asdfghjklß', 'zxcvbnmäöü'], shift: 'Capital letters', signs: 'Digits and signs', space: 'Space', erase: 'Delete', done: 'Done', cancel: 'Cancel' },
  /** What the buttons of a controller do right now, one or two words each */
  hints: {
    join: 'Join', select: 'Select', change: 'Change', character: 'Character', name: 'Your name', back: 'Back', cancel: 'Cancel', erase: 'Delete', info: 'Info', infoHeld: 'Hold: info', close: 'Close', look: 'Look around', type: 'Type',
    scroll: 'Scroll', section: 'Section', page: 'Page', start: 'Start', resume: 'Resume', menu: 'Menu', panels: 'Use the panels', toGame: 'Back to the game',
    details: 'Details', overview: 'Overview', bots: 'Bots', skill: 'Skill', remove: 'Remove bot', self: 'Back to you', undo: 'Change again',
  },

  fail: {
    title: 'Rotbox could not start',
    text: 'Your browser needs WebGL. Turn on hardware acceleration or try a current version of Chrome, Edge or Firefox.',
  },
};

export type Messages = typeof en;
