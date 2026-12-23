// The built scripts hold ASCII only: one letter outside Latin-1 and the browser keeps a script's whole text at two bytes a character (8 MB more for the game's bundle).
// node tools/tests/bundle-ascii.mjs <dist>   (plain node, no browser)
import assert from 'node:assert/strict'; import { readdirSync, readFileSync } from 'node:fs'; import { join, resolve } from 'node:path';
const dir = join(resolve(process.argv[2] || 'dist'), 'js'), files = readdirSync(dir).filter(f => f.endsWith('.js'));
assert.ok(files.some(f => f.startsWith('app.')), 'no app bundle in ' + dir);
for (const f of files) { const i = readFileSync(join(dir, f)).findIndex(b => b > 127); assert.equal(i, -1, `${f} has a non-ASCII letter at byte ${i}`); }
console.log(files.length, 'scripts, all ASCII');
