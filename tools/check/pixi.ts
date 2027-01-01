/**
 * Stands in for pixi.js while tools/check/ looks at the game: it keeps where everything is, and draws nothing. Only what src/render/ uses.
 * Something missing here is an error when the adapter is put together or in the first picture, never a thing that is quietly not looked at.
 */
class Point {
  constructor(public x = 0, public y = x) {}
  set(x: number, y = x): void { this.x = x; this.y = y; }
  copyFrom(p: { x: number; y: number }): void { this.x = p.x; this.y = p.y; }
}

export class Container {
  readonly position = new Point();
  readonly scale = new Point(1);
  rotation = 0; alpha = 1; visible = true; zIndex = 0; tint = 0xffffff; blendMode = 'normal';
  parent: Container | null = null;
  readonly children: Container[] = [];
  get x(): number { return this.position.x; }
  set x(v: number) { this.position.x = v; }
  get y(): number { return this.position.y; }
  set y(v: number) { this.position.y = v; }
  addChild<T extends Container>(...all: [T, ...Container[]]): T { for (const c of all) this.put(c, this.children.length); return all[0]; }
  addChildAt<T extends Container>(c: T, at: number): T { this.put(c, at); return c; }
  private put(c: Container, at: number): void { c.parent?.removeChild(c); this.children.splice(at, 0, c); c.parent = this; }
  removeChild(...all: Container[]): void { for (const c of all) { const i = this.children.indexOf(c); if (i >= 0) { this.children.splice(i, 1); c.parent = null; } } }
  removeChildren(): Container[] { for (const c of this.children) c.parent = null; return this.children.splice(0); }
  destroy(_?: unknown): void { this.parent?.removeChild(this); }
}

export class Rectangle { constructor(public x = 0, public y = 0, public width = 0, public height = 0) {} }
class Source { constructor(public width = 0, public height = 0) {} resize(w: number, h: number): void { this.width = w; this.height = h; } update(): void {} }
export class Texture {
  static readonly EMPTY = new Texture();
  static readonly WHITE = new Texture({ source: new Source(1, 1) });
  static from({ width, height }: { width: number; height: number }): Texture { return new Texture({ source: new Source(width, height) }); }
  readonly source: Source;
  readonly frame: Rectangle;
  constructor({ source = new Source(), frame = new Rectangle(0, 0, source.width, source.height) }: { source?: Source; frame?: Rectangle; dynamic?: boolean } = {}) { this.source = source; this.frame = frame; }
  get width(): number { return this.frame.width; }
  get height(): number { return this.frame.height; }
  update(): void {}
  destroy(_?: boolean): void {}
}
export class RenderTexture extends Texture {
  static create({ width, height }: { width: number; height: number; dynamic?: boolean }): RenderTexture { return new RenderTexture({ source: new Source(width, height) }); }
  resize(w: number, h: number): void { this.frame.width = w; this.frame.height = h; }
}

export class Sprite extends Container {
  readonly anchor = new Point();
  constructor(public texture: Texture = Texture.EMPTY) { super(); }
  setSize(w: number, h = w): void { this.scale.set(w / (this.texture.width || 1), h / (this.texture.height || 1)); }
}
export class TextStyle { constructor(readonly options: unknown) {} }
export class BitmapText extends Container {
  readonly anchor = new Point();
  text: string;
  constructor({ text, anchor = 0 }: { text: string; style?: unknown; anchor?: number }) { super(); this.text = text; this.anchor.set(anchor); }
}
/** Lines and circles are not looked at, only whether they are somewhere at all */
export class Graphics extends Container {
  strokes = 0;
  lost = false;
  private take(all: readonly unknown[]): this { this.strokes++; for (const v of all) if (typeof v === 'number' && !Number.isFinite(v)) this.lost = true; return this; }
  clear(): this { this.strokes = 0; this.lost = false; return this; }
  circle(...all: number[]): this { return this.take(all); }
  ellipse(...all: number[]): this { return this.take(all); }
  rect(...all: number[]): this { return this.take(all); }
  roundRect(...all: number[]): this { return this.take(all); }
  moveTo(...all: number[]): this { return this.take(all); }
  lineTo(...all: number[]): this { return this.take(all); }
  arc(...all: (number | boolean)[]): this { return this.take(all); }
  quadraticCurveTo(...all: number[]): this { return this.take(all); }
  bezierCurveTo(...all: number[]): this { return this.take(all); }
  poly(points: number[], ..._: unknown[]): this { return this.take(points); }
  closePath(): this { return this; }
  fill(_?: unknown): this { return this; }
  stroke(_?: unknown): this { return this; }
}
export class MeshGeometry { constructor(readonly made: unknown) {} getBuffer(_: string): { update(): void } { return { update() {} }; } destroy(_?: boolean): void {} }
export class Mesh<G = MeshGeometry> extends Container {
  readonly geometry: G;
  texture: Texture;
  constructor({ geometry, texture }: { geometry: G; texture: Texture }) { super(); this.geometry = geometry; this.texture = texture; }
}
export class Particle {
  texture: Texture;
  x = 0; y = 0; rotation = 0; scaleX = 1; scaleY = 1; tint = 0xffffff; alpha = 1; anchorX = 0; anchorY = 0;
  constructor({ texture }: { texture: Texture }) { this.texture = texture; }
}
export class ParticleContainer extends Container { readonly particleChildren: Particle[] = []; constructor(_?: unknown) { super(); } update(): void {} }

export class Application {
  readonly stage = new Container();
  readonly canvas = { width: 0, height: 0 };
  readonly screen = new Rectangle(0, 0, window.innerWidth, window.innerHeight);
  readonly renderer = { name: 'nobody draws', render(_: unknown) {}, texture: { initSource(_: unknown) {} }, resize: (w: number, h: number) => { this.screen.width = w; this.screen.height = h; } };
  async init(_: unknown): Promise<void> {}
}
