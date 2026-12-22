// Checks that every radio song and cassette is equally loud (EBU R128, with ffmpeg): run it when a track is added. The files are only read.
//   node tools/audio/loudness.mjs [--dir=<folder>] [text]    the ids that contain the text (all without it); <id>.m4a from the folder when it is there (a track not in the bucket yet), else from the bucket
import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
const TARGET = -17, SPREAD = 1, BASE = 'https://music.palermo-drive.it/';   // LUFS, and how far from it a track may be
const args = process.argv.slice(2), dir = (args.find(a => a.startsWith('--dir=')) || '').slice(6), text = args.find(a => !a.startsWith('--')) || '';
const noop = () => {}; globalThis.window = { addEventListener: noop }; globalThis.document = { addEventListener: noop };
const { STATIONS } = await import('../../src/audio/radio.js'), { TAPES } = await import('../../src/progress/tapes-data.js');
const ids = [...STATIONS.flatMap(s => s.tracks.map(t => t.id)), ...TAPES.map(t => t.id)].filter(id => id.includes(text));
const measure = id => new Promise(ok => {
  const local = `${dir}/${id}.m4a`, src = dir && existsSync(local) ? local : BASE + id + '.m4a';
  execFile('ffmpeg', ['-hide_banner', '-nostdin', '-nostats', '-i', src, '-map', '0:a:0', '-af', 'ebur128=framelog=quiet', '-f', 'null', '-'], { maxBuffer: 1 << 26 }, (e, out, err) => {
    ok(e ? NaN : +(err.slice(err.lastIndexOf('Summary:')).match(/I:\s+(-?[\d.]+) LUFS/) || [])[1]);
  });
});
let bad = 0; const queue = [...ids];
await Promise.all(Array.from({ length: 4 }, async () => { for (let id; (id = queue.shift());) { const I = await measure(id), ok = Math.abs(I - TARGET) <= SPREAD; if (!ok) bad++; if (!ok || text) console.log(ok ? 'ok ' : 'OFF', id, Number.isNaN(I) ? 'not measured' : I + ' LUFS'); } }));
console.log(`${ids.length} tracks, ${bad} more than ${SPREAD} dB from ${TARGET} LUFS`);
process.exit(bad || !ids.length ? 1 : 0);
