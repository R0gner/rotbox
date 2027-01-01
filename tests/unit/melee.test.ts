import { describe, expect, it } from 'vitest';
import {
  PIECES, advance, attack, attackInterval, createMotion, createTrail, flows, grown, gunPose, hands, isMelee, resetMotion, restPose, size, trail,
  type MeleeId, type Motion, type Pose,
} from '../../src/render/melee';
import { WEAPONS, weaponAt, type WeaponId } from '../../src/sim/content';
import { BTN_PRIMARY, PLAYER_RADIUS, Sim, TICK } from '../../src/sim/sim';

const MELEE = (Object.keys(WEAPONS) as WeaponId[]).filter(isMelee);
/** Weapons with single strikes. The chainsaw just runs. */
const STRIKING = MELEE.filter((id) => id !== 'chainsaw');
/** The hand with a wire only leads the thread, and looks/wires.ts draws how far and how wide that gets: see levels/wires.test.ts */
const SWUNG = STRIKING.filter((id) => WEAPONS[id].cat !== 'wire');
const GUN = gunPose();
/** About the middle of the part that hits */
const LENGTH: Record<MeleeId, number> = { bat: 46, machete: 43, sledge: 68, chainsaw: 52, katana: 75, sword: 64, hammer: 42, torch: 44, claws: 27, scythe: 80, chicken: 45, monowire: 26, twinwire: 26, longwire: 34 };

const ready = (id: WeaponId): Motion => { const m = createMotion(); advance(m, id, 0, GUN); return m; };
const run = (m: Motion, id: WeaponId, seconds: number, dt = 1 / 240) => { for (let t = 0; t < seconds - 1e-9; t += dt) advance(m, id, dt, GUN); };
const tip = (p: Pose, length = 45) => { const k = length * p.len * size(p); return [p.x + Math.cos(p.a) * k, p.y + Math.sin(p.a) * k] as const; };
/** Everything that can be seen of a pose, as places. The angle of a full turn is the same as none. */
const places = (p: Pose): number[] => { const h = [0, 0, 0, 0]; hands(p, h); return [p.x, p.y, ...tip(p), ...h, p.fx + Math.cos(p.fa) * 27, p.fy + Math.sin(p.fa) * 27, p.lean, p.side, p.step, p.twist * 10, p.lift * 10]; };
const apart = (a: number[], b: number[]) => Math.max(...a.map((v, i) => Math.abs(v - b[i]!)));

/** Steps through one attack and collects the angles and distances the trail has reached so far. */
function sweep(id: MeleeId, turn = 0, seconds = 0.1, interval: number = WEAPONS[id].cooldown) {
  const m = ready(id), out = createTrail(), found: { t: number; a: number; r: number }[] = [];
  for (let k = 0; k < turn; k++) { attack(m, id, interval); run(m, id, interval); }
  attack(m, id, interval);
  for (let t = 1 / 500; t <= seconds; t += 1 / 500) {
    if (id === 'chainsaw') attack(m, id, interval);
    advance(m, id, 1 / 500, GUN);
    trail(m, out);
    // The hammer comes from behind, only its shock wave hits
    if (!(out.alpha > 0) || out.look === 'smear') continue;
    for (let i = 0; i <= PIECES; i++) { const x = out.points[i * 4 + 2]!, y = out.points[i * 4 + 3]!; found.push({ t, a: Math.atan2(y, x), r: Math.hypot(x, y) }); }
  }
  return found;
}

describe('melee animations', () => {
  it('there is one for every melee weapon', () => {
    expect(MELEE.toSorted()).toEqual(['bat', 'chainsaw', 'chicken', 'claws', 'hammer', 'katana', 'longwire', 'machete', 'monowire', 'scythe', 'sledge', 'sword', 'torch', 'twinwire']);
    for (const id of MELEE) expect(places(ready(id).pose), id).toEqual(places(restPose(id) as Pose).map((v) => expect.closeTo(v, id === 'chainsaw' ? -0.4 : 6)));
  });

  it('every strike ends exactly in the pose it started from', () => {
    for (const id of STRIKING)
      for (const strikes of [1, 2, 3]) {
        const m = ready(id), before = places(m.pose);
        for (let k = 0; k < strikes; k++) { attack(m, id, WEAPONS[id].cooldown); run(m, id, WEAPONS[id].cooldown); }
        run(m, id, 1);
        expect(apart(places(m.pose), before), `${id} after ${strikes}`).toBeLessThan(1e-6);
      }
  });

  it('the chainsaw comes back to the hip and only shakes there', () => {
    const m = ready('chainsaw'), rest = places(restPose('chainsaw') as Pose);
    for (let t = 0; t < 1; t += 0.07) { attack(m, 'chainsaw', 0.07); run(m, 'chainsaw', 0.07); }
    expect(m.push).toBe(1);
    expect(tip(m.pose)[0]).toBeGreaterThan(tip(restPose('chainsaw') as Pose)[0] + 8);
    run(m, 'chainsaw', 0.6);
    expect(m.push).toBe(0);
    let moved = 0;
    for (let i = 0; i < 100; i++) { advance(m, 'chainsaw', 1 / 60, GUN); const d = apart(places(m.pose), rest); moved = Math.max(moved, d); expect(d).toBeLessThan(1.2); }
    expect(moved).toBeGreaterThan(0.2);
  });

  it('nothing jumps, however attacks follow each other', () => {
    const dt = 1 / 4000;
    for (const id of MELEE)
      for (const interval of [1, 0.6, 0.34, 0.23, 0.15, 0.08, 0.05]) {
        const m = ready(id);
        let last = places(m.pose), worst = 0, next = 0;
        for (let t = 0; t < 1.6; t += dt) {
          // Uneven, so that the next strike begins in every part of the one before
          if (t >= next && t < 1.2) { attack(m, id, interval); next = t + interval * (1 + 0.3 * Math.sin(t * 50)); advance(m, id, 0, GUN); expect(apart(places(m.pose), last)).toBeLessThan(1e-6); }
          advance(m, id, dt, GUN);
          const now = places(m.pose);
          worst = Math.max(worst, apart(now, last));
          last = now;
        }
        expect(worst, `${id} every ${interval} s`).toBeLessThan(5);
      }
  });

  it('nothing jumps when the weapon changes, not even in the middle of a strike', () => {
    const dt = 1 / 2000, all: WeaponId[] = [...MELEE, 'pistol'];
    for (const a of all)
      for (const b of all)
        for (const after of a === b ? [] : [0.02, 0.06, 0.2, 0.5]) {
          const m = ready(a);
          attack(m, a, 0.5);
          run(m, a, after, dt);
          let last = places(m.pose);
          advance(m, b, 0, GUN);
          expect(apart(places(m.pose), last), `${a} to ${b}`).toBeLessThan(1e-6);
          let worst = 0;
          for (let t = 0; t < 0.3; t += dt) { advance(m, b, dt, GUN); const now = places(m.pose); worst = Math.max(worst, apart(now, last)); last = now; }
          expect(worst, `${a} to ${b} after ${after}`).toBeLessThan(5);
          expect(apart(last, places(b === 'pistol' ? GUN : (restPose(b as MeleeId) as Pose)))).toBeLessThan(1.2);
        }
  });

  it('stands still while the game is paused', () => {
    for (const id of MELEE) {
      const m = ready(id), out = createTrail(), before = createTrail();
      attack(m, id, WEAPONS[id].cooldown);
      run(m, id, 0.045);
      const pose = { ...m.pose };
      trail(m, before);
      for (let i = 0; i < 50; i++) expect(advance(m, id, 0, GUN)).toBe(false);
      trail(m, out);
      expect(m.pose).toEqual(pose);
      expect(out).toEqual(before);
    }
  });

  it('starts from the rest pose again after going down', () => {
    for (const id of MELEE) {
      const m = ready(id);
      attack(m, id, 0.5);
      run(m, id, 0.05);
      resetMotion(m);
      advance(m, id, 1 / 60, GUN);
      expect(apart(places(m.pose), places(restPose(id) as Pose)), id).toBeLessThan(1.2);
      const out = createTrail();
      trail(m, out);
      expect(out.alpha).toBe(0);
    }
  });
});

describe('the strike belongs to the hit', () => {
  it('arrives within four frames and is reported once', () => {
    for (const id of STRIKING)
      for (const turn of [0, 1]) {
        const m = ready(id), landed: number[] = [];
        if (turn) { attack(m, id, WEAPONS[id].cooldown); run(m, id, WEAPONS[id].cooldown); }
        attack(m, id, WEAPONS[id].cooldown);
        for (let t = 0.001; t < 1; t += 0.001) if (advance(m, id, 0.001, GUN)) landed.push(t);
        expect(landed, id).toHaveLength(1);
        expect(landed[0], id).toBeLessThan(0.06);
      }
  });

  it('sweeps the real arc within a tenth of a second and not much more than that', () => {
    for (const id of SWUNG)
      for (const turn of [0, 1]) {
        const found = sweep(id, turn), half = WEAPONS[id].arc / 2, angles = found.map((f) => f.a);
        expect(Math.min(...angles), id).toBeLessThan(-half + 0.05);
        expect(Math.max(...angles), id).toBeGreaterThan(half - 0.05);
        expect(Math.max(...angles.map(Math.abs)), id).toBeLessThan(half + 0.35);
      }
    const saw = sweep('chainsaw', 0, 1).map((f) => f.a), half = WEAPONS.chainsaw.arc / 2;
    for (const side of [Math.max(...saw), -Math.min(...saw)]) { expect(side).toBeGreaterThan(half * 0.7); expect(side).toBeLessThan(half + 0.1); }
  });

  it('reaches as far as the weapon hits', () => {
    for (const id of [...SWUNG, 'chainsaw'] as const)
      for (const turn of [0, 1]) {
        const ahead = sweep(id, turn, 0.2).filter((f) => Math.abs(f.a) < 0.12).map((f) => f.r), reach = WEAPONS[id].range + PLAYER_RADIUS;
        expect(Math.max(...ahead) / reach, id).toBeGreaterThan(0.93);
        expect(Math.max(...ahead) / reach, id).toBeLessThan(1.07);
      }
  });

  it('is over before the next attack, also for faster weapons', () => {
    for (const id of ['bat', 'machete', 'sledge', 'sword', 'hammer', 'torch', 'claws', 'scythe', 'chicken', 'monowire', 'twinwire', 'longwire'] as const)
      for (let tier = 1; tier <= 4; tier++)
        for (const faster of [1, 1.3, 2]) {
          const interval = weaponAt(id, tier).cooldown / faster, m = ready(id), rest = places(m.pose);
          if (interval < WEAPONS[id].cooldown / 2.2 || flows(id, interval)) continue; // too fast for the eye, those flow into each other
          for (let k = 0; k < 3; k++) { attack(m, id, interval); run(m, id, interval, 1 / 1000); expect(apart(places(m.pose), rest), `${id} ${tier} x${faster}`).toBeLessThan(1.5); }
        }
  });

  it('does not whip to the other side first when there is no time for the rest pose', () => {
    // Turnings of the hand to the left and right with each strike: the machete goes there with one and back with the next, the chicken goes round
    for (const [id, interval, each] of [['machete', 0.099, 1], ['chicken', 0.212, 2]] as const) {
      const m = ready(id);
      expect(flows(id, interval)).toBe(true);
      expect(flows(id, WEAPONS[id].cooldown), 'as fast as usual it does go back').toBe(false);
      attack(m, id, interval); run(m, id, interval, 1 / 1000);
      let end = m.pose.y, way = 0, turnings = 0;
      for (let k = 0; k < 6; k++) {
        attack(m, id, interval);
        for (let t = 0; t < interval; t += 0.001) {
          advance(m, id, 0.001, GUN);
          const by = m.pose.y - end, back = by * way < 0;
          if (back && Math.abs(by) < 1) continue;
          if (back) turnings++;
          if (by) { end = m.pose.y; way = Math.sign(by); }
        }
      }
      expect(turnings, id).toBeLessThanOrEqual(6 * each);
    }
  });

  it('knows the same time between two attacks as the simulation', () => {
    for (const id of MELEE)
      for (const [tier, attackSpeed, rage] of [[1, 0, 0], [3, 25, 0], [4, -15, 5], [2, 60, 5]] as const) {
        const sim = new Sim(1, 1), p = sim.players[0]!;
        p.weapons[0] = { id, tier };
        p.stats.attackSpeed = attackSpeed;
        p.rage = rage;
        sim.step([{ mx: 0, my: 0, buttons: 0 }]);
        sim.step([{ mx: 0, my: 0, buttons: BTN_PRIMARY }]);
        expect(sim.events.some((e) => e.t === 'swing')).toBe(true);
        expect(Math.abs(p.weaponCd[0] - attackInterval(p, id))).toBeLessThan(TICK + 1e-9);
      }
  });

  it('a thirsty vampire is animated as fast as it strikes', () => {
    const sim = new Sim(1, 1, { characters: ['vampire'] }), p = sim.players[0]!, calm = attackInterval(p, 'claws');
    p.hp = p.stats.maxHp * 0.1;
    expect(attackInterval(p, 'claws')).toBeLessThan(calm * 0.95);
    sim.step([{ mx: 0, my: 0, buttons: 0 }]);
    sim.step([{ mx: 0, my: 0, buttons: BTN_PRIMARY }]);
    expect(Math.abs(p.weaponCd[0] - attackInterval(p, 'claws'))).toBeLessThan(TICK + 1e-9);
  });
});

describe('every weapon moves in its own way', () => {
  /** Where the end of the weapon is during one attack, at the same shares of its time */
  const path = (id: MeleeId) => {
    const m = ready(id), interval = WEAPONS[id].cooldown, end = id === 'chainsaw' ? 0.6 : interval;
    return Array.from({ length: 25 }, () => { if (id !== 'chainsaw' || m.clock < 0.3) { if (m.clock === 0 || id === 'chainsaw') attack(m, id, interval); } run(m, id, end / 25, end / 100); return tip(m.pose, LENGTH[id]); });
  };

  it('no two rest poses and no two ways are alike', () => {
    for (const a of MELEE)
      for (const b of MELEE) {
        if (a >= b) continue;
        const [ax, ay] = tip(restPose(a) as Pose, LENGTH[a]), [bx, by] = tip(restPose(b) as Pose, LENGTH[b]);
        // A hand with a wire holds nothing that points anywhere: at rest it only has to differ from the others that are worn and not held
        const apart = grown(a) && grown(b) ? 8 : 20;
        if (grown(a) === grown(b)) expect(Math.hypot(ax - bx, ay - by), `${a} and ${b} at rest`).toBeGreaterThan(apart);
        const pa = path(a), pb = path(b), mean = pa.reduce((s, [x, y], i) => s + Math.hypot(x - pb[i]![0], y - pb[i]![1]), 0) / pa.length;
        expect(mean, `${a} and ${b} in motion`).toBeGreaterThan(apart);
      }
  });

  it('the bat goes from right to left and round the back, the katana the other way', () => {
    for (const [id, way] of [['bat', -1], ['katana', 1]] as const) {
      const m = ready(id);
      attack(m, id, WEAPONS[id].cooldown);
      advance(m, id, 0, GUN);
      let last = m.pose.a, turned = 0;
      for (let t = 0; t < 1; t += 0.004) { advance(m, id, 0.004, GUN); turned += m.pose.a - last; expect((m.pose.a - last) * way).toBeGreaterThan(-1e-6); last = m.pose.a; }
      expect(turned * way).toBeCloseTo(Math.PI * 2, 3);
    }
  });

  it('the machete takes turns between forehand and backhand, but starts with the forehand', () => {
    const first = (gap: number) => {
      const m = ready('machete'), ways: number[] = [];
      for (let k = 0; k < 4; k++) {
        attack(m, 'machete', 0.23);
        while (!advance(m, 'machete', 0.001, GUN)) { /* until it lands */ }
        const a = m.pose.a;
        run(m, 'machete', 0.004, 0.001);
        ways.push(Math.sign(m.pose.a - a));
        run(m, 'machete', gap);
      }
      return ways;
    };
    expect(first(0.2)).toEqual([-1, 1, -1, 1]);
    expect(first(1)).toEqual([-1, -1, -1, -1]);
  });

  it('the claws strike with both hands in turns, with a shield only with the right one', () => {
    const ways = (busy: boolean) => {
      const m = ready('claws'), out = createTrail(), found: string[] = [];
      for (let k = 0; k < 4; k++) {
        attack(m, 'claws', 0.17, busy);
        while (!advance(m, 'claws', 0.001, GUN)) { /* until it lands */ }
        trail(m, out);
        expect(out.alpha).toBeGreaterThan(0);
        // The hand that is far ahead, and the trail starts there
        const { x, y, fx, fy } = m.pose, near = (hx: number, hy: number) => Math.hypot(out.points[0]! - hx, out.points[1]! - hy) < 8;
        found.push(x > fx ? 'right' : 'left');
        expect(x > fx ? near(x, y) : near(fx, fy)).toBe(true);
        run(m, 'claws', 0.13);
      }
      return found;
    };
    expect(ways(false)).toEqual(['right', 'left', 'right', 'left']);
    expect(ways(true)).toEqual(['right', 'right', 'right', 'right']);
  });

  it('the sword salutes in front of the face on its way back', () => {
    const m = ready('sword');
    attack(m, 'sword', 0.5);
    run(m, 'sword', 0.33);
    expect(m.pose.lift).toBeGreaterThan(0.9);
    expect(m.pose.len).toBeLessThan(0.4);
    expect(Math.abs(m.pose.y)).toBeLessThan(6);
  });

  it('the hammer drives the nail in with two taps after the blow', () => {
    const m = ready('hammer');
    attack(m, 'hammer', 0.5);
    let taps = 0, up = false;
    for (let t = 0; t < 0.47; t += 0.002) {
      advance(m, 'hammer', 0.002, GUN);
      if (m.pose.lift > 0.6) up = true;
      if (up && m.pose.lift < 0.15) { taps++; up = false; }
    }
    expect(taps).toBe(3); // the blow itself comes down from above as well
  });

  it('the torch goes from left to right and draws a loop', () => {
    const m = ready('torch');
    attack(m, 'torch', 0.36);
    run(m, 'torch', 0.03);
    let last = m.pose.a, turned = 0;
    for (let t = 0.03; t < 0.4; t += 0.004) { advance(m, 'torch', 0.004, GUN); expect(m.pose.a).toBeGreaterThan(last - 1e-6); turned += m.pose.a - last; last = m.pose.a; }
    expect(turned).toBeGreaterThan(5.5);
  });

  it('the scythe reaps from right to left and drags towards its owner', () => {
    const m = ready('scythe');
    attack(m, 'scythe', 0.6);
    while (!advance(m, 'scythe', 0.001, GUN)) { /* until it lands */ }
    const { a, x, lean } = m.pose;
    run(m, 'scythe', 0.13);
    expect(m.pose.a).toBeLessThan(a - 1.8);
    expect(m.pose.x).toBeLessThan(x - 18);
    expect(m.pose.lean).toBeLessThan(lean - 8);
  });

  it('the sledgehammer goes over the head, stays on the ground and is heaved up slowly', () => {
    const m = ready('sledge');
    attack(m, 'sledge', 0.9);
    run(m, 'sledge', 0.03);
    expect(m.pose.lift).toBeGreaterThan(0.9);
    expect(m.pose.len).toBeLessThan(0.5);
    run(m, 'sledge', 0.1);
    for (let i = 0; i < 20; i++) { run(m, 'sledge', 0.005, 0.005); expect(m.pose.lift).toBeLessThan(0.2); expect(Math.abs(m.pose.a)).toBeLessThan(0.05); }
    run(m, 'sledge', 0.38);
    expect(m.pose.lift).toBeGreaterThan(0.9);
  });

  it('no arm is stretched to more than one and a half times its length', () => {
    const longest = 1.5 * 21;
    for (const id of MELEE) {
      const m = ready(id), h = [0, 0, 0, 0];
      attack(m, id, WEAPONS[id].cooldown);
      for (let t = 0; t < 1; t += 0.004) {
        advance(m, id, 0.004, GUN);
        hands(m.pose, h);
        const { twist, lean, side } = m.pose, c = Math.cos(twist), s = Math.sin(twist);
        expect(Math.hypot(lean - s * 11 - h[0]!, side + c * 11 - h[1]!), `right arm, ${id} at ${t}`).toBeLessThan(longest);
        expect(Math.hypot(lean + s * 11 - h[2]!, side - c * 11 - h[3]!), `left arm, ${id} at ${t}`).toBeLessThan(longest);
      }
    }
  });
});
