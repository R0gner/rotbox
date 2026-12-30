// Called by build.sh
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const LOOPS = ['wave', 'boss'];
/** Seconds of the loop repeated on both sides. Padding and warm-up of the codec stay in there, whatever the browser makes of them. */
const PAD = 0.5;
const LOUDNESS = -18, PEAK = -2; // LUFS, dBTP
/** dB the limiter may take off the peaks of a piece. One that would need more stays quieter. */
const LIMIT = 3;
/** The pieces are calm. libopus takes more than it is told for them, about 70 kbit/s. */
const BITRATE = { loop: '88k', piece: '56k' };
const RATE = 48000;
/** dB, whatever is quieter at the ends of a piece is cut off */
const SILENCE = -60;
/** What all pieces of the menu have in common, an entry of menu.json may say otherwise */
const COMMON = { author: 'Kevin MacLeod', licence: 'CC-BY 4.0', licenceUrl: 'https://creativecommons.org/licenses/by/4.0/' };

const [folder, target, ...wishes] = process.argv.slice(2);
const PIECES = JSON.parse(readFileSync(new URL('menu.json', import.meta.url), 'utf8'));
const run = (command, args, options) => {
  const r = spawnSync(command, args, { maxBuffer: 2 ** 30, ...options });
  if (r.status !== 0) throw new Error(String(r.stderr));
  return r;
};
const ffmpeg = (...args) => String(run('ffmpeg', ['-hide_banner', '-nostdin', '-y', ...args]).stderr);
const encode = (input, filter, bitrate, out) => ffmpeg('-i', input, '-filter_complex', `[0:a:0]${filter}[out]`, '-map', '[out]', '-map_metadata', '-1', '-ac', '2', '-c:a', 'libopus', '-b:a', bitrate, '-vbr', 'on', '-application', 'audio', out);
/** Loudness and true peak of what a filter makes of a file */
function measure(input, filter = 'anull') {
  const m = JSON.parse(ffmpeg('-i', input, '-map', '0:a:0', '-af', `${filter},loudnorm=print_format=json`, '-f', 'null', '-').match(/\{[^{}]*\}/)[0]);
  return { loudness: Number(m.input_i), peak: Number(m.input_tp) };
}
const log = (id, { title, author, length }, out, gain, more = '') => console.log(`${id}: ${title} (${author}), ${length.toFixed(3)} s, ${(statSync(out).size / 1e6).toFixed(2)} MB, ${gain.toFixed(1)} dB${more}`);

/** A track that goes round without a seam */
function loop(slot, number) {
  const list = JSON.parse(readFileSync(join(folder, 'tracks.json'), 'utf8'));
  const track = list.find((t) => t.slot === slot && (number === undefined ? t.favourite : String(t.n) === number));
  if (!track) throw new Error(`no track for ${slot}${number === undefined ? '' : `=${number}`}`);
  const wav = join(folder, track.loop), out = join(target, `${slot}.ogg`);
  const [rate, samples] = String(run('ffprobe', ['-v', 'error', '-select_streams', 'a:0', '-show_entries', 'stream=sample_rate,duration_ts', '-of', 'csv=p=0', wav]).stdout).trim().split(',').map(Number);
  const length = samples / rate, pad = Math.round(PAD * rate);
  if (!(length > 5)) throw new Error(`${wav} is no loop`);
  const measured = measure(wav), gain = Math.min(LOUDNESS - measured.loudness, PEAK - measured.peak);
  encode(wav, `asplit=3[a][b][c];[a]atrim=start_sample=${samples - pad},asetpts=N/SR/TB[tail];[b]atrim=end_sample=${pad},asetpts=N/SR/TB[head];[tail][c][head]concat=n=3:v=0:a=1,volume=${gain}dB,aresample=${RATE}`, BITRATE.loop, out);
  const { title, author, licence, licence_url: licenceUrl, page_url: url } = track;
  const entry = { slot, title, author, licence, licenceUrl, url, start: pad / rate, length };
  log(slot, entry, out, gain);
  return entry;
}

/** Where the sound begins and ends, in samples */
function ends(input, to) {
  const pcm = run('ffmpeg', ['-v', 'error', '-nostdin', '-i', input, '-map', '0:a:0', '-f', 'f32le', '-ac', '2', '-ar', String(RATE), '-']).stdout;
  const all = new Float32Array(pcm.buffer.slice(pcm.byteOffset, pcm.byteOffset + pcm.length)), step = RATE / 50, count = Math.floor(Math.min(all.length / 2, to * RATE) / step);
  const loud = (i) => {
    let sum = 0;
    for (let k = i * step * 2; k < (i + 1) * step * 2; k++) sum += all[k] ** 2;
    return 10 * Math.log10(sum / step / 2) > SILENCE;
  };
  let first = 0, last = count - 1;
  while (first < last && !loud(first)) first++;
  while (last > first && !loud(last)) last--;
  return [first * step, (last + 1) * step];
}

/** A piece that plays through once: trimmed, faded out, its peaks limited if it has to become louder than they allow */
function piece({ id, file, title, url, to = Infinity, fade, ...more }) {
  const input = join(folder, file), out = join(target, `${id}.ogg`), [first, last] = ends(input, to), length = (last - first) / RATE;
  const cut = `aresample=${RATE},aformat=channel_layouts=stereo,atrim=start_sample=${first}:end_sample=${last},asetpts=N/SR/TB,afade=t=in:d=0.005,afade=t=out:st=${length - fade}:d=${fade}:curve=qsin`;
  const measured = measure(input, cut), room = PEAK - measured.peak, gain = Math.min(LOUDNESS - measured.loudness, room + LIMIT), over = Math.max(0, gain - room);
  // Four times the rate, so that the limiter sees the peaks between the samples. A slow release does not pump.
  const limiter = over ? `,aresample=${RATE * 4},alimiter=limit=${10 ** (PEAK / 20)}:attack=5:release=250:level=false:latency=true,aresample=${RATE}` : '';
  encode(input, `${cut},volume=${gain}dB${limiter}`, BITRATE.piece, out);
  const entry = { slot: 'menu', title, ...COMMON, ...more, url, start: 0, length }, done = measure(out);
  log(id, entry, out, gain, `, limited by at most ${over.toFixed(1)} dB, now ${done.loudness} LUFS and ${done.peak} dBTP, from ${(first / RATE).toFixed(2)} s of the original`);
  return entry;
}

const jsonFile = join(target, 'tracks.json');
const result = existsSync(jsonFile) ? JSON.parse(readFileSync(jsonFile, 'utf8')) : {};
for (const wish of wishes.length ? wishes : ['menu', ...LOOPS]) {
  const [slot, number] = wish.split('=');
  if (slot !== 'menu' && !LOOPS.includes(slot)) throw new Error(`${slot} is none of menu, ${LOOPS.join(', ')}`);
  if (slot === 'menu') for (const p of PIECES) result[p.id] = piece(p); else result[slot] = loop(slot, number);
}
// The order in the file is the order in which the pieces take turns
const done = [...PIECES.map((p) => p.id), ...LOOPS].filter((id) => result[id]).map((id) => [id, result[id]]);
writeFileSync(jsonFile, `${JSON.stringify(Object.fromEntries(done), null, 2)}\n`);
const NAMES = { menu: 'Menu and shop', wave: 'Waves', boss: 'Boss waves' };
const changes = (id, slot) => {
  if (slot !== 'menu') return 'cut to a loop';
  return PIECES.find((p) => p.id === id).to ? 'shortened, faded out' : 'silence at the ends removed, faded out';
};
writeFileSync(join(target, '../../docs/credits.md'), `# Credits

Written by \`tools/music/build.sh\`, together with the music in \`src/music/\`. The game names the tracks under Settings → Sound.

## Music

${done.map(([id, t]) => `- ${NAMES[t.slot]}: ["${t.title}"](${t.url}) by ${t.author}, licensed under [${t.licence}](${t.licenceUrl}). Changed: ${changes(id, t.slot)}, loudness adjusted, encoded as Opus.`).join('\n')}

## Recorded sounds

The shots of the pistol, the shotgun and the rifle are not recordings of real weapons: they were put together from sounds generated with ElevenLabs, on a paid plan with a commercial licence. They are part of the published game only and not covered by the licence of this repository: they are not in it, and may not be taken out of the game and used elsewhere, offered as single files or as a collection. Without them the game plays the ones it draws itself.
`);
