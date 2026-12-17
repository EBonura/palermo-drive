// Run from any directory. Validation is read-only except for ignored QA reports.
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
const cwd=fileURLToPath(new URL('../../',import.meta.url));
const write=process.argv[2]==='--write';
if(process.argv.length>(write?3:2)) throw Error('Usage: node tools/reconstruction/run.mjs [--write]');
function run(...args) {
  execFileSync(process.execPath,args,{cwd,stdio:'inherit'});
}
run('--test','tools/reconstruction/parking-rows.test.mjs','tools/reconstruction/fazello.test.mjs','tools/reconstruction/roof-neighbours.test.mjs','tools/reconstruction/geometry.test.mjs','tools/reconstruction/shops.test.mjs','tools/shop-matches.test.mjs','tools/reconstruction/validation.test.mjs','tools/reconstruction/walls.test.mjs');
run('tools/reconstruction/roof-neighbours.mjs',...(write?['--write']:[]));
run('tools/reconstruction/geometry.mjs',...(write?['--write']:[]));
run('tools/reconstruction/facades.mjs',...(write?[]:['--check']));
