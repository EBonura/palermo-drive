import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../..', import.meta.url));
const runBrowser = process.argv.includes('--browser');
const scripts = fs.readdirSync(new URL('../tests/', import.meta.url)).sort()
  .filter(name => name.endsWith('.mjs') && (runBrowser || !name.startsWith('runtime-')))
  .map(name => ['tools/tests/' + name]);
for (const mode of ['--geography', '--packages', '--urban-families', '--palace-church-monument']) {
  scripts.push(['tools/tests/architecture-landmarks.mjs', mode]);
}
if (runBrowser) {
  for (const mode of ['--city', '--kerbs']) scripts.push(['tools/build/signage-smoke.mjs', mode, '--production']);
}
for (const args of scripts) {
  const { status, error } = spawnSync(process.execPath, args, { cwd: root, stdio: 'inherit' });
  if (error) throw error;
  if (status !== 0) process.exit(status ?? 1);
}
