/** Looks at the picture of src/render/renderer.ts while it is made, and says which things are in it and where. The game does not know. */
import type { Thing } from 'couchgames-check/check';
import type { Container, Sprite, Texture } from 'pixi.js';
import type { Batch, PlayerView, Renderer } from '../../src/render/renderer';
import { S } from '../../src/render/draw';
import { grown } from '../../src/render/melee';
import { Z_EGG, isBoss, unit } from '../../src/sim/content';
import type { Sim } from '../../src/sim/sim';
import type { Unit, Zone } from '../../src/sim/units';

/** Whom something belongs to that is being drawn right now */
interface Owner { id: string; kind: string }
/** The private parts of the renderer that are looked at */
interface Inside {
  below: Container; views: PlayerView[]; cam: { x: number; y: number; zoom: number };
  labels: { text: Container & { text: string } }[];
  fx: unknown[];
  drawBullet(sim: Sim, i: number, x: number, y: number, a: number): void;
  drawUnit(sim: Sim, u: Unit, x: number, y: number): void;
  drawGround(sim: Sim, z: Zone, of: Zone): void;
  stepFx(dt: number): void;
}
/** One thing in the coordinates of the arena */
interface Put { id: string; kind: string; x: number; y: number; size: number; turn: number; opacity: number; text?: string; /** It is a body and not something around it */ body?: boolean; }
/** Lists that are drawn one by one, and what is in them */
export type Listed = 'units' | 'coins' | 'shots' | 'barrels' | 'crates' | 'finds' | 'grenades' | 'clods' | 'trophies' | 'zones';
export const KINDS: Readonly<Record<Listed, string>> = { units: 'structure', coins: 'coin', shots: 'spit', barrels: 'barrel', crates: 'crate', finds: 'find', grenades: 'grenade', clods: 'clod', trophies: 'present', zones: 'ground' };

/** Layers of the picture in which something is */
type Layer = 'zombies' | 'things' | 'fxBatch' | 'glow';
/** What is drawn of a zombie before it is one */
const EGGS: ReadonlySet<string> = new Set(['graveMound', 'broodEgg']);
const ZOMBIES: ReadonlySet<string> = new Set(['zombie', 'boss', 'egg']);
/** Numbers for objects that have none of their own */
class Numbers {
  private readonly all = new WeakMap<object, number>();
  private next = 0;
  of(o: object): number { let n = this.all.get(o); if (n === undefined) this.all.set(o, (n = this.next++)); return n; }
}

export class Lens {
  /** The simulation as the renderer sees it: the same, only that it is noticed whose turn it is */
  readonly sim: Sim;
  private owner: Owner | null = null;
  private listens = true;
  private puts: Put[] = [];
  private times = new Map<string, number>();
  private pieces = 0;
  private readonly names = new Map<Texture, string>();
  private readonly numbers = new Numbers();
  private readonly inside: Inside;

  /** bullet: the number of the bullet at this place of the list, always the same for the same one */
  constructor(private readonly r: Renderer, private readonly real: Sim, bullet: (i: number) => number) {
    this.inside = r as unknown as Inside;
    this.name(r.atlas, '');
    for (const batch of ['zombies', 'things', 'fxBatch', 'glow'] as const) this.listen(r[batch], batch);
    // Shadows and light are never looked at
    r.shadows.put = r.lights.put = () => { this.pieces++; };
    const { inside } = this, bulletOf = inside.drawBullet, unitOf = inside.drawUnit, groundOf = inside.drawGround, effects = inside.stepFx;
    inside.drawBullet = (sim, i, x, y, a) => { this.during({ id: `bullet ${bullet(i)}`, kind: 'bullet' }, () => bulletOf.call(r, sim, i, x, y, a)); };
    // Also those that are gone in the rules and fade
    inside.drawUnit = (sim, u, x, y) => { this.during(this.of('units', u), () => unitOf.call(r, sim, u, x, y)); };
    inside.drawGround = (sim, z, of) => { this.during(this.of('zones', of), () => groundOf.call(r, sim, z, of)); };
    // Sparks, smoke and blood come and go by the hundreds, they are only counted
    inside.stepFx = (dt) => { this.listens = false; try { effects.call(r, dt); } finally { this.listens = true; } };
    this.sim = this.watched();
  }

  /** What the textures are called in the atlas */
  private name(of: object, path: string): void {
    for (const [key, v] of Object.entries(of) as [string, unknown][]) {
      if (!v || typeof v !== 'object') continue;
      const name = path ? `${path}.${key}` : key;
      if ('frame' in v) this.names.set(v as Texture, key.length > 2 ? key : name); else this.name(v, name);
    }
  }
  private during<T>(owner: Owner | null, does: () => T): T {
    const before = this.owner;
    this.owner = owner;
    try { return does(); } finally { this.owner = before; }
  }

  private watched(): Sim {
    const lens = this, { real } = this, own: PropertyDescriptorMap = {};
    // The loop over the zombies begins each of them with where it was in the last step
    own.zpx = { value: new Proxy(real.zpx, { get: (list, i) => { const n = Number(i); lens.owner = lens.zombie(n); return list[n]; } }) };
    for (const list of Object.keys(KINDS) as Listed[]) {
      own[list] = { get: () => { if (list === 'zones' && lens.owner && ZOMBIES.has(lens.owner.kind)) lens.owner = null; return lens.oneByOne(real[list] as object[], (o) => lens.of(list, o)); } };
    }
    own.players = { get: () => {
      const all = real.players.slice();
      all.forEach = (does) => { for (const [i, p] of real.players.entries()) lens.during({ id: `player ${p.id}`, kind: 'player' }, () => does(p, i, all)); };
      return all;
    } };
    return Object.create(real, own) as Sim;
  }
  /** The same list, but whoever goes through it says whose turn it is */
  private oneByOne<T extends object>(list: readonly T[], owner: (o: T) => Owner): T[] {
    const lens = this, all = list.slice();
    all[Symbol.iterator] = function* () {
      const before = lens.owner;
      try { for (const o of list) { lens.owner = owner(o); yield o; } } finally { lens.owner = before; }
    } as () => ArrayIterator<T>;
    return all;
  }
  private zombie(i: number): Owner { const type = this.real.ztype[i]!; return { id: `zombie ${this.real.zid[i]!}`, kind: type === Z_EGG ? 'egg' : isBoss(type) ? 'boss' : 'zombie' }; }
  /** What it is called in the picture */
  idOf(list: Listed, o: object): string { return this.of(list, o).id; }
  private of(list: Listed, o: object): Owner {
    // The same one that has just come down
    if (list === 'crates' && (o as { kind?: unknown }).kind === 'supply') return { id: 'crateSupply', kind: 'crate' };
    const id = (o as { id?: number }).id ?? this.numbers.of(o), what = (o as { kind?: unknown }).kind, name = typeof what === 'string' ? what : KINDS[list];
    const kind = list === 'units' && 'speed' in unit(what as Parameters<typeof unit>[0]) ? 'helper' : KINDS[list];
    return { id: `${name} ${list === 'units' || list === 'coins' || list === 'shots' ? '' : `${list[0]}`}${id}`, kind };
  }

  /** What is put into this layer is looked at and goes no further: nobody draws it here */
  private listen(batch: Batch, name: Layer): void {
    batch.put = (tex, x, y, rot = 0, sx = 1, sy = sx, _tint, alpha = 1) => { this.pieces++; if (this.listens) this.put(name, tex, x, y, rot, sx, sy, Math.min(alpha, batch.most)); };
  }
  /** Everything of one owner is one thing, however many pictures it is made of: where its largest one is, as bright as its brightest */
  private put(batch: Layer, tex: Texture, x: number, y: number, turn: number, sx: number, sy: number, opacity: number): void {
    const { owner } = this, bad = !Number.isFinite(x + y + turn + sx + sy + opacity);
    // A glow around something, and what is around a player besides their body
    if (!bad && ((batch === 'glow' && owner?.kind !== 'bullet') || owner?.kind === 'player')) return;
    let size = Math.max(Math.abs(sx) * tex.frame.width, Math.abs(sy) * tex.frame.height) / S;
    if (bad) { this.puts.push({ id: `lost ${this.pieces}`, kind: 'lost', x, y, size, turn, opacity }); return; }
    if (!size) return;
    if (owner && ZOMBIES.has(owner.kind)) {
      if (batch !== 'zombies' && !EGGS.has(this.names.get(tex)!)) return;
      size /= 2;                                    // half of their pictures is empty
    }
    const id = owner?.id ?? this.numbered(this.names.get(tex) ?? 'something'), last = this.puts.at(-1), body = batch === 'zombies';
    if (last?.id !== id) { this.puts.push({ id, kind: owner?.kind ?? (id === 'crateSupply' ? 'crate' : 'field'), x, y, size, turn, opacity, body }); return; }
    if (body === last.body) last.opacity = Math.max(last.opacity, opacity);
    // A body before what is around it, and only the first one: heads that turn on it come later, like whatever turns on a structure.
    // Of the others the largest picture.
    if (body !== last.body ? body : !body && owner?.kind !== 'structure' && size > last.size) Object.assign(last, { x, y, size, turn, ...(body !== last.body && { opacity, body }) });
  }
  private numbered(name: string): string { const n = this.times.get(name) ?? 0; this.times.set(name, n + 1); return n ? `${name} ${n}` : name; }

  /** Before the picture is made */
  begin(): void { this.puts = []; this.times.clear(); this.owner = null; this.pieces = 0; }

  /** After it */
  things(own: ReadonlySet<number>): Thing[] {
    const { r, inside, puts } = this, { zoom } = inside.cam, { below } = inside, { width, height } = r.app.screen;
    this.people();
    for (const { text } of inside.labels) puts.push({ id: `number ${this.numbers.of(text)}`, kind: 'number', x: text.x, y: text.y, size: text.scale.x * 40, turn: 0, opacity: text.alpha, text: text.text });
    const out: Thing[] = [{ id: 'camera', kind: 'camera', at: [inside.cam.x, inside.cam.y], size: 100 / zoom }];
    for (const p of puts) {
      const x = below.x + p.x * zoom, y = below.y + p.y * zoom, half = (p.size * zoom) / 2;
      const near = (v: number, all: number): number => (v < all / 2 ? Math.min(all / 2, v + half) : Math.max(all / 2, v - half)) / all;
      const stays = p.kind === 'player' && own.has(Number(p.id.slice(7)));
      out.push({ id: p.id, kind: stays ? 'own player' : p.kind, at: [x, y], size: p.size * zoom, ...(p.kind !== 'bullet' && { turn: p.turn }), opacity: p.opacity, ...(p.text !== undefined && { text: p.text }), screen: stays ? [x / width, y / height] : [near(x, width), near(y, height)] });
    }
    return out;
  }
  /** The numbers that are in the picture, or will be */
  said(): string[] { return this.inside.labels.map(({ text }) => `number ${this.numbers.of(text)}`); }
  get counts(): Record<string, number> { return { effects: this.inside.fx.length, pieces: this.pieces }; }

  /** Hands, head and weapons are where they are on the screen, with all that the body does: it walks, turns, rolls and hops */
  private people(): void {
    this.inside.views.forEach((v, i) => {
      if (!v.root.visible) return;
      const { root } = v, cos = Math.cos(root.rotation), sin = Math.sin(root.rotation);
      this.puts.push({ id: `player ${i}`, kind: 'player', x: root.x, y: root.y, size: 30 * Math.max(root.scale.x, root.scale.y), turn: root.rotation, opacity: root.alpha });
      const part = (name: string, kind: string, o: Sprite, there = o.visible): void => {
        if (!there) return;
        // A hand is small, and as quick as the rest of the body
        this.puts.push({ id: `${name} ${i}`, kind, x: root.x + cos * o.x * root.scale.x - sin * o.y * root.scale.y, y: root.y + sin * o.x * root.scale.x + cos * o.y * root.scale.y, size: kind === 'limb' ? 30 : Math.max(Math.abs(o.scale.x) * o.texture.frame.width, Math.abs(o.scale.y) * o.texture.frame.height), turn: root.rotation + o.rotation, opacity: root.alpha });
      };
      part('head', 'limb', v.head);
      part('weapon', 'weapon', v.weapon);
      part('second weapon', 'weapon', v.off);
      // Claws are worn over the hands, which are still there and move below them. The hand of a wire takes the place of the right one.
      const claws = v.motion.weapon === 'claws';
      part('right hand', 'limb', v.arms[0][2], grown(v.motion.weapon) || v.arms[0][2].visible);
      part('left hand', 'limb', v.arms[1][2], claws || v.arms[1][2].visible);
    });
  }
}
