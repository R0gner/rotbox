/** Draws all graphics onto one texture at startup. No external files, one draw call per layer. */
import { Rectangle, Texture } from 'pixi.js';
import { CHARACTERS, WEAPONS, ZOMBIES, Z_BOSS, Z_BROOD, Z_BRUTE, Z_DIGGER, Z_EGG, Z_HATCHLING, type CharacterId, type WeaponId } from '../sim/content';
import { ARM, GRIP, S, WEAPON_H, WEAPON_W, circle, eyes, face, rr, shade, type CharacterArt, type Ctx } from './draw';
import { digger, mother, young } from './creatures';
import { ALL_LOOKS, LOOKS as KIT_LOOKS } from './looks';
import { LEVEL_LOOKS } from './levels';
import type { TrailLook } from './melee';
import { pack } from './pack';

export { S };

export interface Atlas {
  zombies: Texture[][]; // [type][walk phase]
  /** shoulder: distance of the arms from the middle */
  characters: Record<CharacterId, { body: Texture; head: Texture; shoulder: number }>;
  /** One half of an arm, the joint is the origin */
  arm: Texture;
  hand: Texture;
  /** The chainsaw while the chain is running */
  saw: Texture[];
  /** Belongs to the katana */
  scabbard: Texture;
  /** Head of the sledgehammer. Lifted, the handle looks short, but the head stays as thick as it is. */
  hammer: Texture;
  foot: Texture;
  weapons: Record<WeaponId, Texture>;
  /** Weapons that look different at a higher level, by level. Use weaponPicture() of levels/index.ts for whatever somebody holds. */
  forms: Partial<Record<WeaponId, (Texture | undefined)[]>>;
  /** The small things that forms put onto a weapon: that of the first form at the place of its level, of the second one 4 further. Use gearOf(). */
  gear: Partial<Record<WeaponId, (Texture | undefined)[]>>;
  dot: Texture;
  glow: Texture;
  smoke: Texture;
  blood: Texture[];
  gib: Texture[];
  shell: Texture;
  coin: Texture;
  bullet: Texture;
  shadow: Texture;
  barrel: Texture;
  turretBase: Texture;
  turretGun: Texture;
  grenade: Texture;
  knife: Texture;
  feather: Texture;
  ring: Texture;
  /** A bright piece of a circle, for things that whirl */
  slash: Texture;
  trails: Record<TrailLook, Texture>;
  /** A thin line that ends in points on both sides */
  cut: Texture;
  /** Broken ground */
  crack: Texture;
  eyes: Texture;
  crater: Texture;
  /** Textures from src/render/looks/, by their name there */
  extra: Record<string, Texture>;
}

interface Look { skin: [string, string]; shirt: [string, string]; pants: string; head: number; body: [number, number]; arms: number; hair: string; extra?: (g: Ctx) => void }
/** Kinds that are not built like the others */
const OWN: Partial<Record<number, (g: Ctx, phase: number) => void>> = { [Z_BROOD]: mother, [Z_HATCHLING]: young, [Z_EGG]: () => {}, [Z_DIGGER]: digger };
/** Side of their picture, all others are as big as a walker */
const SIDE: Partial<Record<number, number>> = { [Z_BRUTE]: 78, [Z_BOSS]: 130, [Z_BROOD]: 156, [Z_EGG]: 2, [Z_HATCHLING]: 34, [Z_DIGGER]: 150 };
const LOOKS: Look[] = [
  { skin: ['#a3bd78', '#6d8a4d'], shirt: ['#6b7280', '#3f4551'], pants: '#2c3340', head: 15, body: [13, 24], arms: 17, hair: '#33402a' },
  { skin: ['#c9b48a', '#93774f'], shirt: ['#a8483d', '#6b241f'], pants: '#3a2a2a', head: 13, body: [11, 19], arms: 15, hair: '#5b2b1c' },
  {
    skin: ['#9fd36a', '#4f8f35'], shirt: ['#5d6b3a', '#38431f'], pants: '#2a3020', head: 16, body: [13, 23], arms: 12, hair: '#2f5a1f',
    extra: (g) => { circle(g, 9, 0, 4.2, '#c8ff4a', 1.2); circle(g, 10, -1, 1.6, '#f3ffc4'); },
  },
  {
    skin: ['#b9a0b8', '#7b5f80'], shirt: ['#9a7f9d', '#5f4766'], pants: '#3a2c40', head: 14, body: [30, 34], arms: 14, hair: '#4a3350',
    extra: (g) => { for (const [x, y, r] of [[-8, -10, 4], [-10, 6, 5], [2, 12, 3.4], [-2, -13, 3]] as const) circle(g, x, y, r, '#c6e84e', 1); },
  },
  {
    skin: ['#8b9a86', '#53604f'], shirt: ['#53483f', '#2c2521'], pants: '#241f1c', head: 18, body: [26, 46], arms: 25, hair: '#1f241c',
    extra: (g) => { rr(g, -15, -24, 13, 9, 3, '#7c8794'); rr(g, -15, 15, 13, 9, 3, '#7c8794'); },
  },
  {
    skin: ['#c0564c', '#722821'], shirt: ['#33303a', '#17151b'], pants: '#141216', head: 34, body: [44, 82], arms: 44, hair: '#2a0d0b',
    extra: (g) => {
      for (const y of [-37, 21]) { rr(g, -24, y, 24, 16, 4, '#8d2f28'); circle(g, -12, y + 8, 4, '#f2b14a', 1.4); }
      g.strokeStyle = '#f2b14a'; g.lineWidth = 3; g.beginPath(); g.moveTo(-20, -18); g.lineTo(-20, 18); g.stroke();
    },
  },
  {
    // A burglar with a striped shirt, a cap and a sack on the back that is bigger than the rest
    skin: ['#a3bd78', '#6d8a4d'], shirt: ['#f0ede2', '#b9b4a6'], pants: '#23262e', head: 13, body: [13, 22], arms: 13, hair: '#1d2028',
    extra: (g) => {
      for (const y of [-8, -2.6, 2.8, 8.2]) rr(g, -7, y - 1.2, 13, 2.4, 0.6, '#23262e', '', 0);
      circle(g, -14, 0, 12.5, shade(g, 26, '#e0b06a', '#8a5a2c'), 2);
      rr(g, -4, -4, 5, 8, 2, '#8a5a2c');
      circle(g, -15, 0, 5.4, '#ffd84a', 1.4); circle(g, -15, 0, 2.6, '#c98d1c');
    },
  },
];

function zombie(g: Ctx, type: number, phase: number): void {
  const L = LOOKS[type]!, [bw, bh] = L.body, k = bh / 24;
  const swing = Math.sin((phase / 4) * Math.PI * 2);
  // Feet
  for (const s of [-1, 1]) rr(g, -5 * k + s * swing * 7 * k, s * bh * 0.24 - 3 * k, 11 * k, 6 * k, 3 * k, L.pants);
  // Arms stretched forward, slightly offset
  for (const s of [-1, 1]) {
    g.save();
    g.translate(bw * 0.15, s * bh * 0.4);
    g.rotate(-s * (0.12 + 0.05 * swing));
    const reach = L.arms + s * swing * 2.5 * k;
    rr(g, -2, -3 * k, reach, 6 * k, 3 * k, L.skin[1]);
    rr(g, -3, -3.6 * k, reach * 0.42, 7.2 * k, 3 * k, L.shirt[1]);
    circle(g, reach - 1, 0, 3.3 * k, L.skin[0], 1.3);
    g.restore();
  }
  // Torso
  g.save();
  g.rotate(swing * 0.06);
  rr(g, -bw / 2 - 1, -bh / 2, bw, bh, Math.min(bw, bh) * 0.42, shade(g, bh * 0.62, L.shirt[0], L.shirt[1]));
  L.extra?.(g);
  // Tears and blood
  g.fillStyle = 'rgba(110,12,12,.75)';
  for (let i = 0; i < 4; i++) { g.beginPath(); g.ellipse(-bw * 0.2 + ((i * 37) % 7) * k - 3, (((i * 53) % 17) / 17 - 0.5) * bh * 0.7, 2.4 * k, 1.5 * k, i, 0, 7); g.fill(); }
  g.restore();
  // Box head
  const h = L.head, ang = swing * 0.07;
  g.save();
  g.translate(2.5 * k, 0);
  g.rotate(ang);
  rr(g, -h / 2, -h / 2, h, h, h * 0.24, shade(g, h * 0.8, L.skin[0], L.skin[1]));
  g.fillStyle = L.hair;
  g.beginPath(); g.roundRect(-h / 2 + 0.8, -h / 2 + 0.8, h * 0.4, h - 1.6, h * 0.2); g.fill();
  g.fillStyle = 'rgba(100,8,8,.8)';
  g.beginPath(); g.ellipse(-h * 0.02, h * 0.22, h * 0.16, h * 0.1, 0.6, 0, 7); g.fill();
  for (const s of [-1, 1]) { circle(g, h * 0.3, s * h * 0.23, h * 0.115, '#1a0d08'); circle(g, h * 0.33, s * h * 0.23, h * 0.07, type === 2 ? '#d8ff5a' : '#ffcf4a'); }
  g.restore();
}

/** Weapons have their grip at x=0 and point right. */
const WEAPON_ART: Partial<Record<WeaponId, (g: Ctx) => void>> = {
  pistol: (g) => { rr(g, 0, -2.5, 15, 5, 1.2, '#555e6b'); rr(g, 2, -1.2, 11, 2, 0.5, '#8a95a5', '', 0); },
  smg: (g) => { rr(g, -3, -3, 21, 6, 1.5, '#3b414b'); rr(g, 16, -1.5, 7, 3, 0.8, '#6d7683'); rr(g, 5, 2, 4, 7, 1, '#2a2e35'); },
  shotgun: (g) => { rr(g, -8, -3.2, 14, 6.4, 2, '#7a4a28'); rr(g, 5, -2.8, 26, 5.6, 1, '#4d545f'); rr(g, 12, -3.6, 9, 7.2, 1.5, '#8f5a31'); },
  rifle: (g) => { rr(g, -10, -3, 18, 6, 2, '#5f3d22'); rr(g, 7, -1.8, 32, 3.6, 0.8, '#4b525d'); rr(g, 4, -4.4, 13, 3.6, 1.5, '#22262c'); },
  flamer: (g) => { rr(g, -6, -4, 22, 8, 2, '#8c3b22'); rr(g, 14, -2, 17, 4, 1, '#565e69'); circle(g, 31, 0, 2.6, '#ff9d3a', 1); circle(g, 2, 6, 5, '#b5492a', 1.3); },
  launcher: (g) => { rr(g, -7, -4.5, 26, 9, 2, '#4d5a3a'); rr(g, 17, -5.5, 13, 11, 2, '#66774c'); rr(g, 26, -3.4, 4, 6.8, 1, '#15180f'); },
  minigun: (g) => { rr(g, -8, -6, 18, 12, 3, '#434a55'); for (const y of [-4.5, -1.3, 1.9]) rr(g, 9, y, 28, 2.7, 0.8, '#8994a3', undefined, 1); rr(g, 30, -6, 4, 12, 1, '#59616d'); },
  bat: (g) => { g.beginPath(); g.moveTo(0, -1.8); g.lineTo(18, -2.6); g.lineTo(42, -4.4); g.quadraticCurveTo(48, 0, 42, 4.4); g.lineTo(18, 2.6); g.lineTo(0, 1.8); g.closePath(); g.fillStyle = '#c08a4e'; g.fill(); g.lineWidth = 1.5; g.strokeStyle = '#1a1009'; g.stroke(); rr(g, -2, -2.4, 11, 4.8, 1.5, '#a33b34'); },
  machete: (g) => { rr(g, -2, -2.2, 11, 4.4, 1.5, '#4a2f1d'); g.beginPath(); g.moveTo(9, -2.6); g.lineTo(36, -4.6); g.quadraticCurveTo(44, -2, 41, 3.2); g.lineTo(9, 2.4); g.closePath(); g.fillStyle = '#b9c3cf'; g.fill(); g.lineWidth = 1.4; g.strokeStyle = '#14181d'; g.stroke(); },
  sledge: (g) => { rr(g, -4, -2, 62, 4, 1.5, '#8a5a33'); rr(g, -4, -2.4, 9, 4.8, 1.5, '#3a2a20'); }, // its head is a picture of its own
  chainsaw: (g) => saw(g, 0),
  katana: (g) => { rr(g, -4, -2, 15, 4, 1.5, '#23252e'); rr(g, 10, -4.4, 3, 8.8, 1, '#d8b04a'); g.beginPath(); g.moveTo(13, -1.8); g.quadraticCurveTo(46, -4.7, 75, 2.6); g.quadraticCurveTo(44, 0.4, 13, 2); g.closePath(); g.fillStyle = '#eaf2fb'; g.fill(); g.lineWidth = 1.1; g.strokeStyle = '#273240'; g.stroke(); },
};
/** The chain has run on by this many units. */
function saw(g: Ctx, run: number): void {
  rr(g, 13, -4, 39, 8, 4, '#a8b2be'); rr(g, 19, -1, 26, 2, 1, '#7d8894', '', 0);
  g.setLineDash([2.6, 2.4]); g.lineDashOffset = -run; g.strokeStyle = '#14171c'; g.lineWidth = 3; g.beginPath(); g.roundRect(13, -5, 39.5, 10, 5); g.stroke(); g.setLineDash([]);
  rr(g, -8, -2.2, 9, 4.4, 2, '#2a2e35'); rr(g, -4, -7, 20, 14, 3.5, '#d3662a'); rr(g, -1, -4.5, 9, 4, 1.5, '#f0a05a', '', 0); rr(g, 7.2, -8.5, 3.6, 17, 1.8, '#2a2e35');
}

/** Hides the sheathed blade of the katana, so it follows the same curve */
function scabbard(g: Ctx): void {
  g.beginPath(); g.moveTo(13, -3.6); g.quadraticCurveTo(46, -6.6, 78, 0.6); g.lineTo(77, 4.8); g.quadraticCurveTo(44, 2.4, 13, 3.6); g.closePath();
  g.fillStyle = '#5b1f2c'; g.fill(); g.lineWidth = 1.6; g.strokeStyle = 'rgba(8,8,12,.85)'; g.stroke();
  rr(g, 13, -3.8, 4, 7.6, 1, '#d8b04a', undefined, 1); rr(g, 28, -4.6, 3, 7.4, 1, '#c9ced8', undefined, 0.9);
}

const CHARACTER_ART: Partial<Record<CharacterId, CharacterArt>> = {
  survivor: { build: [14, 15, 8], head: (g) => { face(g); rr(g, -1.5, -8.8, 4, 17.6, 1.5, '#e7e9ee', undefined, 1.1); eyes(g); } },
  // Slim, with a headband whose ends fly behind
  acrobat: { build: [11.5, 12, 0], head: (g) => {
    for (const s of [-1, 1]) { g.save(); g.translate(-6, s * 2); g.rotate(-s * 0.3); rr(g, -13, -1.8, 13, 3.6, 1.6, '#ff4fa0', undefined, 1); g.restore(); }
    face(g, '#1d1410'); rr(g, -2.5, -9, 5, 18, 2, '#ff4fa0', undefined, 1.1); eyes(g);
  } },
  // Broad, with steel shoulder plates and a helmet with a visor
  tank: { build: [19, 19, 10], head: (g) => {
    for (const y of [-20, 11]) { rr(g, -9, y, 14, 9, 3.5, '#8a96a8'); circle(g, -2, y + 4.5, 1.8, '#dfe6f0', 0.8); }
    circle(g, 0, 0, 10.5, shade(g, 14, '#b9c4d4', '#596375'), 1.7); rr(g, 4, -7, 4.5, 14, 2, '#1c222c', undefined, 1);
  } },
  // Slim and dark: a sword across the back, a hood with a slit for the eyes and the long ends of a red band
  ninja: { build: [11, 12, 0], head: (g) => {
    g.save(); g.rotate(0.75); rr(g, -17, -2, 27, 4, 1.5, '#1b1e28', undefined, 1.1); rr(g, -23, -1.6, 7, 3.2, 1, '#b9c3cf', undefined, 0.9); g.restore();
    for (const s of [-1, 1]) { g.save(); g.translate(-7, s * 1.5); g.rotate(-s * 0.36); rr(g, -15, -1.6, 15, 3.2, 1.4, '#e0344a', undefined, 0.9); g.restore(); }
    circle(g, -0.5, 0, 9.6, shade(g, 13, '#3d4560', '#141722'), 1.7);
    rr(g, 2.6, -6.6, 5.2, 13.2, 2.4, '#eebf98', undefined, 1.1); eyes(g);
    rr(g, -2.4, -9.2, 3.4, 18.4, 1.6, '#e0344a', undefined, 0.9); circle(g, -7.5, 0, 2.3, '#e0344a', 0.9);
  } },
  // Cap with a long brim and a belt of cartridges across the back
  gunner: { build: [14, 15, 0], head: (g) => {
    for (let i = 0; i < 6; i++) rr(g, -12 + i * 1.5, -14 + i * 5, 5.5, 3.4, 1, '#e0b04a', undefined, 0.9);
    face(g); eyes(g); rr(g, 5, -6.5, 9, 13, 3, '#8f2f2a', undefined, 1.2); circle(g, -0.5, 0, 8.8, shade(g, 11, '#c9483d', '#7c241f'), 1.4);
  } },
  // Yellow hard hat and a tool pack with an antenna
  engineer: { build: [14, 15, 0], head: (g) => {
    rr(g, -20, -9, 11, 18, 3, '#4f5865'); rr(g, -18, -5.5, 3, 11, 1, '#ff9d3a', '', 0);
    g.strokeStyle = '#c9d2de'; g.lineWidth = 1.4; g.beginPath(); g.moveTo(-18, -8); g.lineTo(-24, -17); g.stroke(); circle(g, -24, -17, 2, '#ff5a3a', 1);
    face(g); eyes(g); circle(g, -0.5, 0, 9.6, shade(g, 13, '#ffe36b', '#d99a14'), 1.5); rr(g, -8, -1.6, 15, 3.2, 1.5, '#fff0a8', '', 0);
  } },
};

/** Drawn bright, so that it can be tinted in the player's colour. Arms and hands are sprites of their own. */
function playerBody(g: Ctx, [half, depth, pack]: CharacterArt['build']): void {
  rr(g, 6 - depth, -half, depth, half * 2, 7, shade(g, half + 3, '#ffffff', '#a9b0bd'));
  if (pack) rr(g, 2.5 - depth, -pack, 7, pack * 2, 3, '#8d95a3');
  g.fillStyle = 'rgba(0,0,0,.18)'; g.fillRect(-4, 1 - half, 2, half * 2 - 2);
}

function radial(g: Ctx, r: number, stops: [number, string][]): void {
  const gr = g.createRadialGradient(0, 0, 0, 0, 0, r);
  for (const [o, c] of stops) gr.addColorStop(o, c);
  g.fillStyle = gr;
  g.fillRect(-r, -r, r * 2, r * 2);
}

function blob(g: Ctx, seed: number, r: number, fill: string): void {
  const rnd = (n: number) => { const v = Math.sin(seed * 91.7 + n * 47.3) * 43758.5; return v - Math.floor(v); };
  g.fillStyle = fill;
  g.beginPath();
  for (let i = 0; i <= 12; i++) {
    const a = (i / 12) * Math.PI * 2, d = r * (0.45 + 0.4 * rnd(i % 12));
    if (i) g.lineTo(Math.cos(a) * d, Math.sin(a) * d); else g.moveTo(Math.cos(a) * d, Math.sin(a) * d);
  }
  g.fill();
  for (let i = 0; i < 7; i++) { const a = rnd(i + 20) * 6.28, d = r * (0.55 + 0.42 * rnd(i + 30)); circle(g, Math.cos(a) * d, Math.sin(a) * d, r * (0.04 + 0.1 * rnd(i + 40)), fill); }
}

/** Brightness of a trail along its length (0 = at the weapon, 1 = its end) and across it (0 = towards the grip, 1 = at the tip) */
const TRAILS: Record<TrailLook, [along: (u: number) => number, across: (v: number) => number]> = {
  // A thick piece of wood pushes the air aside: broad and soft
  bat: [(u) => (1 - u) ** 1.3, (v) => Math.sin(Math.PI * v ** 1.25) ** 1.2 * 0.8],
  // Short and hard, with a sharp outer edge
  machete: [(u) => 1 - u, (v) => 0.55 * v ** 2.5 + (v > 0.86 ? 0.45 : 0)],
  // Dull and heavy, as wide as the head
  smear: [(u) => (1 - u) ** 0.8, (v) => Math.min(1, v * 4, (1 - v) * 4) * (0.8 + 0.2 * Math.sin(v * 25))],
  // Hard front, dust behind. Along is from one side to the other here.
  wave: [(u) => Math.min(1, Math.sin(Math.PI * u) * 3) * (0.72 + 0.28 * Math.sin(u * 47) * Math.sin(u * 19)), (v) => (v > 0.95 ? (1 - v) * 20 : v ** 3)],
  // Blurred teeth
  saw: [(u) => (1 - u) ** 1.5, (v) => Math.min(v * 3, (1 - v) * 8, 1) * (0.75 + 0.25 * Math.sin(v * 70))],
  // A broad sheet of light with a hard edge
  sword: [(u) => (1 - u) ** 1.1, (v) => 0.4 * v ** 1.6 + 0.6 * Math.exp(-(((v - 0.93) / 0.06) ** 2))],
  // Two blunt lines: the face and the claw of the head
  hammer: [(u) => (1 - u) ** 1.2, (v) => 0.75 * Math.exp(-(((v - 0.82) / 0.13) ** 2)) + 0.4 * Math.exp(-(((v - 0.35) / 0.1) ** 2))],
  // Flickering, torn at the end
  torch: [(u) => (1 - u) ** 0.9 * (0.75 + 0.25 * Math.sin(u * 31) * Math.sin(u * 13 + 1)), (v) => Math.sin(Math.PI * Math.min(1, v * 0.97)) ** 1.3],
  // Four scratches in the air
  claws: [(u) => (1 - u) ** 0.8, (v) => [0.3, 0.52, 0.73, 0.94].reduce((a, c) => a + Math.exp(-(((v - c) / 0.035) ** 2)), 0) + 0.12 * v],
  // The whole width of the blade, brighter towards its edge on the inside, because that is where it reaps
  scythe: [(u) => (1 - u) ** 1.2, (v) => (0.35 + 0.5 * (1 - v)) * Math.min(1, v * 9, (1 - v) * 14) + 0.7 * Math.exp(-(((v - 0.93) / 0.03) ** 2))],
  // Hardly more than the line that the tip draws
  katana: [(u) => (1 - u) ** 0.7, (v) => Math.exp(-(((v - 0.94) / 0.035) ** 2)) + 0.16 * v ** 4 * Math.min(1, (1 - v) * 20)],
};
function streak(g: Ctx, along: (u: number) => number, across: (v: number) => number): void {
  for (let y = 0; y < 64; y++) {
    const gr = g.createLinearGradient(-32, 0, 32, 0), a = Math.max(0, across((y + 0.5) / 64));
    // The new end is soft as well, because it stays behind when the weapon moves on
    for (let k = 0; k <= 32; k++) gr.addColorStop(k / 32, `rgba(255,255,255,${Math.min(1, a * Math.max(0, along(k / 32)) * Math.min(1, k / 4)).toFixed(3)})`);
    g.fillStyle = gr;
    g.fillRect(-32, -16 + y / 2, 64, 0.5);
  }
}

function crack(g: Ctx): void {
  const rnd = (n: number) => { const v = Math.sin(n * 91.7) * 43758.5; return v - Math.floor(v); };
  radial(g, 30, [[0, 'rgba(0,0,0,.7)'], [1, 'rgba(0,0,0,0)']]);
  g.strokeStyle = 'rgba(0,0,0,.85)';
  g.lineCap = 'round';
  for (let i = 0; i < 9; i++) {
    let a = (i / 9) * Math.PI * 2 + rnd(i) * 0.5, x = Math.cos(a) * 5, y = Math.sin(a) * 5;
    const n = 3 + Math.floor(rnd(i + 20) * 3);
    for (let k = 0; k < n; k++) {
      g.lineWidth = 2.2 * (1 - k / n) + 0.4;
      g.beginPath(); g.moveTo(x, y);
      a += (rnd(i * 7 + k) - 0.5) * 1.3; x += Math.cos(a) * 8; y += Math.sin(a) * 8;
      g.lineTo(x, y); g.stroke();
    }
  }
}

/** No side of a texture may be longer than this, on some phones it does not exist at all then */
export const LONGEST = 4096;

/** As wide as possible and only as high as it has to be: 4 bytes of graphics memory for every pixel */
export function buildAtlas(): Atlas {
  const canvas = document.createElement('canvas'), { source } = Texture.from(canvas);
  const pictures: { w: number; h: number; ox: number; oy: number; draw: (g: Ctx) => void; tex: Texture }[] = [];
  /** Reserves w×h world units with the origin at (ox, oy). All of them are placed and drawn at the end, when their sizes are known. */
  const add = (w: number, h: number, draw: (g: Ctx) => void, ox = w / 2, oy = h / 2): Texture => {
    const pw = Math.ceil(w * S), ph = Math.ceil(h * S), tex = new Texture({ source, frame: new Rectangle(0, 0, pw, ph) });
    pictures.push({ w: pw, h: ph, ox, oy, draw, tex });
    return tex;
  };

  const zombies = ZOMBIES.map((_, type) => {
    const size = SIDE[type] ?? 58, own = OWN[type];
    return [0, 1, 2, 3].map((ph) => add(size, size, (c) => (own ? own(c, ph) : zombie(c, type, ph))));
  });
  const kits = ALL_LOOKS, weaponArt = Object.assign({}, WEAPON_ART, ...kits.map((k) => k.weapons)) as Record<WeaponId, (g: Ctx) => void>;
  const extra: Record<string, Texture> = {};
  for (const k of [...kits, ...LEVEL_LOOKS]) for (const [name, [w, h, draw]] of Object.entries(k.textures ?? {})) extra[name] = add(w, h, draw);
  const weapons = {} as Record<WeaponId, Texture>;
  for (const id of Object.keys(WEAPONS) as WeaponId[]) weapons[id] = add(WEAPON_W, WEAPON_H, weaponArt[id], GRIP, WEAPON_H / 2);
  const forms: Atlas['forms'] = {};
  for (const { weapons: levels = {} } of LEVEL_LOOKS)
    for (const [id, looks] of Object.entries(levels)) forms[id as WeaponId] = [undefined, ...looks.map(({ art }) => art && add(WEAPON_W, WEAPON_H, art, GRIP, WEAPON_H / 2))];

  const gear: Atlas['gear'] = {};
  for (const { weapons: levels = {} } of LEVEL_LOOKS)
    for (const [id, looks] of Object.entries(levels)) looks.forEach((l, i) => { for (const [form, look] of [l, l.or].entries()) if (look?.gear) (gear[id as WeaponId] ??= [])[i + 1 + 4 * form] = add(WEAPON_W, WEAPON_H, look.gear, GRIP, WEAPON_H / 2); });

  const characters = {} as Atlas['characters'];
  for (const id of Object.keys(CHARACTERS) as CharacterId[]) {
    const art = (KIT_LOOKS[id]?.character ?? CHARACTER_ART[id])!;
    characters[id] = { body: add(50, 44, (c) => playerBody(c, art.build)), head: add(52, 44, art.head), shoulder: art.build[0] - 3 };
  }

  const atlas: Atlas = {
    zombies, weapons, forms, gear, characters, extra,
    // The dashes of the chain repeat after 5 units
    saw: [0, 1.7, 3.4].map((run) => add(WEAPON_W, WEAPON_H, (c) => saw(c, run), GRIP, WEAPON_H / 2)),
    scabbard: add(WEAPON_W, WEAPON_H, scabbard, GRIP, WEAPON_H / 2),
    hammer: add(20, 28, (c) => { rr(c, -7.5, -12, 15, 24, 2.5, '#707b89'); rr(c, -4.5, -9, 4, 18, 1, '#a7b2c0', '', 0); rr(c, 1.5, -2.5, 5, 5, 1, '#59626e', undefined, 0.9); }),
    arm: add(ARM + 8, 10, (c) => rr(c, -3.2, -3.3, ARM + 6.4, 6.6, 3.3, '#d9dde4'), 4, 5),
    hand: add(10, 10, (c) => circle(c, 0, 0, 3.3, '#e8b48a', 1.3)),
    foot: add(16, 10, (c) => rr(c, -6, -3.4, 12, 6.8, 3, '#2b2f3a')),
    dot: add(12, 12, (c) => circle(c, 0, 0, 4.5, '#fff')),
    glow: add(128, 128, (c) => radial(c, 64, [[0, 'rgba(255,255,255,1)'], [0.2, 'rgba(255,255,255,.62)'], [0.5, 'rgba(255,255,255,.18)'], [1, 'rgba(255,255,255,0)']])),
    smoke: add(64, 64, (c) => { for (let i = 0; i < 7; i++) { c.save(); c.translate(Math.cos(i * 2.4) * 10, Math.sin(i * 2.4) * 10); radial(c, 20, [[0, 'rgba(255,255,255,.34)'], [1, 'rgba(255,255,255,0)']]); c.restore(); } }),
    blood: [1, 2, 3, 4, 5].map((n) => add(48, 48, (c) => blob(c, n, 22, '#fff'))),
    gib: [
      add(16, 12, (c) => { rr(c, -6, -2.6, 12, 5.2, 2.4, '#8aa262'); circle(c, -5.5, 0, 2.4, '#8d1414'); }),
      add(14, 14, (c) => { blob(c, 9, 6.5, '#8d1414'); circle(c, 0, 0, 2.4, '#c23a33'); }),
      add(14, 8, (c) => rr(c, -5, -1.4, 10, 2.8, 1.4, '#e6dcc3', undefined, 1)),
    ],
    shell: add(8, 5, (c) => rr(c, -2.6, -1.2, 5.2, 2.4, 0.6, '#e0b04a', undefined, 0.7)),
    coin: add(16, 16, (c) => { circle(c, 0, 0, 5.6, shade(c, 6, '#ffe98a', '#d9971f'), 1.4); rr(c, -1.1, -2.9, 2.2, 5.8, 0.6, '#a86c10', '', 0); }),
    bullet: add(40, 8, (c) => { const gr = c.createLinearGradient(-19, 0, 19, 0); gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(1, '#fff'); c.fillStyle = gr; c.beginPath(); c.roundRect(-19, -1.7, 38, 3.4, 1.7); c.fill(); }),
    shadow: add(64, 64, (c) => radial(c, 32, [[0, 'rgba(0,0,0,.62)'], [0.55, 'rgba(0,0,0,.42)'], [1, 'rgba(0,0,0,0)']])),
    barrel: add(40, 40, (c) => { circle(c, 0, 0, 14, shade(c, 16, '#e2513c', '#8f1f16'), 2); circle(c, 0, 0, 9.5, '#b8301f', 1.3); circle(c, 5, -4, 2.2, '#2a0b08'); c.fillStyle = '#ffd34a'; c.beginPath(); c.moveTo(-5, 5); c.lineTo(-1, -3); c.lineTo(3, 5); c.fill(); }),
    turretBase: add(44, 44, (c) => { for (let i = 0; i < 3; i++) { c.save(); c.rotate(i * 2.094 + 0.5); rr(c, 4, -3, 15, 6, 2, '#4a525e'); c.restore(); } circle(c, 0, 0, 10, '#69737f', 1.8); }),
    turretGun: add(56, 24, (c) => { rr(c, -9, -7, 19, 14, 4, '#d2a53a'); rr(c, 8, -5, 17, 3.4, 1, '#3a414c'); rr(c, 8, 1.6, 17, 3.4, 1, '#3a414c'); }),
    grenade: add(18, 18, (c) => { circle(c, 0, 0, 5.8, shade(c, 7, '#7d9050', '#45522a'), 1.4); rr(c, 2, -2, 6, 4, 1, '#b5bcc6', undefined, 1); }),
    // Point to the right, spinning around the middle
    knife: add(24, 10, (c) => {
      rr(c, -10, -2, 8, 4, 1.2, '#4a2f1d', undefined, 1);
      c.beginPath(); c.moveTo(-2, -3); c.lineTo(5, -2.6); c.lineTo(11, 0); c.lineTo(5, 2.6); c.lineTo(-2, 3); c.closePath(); c.fillStyle = '#dfe8f5'; c.fill(); c.lineWidth = 1; c.strokeStyle = '#14181d'; c.stroke();
    }),
    // White, so that it can be tinted
    feather: add(22, 12, (c) => {
      c.beginPath(); c.moveTo(-9, 0); c.quadraticCurveTo(0, -7, 9, -1); c.quadraticCurveTo(1, 5, -9, 0); c.fillStyle = '#fff'; c.fill();
      c.beginPath(); c.moveTo(-10, 1); c.lineTo(7, -0.8); c.lineWidth = 1; c.strokeStyle = 'rgba(0,0,0,.35)'; c.stroke();
    }),
    ring: add(128, 128, (c) => { c.lineWidth = 6; c.strokeStyle = 'rgba(255,255,255,.9)'; c.beginPath(); c.arc(0, 0, 57, 0, 7); c.stroke(); c.lineWidth = 14; c.strokeStyle = 'rgba(255,255,255,.2)'; c.beginPath(); c.arc(0, 0, 51, 0, 7); c.stroke(); }),
    slash: add(110, 110, (c) => {
      for (let i = 0; i < 16; i++) { c.beginPath(); c.arc(0, 0, 50 - i * 1.5, -1 + i * 0.02, 1 - i * 0.02); c.lineWidth = 2; c.strokeStyle = `rgba(255,255,255,${0.55 * (1 - i / 16)})`; c.stroke(); }
    }),
    trails: Object.fromEntries(Object.entries(TRAILS).map(([look, [along, across]]) => [look, add(64, 32, (c) => streak(c, along, across))])) as Record<TrailLook, Texture>,
    cut: add(92, 6, (c) => { const gr = c.createLinearGradient(-45, 0, 45, 0); gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.5, '#fff'); gr.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = gr; c.beginPath(); c.moveTo(-45, 0); c.quadraticCurveTo(0, -3, 45, 0); c.quadraticCurveTo(0, 3, -45, 0); c.fill(); }),
    crack: add(96, 96, crack),
    eyes: add(12, 20, (c) => { for (const s of [-1, 1]) { c.save(); c.translate(0, s * 4); radial(c, 5, [[0, 'rgba(255,255,255,1)'], [0.35, 'rgba(255,255,255,.55)'], [1, 'rgba(255,255,255,0)']]); c.restore(); } }),
    crater: add(128, 128, (c) => { radial(c, 60, [[0, 'rgba(0,0,0,.75)'], [0.5, 'rgba(0,0,0,.45)'], [1, 'rgba(0,0,0,0)']]); }),
  };
  const { at, height } = pack(pictures, LONGEST);
  if (height > LONGEST) throw new Error('Graphics atlas is full');
  pictures.forEach(({ tex }, i) => { tex.frame.x = at[i]!.x; tex.frame.y = at[i]!.y; });
  // Tells all of them how big the whole is, and empties the canvas
  source.resize(LONGEST, height);
  const g = canvas.getContext('2d')!;
  pictures.forEach(({ w, h, ox, oy, draw }, i) => {
    const { x, y } = at[i]!;
    g.save();
    g.beginPath(); g.rect(x, y, w, h); g.clip();
    g.translate(x + ox * S, y + oy * S);
    g.scale(S, S);
    draw(g);
    g.restore();
  });
  source.update();
  return atlas;
}

/** Flashlight cone, points right, origin at the middle of the left edge. */
export function buildCone(): Texture {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 512;
  const g = c.getContext('2d')!, img = g.createImageData(512, 512);
  for (let y = 0; y < 512; y++)
    for (let x = 0; x < 512; x++) {
      const d = Math.hypot(x, y - 256) / 512, a = Math.abs(Math.atan2(y - 256, x));
      const v = Math.max(0, 1 - d) ** 1.25 * Math.max(0, 1 - (a / 0.47) ** 2) * Math.min(1, d * 9);
      const i = (y * 512 + x) * 4;
      img.data[i] = img.data[i + 1] = img.data[i + 2] = 255;
      img.data[i + 3] = v * 255;
    }
  g.putImageData(img, 0, 0);
  return Texture.from(c);
}
