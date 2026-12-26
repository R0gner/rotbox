/** Enemies that are not built like the other zombies in atlas.ts, from above and looking to the right. phase: 0..3 of a step */
import { circle, rr, shade, type Ctx } from './draw';

export function oval(g: Ctx, x: number, y: number, rx: number, ry: number, a: number, fill: string | CanvasGradient, line = '', width = 0): void {
  g.beginPath(); g.ellipse(x, y, rx, ry, a, 0, 7); g.fillStyle = fill; g.fill();
  if (width) { g.lineWidth = width; g.strokeStyle = line; g.stroke(); }
}

/** The Brood Mother: a small head and long thin arms in front of a huge bag full of eggs */
export function mother(g: Ctx, phase: number): void {
  const swing = Math.sin((phase / 4) * Math.PI * 2), ink = 'rgba(8,8,12,.85)';
  for (const s of [-1, 1]) for (const [n, x] of [16, 0, -20].entries()) {
    g.save(); g.translate(x, s * 30); g.rotate(s * (0.75 + n * 0.42) + swing * s * (n % 2 ? 0.12 : -0.12));
    rr(g, 0, -4, 25, 8, 4, '#8d4a57'); circle(g, 25, 0, 4.6, '#d98f92', 1.4);
    g.restore();
  }
  // The bag, a little to one side with every step
  g.save(); g.translate(-15, swing * 1.6);
  oval(g, 0, 0, 43, 41 + swing, 0, shade(g, 48, '#f0b9b4', '#8c4453'), ink, 2.2);
  for (const [x, y, r, a] of [[-19, -17, 10, 0.4], [3, -23, 9, -0.3], [-25, 7, 10.5, -0.2], [-5, 1, 12, 0.7], [-10, 24, 9.5, 0.1], [14, 18, 9, -0.6], [17, -7, 8, 0.3]] as const) {
    oval(g, x, y, r + 3, r * 0.76 + 3, a, 'rgba(90,24,44,.35)');
    oval(g, x, y, r, r * 0.76, a, '#4fd9c4', 'rgba(20,66,66,.8)', 1.4);
    oval(g, x - r * 0.3, y - r * 0.26, r * 0.34, r * 0.2, a, '#dcfff6');
  }
  g.lineWidth = 1.6; g.strokeStyle = 'rgba(122,40,62,.75)';
  for (const [a, b, c, d] of [[-40, -8, -14, -12], [-34, 20, -16, 12], [2, -38, 6, -10], [4, 38, 4, 12], [32, -20, 22, -16]] as const) { g.beginPath(); g.moveTo(a, b); g.quadraticCurveTo((a + c) / 2 + 5, (b + d) / 2 - 5, c, d); g.stroke(); }
  oval(g, -16, -31, 11, 3.6, -0.5, 'rgba(255,255,255,.4)');
  g.restore();
  // Arms reach forward
  for (const s of [-1, 1]) {
    g.save(); g.translate(22, s * 17); g.rotate(-s * (0.2 + 0.07 * swing));
    rr(g, -4, -4, 21, 8, 4, '#4a2f3c'); rr(g, 13, -3.2, 22 + s * swing * 3, 6.4, 3, '#b06a72');
    for (const k of [-1, 0, 1]) { g.save(); g.translate(34 + s * swing * 3, k * 2.6); g.rotate(k * 0.4); rr(g, 0, -1.3, 8, 2.6, 1.2, '#e6d9c8', ink, 1); g.restore(); }
    g.restore();
  }
  // A torn dress, and the box head with a bun
  rr(g, 13, -19, 18, 38, 8, shade(g, 34, '#6a4656', '#2f1f2a'));
  g.save(); g.translate(27, 0); g.rotate(swing * 0.07);
  rr(g, -13, -13, 26, 26, 6, shade(g, 20, '#edb7ae', '#96505c'));
  g.fillStyle = '#2b1820'; g.beginPath(); g.roundRect(-12.2, -12.2, 13, 24.4, 5); g.fill();
  circle(g, -12, 0, 7.5, '#3c2230', 1.6);
  for (const s of [-1, 1]) { circle(g, 7, s * 6, 3.4, '#1a0d08'); circle(g, 7.8, s * 6, 2.1, '#7dffe8'); }
  g.restore();
}

/** A hatchling: a box head that is nearly all of it, with a bit of shell still on top */
export function young(g: Ctx, phase: number): void {
  const swing = Math.sin((phase / 4) * Math.PI * 2);
  for (const s of [-1, 1]) { rr(g, -8 + s * swing * 4, s * 5 - 2, 9, 4, 2, '#8d4a57', undefined, 1.2); g.save(); g.translate(3, s * 6); g.rotate(-s * 0.2); rr(g, 0, -1.8, 9 + s * swing * 2, 3.6, 1.8, '#d98f92', undefined, 1.2); g.restore(); }
  rr(g, -8, -8, 16, 16, 4.5, shade(g, 13, '#f6c5bd', '#a45866'), undefined, 1.6);
  g.beginPath(); g.moveTo(-8.6, -8.4); g.lineTo(0.5, -8.4); g.lineTo(-2.4, -5); g.lineTo(1.6, -2); g.lineTo(-2, 1.4); g.lineTo(1.2, 5); g.lineTo(-1, 8.4); g.lineTo(-8.6, 8.4); g.closePath();
  g.fillStyle = '#c9fff3'; g.fill(); g.lineWidth = 1.4; g.strokeStyle = 'rgba(20,66,66,.9)'; g.stroke();
  for (const s of [-1, 1]) { circle(g, 4.6, s * 3.7, 2.7, '#1a0d08'); circle(g, 5.2, s * 3.7, 1.6, '#7dffe8'); }
}
