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

/** The Gravedigger: a wide round hat and a long torn coat that trails behind. The shovel is a picture of its own, because it swings. */
export function digger(g: Ctx, phase: number): void {
  const swing = Math.sin((phase / 4) * Math.PI * 2), ink = 'rgba(8,8,12,.88)';
  // The coat, torn into strips at the end
  g.beginPath(); g.moveTo(14, -30); g.bezierCurveTo(-6, -40, -28, -38, -40, -30 + swing * 3);
  for (const [x, y] of [[-62, -27], [-47, -19], [-68, -12], [-50, -4], [-65, 6], [-49, 12], [-66, 21], [-46, 25], [-55, 34]] as const) g.lineTo(x + swing * (y > 0 ? 3 : -3), y);
  g.lineTo(-38, 31 + swing * 3); g.bezierCurveTo(-26, 38, -6, 40, 14, 30); g.closePath();
  g.fillStyle = shade(g, 60, '#5d5a72', '#24222f'); g.fill(); g.lineWidth = 2.4; g.lineJoin = 'round'; g.strokeStyle = ink; g.stroke();
  g.lineWidth = 2; g.strokeStyle = 'rgba(12,12,20,.5)';
  for (const y of [-20, -7, 8, 20]) { g.beginPath(); g.moveTo(-10, y * 0.8); g.quadraticCurveTo(-28, y + swing * 2, -44, y * 1.05); g.stroke(); }
  // Earth sticks to it, and one patch
  for (const [x, y, r] of [[-36, -14, 4], [-30, 18, 5], [-42, 4, 3], [-20, -25, 3.4]] as const) oval(g, x, y, r * 1.3, r, 0.5, 'rgba(122,84,48,.85)');
  g.save(); g.translate(-24, 0); g.rotate(0.2); rr(g, -6, -6, 12, 12, 2, '#7a5a3a', ink, 1.6); g.restore();
  // Broad shoulders and arms that hold something
  for (const s of [-1, 1]) {
    g.save(); g.translate(8, s * 28); g.rotate(-s * (0.42 + 0.06 * swing));
    rr(g, -9, -8, 30, 16, 8, '#45425a'); rr(g, 16, -5.5, 20, 11, 5, '#8fa396'); circle(g, 37, 0, 7, '#b3c6b2', 1.8);
    g.restore();
  }
  // The box head looks out below the hat
  g.save(); g.translate(8, 0); g.rotate(swing * 0.05);
  rr(g, -4, -17, 34, 34, 7, shade(g, 24, '#b6c9b4', '#66796d'));
  for (const s of [-1, 1]) { circle(g, 23, s * 8, 4.6, '#160f0a'); circle(g, 24, s * 8, 2.9, '#ffb648'); }
  oval(g, -4, 0, 27, 31, 0, shade(g, 34, '#4a3c33', '#1f1814'), ink, 2.4);
  oval(g, -7, 0, 16, 18, 0, '#cf9a3e', ink, 1.6);
  oval(g, -8, 0, 14.5, 16.5, 0, shade(g, 20, '#5a493d', '#2a201a'), ink, 1.4);
  oval(g, -14, -9, 7, 3, -0.7, 'rgba(255,255,255,.16)');
  g.restore();
}
