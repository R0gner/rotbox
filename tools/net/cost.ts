/**
 * What online play costs over the server: bytes for one device, and time of the processor for four full rooms in a late wave.
 *   npx vite build --ssr tools/net/cost.ts --outDir dist-lag --logLevel error && node dist-lag/server.mjs --seconds 20 --people 6
 */
import { Room, type Link, type Member } from '../../server/room';
import { encodeInput } from '../../src/net/protocol';
import { botInput } from '../../src/sim/bot';
import { arg, simulation } from '../strategies/options';

const HZ = 60, seconds = Number(arg('seconds', '20')), people = Number(arg('people', '4'));
interface Full { room: Room; members: Member[]; bytes: number; messages: number; sent: Uint8Array[] }

/** Devices with one player each, four without --people, and always so many zombies around them */
function full(seed: number): Full {
  const all: Full = { room: new Room(() => seed), members: [], bytes: 0, messages: 0, sent: [] };
  for (let i = 0; i < people; i++) {
    // Only the first one is counted
    const link: Link = { backlog: 0, send: (d) => { if (i) return; all.bytes += d.length; all.messages++; } };
    all.members.push(all.room.join(link, `t${i}`, 1, [['gunner', 'pyro', 'engineer', 'ninja', 'necromancer', 'hunter'][i]]) as Member);
  }
  all.room.message(all.members[0]!, { t: 'start' });
  all.room.sim!.wave = 18;
  return all;
}
function crowd({ room }: Full, zombies: number): void {
  const s = room.sim!;
  s.god = true;
  s.toSpawn = 1;
  for (let i = s.zn; i < zombies; i++) { const a = i * 2.4, p = s.players[i % people]!, r = 250 + (i * 37) % 350; s.spawnZombie(i % 5, Math.min(2300, Math.max(60, p.x + Math.cos(a) * r)), Math.min(1500, Math.max(60, p.y + Math.sin(a) * r)), 0); }
}
let seq = 0, load = 0;
/** One step of all rooms. Returns the ms that they took, without what only this tool does. */
function step(rooms: Full[], zombies: number): number {
  seq++;
  for (const r of rooms) {
    crowd(r, zombies);
    r.members.forEach((m, pid) => r.room.input(m, encodeInput(seq, [botInput(r.room.sim!, pid)], (r.room as unknown as { frame: number }).frame)));
  }
  const from = process.cpuUsage().user;
  for (const { room } of rooms) (room.tick as (load?: number) => void).call(room, load);
  const ms = (process.cpuUsage().user - from) / 1000;
  load += (ms - load) * 0.02;
  return ms;
}

await simulation();
for (const zombies of [50, 150, 300]) {
  const one = [full(5)];
  load = 0;
  for (let i = 0; i < HZ; i++) step(one, zombies);
  one[0]!.bytes = one[0]!.messages = 0;
  for (let i = 0; i < seconds * HZ; i++) step(one, zombies);
  console.log(`${zombies} zombies: ${(one[0]!.bytes / seconds / 1000).toFixed(1)} kB/s for one device, ${(one[0]!.messages / seconds).toFixed(0)} messages per second`);
}
for (const zombies of [150, 300]) {
  const rooms = [1, 2, 3, 4].map(full);
  load = 0;
  for (let i = 0; i < 3 * HZ; i++) step(rooms, zombies);
  let ms = 0;
  for (const r of rooms) r.messages = r.bytes = 0;
  for (let i = 0; i < seconds * HZ; i++) ms += step(rooms, zombies);
  const each = ms / seconds / HZ;
  console.log(`4 rooms with ${people} devices, ${zombies} zombies each: ${each.toFixed(2)} ms per tick, ${(each * HZ / 10).toFixed(0)} % of one core, ${(rooms[0]!.messages / seconds).toFixed(0)} messages per second for each device`);
}
