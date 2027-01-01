import type { GraphicsSettings } from '../graphics';
import {
  Application, BitmapText, Container, Graphics, Mesh, MeshGeometry, Particle, ParticleContainer, Rectangle, RenderTexture, Sprite, TextStyle, Texture, type RenderOptions,
} from 'pixi.js';
import { t } from '../i18n';
import { byTier, AMBUSH_SECONDS, FEEDS, KNIVES, ROLL, VANISH, WEAPONS, ZOMBIES, Z_BOSS, Z_BROOD, Z_BRUTE, Z_DIGGER, Z_EGG, Z_LOOTER, isBoss, abilityPower, hopping, rollTumble, shareOf, throwDistance, unit, weapon, weaponOf, type CharacterId, type WeaponDef, type WeaponId } from '../sim/content';
import { TILE, WORLD_H, WORLD_W, type GameMap } from '../sim/map';
import { calms, paceAt } from '../sim/levels/bullettime';
import { shieldOf } from '../sim/kits/shield';
import { SOURCES } from '../sim/tally';
import type { Unit, Zone } from '../sim/units';
import { isTool } from '../sim/tools';
import { TICK, airTime, akimbo, angleDiff, heldSlot, reloadOf, tumbling, turns, windupStrength, type Before, type GameEvent, type Player, type Sim } from '../sim/sim';
import { stabEffect } from './looks/ninja';
import { ABILITY_LOOKS, BROKEN_LOOKS, BULLET_LOOKS, EVENT_LOOKS, EVERY_FRAME, LOOKS, SHOT_LOOKS, STRIKE_LOOKS, UNIT_LOOKS, ZONE_LOOKS } from './looks';
import { blastRadius, pinOf } from '../sim/levels/heavy';
import { LEVEL_ZONES, gearOf, looksOf, ofMode, tierOf, weaponPicture } from './levels';
import { CHILLED, SLOWED, drawStatus, type Flight } from './status';
import { unitLevel } from '../sim/levels';
import type { Held } from '../sim/content';
import { rungOf, tierIn } from '../sim/rung';
import { FIRE_ZONES, burning, burst, flying, hops, kindle, pitch, type Spread } from './fire';
import { drawBolts, twitch } from './shock';
import { Places, Turns } from './turns';
import { Grounds } from './grounds';
import { Helpers } from './helpers';
import { kicked } from './kick';
import { S, buildAtlas, buildCone, type Atlas } from './atlas';
import { ARM, WEAPON_ANCHOR } from './draw';
import { LAYER, elbow, extraAt, extraTexture, gunHands, hasHead, type Extra } from './figure';
import { BORDER, Painting } from './ground';
import { Tips } from './tips';
import { Trains } from './trains';
import {
  CHAIN, CHANGE, PIECES, advance, attack, attackInterval, createMotion, createTrail, grown, gunPose, hands, isMelee, resetMotion, size, trail, wrist,
  type Motion, type Pose, type Trail, type TrailLook,
} from './melee';
import { furious } from '../sim/bosses/brood';
import { chips, hop, drawBossBars, drawClods, drawDigger, drawEgg, drawMother } from './looks/bosses';
import { stuck } from '../sim/bosses/digger';
import { MARK_COLORS, drawCrates, drawSign, marked } from './looks/crates';
import { drawTrophies } from './looks/spoils';
import { drawCoins } from './looks/coins';
import { drawGenerator } from './looks/generator';
import { drawSupply } from './looks/supply';
import { drawBarrels, drawLooter } from './looks/field';
import { PLAYER_COLORS } from '../colors';
import { names } from '../markup';
import { ringCloses, ringRadius, type Arena } from '../sim/arena';
import { opposes } from '../sim/lab';

const K = 1 / S;
/** Ring and name tag of the opponents in the lab, and their dark clothes */
const FOE = 0xff2424, FOE_BODY = 0x6a5670;
const colorOf = (p: Player) => (opposes(p) ? FOE : PLAYER_COLORS[p.id]!);
const BLOOD = 0x8c1010, ACID = 0x9fe02c;
/** How much of a vanished player is still drawn: a silhouette to steer by at this screen, next to nothing for everybody else */
const UNSEEN_OWN = 0.3, UNSEEN_OTHER = 0.08;
/** In the arena the others must not find them. With several players at this screen everybody sees the same, so it is something in between. */
const UNSEEN_FOE = 0.02, UNSEEN_SHARED = 0.12;
const RING = 0xff3a2a;
/** Behind the menus the blood goes away little by little: so many seconds apart, and so much of it. Half of it is gone after 11 seconds. */
const CLEANS = { every: 0.8, share: 0.05 };
/** From one zombie to the next with a new life each time: what has begun to fade would be bright again */
const leaps = (source: number): boolean => !!(WEAPONS as Partial<Record<string, WeaponDef>>)[SOURCES[source]!]?.ricochet;
/** What part of its life a bullet fades in, and the seconds that takes at least: splinters are gone after three or four pictures */
const FADES = { share: 0.2, least: 0.07 };
/** Thrown knives are ordinary bullets to the simulation. Only they fly exactly like this: weapons scatter their speed. */
const isKnife = (sim: Sim, i: number) => sim.bmax[i] === Math.fround(KNIVES.life) && Math.abs(Math.hypot(sim.bvx[i]!, sim.bvy[i]!) - KNIVES.speed) < 1;

/** What moves the whole body of a player. A dive roll ends with getting up. */
function stunt(p: Player): 'ram' | 'tumble' | 'getUp' | null {
  if (p.ram > 0) return 'ram';
  if (tumbling(p)) return 'tumble';
  return p.roll > 0 ? 'getUp' : null;
}

/** What is left of a time that runs out, between the last two steps. was: before the last one, undefined: nobody knows, or it is blended already */
function leftOf(now: number, was: number | undefined, part: number): number {
  now = Math.max(0, now);
  if (was === undefined || (now <= 0 && was <= 0)) return now;
  // It has begun in this step
  const from = was < now ? now + TICK : was;
  return from + (now - from) * part;
}

/** Many similar sprites in one draw call. Refilled completely every frame. */
export class Batch {
  readonly view: ParticleContainer;
  private pool: Particle[] = [];
  private n = 0;
  /** Nothing is put in brighter than this, 1 = as it is */
  most = 1;
  constructor(texture: Texture, blend: 'normal' | 'add' = 'normal') {
    this.view = new ParticleContainer({ texture, dynamicProperties: { position: true, vertex: true, rotation: true, uvs: true, color: true } });
    this.view.blendMode = blend;
  }
  begin(): void { this.n = 0; }
  put(t: Texture, x: number, y: number, rot = 0, sx = 1, sy = sx, tint = 0xffffff, alpha = 1, ax = 0.5, ay = 0.5): void {
    let p = this.pool[this.n];
    if (!p) this.pool.push((p = new Particle({ texture: t })));
    this.n++;
    p.texture = t; p.x = x; p.y = y; p.rotation = rot; p.scaleX = sx * K; p.scaleY = sy * K; p.tint = tint; p.alpha = alpha < this.most ? alpha : this.most;
    p.anchorX = ax; p.anchorY = ay;
  }
  end(): void {
    const list = this.view.particleChildren;
    if (list.length === this.n) return;
    if (list.length > this.n) list.length = this.n;
    else for (let i = list.length; i < this.n; i++) list.push(this.pool[i]!);
    this.view.update();
  }
}

interface Fx {
  tex: Texture; x: number; y: number; vx: number; vy: number; rot: number; vr: number; life: number; max: number;
  size: number; grow: number; drag: number; tint: number; alpha: number; glow: boolean;
  /** Stays on the ground as a stain when it expires */
  stain: boolean;
}
interface Light { x: number; y: number; r: number; tint: number; life: number; max: number }
/** pop: how much bigger it is when it appears, 0 = not at all */
/** How far in front of the middle the eyes of the big ones are */
const EYES_AT: Partial<Record<number, number>> = { [Z_BRUTE]: 11, [Z_BOSS]: 16, [Z_BROOD]: 34, [Z_DIGGER]: 30 };

interface Label { text: BitmapText; life: number; scale: number; pop: number }
const POP_SECONDS = 0.18;
const LABEL_STYLE = new TextStyle({ fontFamily: 'Rowdies, Arial Black, Arial, sans-serif', fontWeight: '700', fontSize: 40, fill: 0xffffff, stroke: { color: 0x000000, width: 6 } });
/** Color, size, pop and what follows the numbers above zombies: an ordinary hit, a critical one, one from behind, fire */
const BLOWS = [[0xffffff, 16, 0, ''], [0xffc81e, 34, 0.9, '!'], [0xff5a78, 32, 0.7, '!'], [0xff9a4a, 14, 0, '']] as const;
interface Shot { wait: number; holds: number }
/** Upper arm, forearm and hand */
type Arm = [Sprite, Sprite, Sprite];
export interface PlayerView {
  root: Container; feet: [Sprite, Sprite]; weapon: Sprite;
  /** Belongs to the weapon in hand: scabbard, head of a hammer, blade of a scythe, claws of the left hand */
  extra: Sprite;
  /** Second gun, shield or cape, only shown by looks/ */
  off: Sprite;
  arms: [right: Arm, left: Arm]; body: Sprite; head: Sprite;
  /** Where the hands are: right x, right y, left x, left y. looks/ may change it, the arms follow. */
  hands: [number, number, number, number];
  /** What they held in the last picture, other: not what is in their hands now, and where the hands were, how far that is from where they belong, and how long they still take to get there */
  grip: { of: WeaponId | 'other' | null; at: number[]; gap: number[]; left: number; takes: number; flesh: number };
  /** Where they look in this picture, see looks() */
  face: number;
  walk: number; lastWeapon: WeaponId | ''; lastTier: number; gear: Sprite[]; note: BitmapText; char: CharacterId; tag: BitmapText | null;
  motion: Motion;
  /** The weapon is held above the body */
  over: boolean;
  /** How far their guns are thrown back by their shots, 0 to 1, see kick.ts */
  kick: [number, number];
  /** How long each of them had to wait for its next shot in the last picture, and the seconds it stays back */
  shot: [Shot, Shot];
  /** How far the arms are stretched out to both sides in a storm of bullets, 0 to 1 */
  spread: number;
  /** Radians between where they are shown and where the storm is, or where they look after it: it gets less, by how much per second says winds */
  whirl: number;
  winds: number;
  /** Where the storm had turned them in the last picture */
  spun: number;
  /** Seconds the storm had left in the last picture, 0: there was none */
  storms: number;
  /** 1 = head down in a ram */
  ram: number;
  /** Seconds a hop had left at its start, 0 = on the ground */
  hop: number;
  trail: Trail; ribbon: Mesh<MeshGeometry>;
  /** What the running strike has hit, for the effect when the weapon arrives there */
  hits: number; marks: { x: number; y: number }[];
  /** What was special about it, see Strike.mode in src/sim/levels/types.ts */
  mode: number;
}
/** Colours of the trails, they are added to the picture */
const TRAIL_TINT: Record<TrailLook, number> = {
  bat: 0xffe9c8, machete: 0xd2e2f0, smear: 0xc8c4bc, wave: 0xd9b98a, saw: 0xffa648, katana: 0xb4e2ff,
  sword: 0xfff2d0, hammer: 0xffc890, torch: 0xff8a28, claws: 0xffd0dc, scythe: 0xff5a6e,
};

type Pictures = ReturnType<Painting['textures']>;
/** ms in every picture for painting the next field, and seconds until the shop covers the old one, see look/waveend.css */
const PIECE = 3, COVERED = 0.5;

/** Only in the build of the browser tests, see vite.config.ts */
declare const __STILL__: boolean;

export class Renderer {
  /** false: everything is worked out as usual, but the graphics card gets nothing to do. Browser tests that look at the field ask for the picture, see draws() in tests/e2e/helpers.ts. */
  private readonly draws = !__STILL__ || 'DRAWS' in window;
  atlas!: Atlas;
  private cone!: Texture;
  private readonly below = new Container();
  private readonly above = new Container();
  private ground = new Sprite();
  private props = new Sprite();
  private tips = new Tips();
  private trains = new Trains();
  /** The field that is shown, see GameMap.laid, and the next one while it is being painted */
  private laid = -1;
  private next: { laid: number; painting: Painting; pictures: Pictures | null; left: number; loaded: number } | null = null;
  private decalTex!: RenderTexture;
  private lightTex!: RenderTexture;
  private lightSprite = new Sprite();
  private readonly lightScene = new Container();
  private readonly lightWorld = new Container();
  private readonly stamps = new Container();
  private stampPool: Sprite[] = [];
  private stampCount = 0;
  shadows!: Batch;
  zombies!: Batch;
  things!: Batch;
  fxBatch!: Batch;
  glow!: Batch;
  lights!: Batch;
  private readonly players = new Container();
  private readonly trails = new Container();
  readonly hud = new Graphics();
  private views: PlayerView[] = [];
  private cones: Sprite[] = [];
  private fx: Fx[] = [];
  private flashes: Light[] = [];
  private labels: Label[] = [];
  private readonly spareLabels: BitmapText[] = [];
  /** Above the health of the bosses, used again every frame */
  private readonly bossNames: BitmapText[] = [];
  shake = 0;
  /** Where the ground was broken since the last fading */
  private cracks: { x: number; y: number }[] = [];
  /** Pose of the gun in hand and place of what belongs to the weapon, only for calculating */
  private readonly gun: Pose = gunPose();
  private readonly spare: Extra = { x: 0, y: 0, rot: 0, sx: 1, sy: 1, ax: 0.5 };
  /** Health bars of units that have taken damage, and of the raised, whose health is the time they have left, drawn on top of everything */
  private damaged: { x: number; y: number; left: number; soul: boolean }[] = [];
  private cam = { x: WORLD_W / 2, y: WORLD_H / 2, zoom: 1, init: false };
  time = 0;
  /** Seconds since the last frame, 0 while the game is held */
  passed = 0;
  /** How much of the way between the last two steps is over in this picture, 0 to 1 */
  part = 1;
  /**
   * Where somebody at this screen aims right now, if it is known: that is newer than the last step, and in every picture another one.
   * null: nobody says so, then the picture goes from one step to the next
   */
  aims: ((p: Player, part: number) => number | null) | null = null;
  private readonly turns = new Turns();
  /** The same for whoever walks around and helps */
  private readonly helperTurns = new Turns();
  readonly helpers = new Helpers();
  private readonly grounds = new Grounds();
  /** Since when the crates on the field are in the picture, by where they are */
  readonly crates = new Map<string, number>();
  private readonly places = new Places();
  /** Zombies in the air, by id, and how wide burning ground is by now, by its place */
  readonly aloft = new Map<number, Flight>();
  readonly spreads = new Map<number, Spread>();
  /** Where the players were drawn in the last frame */
  private drawn: readonly { x: number; y: number }[] = [];
  /** Name and health above every boss: only where the page has none at its upper edge */
  bossBars = false;
  /** So many seconds longer whatever flies around hangs in the air, see looks/waveend.ts */
  breath = 0;
  /** The coins of the end of a wave are drawn above everything, see src/waveend.ts */
  coinsElsewhere = false;
  shakeOn = true;
  /** Fewer particles and no shadows */
  lowEffects = false;
  /** Player ids the camera follows. null follows everybody (one shared screen). */
  focus: ReadonlySet<number> | null = null;
  /** Somebody plays with their fingers: so many pixels at both sides are covered by their thumbs, and the displays are at the top. 0: nobody does */
  thumbs = 0;
  /** The game behind the menus: so many pixels at the left are covered by one, and it is looked at from so much closer. null: this is no game behind a menu */
  stage: { left: number; closer: number } | null = null;
  private cleansAt = 0;
  /** The part of the world in the window */
  private view = { l: 0, r: WORLD_W, t: 0, b: WORLD_H };

  /** Where a small picture is drawn, see small(). null: this is the field itself. */
  private readonly root: Container | null;
  /** What a small picture shows: the middle in the world, how large, and its size in pixels of the page */
  readonly shown = { x: 0, y: 0, zoom: 1, w: 0, h: 0 };

  /** field: only for a small picture, see small() */
  constructor(readonly app: Application, private readonly field: Renderer | null = null) { this.root = field && new Container(); }

  /**
   * A second one for the small pictures of the menus. It shares the graphics card, the atlas and the ground with this one and has a scene, a camera
   * and effects of its own. No darkness, no numbers, no stains and no shaking, and everybody who is hurt has a bar. It draws into the top left corner of the
   * same canvas, so it goes first, and its picture has to be copied before the field is drawn over it.
   */
  small(): Renderer {
    const r = new Renderer(this.app, this);
    r.init();
    return r;
  }

  static async create(host: HTMLElement, preference: 'webgl' | 'webgpu'): Promise<Renderer> {
    const app = new Application();
    await app.init({
      preference, background: 0x08090c, resizeTo: window, antialias: false, autoDensity: true,
      resolution: nativeResolution(), autoStart: false, powerPreference: 'high-performance',
    });
    host.appendChild(app.canvas);
    const r = new Renderer(app);
    r.init();
    return r;
  }

  /** resolution in percent of what the display can show */
  setGraphics(g: GraphicsSettings): void {
    this.lowEffects = g.effects === 'low';
    this.shadows.view.visible = !this.lowEffects;
    this.app.renderer.resize(window.innerWidth, window.innerHeight, (nativeResolution() * g.resolution) / 100);
  }
  /** Pixels that are drawn */
  get pixels(): string {
    return `${this.app.canvas.width} × ${this.app.canvas.height}`;
  }

  get backend(): string {
    return this.app.renderer.name;
  }

  private paint(what: RenderOptions): void {
    if (this.draws) this.app.renderer.render(what);
  }

  private init(): void {
    this.atlas = this.field?.atlas ?? buildAtlas();
    this.cone = this.field?.cone ?? buildCone();
    const t = this.atlas.dot;
    this.shadows = new Batch(t); this.zombies = new Batch(t); this.things = new Batch(t); this.fxBatch = new Batch(t);
    this.glow = new Batch(t, 'add'); this.lights = new Batch(t, 'add');
    if (this.root) {
      this.lightWorld.addChild(this.lights.view);
      this.below.addChild(this.ground, this.shadows.view, this.things.view, this.zombies.view, this.players, this.fxBatch.view);
      this.above.addChild(this.trails, this.glow.view, this.hud);
      this.root.addChild(this.below, this.above);
      this.ground.tint = 0xb4b8c4;
      return;
    }
    this.decalTex = RenderTexture.create({ width: WORLD_W, height: WORLD_H });
    this.ground.position.set(-BORDER);
    this.below.addChild(this.ground, new Sprite(this.decalTex), this.shadows.view, this.props, this.tips.view, this.things.view, this.zombies.view, this.trains.view, this.players, this.fxBatch.view);
    this.above.addChild(this.trails, this.glow.view, this.hud);

    // dynamic: otherwise lightSprite keeps its old size after resize() and the light is out of place
    this.lightTex = RenderTexture.create({ width: 64, height: 64, dynamic: true });
    this.lightWorld.addChild(this.lights.view);
    this.lightScene.addChild(this.lightWorld);
    this.lightSprite.texture = this.lightTex;
    this.lightSprite.blendMode = 'multiply';
    this.app.stage.addChild(this.below, this.lightSprite, this.above);
  }

  /** Another game, and the field of it */
  reset(sim: Sim): void {
    if (this.root) { this.forget(); return; }
    this.drop();
    this.lay(sim.map, this.draws ? this.painted(sim.map) : null);
  }
  private painted(map: GameMap): Pictures {
    const all = new Painting(map);
    all.step(Infinity);
    return all.textures();
  }
  /** A painting that nobody needs any more */
  private drop(): void {
    const { pictures } = this.next ?? {};
    this.next = null;
    if (pictures) for (const t of [pictures.ground, pictures.props, ...pictures.tips]) t.destroy(true);
  }

  /** From here on the picture shows this field. The old one is given back: on a phone two of them are a lot. */
  private lay(map: GameMap, pictures: Pictures | null): void {
    this.laid = map.laid;
    for (const s of [this.ground, this.props]) { const old = s.texture; s.texture = Texture.EMPTY; if (old !== Texture.EMPTY) old.destroy(true); }
    if (pictures) { this.ground.texture = pictures.ground; this.props.texture = pictures.props; }
    this.tips.lay(map, pictures?.tips ?? []);
    this.trains.lay(map, !!pictures);
    this.paint({ container: new Container(), target: this.decalTex, clear: true, clearColor: [0, 0, 0, 0] });
    this.forget();
  }
  /**
   * The game is on another field. While the shop is open that is painted in small pieces, one of them in every picture, and until it is
   * finished and the shop covers everything the old field stays as it was. False: that is still so. Whoever does not wait for it gets it at once.
   */
  private follows(sim: Sim, dt: number): boolean {
    const { map } = sim;
    if (map.laid === this.laid) return true;
    if (!this.draws) { this.lay(map, null); return true; }
    if (this.next?.laid !== map.laid) { this.drop(); this.next = { laid: map.laid, painting: new Painting(map), pictures: null, left: COVERED, loaded: 0 }; }
    const { next } = this, hurries = sim.phase !== 'shop';
    next.left -= dt;
    if (!next.pictures) {
      if (!next.painting.step(hurries ? Infinity : PIECE)) return false;
      next.pictures = next.painting.textures();
      if (!hurries) return false;
    }
    if (!hurries) {
      // To the graphics card one after the other, that takes a moment for each
      const waits = [next.pictures.ground, next.pictures.props, ...next.pictures.tips][next.loaded++];
      if (waits) { this.app.renderer.texture.initSource(waits.source); return false; }
      if (next.left > 0) return false;
    }
    this.next = null;
    this.lay(map, next.pictures);
    return true;
  }
  /** The picture stands still, because the next field is not ready yet */
  get holds(): boolean { return this.next !== null; }
  /** Nobody and no effect is left */
  private forget(): void {
    this.players.removeChildren().forEach((c) => c.destroy({ children: true }));
    this.cones.forEach((c) => c.destroy());
    this.cones = [];
    // A mesh does not take its geometry with it
    this.views.forEach((v) => { const g = v.ribbon.geometry; v.ribbon.destroy(); g.destroy(true); v.note.destroy(); v.tag?.destroy(); });
    this.views = [];
    this.labels.forEach((l) => l.text.destroy());
    this.fx = []; this.flashes = []; this.labels = []; this.cracks = []; this.shake = 0; this.stampCount = 0; this.aloft.clear(); this.spreads.clear(); this.grounds.clear();
    this.cam.init = false;
  }

  /** Players may join during an online game, so their sprites are created on demand. */
  private addViews(sim: Sim): void {
    for (const p of sim.players.slice(this.views.length)) {
      const cone = new Sprite(this.cone);
      cone.anchor.set(0, 0.5); cone.blendMode = 'add'; cone.tint = 0xfff0d2;
      this.lightWorld.addChild(cone);
      this.cones.push(cone);
      const mk = (tex: Texture, ax = 0.5) => { const s = new Sprite(tex); s.anchor.set(ax, 0.5); s.scale.set(K); return s; };
      const root = new Container(), feet: [Sprite, Sprite] = [mk(this.atlas.foot), mk(this.atlas.foot)];
      const art = this.atlas.characters[p.char];
      const wp = mk(this.atlas.weapons.pistol, WEAPON_ANCHOR), extra = mk(this.atlas.scabbard, WEAPON_ANCHOR), body = mk(art.body), head = mk(art.head);
      const off = mk(this.atlas.weapons.pistol, WEAPON_ANCHOR);
      off.visible = false;
      const arm = (): Arm => [mk(this.atlas.arm, 4 / (ARM + 8)), mk(this.atlas.arm, 4 / (ARM + 8)), mk(this.atlas.hand)];
      const arms: PlayerView['arms'] = [arm(), arm()];
      for (const s of [body, ...arms[0].slice(0, 2), ...arms[1].slice(0, 2)]) s.tint = opposes(p) ? FOE_BODY : PLAYER_COLORS[p.id]!;
      root.addChild(...feet, wp, extra, off, body, head, ...arms[0], ...arms[1]);
      body.zIndex = LAYER.body; head.zIndex = LAYER.head;
      for (const [upper] of arms) upper.zIndex = LAYER.arm;
      this.players.addChild(root);
      const track = createTrail(), ribbon = new Mesh({ geometry: ribbonGeometry(track), texture: this.atlas.trails.bat });
      ribbon.blendMode = 'add';
      this.trails.addChild(ribbon);
      // The word above a reloading player, it does not turn with them
      const note = new BitmapText({ text: '', style: { fontFamily: 'Rowdies, Arial Black, Arial, sans-serif', fontWeight: '700', fontSize: 40, fill: 0xffffff, stroke: { color: 0x000000, width: 6 } } });
      note.anchor.set(0.5); note.scale.set(15 / 40); note.tint = 0xffd763;
      this.above.addChild(note);
      let tag: BitmapText | null = null;
      if (p.team) {
        tag = new BitmapText({ text: '', style: { fontFamily: 'Rowdies, Arial Black, Arial, sans-serif', fontWeight: '700', fontSize: 40, fill: 0xffffff, stroke: { color: 0x000000, width: 6 } } });
        tag.anchor.set(0.5); tag.scale.set(17 / 40); tag.tint = colorOf(p);
        this.above.addChild(tag);
      }
      const v: PlayerView = {
        root, feet, weapon: wp, extra, off, arms, hands: [0, 0, 0, 0], body, head, face: p.face, walk: 0, lastWeapon: '', lastTier: 0, gear: [], note, char: p.char, tag,
        motion: createMotion(), over: false, grip: { of: null, at: [0, 0, 0, 0], gap: [0, 0, 0, 0], left: 0, takes: CHANGE, flesh: 1 }, kick: [0, 0], shot: [{ wait: 0, holds: 0 }, { wait: 0, holds: 0 }], spread: 0, whirl: 0, winds: 0, spun: 0, storms: 0, ram: 0, hop: 0, trail: track, ribbon, hits: 0, marks: [], mode: 0,
      };
      this.layers(v);
      this.views.push(v);
    }
  }

  /** Damage between players comes in many small hits: added up for a moment, and only the own ones shake the screen */
  private wounds = new Map<number, { damage: number; since: number }>();
  private struck(p: Player, damage: number): void {
    const w = this.wounds.get(p.id);
    if (w) w.damage += damage; else this.wounds.set(p.id, { damage, since: this.time });
    this.blood(p.x, p.y, rand(0, 6), Math.min(9, 1 + Math.ceil(damage / 2)), 240, 0xc01818);
    if (this.isOwn(p)) this.shake = Math.min(12, this.shake + Math.min(7, 1 + damage * 0.5));
  }
  private showWounds(sim: Sim): void {
    for (const [pid, { damage, since }] of this.wounds) {
      const p = sim.players[pid];
      if (p && p.alive && this.time - since < 0.22) continue;
      if (p && Math.round(damage)) this.label(`-${Math.round(damage)}`, p.x + 36, p.y - 6, this.isOwn(p) ? 0xff5a4a : 0xffe0a0, Math.min(30, 17 + damage * 0.4));
      this.wounds.delete(pid);
    }
  }

  // ── Effects from game events ──────────────────────────────────

  emit(f: Partial<Fx> & { x: number; y: number }): void {
    if (this.fx.length > (this.lowEffects ? 400 : 2200) || (this.lowEffects && Math.random() < 0.6)) return;
    this.fx.push({ tex: this.atlas.dot, vx: 0, vy: 0, rot: 0, vr: 0, life: 0.4, max: 0, size: 1, grow: 0, drag: 4, tint: 0xffffff, alpha: 1, glow: false, stain: false, ...f });
    const l = this.fx[this.fx.length - 1]!;
    l.max = l.life;
  }
  light(x: number, y: number, r: number, tint: number, life: number): void {
    if (!this.root && this.flashes.length < 60) this.flashes.push({ x, y, r, tint, life, max: life });
  }
  stamp(tex: Texture, x: number, y: number, rot: number, scale: number, tint: number, alpha: number): void {
    if (this.root || this.stampCount > 400) return;
    let s = this.stampPool[this.stampCount];
    if (!s) { s = new Sprite(); s.anchor.set(0.5); this.stampPool.push(s); }
    this.stampCount++;
    s.texture = tex; s.position.set(x, y); s.rotation = rot; s.scale.set(scale * K); s.tint = tint; s.alpha = alpha;
    this.stamps.addChild(s);
  }
  /** stay: so many seconds longer, without going up */
  label(text: string, x: number, y: number, color: number, size: number, pop = 0, stay = 0): void {
    if (this.root || this.labels.length > (pop ? 120 : 90)) return;
    // Many come at once, and new ones are expensive: those that are over are used again
    const t = this.spareLabels.pop() ?? new BitmapText({ text, style: LABEL_STYLE, anchor: 0.5 });
    t.text = text; t.alpha = 1; t.scale.set(size / 40); t.tint = color; t.position.set(x + rand(-8, 8), y - 14);
    // What pops up stays on top of the ordinary ones
    if (pop) this.above.addChild(t); else this.above.addChildAt(t, 0);
    this.labels.push({ text: t, life: (pop ? 1 : 0.7) + stay, scale: size / 40, pop });
  }
  blood(x: number, y: number, a: number, n: number, speed: number, tint: number): void {
    for (let i = 0; i < n; i++) {
      const d = a + rand(-0.7, 0.7), v = speed * rand(0.25, 1.1);
      this.emit({ x, y, vx: Math.cos(d) * v, vy: Math.sin(d) * v, life: rand(0.15, 0.42), size: rand(0.35, 1), tint, drag: 5, stain: Math.random() < 0.35 });
    }
  }

  handle(events: readonly GameEvent[], sim: Sim): void {
    const A = this.atlas, busy = events.length > 160 ? 0.35 : 1;
    for (let n = 0; n < events.length; n++) {
      const e = events[n]!;
      for (const look of EVENT_LOOKS) look(this, sim, e);
      switch (e.t) {
        case 'shot': {
          const own = looksOf(e.weapon, tierOf(sim.players[e.player], e.weapon)).shot;
          if (own) { own(this, { x: e.x, y: e.y, a: e.a, mode: e.mode ?? 0 }); break; }
          const w = weapon(e.weapon), big = w.damage * (w.pellets ?? 1) > 30;
          if (SHOT_LOOKS[e.weapon]) { SHOT_LOOKS[e.weapon]!(this, e); break; }
          if (w.flame) { if (sim.tick % 3 === 0) this.light(e.x, e.y, 230, 0xff8a30, 0.1); break; }
          this.light(e.x, e.y, big ? 420 : 260, 0xffc67a, 0.07);
          this.emit({ tex: A.glow, x: e.x, y: e.y, life: 0.055, size: big ? 0.75 : 0.42, tint: 0xffd58a, glow: true });
          this.emit({ tex: A.smoke, x: e.x, y: e.y, vx: Math.cos(e.a) * 60, vy: Math.sin(e.a) * 60, life: 0.4, size: 0.3, grow: 1.2, alpha: 0.3, tint: 0xb8bcc4 });
          const s = e.a + Math.PI / 2 + rand(-0.4, 0.4);
          this.emit({ tex: A.shell, x: e.x - Math.cos(e.a) * 22, y: e.y - Math.sin(e.a) * 22, vx: Math.cos(s) * rand(90, 170), vy: Math.sin(s) * rand(90, 170), vr: rand(-20, 20), life: 0.42, drag: 5, stain: true });
          if (e.player >= 0) this.shake = Math.min(9, this.shake + (big ? 2.6 : 0.7));
          break;
        }
        case 'swing': {
          const v = this.views[e.player], p = sim.players[e.player]!;
          if (!v) break;
          v.mode = e.mode ?? 0;
          attack(v.motion, e.weapon, attackInterval(p, e.weapon), !!shieldOf(p), ofMode(looksOf(e.weapon, tierOf(p, e.weapon)).moves, v.mode, e.weapon));
          v.hits = e.hits;
          v.marks.length = 0;
          // The hits of a strike are reported right before it, except for players of others online
          for (let k = n - 1; k >= 0 && v.marks.length < Math.min(4, e.hits); k--) { const h = events[k]!; if (h.t === 'hit') v.marks.push(h); }
          if (e.weapon === 'chainsaw' && e.hits) this.sawdust(v, p);
          break;
        }
        case 'hit':
          if (e.flame) { if (Math.random() < 0.3) this.emit({ tex: A.glow, x: e.x + rand(-8, 8), y: e.y + rand(-8, 8), vy: -40, life: 0.3, size: 0.2, tint: 0xff7a20, glow: true }); }
          if (e.shell && !e.flame) chips(this, e.x, e.y, e.crit ? 3 : 1);
          if (!e.shell && !e.flame) this.blood(e.x, e.y, e.a, Math.ceil((e.crit ? 7 : 3) * busy), 260, BLOOD);
          break;
        case 'dealt': {
          const by = sim.players[e.player], [color, size, pop, mark] = BLOWS[e.how];
          if (by && !by.cpu && this.isOwn(by)) this.label(`${e.dmg}${mark}`, e.x, e.y, color, size, pop);
          break;
        }
        case 'kill': {
          for (const p of sim.players) if (p.alive) LOOKS[p.char]?.kill?.(this, e, p);
          const d = ZOMBIES[e.type]!, k = d.radius / 14, tint = e.type === 3 ? ACID : BLOOD;
          this.blood(e.x, e.y, e.a, Math.ceil(9 * k * busy), 330, tint);
          for (let i = 0; i < 2 * k; i++) this.stamp(A.blood[(Math.random() * 5) | 0]!, e.x + rand(-12, 12) * k, e.y + rand(-12, 12) * k, rand(0, 6), rand(0.5, 1) * k, tint, 0.75);
          for (let i = 0; i < Math.ceil((e.force > 300 ? 4 : 2) * k * busy); i++) {
            const a = e.a + rand(-1, 1), v = rand(60, 120 + e.force * 0.5);
            this.emit({ tex: A.gib[(Math.random() * 3) | 0]!, x: e.x, y: e.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, vr: rand(-16, 16), life: rand(0.35, 0.7), drag: 4, size: Math.min(1.8, k), stain: true });
          }
          if (isBoss(e.type)) { this.shake = 26; this.light(e.x, e.y, 900, 0xff5a3a, 0.8); }
          break;
        }
        case 'explosion': {
          const k = e.r / 100, hot = e.acid ? 0xa8ff3a : 0xff9a3a;
          this.light(e.x, e.y, e.r * 6, hot, 0.38);
          this.shake = Math.min(24, this.shake + 9 * k);
          this.stamp(A.crater, e.x, e.y, rand(0, 6), k * 1.5, e.acid ? 0x3b5a10 : 0x000000, 0.8);
          this.emit({ tex: A.ring, x: e.x, y: e.y, life: 0.28, size: 0.3 * k, grow: 6.5 * k, tint: hot, glow: true, alpha: 0.9 });
          this.emit({ tex: A.glow, x: e.x, y: e.y, life: 0.2, size: 3.2 * k, tint: e.acid ? 0xd8ff8a : 0xffe0a8, glow: true });
          for (let i = 0; i < 16; i++) {
            const a = rand(0, 6.28), v = rand(40, 340) * k;
            this.emit({ tex: A.glow, x: e.x, y: e.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: rand(0.2, 0.5), size: rand(0.25, 0.8) * k, tint: hot, glow: true, drag: 5 });
          }
          for (let i = 0; i < 10; i++) {
            const a = rand(0, 6.28), v = rand(20, 130) * k;
            this.emit({ tex: A.smoke, x: e.x, y: e.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, vr: rand(-1, 1), life: rand(0.7, 1.4), size: rand(0.8, 1.4) * k, grow: 0.9, tint: e.acid ? 0x6f8f2a : 0x35363a, alpha: 0.6, drag: 3 });
          }
          break;
        }
        case 'topple': {
          const t = sim.map.tips[e.n];
          if (!t) break;
          const wide = t.w > t.h, to = sim.map.side(e.n) === 1 ? -1 : 1, [ox, oy] = wide ? [0, to * 52] : [to * 52, 0], long = Math.max(t.w, t.h) * TILE;
          this.shake = Math.min(24, this.shake + 7);
          for (let i = 0; i < long / 16; i++) {
            const at = rand(-0.5, 0.5) * long, v = rand(20, 110) * to;
            this.emit({ tex: A.smoke, x: e.x + ox + (wide ? at : 0), y: e.y + oy + (wide ? 0 : at), vx: wide ? rand(-30, 30) : v, vy: wide ? v : rand(-30, 30), vr: rand(-1, 1), life: rand(0.5, 1), size: rand(0.5, 1), grow: 0.9, tint: 0xb8ad98, alpha: 0.4, drag: 3 });
          }
          break;
        }
        case 'train': if (e.what === 'passes') this.shake = Math.min(24, this.shake + 6); break;
        case 'form': looksOf(e.of, e.tier).forms?.[e.kind]?.(this, e, sim); break;
        case 'spark':
          for (let i = 0; i < 4 * busy; i++) { const a = e.a + Math.PI + rand(-0.9, 0.9); this.emit({ x: e.x, y: e.y, vx: Math.cos(a) * rand(60, 240), vy: Math.sin(a) * rand(60, 240), life: 0.16, size: 0.35, tint: 0xffd27a, glow: true }); }
          break;
        case 'spit': this.emit({ tex: A.glow, x: e.x, y: e.y, life: 0.15, size: 0.5, tint: ACID, glow: true }); break;
        case 'splash':
          this.blood(e.x, e.y, 0, 5, 90, ACID);
          this.stamp(A.blood[(Math.random() * 5) | 0]!, e.x, e.y, rand(0, 6), 0.5, ACID, 0.45);
          break;
        case 'hurt': {
          const p = sim.players[e.player]!;
          if (sim.arena) { this.struck(p, e.dmg); break; }
          this.shake = Math.min(16, this.shake + 7);
          this.blood(p.x, p.y, rand(0, 6), 9, 240, 0xc01818);
          this.label(`-${Math.round(e.dmg)}`, p.x, p.y - 12, 0xff5a4a, 23);
          break;
        }
        case 'down': {
          const p = sim.players[e.player]!;
          this.shake = 20;
          this.blood(p.x, p.y, 0, 30, 340, 0xc01818);
          this.stamp(A.blood[0]!, p.x, p.y, 0, 2, 0xa01212, 0.9);
          break;
        }
        case 'coin': if (sim.phase !== 'cleared' || sim.claim > 0) this.emit({ tex: A.glow, x: e.x, y: e.y, life: 0.14, size: 0.3, tint: 0xffdf6a, glow: true }); break;
        case 'dash': {
          const p = sim.players[e.player]!;
          for (let i = 0; i < 8; i++) this.emit({ tex: A.smoke, x: p.x + rand(-8, 8), y: p.y + rand(-8, 8), life: 0.45, size: 0.5, grow: 1, alpha: 0.45, tint: 0xd8dde6 });
          break;
        }
        case 'appear': {
          const p = sim.players[e.player]!;
          this.puff(p.x, p.y);
          break;
        }
        case 'block': {
          const p = sim.players[e.player]!;
          LOOKS[p.char]?.blocked?.(this, p, e.how);
          break;
        }
        case 'dodge': {
          const p = sim.players[e.player]!, a = rand(0, 6.28);
          this.emit({ tex: A.slash, x: p.x, y: p.y, rot: a, vr: 16, life: 0.3, size: 0.72, tint: 0xbfe8ff, glow: true, drag: 0 });
          this.label(t.hud.dodged, p.x, p.y - 14, 0xbfe8ff, 17);
          break;
        }
        case 'saved': {
          const p = sim.players[e.player]!;
          this.shake = Math.min(18, this.shake + 9);
          this.light(p.x, p.y, 700, 0xffc845, 0.7);
          this.emit({ tex: A.glow, x: p.x, y: p.y, life: 0.45, size: 2.4, tint: 0xffd45a, glow: true });
          this.emit({ tex: A.ring, x: p.x, y: p.y, life: 0.5, size: 0.3, grow: 4, tint: 0xffd45a, glow: true });
          for (let i = 0; i < 16; i++) this.emit({ tex: A.feather, x: p.x + rand(-26, 26), y: p.y + rand(-18, 14), vx: rand(-70, 70), vy: rand(-190, -60), rot: rand(-2.4, -0.7), vr: rand(-2.5, 2.5), life: rand(0.8, 1.4), size: rand(0.8, 1.3), drag: 1.8, tint: 0xffd45a, glow: true });
          break;
        }
        case 'ability':
          (looksOf(e.id, tierOf(sim.players[e.player], e.id)).used ?? ABILITY_LOOKS[e.id])?.(this, e, sim.players[e.player]!);
          switch (e.id) {
            case 'vanish': this.puff(e.x, e.y); break;
            case 'blink': this.jump(e, sim.players[e.player]!); break;
            case 'ram':
              this.shake = Math.min(18, this.shake + 5);
              for (let i = 0; i < 10; i++) this.dust(e.x, e.y);
              break;
            case 'shockwave':
              this.emit({ tex: A.ring, x: e.x, y: e.y, life: 0.35, size: 0.4, grow: 10, tint: 0x7ad0ff, glow: true });
              this.light(e.x, e.y, 700, 0x6ac0ff, 0.35);
              this.shake = Math.min(18, this.shake + 9);
              break;
            case 'rage':
              this.emit({ tex: A.ring, x: e.x, y: e.y, life: 0.3, size: 0.2, grow: 4, tint: 0xff5a2a, glow: true });
              this.light(e.x, e.y, 420, 0xff5a2a, 0.4);
              break;
            case 'roll':
              for (let i = 0; i < 6; i++) this.dust(e.x, e.y);
              break;
          }
          break;
        case 'chip':
          for (let i = 0; i < 9; i++) {
            const a = rand(0, 7), v = rand(80, 260);
            this.emit({ x: e.x, y: e.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: rand(0.12, 0.3), size: rand(0.3, 0.6), tint: i % 3 ? 0xb05a3c : 0xd8c8b8, drag: 6 });
          }
          break;
        case 'stab':
          stabEffect(this, e);
          break;
        case 'broken':
          if (BROKEN_LOOKS[e.kind]) { BROKEN_LOOKS[e.kind]!(this, e); break; }
          this.puff(e.x, e.y);
          for (let i = 0; i < 8; i++) this.dust(e.x, e.y);
          break;
        case 'catches': hops(this, e); break;
        case 'ignite': burst(this, e.x, e.y, e.r, e.big); break;
        case 'windup': this.emit({ tex: A.ring, x: e.x, y: e.y, life: 0.5, size: (e.r / 30) * 1.6, grow: -1.6, tint: 0xff4030, glow: true }); break;
        case 'spawn':
          for (let i = 0; i < 4 * busy; i++) this.emit({ tex: A.smoke, x: e.x + rand(-12, 12), y: e.y + rand(-12, 12), vy: rand(-20, 6), life: rand(0.5, 0.9), size: rand(0.4, 0.8), grow: 0.5, tint: 0x5a4a3a, alpha: 0.7 });
          this.stamp(A.crater, e.x, e.y, 0, 0.45, 0x1a120c, 0.6);
          break;
        case 'wave': this.cracks = []; this.fadeDecals(0.4); break;
        case 'drawn': {
          const p = sim.players[e.player]!, x = p.x + Math.cos(p.face) * 20, y = p.y + Math.sin(p.face) * 20;
          this.emit({ tex: A.glow, x, y, life: 0.16, size: 0.55, tint: 0xfff0a0, glow: true });
          this.emit({ tex: A.ring, x, y, life: 0.18, size: 0.55, grow: -2, tint: 0xffe060, glow: true });
          break;
        }
        case 'landed': this.emit({ tex: A.extra.arrow!, x: e.x, y: e.y, rot: e.a, life: 1.6, drag: 0 }); break;
      }
    }
  }

  /** What lies on the ground, as it is shown. of: which one it is, for tools/check/lens.ts */
  private drawGround(sim: Sim, z: Zone, _of: Zone): void { (LEVEL_ZONES[z.kind] ?? ZONE_LOOKS[z.kind] ?? ((_, zone) => this.drawZone(zone, sim)))(this, z, sim); }
  /** The ground as it burns or bristles */
  private drawZone(z: Zone, sim: Sim): void {
    const A = this.atlas, fade = Math.min(1, z.life * 2);
    const fire = FIRE_ZONES[z.kind];
    if (fire) { fire(this, z, sim); return; }
    // Always the same places, worked out from where it lies
    const count = z.kind === 'spikes' ? 18 : 12;
    for (let i = 0; i < count; i++) {
      const a = i * 2.4 + z.x, d = Math.sqrt((i + 0.5) / count) * z.r * 0.92;
      this.things.put(A.extra.spike!, z.x + Math.cos(a) * d, z.y + Math.sin(a) * d, z.kind === 'spikes' ? 0 : a * 3, z.kind === 'spikes' ? 1.3 : 0.8, undefined, 0xffffff, fade);
    }
  }

  /** The cloud somebody disappears into or steps out of */
  puff(x: number, y: number): void {
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2, v = rand(40, 150);
      this.emit({ tex: this.atlas.smoke, x: x + rand(-8, 8), y: y + rand(-8, 8), vx: Math.cos(a) * v, vy: Math.sin(a) * v, vr: rand(-2, 2), life: rand(0.45, 0.85), size: rand(0.6, 1), grow: 0.9, alpha: 0.75, tint: i % 3 ? 0x8d87a8 : 0xd5d0e8 });
    }
  }

  /** A teleport: flashes at both ends, with a short trail leaving the one and arriving at the other */
  jump(from: { x: number; y: number }, to: { x: number; y: number }): void {
    const A = this.atlas, a = Math.atan2(to.y - from.y, to.x - from.x), cx = Math.cos(a), cy = Math.sin(a);
    for (const [end, dir] of [[from, 1], [to, -1]] as const) {
      this.light(end.x, end.y, 420, 0x8ab8ff, 0.3);
      this.emit({ tex: A.glow, x: end.x, y: end.y, life: 0.22, size: 1.3, tint: 0xcfe0ff, glow: true });
      this.emit({ tex: A.ring, x: end.x, y: end.y, life: 0.3, size: dir > 0 ? 0.75 : 0.15, grow: dir > 0 ? -2 : 2.2, tint: 0x9a8cff, glow: true });
      for (let i = 0; i < 9; i++) {
        const d = dir * rand(10, 90), side = rand(-16, 16);
        this.emit({ tex: A.bullet, x: end.x + cx * d - cy * side, y: end.y + cy * d + cx * side, vx: cx * 160, vy: cy * 160, rot: a, life: rand(0.18, 0.38), size: rand(0.9, 1.5), tint: 0xaab4ff, glow: true });
      }
    }
  }

  dust(x: number, y: number): void {
    this.emit({ tex: this.atlas.smoke, x: x + rand(-9, 9), y: y + rand(-9, 9), vx: rand(-25, 25), vy: rand(-25, 25), life: rand(0.25, 0.45), size: 0.3, grow: 1.1, alpha: 0.4, tint: 0xa8977c });
  }

  /**
   * A dive roll seen from above: stretched into the dive, then turning over, squashed, with head and weapon tucked
   * in, and finally landing wide and getting up. Returns how high in the air the body is, 0 to 1.
   */
  private pose(v: PlayerView, p: Player, x: number, y: number, dt: number, was: Before | null | undefined): number {
    const roll = leftOf(p.roll, was?.roll, this.part), flies = leftOf(airTime(p), was?.air, this.part);
    let turn = 0, sx = 1, sy = 1, air = 0, tucked = false, lean = 0;
    switch (stunt(p)) {
      case 'ram':
        // Head down and shoulder first, into the direction of the run
        turn = p.dashA - p.face; sx = 1.15; sy = 0.95; lean = 1;
        if (dt > 0) this.charge(x, y, p.dashA);
        break;
      case 'tumble': {
        const tier = p.abilities.find((a) => a.id === 'roll')?.tier ?? 1;
        const k = Math.min(1, Math.max(0, 1 - (roll - ROLL.recovery) / rollTumble(tier))), wave = Math.sin(k * Math.PI * 2);
        air = Math.sin(k * Math.PI);
        turn = p.dashA - p.face + k * Math.PI * 2;
        sx = 1 + 0.4 * wave; sy = 1 - 0.22 * wave;
        tucked = k > 0.2 && k < 0.8;
        if (dt > 0) this.dust(x - Math.cos(p.dashA) * 14, y - Math.sin(p.dashA) * 14);
        break;
      }
      case 'getUp': {
        const k = Math.min(1, roll / ROLL.recovery);
        sx = 1 - 0.2 * k; sy = 1 + 0.22 * k;
        break;
      }
    }
    // How long a hop takes is only known by looking at how it began
    v.hop = flies > 0 ? Math.max(v.hop, flies) : 0;
    if (v.hop) {
      air = Math.sin(Math.min(1, Math.max(0, 1 - flies / v.hop)) * Math.PI);
      sx = sy = 1 + 0.42 * air;
    }
    // A hop goes up steeply: over a wall, not through it
    v.root.position.set(x, y - air * (v.hop ? 34 : 14));
    v.root.rotation = p.face + turn;
    v.root.scale.set(sx, sy);
    v.head.visible = v.weapon.visible = !tucked;
    v.ram = lean;
    return air;
  }

  /** Puts the weapon and what holds it above or below the body. */
  private layers(v: PlayerView): void {
    const id = v.motion.weapon, claws = id === 'claws', own = grown(id);
    v.weapon.zIndex = own && !v.over ? LAYER.claws : v.over ? LAYER.weaponOver : LAYER.weapon;
    v.extra.zIndex = claws ? LAYER.claws : id && hasHead(id) && v.over ? LAYER.extraOver : LAYER.extra;
    for (const [, fore, hand] of v.arms) { fore.zIndex = v.over ? LAYER.foreOver : LAYER.fore; hand.zIndex = v.over ? LAYER.handOver : LAYER.hand; hand.visible = !claws; }
    // The other hand is as it always is. This one is gone once the one of metal is on, see regrip()
    const hand = v.arms[0][2];
    hand.alpha = v.grip.flesh;
    if (own && !v.grip.flesh) hand.visible = false;
  }

  /** Brings weapon, body and feet into the pose of the animation and finds the place of the hands. stride: how far the walking feet are apart */
  private dress(v: PlayerView, id: WeaponId, stride: number): void {
    const p = v.motion.pose, k = size(p) * K, melee = isMelee(id), e = this.spare;
    v.weapon.position.set(p.x, p.y);
    v.weapon.rotation = p.a;
    v.weapon.scale.set(k * p.len, k);
    v.body.position.set(p.lean + v.ram * 4, p.side);
    v.body.rotation = p.twist;
    v.head.position.set(p.lean * 0.8 + v.ram * 8, p.side * 0.8);
    v.head.rotation = melee ? Math.sin(p.twist) * 0.25 : 0;
    v.feet[0].position.set(stride - 1 + p.step, -7);
    v.feet[1].position.set(-stride - 1 - p.step * 0.5, 7);
    v.over = p.lift > 0.5;
    this.layers(v);
    const run = Math.floor(v.motion.clock * 40);
    if (id === 'chainsaw' && tierIn(v.lastTier) < 2) v.weapon.texture = v.motion.push > 0 ? this.atlas.saw[run % 3]! : this.atlas.weapons.chainsaw;
    // The bars of the other levels have their teeth in turn above and below: turned over, the chain runs
    if (id === 'chainsaw' && tierIn(v.lastTier) >= 2 && v.motion.push > 0 && run % 2) v.weapon.scale.y *= -1;
    v.extra.visible = v.extra.texture !== Texture.EMPTY && v.head.visible;
    if (v.extra.visible) {
      extraAt(id, p, e);
      v.extra.position.set(e.x, e.y); v.extra.rotation = e.rot; v.extra.scale.set(K * e.sx, K * e.sy); v.extra.anchor.x = e.ax;
    }
    if (melee) hands(p, v.hands);
    else gunHands(p.twist, v.hands);
  }

  /** With another weapon the hands go to it, like the weapon itself, see take() in melee.ts. To a melee weapon as quickly as a strike leaves its pose: it may begin right away. */
  private regrip(v: PlayerView, id: WeaponId, dt: number): void {
    const { grip, hands: h } = v;
    if (grip.of !== id) {
      grip.takes = isMelee(id) ? CHAIN : CHANGE;
      grip.left = grip.of ? grip.takes : 0;
      if (!grip.of) grip.flesh = grown(id) ? 0 : 1;
      for (let n = 0; n < 4; n++) grip.gap[n] = grip.at[n]! - h[n]!;
      grip.of = id;
    }
    grip.left = Math.max(0, grip.left - dt);
    grip.flesh = Math.min(1, Math.max(0, grip.flesh + (grown(id) ? -dt : dt) / CHANGE));
    const k = grip.left / grip.takes, w = k * k * (3 - 2 * k);
    for (let n = 0; n < 4; n++) grip.at[n] = h[n]! += grip.gap[n]! * w;
  }

  /** The arms go from the shoulders to wherever the hands are by now. */
  private reach(v: PlayerView): void {
    const { x, y } = v.body.position, c = Math.cos(v.body.rotation), s = Math.sin(v.body.rotation), sh = this.atlas.characters[v.char].shoulder, h = v.hands;
    bend(v.arms[0], x - s * sh, y + c * sh, h[0], h[1], 1);
    bend(v.arms[1], x + s * sh, y - c * sh, h[2], h[3], -1);
    const id = v.motion.weapon;
    if (id && id !== 'claws' && grown(id)) { v.weapon.position.set(h[0], h[1]); v.weapon.rotation = wrist(id, v.motion.pose.a, v.arms[0][1].rotation); }
  }

  /** What the forms have put onto the weapons lies on them, wherever they are by now. */
  private wear(v: PlayerView, p: Player): void {
    let n = 0;
    const put = (on: Sprite, { id }: Held, rung: number) => {
      for (const texture of gearOf(this.atlas, id, rung)) {
        let s = v.gear[n++];
        if (!s) { v.gear.push(s = new Sprite()); v.root.addChild(s); }
        if (s.texture !== texture) s.texture = texture;
        s.visible = true; s.zIndex = on.zIndex + 0.1; s.rotation = on.rotation;
        s.anchor.copyFrom(on.anchor); s.position.copyFrom(on.position); s.scale.copyFrom(on.scale);
      }
    };
    const [first, second] = p.weapons, main = akimbo(p) ? first : p.weapons[p.active], other = shieldOf(p) ?? second;
    if (v.weapon.visible) put(v.weapon, main, rungOf(main));
    if (v.extra.visible && main.id === 'claws') put(v.extra, main, rungOf(main));
    // Some wear something else in that place
    if (v.off.visible && v.off.texture === weaponPicture(this.atlas, other.id, rungOf(other))) put(v.off, other, rungOf(other));
    for (; n < v.gear.length; n++) v.gear[n]!.visible = false;
  }

  /** Chips and sparks fly off the running chain. */
  private sawdust(v: PlayerView, p: Player): void {
    // Somewhere along the bar, off to the side it is pushed against
    const q = v.motion.pose, c = Math.cos(p.face), s = Math.sin(p.face), r = rand(24, 50), dx = q.x + Math.cos(q.a) * r, dy = q.y + Math.sin(q.a) * r;
    const x = p.x + dx * c - dy * s, y = p.y + dx * s + dy * c, away = p.face + q.a + Math.PI / 2;
    for (let i = 0; i < 3; i++) {
      const a = away + rand(-0.6, 0.6), f = rand(120, 300);
      this.emit({ x, y, vx: Math.cos(a) * f, vy: Math.sin(a) * f, life: rand(0.12, 0.25), size: rand(0.2, 0.4), tint: 0xffc060, glow: true });
    }
    this.blood(x, y, away, 2, 240, BLOOD);
    this.shake = Math.min(9, this.shake + 1.2);
  }

  /** The strike arrives: every weapon leaves its own mark on what it has hit. */
  private land(v: PlayerView, p: Player, id: WeaponId, x: number, y: number): void {
    const A = this.atlas, w = weapon(id), at = (d: number, a = 0) => ({ x: x + Math.cos(p.face + a) * d, y: y + Math.sin(p.face + a) * d });
    if (v.hits) this.shake = Math.min(9, this.shake + (w.damage > 50 ? 4 : 1.2));
    // Without the exact places, somewhere in front
    if (v.hits && !v.marks.length) v.marks.push(at(w.range! * 0.8));
    const own = looksOf(id, tierOf(p, id)).strike;
    if (own) { own(this, p, v.marks, v.hits, x, y, v.mode); return; }
    switch (id) {
      case 'bat':
        // A dull blow: a short flash and splinters of light all around
        for (const m of v.marks) {
          this.emit({ tex: A.glow, x: m.x, y: m.y, life: 0.07, size: 0.26, tint: 0xfff0c8, glow: true, alpha: 0.7 });
          for (let i = 0; i < 6; i++) {
            const a = p.face - 0.5 + (i / 6) * Math.PI * 2 + rand(-0.2, 0.2);
            this.emit({ tex: A.cut, x: m.x + Math.cos(a) * 15, y: m.y + Math.sin(a) * 15, vx: Math.cos(a) * 170, vy: Math.sin(a) * 170, rot: a, life: 0.12, size: 0.24, grow: -0.8, tint: 0xffe7a8, glow: true, drag: 9 });
          }
        }
        break;
      case 'machete':
      case 'katana': {
        // One clean line along the way of the blade, the katana cuts right through
        const long = id === 'katana';
        for (const m of v.marks) {
          const a = Math.atan2(m.y - y, m.x - x) + Math.PI / 2 + rand(-0.15, 0.15);
          this.emit({ tex: A.cut, x: m.x, y: m.y, rot: a, life: long ? 0.2 : 0.09, size: long ? 0.85 : 0.5, grow: 0.8, tint: long ? 0xc4e8ff : 0xffffff, glow: true, alpha: 0.9 });
        }
        break;
      }
      case 'sledge': {
        const m = at(88);
        // Ground that is broken already stays as it is, otherwise it would end up as a black hole
        if (!this.cracks.some((c) => Math.hypot(c.x - m.x, c.y - m.y) < 30)) {
          this.stamp(A.crack, m.x, m.y, rand(0, 6), rand(0.55, 0.7), 0x000000, 0.5);
          this.cracks.push(m);
          if (this.cracks.length > 60) this.cracks.shift();
        }
        this.light(m.x, m.y, 150, 0xffd9a0, 0.1);
        for (let i = 0; i < 14; i++) {
          const a = p.face + rand(-1.35, 1.35), d = rand(60, 95), f = rand(40, 130);
          this.emit({ tex: A.smoke, x: x + Math.cos(a) * d, y: y + Math.sin(a) * d, vx: Math.cos(a) * f, vy: Math.sin(a) * f, vr: rand(-2, 2), life: rand(0.3, 0.6), size: rand(0.25, 0.5), grow: 0.9, tint: 0x9a8c78, alpha: 0.5 });
        }
        for (let i = 0; i < 8; i++) {
          const a = rand(0, 6.28), f = rand(80, 260);
          this.emit({ x: m.x + Math.cos(a) * 16, y: m.y + Math.sin(a) * 16, vx: Math.cos(a) * f, vy: Math.sin(a) * f, life: rand(0.2, 0.4), size: rand(0.25, 0.55), tint: 0x55504a, drag: 5, stain: Math.random() < 0.3 });
        }
        if (v.hits) this.emit({ tex: A.glow, x: m.x, y: m.y, life: 0.08, size: 0.5, tint: 0xffe2b0, glow: true, alpha: 0.6 });
        else this.shake = Math.min(9, this.shake + 1.2);
        break;
      }
      default: STRIKE_LOOKS[id]?.(this, p, v.marks, v.hits, x, y);
    }
  }

  /** Dust and speed lines behind somebody who rams */
  private charge(x: number, y: number, a: number): void {
    const cx = Math.cos(a), cy = Math.sin(a), side = rand(-24, 24), back = rand(20, 46);
    this.dust(x - cx * 18, y - cy * 18);
    this.emit({ tex: this.atlas.bullet, x: x - cx * back - cy * side, y: y - cy * back + cx * side, rot: a, life: 0.18, size: rand(1, 1.7), alpha: 0.7, tint: 0xe8eefc, glow: true });
  }

  /** So much of the blood on the ground goes away */
  private fadeDecals(share: number): void {
    const s = new Sprite(Texture.WHITE);
    s.setSize(WORLD_W, WORLD_H);
    s.blendMode = 'erase';
    s.alpha = share;
    const c = new Container();
    c.addChild(s);
    if (!this.root) this.paint({ container: c, target: this.decalTex, clear: false });
    c.destroy({ children: true });
  }

  // ── Drawing a frame ─────────────────────────────────────────────────

  /** alpha: fraction between the last and the next simulation step. paints: only a small picture can go on without being drawn */
  render(sim: Sim, alpha: number, dt: number, paints = true): void {
    if (!this.root && !this.follows(sim, dt)) { this.paint({ container: this.app.stage }); return; }
    this.tips.show(sim.map, dt);
    this.time += dt;
    this.passed = dt;
    // Without waves nothing else ever clears the ground there
    if (this.stage && this.time > this.cleansAt) { this.cleansAt = this.time + CLEANS.every; this.fadeDecals(CLEANS.share); }
    this.part = alpha;
    this.turns.begin(dt); this.helperTurns.begin(dt); this.helpers.begin(dt); this.places.begin();
    const A = this.atlas, lerp = (a: number, b: number) => a + (b - a) * alpha;
    this.addViews(sim);
    const pos = sim.players.map((p) => ({ x: lerp(p.px, p.x) + p.ex, y: lerp(p.py, p.y) + p.ey }));
    this.drawn = pos;
    sim.players.forEach((p, i) => { this.views[i]!.face = this.looks(sim, p); });
    const view = this.view = this.root ? this.fixed() : this.camera(sim, pos, dt);

    this.shadows.begin(); this.zombies.begin(); this.things.begin(); this.fxBatch.begin(); this.glow.begin(); this.lights.begin();
    this.hud.clear(); // before units and ground effects, whose looks draw on it as well

    // Zombies. Many weak ones are a little smaller, few tough ones a little bigger: their volume follows their health.
    const calm = calms(sim);
    for (let i = 0; i < sim.zn; i++) {
      this.places.of(sim.zid[i]!, lerp(sim.zpx[i]!, sim.zx[i]!), lerp(sim.zpy[i]!, sim.zy[i]!));
      const { x, y } = this.places, type = sim.ztype[i]!, size = Math.cbrt(shareOf(sim.omen, type)), r = ZOMBIES[type]!.radius * size;
      // What a boss is about to do reaches further than it is big
      const edge = isBoss(type) ? 220 : 70;
      if (x < view.l - edge || x > view.r + edge || y < view.t - edge || y > view.b + edge) continue;
      if (type === Z_DIGGER && drawDigger(this, sim, i, x, y)) continue;
      if (type === Z_EGG) { drawEgg(this, sim, i, x, y); continue; }
      const rise = sim.zrise[i]!, up = rise > 0 ? Math.max(0.15, 1 - rise / 0.8) : 1, rot = this.turns.of(sim.zid[i]!, sim.zrot[i]!);
      // Whoever winds up for a charge pulses, and a hit then only shows in the color: both at once would flutter
      const flash = sim.zflash[i]! > 0, wind = sim.zstate[i] === 1 ? 1 + 0.07 * Math.sin(this.time * 50) : 1;
      const v = 0.93 + ((sim.zid[i]! * 7919) % 100) / 700, s = v * up * wind * size * (flash && wind === 1 ? 1.1 : 1);
      this.shadows.put(A.shadow, x + 5, y + 7, 0, (r / 20) * up);
      const high = up === 1 ? drawStatus(this, sim, i, x, y) + hop(sim, i) : 0, top = y - high;
      const tint = flash ? 0xff9a90 : sim.zchill[i]! > 0 ? CHILLED : sim.zstun[i]! > 0 ? 0x9cc8ff : stuck(sim, i) ? 0xffe9a0 : sim.zstate[i] || furious(sim, i) ? 0xffa090 : sim.zburn[i]! > 0 ? 0xffa45c : sim.zelite[i] ? 0xffd84a : calm.length && paceAt(calm, x, y) < 1 ? SLOWED : 0xffffff;
      const turned = rot + (sim.zstun[i]! > 0 ? twitch(this, x, y, r, sim.zid[i]!) : 0);
      this.zombies.put(A.zombies[type]![(sim.zwalk[i]! | 0) & 3]!, x, top, turned, s * (1 + high / 130), s * (1 + high / 130), tint, up);
      const h = (EYES_AT[type] ?? 7) * size;
      if (up === 1) this.glow.put(A.eyes, x + Math.cos(rot) * h, top + Math.sin(rot) * h, rot, h / 7, h / 7, type === 2 ? 0xb8ff30 : sim.zstate[i] || furious(sim, i) ? 0xff2010 : 0xff9a20, 0.75);
      if (this.root && sim.zhp[i]! < sim.zmax[i]! && sim.zhp[i]! > 0) this.damaged.push({ x, y: top - r - 12, left: sim.zhp[i]! / sim.zmax[i]!, soul: false });
      if (sim.zelite[i] && up === 1) this.glow.put(A.glow, x, top, 0, r / 13, r / 13, 0xffc020, 0.45);
      if (type === Z_BROOD && up === 1) drawMother(this, sim, i, x, y);
      if (type === Z_LOOTER && up === 1) drawLooter(this, x, y, rot);
      if (flash) this.glow.put(A.glow, x, top, 0, r / 42, r / 42, 0xffffff, 0.35);
      if (sim.zmire[i] && up === 1) pitch(this, x, y, r, sim.zid[i]!);
      if (sim.zburn[i]! > 0 && up === 1) burning(this, x, y, r, sim.zid[i]!);
    }

    // Objects
    // Under whatever stands on it: a barrel or a coin in the middle of a fire has to be seen
    kindle();
    this.grounds.draw(sim.zones, dt, (z, there, first) => { this.dim(there); this.drawGround(sim, z, first); });
    this.dim(1);
    drawCoins(this, sim, lerp);
    drawBarrels(this, sim);
    drawCrates(this, sim);
    drawGenerator(this, sim);
    drawSupply(this, sim);
    drawTrophies(this, sim);
    drawClods(this, sim);
    if (!this.root) this.trains.show(this, sim, lerp(sim.railBefore, sim.rail));
    for (const u of sim.units) {
      const d = unit(u.kind), left = u.hp / u.max;
      let x = lerp(u.px, u.x), y = lerp(u.py, u.y);
      if ('speed' in d) { this.dim(this.helpers.of(u, x, y)); ({ x, y } = this.helpers); }
      // Walls and their building sites fill their tile, bring their own shadow and show their damage themselves
      if (!d.block && !d.becomes && !d.flat) this.shadows.put(A.shadow, x + 4, y + 6, 0, d.radius / 19);
      this.drawUnit(sim, u, x, y);
      this.dim(1);
      if ((left < 0.995 && !d.block && !d.becomes && !d.flat) || d.drains) this.damaged.push({ x, y: y - d.radius - 12, left, soul: !!d.drains });
    }
    this.helpers.gone((u, x, y, there) => { this.dim(there); this.drawUnit(sim, u, x, y); });
    this.dim(1);
    for (const g of sim.grenades) {
      const x = lerp(g.px, g.x), y = lerp(g.py, g.y), hgt = Math.sin(Math.max(0, Math.min(1, (g.t + (1 - alpha) * TICK) / 0.75)) * Math.PI) * 26;
      this.shadows.put(A.shadow, x + 2, y + 3, 0, 0.3);
      const thrown = looksOf('grenade', tierOf(sim.players[g.owner], 'grenade')).thrown;
      if (thrown) { thrown(this, g, x, y - hgt); continue; }
      this.things.put(A.grenade, x, y - hgt, this.time * 14, 1.2);
      this.glow.put(A.glow, x, y - hgt, 0, 0.22, 0.22, 0xff3020, this.time % 0.16 < 0.08 ? 0.9 : 0.1);
    }
    for (const s of sim.shots) {
      const x = lerp(s.px, s.x), y = lerp(s.py, s.y);
      this.fxBatch.put(A.dot, x, y, 0, 1.7, 1.7, 0xcaff4a);
      this.glow.put(A.glow, x, y, 0, 0.6, 0.6, 0x9aff20, 0.7);
      this.lights.put(A.glow, x, y, 0, 1.7, 1.7, 0xa0ff40, 0.6);
    }
    for (let i = 0; i < sim.bn; i++) {
      const x = lerp(sim.bpx[i]!, sim.bx[i]!), y = lerp(sim.bpy[i]!, sim.by[i]!), a = Math.atan2(sim.bvy[i]!, sim.bvx[i]!);
      // Fades at the end of its range instead of vanishing in mid-air. Here for all of them: most levels have a look of their own.
      const left = (sim.blife[i]! - alpha * TICK + TICK) / Math.max(FADES.least, leaps(sim.bsource[i]!) ? 0 : FADES.share * sim.bmax[i]!);
      this.dim(left < 1 && !sim.lands(i) ? Math.max(0, left) : 1);
      this.drawBullet(sim, i, x, y, a);
    }
    this.dim(1);

    this.showWounds(sim);
    this.drawPlayers(sim, pos, dt);
    drawBolts(this, dt);
    this.stepFx(dt); // after the players, whose strikes add some
    if (this.root) {
      for (const c of this.cones) c.visible = false;
      for (const b of [this.shadows, this.zombies, this.things, this.fxBatch, this.glow]) b.end();
      if (paints) this.paint({ container: this.root, clear: true });
      return;
    }
    this.drawPointers(sim, pos, view);
    this.drawLights(sim, pos, dt);
    for (const b of [this.shadows, this.zombies, this.things, this.fxBatch, this.glow, this.lights]) b.end();
    this.flushStamps();
    this.renderLight(sim.omen.dark > 0);
    this.paint({ container: this.app.stage });
  }

  /** Where a player looks in this picture: where they aim right now, otherwise between the last two steps like their place, or hands and weapon would go to and fro */
  private looks(sim: Sim, p: Player): number {
    const aim = p.stun <= 0 && turns(p) ? this.aims?.(p, this.part) ?? null : null, was = sim.before[p.id];
    if (aim !== null) return aim;
    return was ? was.face + angleDiff(p.face, was.face) * this.part : p.face;
  }

  /** How bright everything is at most that is put into the picture from now on */
  private dim(most: number): void { this.zombies.most = this.shadows.most = this.things.most = this.fxBatch.most = this.glow.most = this.lights.most = most; }

  private drawUnit(sim: Sim, u: Unit, x: number, y: number): void {
    // While it is drawn, `face` is where it looks in this picture, see drawPlayers()
    const { face } = u, d = unit(u.kind), look = looksOf(d.source, unitLevel(sim, u, d.source)).units?.[u.kind] ?? UNIT_LOOKS[u.kind];
    // The image of a dash looks at its prey from one step to the next
    if ('speed' in d || u.kind === 'image') u.face = this.helperTurns.of(u.id, face);
    try { look?.(this, u, x, y, sim); } finally { u.face = face; }
  }

  private drawBullet(sim: Sim, i: number, x: number, y: number, a: number): void {
    // As old as it is between the last two steps, like its place: arrows fly in an arc
    const A = this.atlas, age = Math.max(0, 1 - (sim.blife[i]! + (1 - this.part) * TICK) / sim.bmax[i]!), look = BULLET_LOOKS[SOURCES[sim.bsource[i]!] as WeaponId];
    const own = sim.blevel[i]! > 1 ? looksOf(SOURCES[sim.bsource[i]!]!, sim.blevel[i]!).bullet : null;
    if (own) { own(this, { x, y, a, k: age, mode: sim.bmode[i]!, i, blast: sim.bblast[i]! > 0 }); return; }
    if (sim.bflame[i]) { flying(this, x, y, age, i); return; }
    if (look) { look(this, x, y, a, age); return; }
    if (sim.bblast[i]) {
      this.fxBatch.put(A.grenade, x, y, this.time * 20, 1.1);
      this.glow.put(A.bullet, x, y, a, 1, 1.6, 0xffa040, 0.8, 1);
      return;
    }
    if (isKnife(sim, i)) {
      const spin = this.time * 28 + i * 2.1;
      this.fxBatch.put(A.knife, x, y, spin, 1.2);
      this.glow.put(A.knife, x, y, spin, 1.2, 1.2, 0xc8dcff, 0.55);
      this.glow.put(A.bullet, x, y, a, 0.7, 0.9, 0x8fb8ff, 0.4, 1, 0.9);
      return;
    }
    // Fades at the end of its range instead of vanishing in mid-air
    const crit = sim.bcrit[i], fade = Math.min(1, (1 - age) * 5);
    this.glow.put(A.bullet, x, y, a, crit ? 1.3 : 1, crit ? 1.7 : 1.1, crit ? 0xffe060 : 0xffe9b8, fade, 0.8);
  }

  /** Position and size of a player in the window. Without the screen shake, otherwise aiming with the mouse would shake as well. */
  onScreen(pid: number): { x: number; y: number; r: number } | null {
    const q = this.drawn[pid];
    return q ? this.spot(q.x, q.y, 22) : null;
  }
  /** Any place of the world in the window, with a radius */
  spot(x: number, y: number, r: number): { x: number; y: number; r: number } {
    const { width, height } = this.app.screen, c = this.cam;
    return { x: width / 2 + (x - c.x) * c.zoom, y: height / 2 + (y - c.y) * c.zoom, r: r * c.zoom };
  }

  /** Is this place in the window? */
  inView = (x: number, y: number): boolean => { const v = this.view; return x > v.l && x < v.r && y > v.t && y < v.b; };

  private camera(sim: Sim, pos: { x: number; y: number }[], dt: number): { l: number; r: number; t: number; b: number } {
    const { width: W, height: H } = this.app.screen;
    // Own players first; once they are all down, watch the others
    const mine = (p: Player) => !opposes(p) && (!this.focus || this.focus.has(p.id));
    const anyMine = sim.players.some((p) => p.alive && mine(p)), any = sim.players.some((p) => p.alive && !opposes(p));
    const watched = (p: Player) => (anyMine ? p.alive && mine(p) : any ? p.alive && !opposes(p) : mine(p));
    let l = 1e9, r = -1e9, t = 1e9, b = -1e9;
    sim.players.forEach((p, i) => {
      if (!watched(p)) return;
      const q = pos[i]!;
      l = Math.min(l, q.x); r = Math.max(r, q.x); t = Math.min(t, q.y); b = Math.max(b, q.y);
    });
    const cam = this.cam, { thumbs, stage } = this, base = (H / 740) * (stage?.closer ?? 1), covered = stage?.left ?? 0, upright = thumbs > 0 && H > W;
    // Several people at one screen: nobody is left below the thumbs of somebody else
    const aside = thumbs && r > l ? (thumbs * 2) / base : 0;
    const zoom = Math.max(Math.min(W / (WORLD_W + 60), H / (WORLD_H + 220)), Math.min(base, (W - covered) / (r - l + (stage ? 300 : 520) + aside), H / (b - t + 460)));
    const hw = W / 2 / zoom, hh = H / 2 / zoom, m = 40;
    // Leave room at the bottom so the HUD never covers a player, or at the sides for the thumbs: held upright they are at the bottom as well
    const side = thumbs && !upright ? Math.max(m, thumbs / zoom) : m, below = upright ? thumbs + 30 : stage ? m : 105, end = thumbs && !upright ? m : below / zoom;
    const up = (thumbs && !upright) || stage ? 0 : 45;
    const clamp = (v: number, half: number, size: number, start: number, end: number) => (half * 2 > size + start + end ? (size + end - start) / 2 : Math.min(size + end - half, Math.max(half - start, v)));
    const tx = clamp((l + r - covered / zoom) / 2, hw, WORLD_W, side, side), ty = clamp((t + b) / 2 + up / zoom, hh, WORLD_H, m, end);
    const k = cam.init ? 1 - Math.exp(-9 * dt) : 1;
    cam.x += (tx - cam.x) * k; cam.y += (ty - cam.y) * k; cam.zoom += (zoom - cam.zoom) * (cam.init ? 1 - Math.exp(-4 * dt) : 1);
    cam.init = true;
    this.shake *= Math.exp(-9 * dt);
    const sh = this.shakeOn ? this.shake : 0, ox = rand(-sh, sh), oy = rand(-sh, sh);
    for (const c of [this.below, this.above]) { c.scale.set(cam.zoom); c.position.set(W / 2 - cam.x * cam.zoom + ox, H / 2 - cam.y * cam.zoom + oy); }
    return { l: cam.x - W / 2 / cam.zoom, r: cam.x + W / 2 / cam.zoom, t: cam.y - H / 2 / cam.zoom, b: cam.y + H / 2 / cam.zoom };
  }

  /** The camera of a small picture, with the piece of the ground that is in it */
  private fixed(): { l: number; r: number; t: number; b: number } {
    const { x, y, zoom, w, h } = this.shown, l = x - w / 2 / zoom, t = y - h / 2 / zoom, ground = this.field!.ground.texture, piece = this.ground.texture;
    for (const c of [this.below, this.above]) { c.scale.set(zoom); c.position.set(-l * zoom, -t * zoom); }
    this.cam.zoom = zoom;
    if (ground !== Texture.EMPTY) {
      // Only as much of it as is seen: the rest of the canvas has nothing to do
      if (piece.source !== ground.source) { if (piece !== Texture.EMPTY) piece.destroy(false); this.ground.texture = new Texture({ source: ground.source, frame: new Rectangle(), dynamic: true }); }
      const { frame } = this.ground.texture;
      Object.assign(frame, { x: l + BORDER, y: t + BORDER, width: w / zoom, height: h / zoom });
      this.ground.texture.update();
      this.ground.position.set(l, t);
    }
    return { l, r: l + w / zoom, t, b: t + h / zoom };
  }

  private stepFx(time: number): void {
    // Only what gets slower by itself: a ring of light runs on meanwhile
    const slow = this.breath > 0 ? time * 0.12 : time;
    this.breath = Math.max(0, this.breath - time);
    let n = 0;
    for (const f of this.fx) {
      const dt = f.drag ? slow : time;
      f.life -= dt;
      const d = Math.exp(-f.drag * dt);
      f.x += f.vx * dt; f.y += f.vy * dt; f.vx *= d; f.vy *= d; f.rot += f.vr * dt; f.size = Math.max(0.01, f.size + f.grow * dt);
      if (f.life <= 0) {
        if (f.stain) this.stamp(f.tex, f.x, f.y, f.rot, f.size * (f.tex === this.atlas.dot ? 0.8 : 0.95), f.tint, 0.85);
        continue;
      }
      const q = f.life / f.max;
      (f.glow ? this.glow : this.fxBatch).put(f.tex, f.x, f.y, f.rot, f.size, f.size, f.tint, f.alpha * (f.stain ? 1 : Math.min(1, q * 1.6)));
      this.fx[n++] = f;
    }
    this.fx.length = n;
    n = 0;
    for (const l of this.labels) {
      l.life -= time;
      if (l.life <= 0) { this.above.removeChild(l.text); this.spareLabels.push(l.text); continue; }
      if (l.life <= 1) l.text.y -= 46 * time;
      if (l.pop) l.text.scale.set(l.scale * (1 + l.pop * Math.max(0, 1 - (1 - l.life) / POP_SECONDS)));
      l.text.alpha = Math.min(1, l.life * 3);
      this.labels[n++] = l;
    }
    this.labels.length = n;
  }

  private drawPlayers(sim: Sim, pos: { x: number; y: number }[], dt: number): void {
    const g = this.hud;
    if (sim.arena) this.drawRing(sim.arena);
    const draw = (p: Player, i: number): void => {
      const v = this.views[i]!, { x, y } = pos[i]!;
      const own = this.isOwn(p), hidden = p.vanish > 0, see = hidden ? this.unseen(sim, own) : 1;
      v.root.visible = p.alive;
      v.ribbon.visible = false;
      // Somebody with two guns may be reloading both
      const loading = ([0, 1] as const).filter((n) => reloadOf(p, n) > 0 && !!weapon(p.weapons[n].id).feed && !!weapon(p.weapons[n].id).reload && !isTool(p, n));
      v.note.visible = p.alive && !this.root && loading.length > 0 && (own || !hidden);
      // The reload note takes the place of the name
      if (v.tag) v.tag.visible = p.alive && !v.note.visible && !hidden && !(sim.arena && own && this.focus?.size === 1);
      if (!p.alive) { resetMotion(v.motion); v.grip.of = null; return; }
      if (v.char !== p.char) {
        const art = this.atlas.characters[p.char];
        v.body.texture = art.body; v.head.texture = art.head; v.char = p.char;
        v.off.scale.set(K);
      }
      const air = this.pose(v, p, x, y, dt, sim.before[p.id]);
      v.root.alpha = see * (p.invuln > 0 && p.dash <= 0 && p.roll <= 0 && p.ram <= 0 && !hopping(p) && this.time % 0.12 < 0.06 ? 0.45 : 1);
      if (p.moving) v.walk += dt * 13;
      const sw = p.moving ? Math.sin(v.walk) * 7 : 0;
      const w = p.weapons[p.active], def = weaponOf(w), rung = rungOf(w), level = looksOf(w.id, rung);
      if (v.lastWeapon !== w.id || v.lastTier !== rung) {
        v.weapon.texture = weaponPicture(this.atlas, w.id, rung);
        v.extra.texture = extraTexture(this.atlas, w.id, rung) ?? Texture.EMPTY;
        v.lastWeapon = w.id; v.lastTier = rung;
        v.motion.style = level.trail ?? null;
      }
      // Progress of the current reload step
      // One out of a crate cannot be loaded, and may be taken in the middle of loading the own one
      const gun = def, loads = p.reload > 0 && !!gun.feed && !!gun.reload, done = loads ? Math.min(1, Math.max(0, 1 - p.reload / gun.reload!)) : 0, q = this.gun;
      if (loads) {
        // Lowered and tilted. Single rounds: one short push each. Otherwise down once and up again at the end.
        const single = FEEDS[gun.feed!].single, push = single ? Math.sin(done * Math.PI) : 0, deep = single ? 1 : Math.min(1, done * 6, (1 - done) * 6);
        q.a = 0.5 + 0.7 * deep; q.x = 10 - 3 * deep - 4 * push; q.y = 6 + 3 * deep; q.twist = 0.22 * deep + 0.12 * push;
      } else {
        q.a = q.y = q.twist = 0; q.x = 15 - (akimbo(p) ? 0 : 3.5 * kicked(v, 0, p.weaponCd[p.active], def.cooldown * 0.6, dt));
      }
      if (advance(v.motion, w.id, dt, q)) this.land(v, p, w.id, x, y);
      this.dress(v, w.id, sw);
      if (w.id === 'chainsaw' && Math.random() < dt * (v.motion.push > 0 ? 10 : 2.5)) {
        const a = p.face + 0.9;
        this.emit({ tex: this.atlas.smoke, x: x + Math.cos(a) * 18, y: y + Math.sin(a) * 18, vx: Math.cos(a) * 25, vy: Math.sin(a) * 25 - 8, life: rand(0.4, 0.7), size: 0.14, grow: 0.5, drag: 1.5, tint: 0x9aa0aa, alpha: 0.3 });
      }
      v.off.visible = false;
      LOOKS[p.char]?.frame?.(this, sim, p, v, x, y, dt);
      level.frame?.(this, sim, p, v, x, y, dt);
      for (const a of p.abilities) looksOf(a.id, a.tier).frame?.(this, sim, p, v, x, y, dt);
      for (const every of EVERY_FRAME) every(this, sim, p, v, x, y, dt);
      this.regrip(v, w.id, dt);
      this.reach(v);
      this.wear(v, p);
      if (gun.kind === 'melee' && v.weapon.visible && v.root.visible) this.weaponShadow(v, air, see);
      if (v.root.visible) this.drawTrail(v, x, y, see);
      this.shadows.put(this.atlas.shadow, x + 5, y + 7, 0, 0.8 - 0.25 * air, 0.8 - 0.25 * air, 0xffffff, see);
      if (p.rage > 0) this.glow.put(this.atlas.glow, x, y, 0, 0.8, 0.8, 0xff4a1a, (0.35 + 0.15 * Math.sin(this.time * 20)) * see);
      // Red edge while the extra damage of an ambush lasts
      if (p.ambush > 0) {
        const fade = Math.min(1, (p.ambush / AMBUSH_SECONDS) * 2.5);
        this.glow.put(this.atlas.ring, x, y, 0, 0.56, 0.56, 0xff2030, (0.7 + 0.2 * Math.sin(this.time * 14)) * fade);
        this.glow.put(this.atlas.glow, x, y, 0, 0.95, 0.95, 0xff1028, 0.3 * fade);
      }
      if (p.dash > 0) this.emit({ tex: this.atlas.glow, x, y, life: 0.22, size: 0.5, tint: colorOf(p), glow: true, alpha: 0.5 });

      if (!this.root) loading.forEach((n, row) => {
        const d = weaponOf(p.weapons[n]);
        this.drawReload(v.note, x, y - row * 10, d, p.ammo[n], Math.min(1, Math.max(0, 1 - reloadOf(p, n) / d.reload!)));
      });

      this.drawTroubles(p, x, y, dt);
      // Health ring around the feet
      const col = colorOf(p), hp = Math.max(0, p.hp / p.stats.maxHp), a0 = -Math.PI / 2;
      g.circle(x, y, 25).stroke({ width: 3, color: 0x000000, alpha: 0.45 * see });
      if (hp > 0) g.moveTo(x + Math.cos(a0) * 25, y + Math.sin(a0) * 25).arc(x, y, 25, a0, a0 + Math.PI * 2 * Math.min(0.9999, hp)).stroke({ width: 3, color: hp < 0.3 ? 0xff3020 : col, alpha: 0.95 * see });
      if (hidden && own) this.drawVanishTime(p, x, y);
      if (v.tag) {
        if (opposes(p)) g.circle(x, y, 31).stroke({ width: 3, color: FOE, alpha: 0.9 * see });
        const name = sim.arena ? names.of(p.id) || t.hud.player(p.id + 1) : t.lab.opponent(sim.players.filter((o) => o.team && o.id <= p.id).length);
        if (v.tag.text !== name) v.tag.text = name;
        v.tag.position.set(x, y - 46);
      }
      const aimed = p.windup > 0 ? p.abilities[heldSlot(p)] : undefined;
      if (aimed?.id === 'grenade') {
        const d = throwDistance(windupStrength(p)), pin = pinOf(p, windupStrength(p));
        const tx = x + Math.cos(p.face) * d, ty = y + Math.sin(p.face) * d;
        g.circle(tx, ty, blastRadius(abilityPower(aimed.tier), pin)).fill({ color: col, alpha: pin ? 0.14 : 0.08 }).stroke({ width: pin ? 4 : 2, color: pin ? 0xffffff : col, alpha: 0.6 });
        g.circle(tx, ty, 5).fill({ color: col, alpha: 0.9 });
      }
      // Direction arrow
      const fx = Math.cos(p.face), fy = Math.sin(p.face);
      g.poly([x + fx * 37, y + fy * 37, x + fx * 30 - fy * 5, y + fy * 30 + fx * 5, x + fx * 30 + fy * 5, y + fy * 30 - fx * 5]).fill({ color: col, alpha: 0.9 * see });
    };
    // Everything around them turns with them, in here and in looks/ and levels/: while they are drawn, `face` is where they look in this
    // picture, a leap is as high and a weapon loaded as far as it is by now, and a bullet storm has turned as far. Nothing else runs meanwhile, and afterwards they are what the rules have made of them.
    sim.players.forEach((p, i) => {
      const { face, dash, reload, reload2, storm } = p, was = sim.before[p.id];
      p.face = this.views[i]!.face;
      p.dash = leftOf(dash, was?.dash, this.part);
      p.reload = leftOf(reload, was?.reload, this.part);
      p.reload2 = leftOf(reload2, was?.reload2, this.part);
      p.storm = leftOf(storm, was?.storm, this.part);
      try { draw(p, i); } finally { p.face = face; p.dash = dash; p.reload = reload; p.reload2 = reload2; p.storm = storm; }
    });
    for (const { x, y, left, soul } of this.damaged) {
      // Those of the raised keep the colour of soul fire and have a pale edge
      const color = soul ? 0x5dffa0 : left < 0.35 ? 0xff5a3a : 0x8fe06a;
      if (soul) g.rect(x - 18, y - 1, 36, 7).fill({ color: 0xd8ffe8, alpha: 0.55 });
      g.rect(x - 17, y, 34, 5).fill({ color: 0x000000, alpha: soul ? 0.9 : 0.65 }).rect(x - 16, y + 1, 32 * Math.max(0, left), 3).fill(color);
    }
    this.damaged = [];
    for (const o of this.bossNames) o.visible = false;
    if (this.bossBars) drawBossBars(sim, g, (n, text, bx, by) => {
      const o = this.bossNames[n] ??= this.above.addChild(new BitmapText({ text, style: LABEL_STYLE, anchor: 0.5 }));
      if (o.text !== text) o.text = text;
      o.visible = true; o.scale.set(15 / 40); o.tint = 0xffd9c8; o.position.set(bx, by);
    });
  }

  /** The higher the weapon, the further away its shadow. Guns are held so low that they need none. */
  private weaponShadow(v: PlayerView, air: number, see: number): void {
    const p = v.motion.pose, r = v.root.rotation, c = Math.cos(r), s = Math.sin(r), h = 0.5 + 1.6 * p.lift + air;
    const put = (q: Sprite) =>
      this.shadows.put(q.texture, v.root.x + q.x * c - q.y * s + 4 * h, v.root.y + q.x * s + q.y * c + 6 * h, r + q.rotation, q.scale.x / K, q.scale.y / K, 0x000000, (0.4 - 0.15 * p.lift) * see, q.anchor.x);
    put(v.weapon);
    if (v.extra.visible && v.motion.weapon !== 'katana') put(v.extra);
  }

  private drawTrail(v: PlayerView, x: number, y: number, see: number): void {
    const r = v.trail, m = v.ribbon;
    trail(v.motion, r);
    m.visible = r.alpha > 0.01;
    if (!m.visible) return;
    m.texture = this.atlas.trails[r.look];
    m.tint = v.motion.style?.tint ?? TRAIL_TINT[r.look];
    m.alpha = r.alpha * see;
    m.position.set(x, y);
    m.rotation = v.face;
    m.geometry.getBuffer('aPosition').update();
  }

  /** How much of a vanished player is drawn */
  private unseen(sim: Sim, own: boolean): number {
    if (sim.arena) return !own ? UNSEEN_FOE : this.focus?.size === 1 ? UNSEEN_OWN : UNSEEN_SHARED;
    return own ? UNSEEN_OWN : UNSEEN_OTHER;
  }

  /** Everything outside of the ring of the arena, and its edge */
  private drawRing(a: Arena): void {
    const r = ringRadius(a), far = 3600;
    if (!ringCloses(a)) return;
    const pulse = 0.5 + 0.5 * Math.sin(this.time * 5);
    this.hud.circle(a.x, a.y, r + far / 2).stroke({ width: far, color: 0x7a0a08, alpha: 0.34 });
    if (r > 1) this.hud.circle(a.x, a.y, r).stroke({ width: 14, color: RING, alpha: 0.22 + 0.12 * pulse }).circle(a.x, a.y, r).stroke({ width: 4, color: 0xffb09a, alpha: 0.9 });
  }
  /** Stunned: stars around the head. Burning: flames */
  private drawTroubles(p: Player, x: number, y: number, dt: number): void {
    if (p.stun > 0) for (let k = 0; k < 3; k++) {
      const a = this.time * 7 + (k * Math.PI * 2) / 3;
      this.glow.put(this.atlas.glow, x + Math.cos(a) * 20, y - 16 + Math.sin(a) * 8, 0, 0.2, 0.2, 0xffe27a, 1);
    }
    if (p.burn > 0 && Math.random() < dt * 40) this.emit({ tex: this.atlas.glow, x: x + rand(-12, 12), y: y + rand(-12, 12), vy: -55, life: 0.35, size: 0.32, tint: 0xff7a20, glow: true });
  }

  colorOf(p: Player): number {
    return colorOf(p);
  }

  isOwn(p: Player): boolean {
    return !opposes(p) && (!this.focus || this.focus.has(p.id));
  }

  /** A small ring around a vanished player that runs out with the time */
  private drawVanishTime(p: Player, x: number, y: number): void {
    const tier = p.abilities.find((a) => a.id === 'vanish')?.tier ?? 1, left = Math.min(1, p.vanish / byTier(VANISH.seconds, VANISH.perTier, tier));
    const a0 = -Math.PI / 2;
    this.hud.moveTo(x, y - 18).arc(x, y, 18, a0, a0 + Math.PI * 2 * Math.min(0.9999, left)).stroke({ width: 2.5, color: 0xd6c8ff, alpha: 0.9 });
  }

  /** Progress bar and word above the head, for every player on the screen */
  private drawReload(note: BitmapText, x: number, y: number, gun: WeaponDef, loaded: number, done: number): void {
    const g = this.hud, word = t.feeds[gun.feed!].reloading;
    g.rect(x - 27, y - 49, 54, 9).fill({ color: 0x000000, alpha: 0.75 });
    // Single rounds get one segment each
    const parts = FEEDS[gun.feed!].single ? gun.capacity! : 1, part = 50 / parts, gap = parts > 1 ? 1.5 : 0;
    const filled = parts > 1 ? loaded + done : done;
    for (let k = 0; k < filled; k++) g.rect(x - 25 + k * part, y - 47, (part - gap) * Math.min(1, filled - k), 5).fill(0xffd763);
    if (note.text !== word) note.text = word;
    note.position.set(x, y - 61);
  }

  /** Arrows at the edge of the screen point to teammates out of sight, in the arena only to the middle of the closing ring. */
  private drawPointers(sim: Sim, pos: { x: number; y: number }[], v: { l: number; r: number; t: number; b: number }): void {
    const m = 34 / this.cam.zoom, bottom = this.thumbs ? m : 125 / this.cam.zoom, cx = (v.l + v.r) / 2, cy = (v.t + v.b) / 2;
    const point = (q: { x: number; y: number }, color: number, sign?: (x: number, y: number) => void) => {
      if (q.x > v.l && q.x < v.r && q.y > v.t && q.y < v.b) return;
      const x = Math.min(v.r - m, Math.max(v.l + m, q.x)), y = Math.min(v.b - bottom, Math.max(v.t + m, q.y)), a = Math.atan2(q.y - cy, q.x - cx);
      const at = (d: number, o: number) => [x + Math.cos(a + o) * d, y + Math.sin(a + o) * d] as const;
      if (sign) {
        // A coin with the sign on it and a tip that points there
        this.hud.poly([...at(25, 0), ...at(15, 0.85), ...at(15, -0.85)]).fill({ color, alpha: 0.95 }).circle(x, y, 14.5).fill({ color: 0x14151c, alpha: 0.88 }).stroke({ width: 2.5, color, alpha: 0.95 });
        sign(x, y);
        return;
      }
      this.hud.poly([...at(17, 0), ...at(14, 2.4), ...at(5, Math.PI), ...at(14, -2.4)]).fill({ color, alpha: 0.95 }).stroke({ width: 2, color: 0x000000, alpha: 0.6 });
    };
    for (const { at, kind, color = MARK_COLORS[kind] } of marked(sim)) point(at, color, (x, y) => drawSign(this.hud, kind, x, y, color));
    if (!this.focus) return;
    if (sim.arena) { if (ringCloses(sim.arena)) point(sim.arena, RING); return; }
    sim.players.forEach((p, i) => { if (p.alive && !opposes(p) && !this.focus!.has(p.id) && p.vanish <= 0) point(pos[i]!, PLAYER_COLORS[i]!); });
  }

  private drawLights(sim: Sim, pos: { x: number; y: number }[], dt: number): void {
    const L = this.lights, A = this.atlas;
    sim.map.lamps.forEach((l, i) => {
      const f = 0.85 + 0.15 * Math.sin(this.time * 9 + i * 7) * Math.sin(this.time * 23 + i);
      L.put(A.glow, l.x, l.y, 0, 7.5, 7.5, 0xffb868, 0.62 * f);
      this.glow.put(A.glow, l.x, l.y, 0, 0.5, 0.5, 0xffc880, 0.5 * f);
    });
    sim.players.forEach((p, i) => {
      const c = this.cones[i]!, hidden = p.vanish > 0;
      // A vanished player carries no light that would give them away. At their own screen a little remains.
      c.visible = p.alive && (!hidden || this.isOwn(p));
      if (!c.visible) return;
      const q = pos[i]!;
      c.position.set(q.x, q.y); c.rotation = this.views[i]!.face; c.scale.set(680 / 512); c.alpha = hidden ? 0.4 : 0.95;
      L.put(A.glow, q.x, q.y, 0, 6, 6, 0xffeccc, 0.55);
    });
    this.flashes = this.flashes.filter((f) => {
      f.life -= dt;
      if (f.life <= 0) return false;
      L.put(A.glow, f.x, f.y, 0, f.r / 64, f.r / 64, f.tint, f.life / f.max);
      return true;
    });
  }

  private flushStamps(): void {
    if (!this.stampCount) return;
    this.paint({ container: this.stamps, target: this.decalTex, clear: false });
    this.stamps.removeChildren();
    this.stampCount = 0;
  }

  /** Collect light at quarter resolution and multiply it over the image. */
  private renderLight(dark: boolean): void {
    const { width: W, height: H } = this.app.screen, q = 0.25, w = Math.ceil(W * q), h = Math.ceil(H * q);
    if (this.lightTex.width !== w || this.lightTex.height !== h) this.lightTex.resize(w, h);
    this.lightSprite.setSize(W, H);
    this.lightWorld.scale.set(this.below.scale.x * q);
    this.lightWorld.position.set(this.below.x * q, this.below.y * q);
    this.paint({ container: this.lightScene, target: this.lightTex, clear: true, clearColor: dark ? [0.05, 0.06, 0.1, 1] : [0.43, 0.47, 0.6, 1] });
  }

  get effectCount(): number {
    return this.fx.length;
  }
}

/** Puts an arm between shoulder (x, y) and hand (hx, hy). out: 1 = right, -1 = left */
function bend([upper, fore, hand]: Arm, x: number, y: number, hx: number, hy: number, out: number): void {
  const [ex, ey] = elbow(x, y, hx, hy, out);
  upper.position.set(x, y); upper.rotation = Math.atan2(ey - y, ex - x); upper.scale.x = (K * Math.hypot(ex - x, ey - y)) / ARM;
  fore.position.set(ex, ey); fore.rotation = Math.atan2(hy - ey, hx - ex); fore.scale.x = (K * Math.hypot(hx - ex, hy - ey)) / ARM;
  hand.position.set(hx, hy);
}

/** The points come from the trail, the picture runs from its new end to the old one and from the grip to the tip. */
function ribbonGeometry(r: Trail): MeshGeometry {
  const uvs = new Float32Array(r.points.length), indices = new Uint32Array(PIECES * 6);
  for (let i = 0; i <= PIECES; i++) uvs.set([i / PIECES, 0, i / PIECES, 1], i * 4);
  for (let i = 0; i < PIECES; i++) indices.set([i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2], i * 6);
  return new MeshGeometry({ positions: r.points, uvs, indices });
}

/** More than two pixels per point cost a lot and show little */
function nativeResolution(): number {
  return Math.min(window.devicePixelRatio || 1, 2);
}

export function rand(a: number, b: number): number {
  return a + Math.random() * (b - a);
}
