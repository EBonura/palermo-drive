// Refresh only the writer cells. Preserve the existing cast, cell IDs,
// dimensions and every other pixel. Run with node tools/lpc/update-writers.mjs.
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, sharp } from './lib.mjs';
import { paintWriters } from './writers.mjs';
const out = process.argv[2] || path.join(ROOT, 'assets/peds/lpc');
const png = path.join(out, 'atlas.png'), json = path.join(out, 'index.json');
const index = JSON.parse(fs.readFileSync(json));
const data = await sharp(png).raw().toBuffer();
const next = index.writers ? Math.min(...Object.values(index.writers).flat()) : Math.max(...index.entries.flatMap(e => Object.values(e.cells))) + 1;
const [width, height] = index.atlas;
await paintWriters(index, data, next, ...(index.crop || [12, 8]));
await sharp(data, { raw: { width, height, channels: 4 } }).png({ compressionLevel: 9 }).toFile(png + '.tmp');
fs.renameSync(png + '.tmp', png);
fs.writeFileSync(json, JSON.stringify(index));
