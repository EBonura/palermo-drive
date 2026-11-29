// Shared browser discovery and launch flags for the local performance tools.
// Set PD_CHROME (or CHROME) when Chrome is installed in a non-standard location.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

function onPath(names) {
  const command = process.platform === 'win32' ? 'where.exe' : 'which';
  for (const name of names) {
    try {
      const found = execFileSync(command, [name], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })
        .split(/\r?\n/).map(s => s.trim()).find(Boolean);
      if (found && fs.existsSync(found)) return found;
    } catch { /* try the next browser name */ }
  }
  return '';
}

export function findChrome() {
  const configured = process.env.PD_CHROME || process.env.CHROME;
  if (configured) {
    const candidate = path.resolve(configured);
    if (fs.existsSync(candidate)) return candidate;
    throw new Error(`Browser executable not found at ${candidate}; set PD_CHROME to Chrome or Chromium.`);
  }

  let candidates = [];
  if (process.platform === 'win32') {
    const pf = process.env.ProgramFiles || 'C:\\Program Files';
    const pf86 = process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)';
    const local = process.env.LOCALAPPDATA || '';
    candidates = [
      path.join(pf, 'Google/Chrome/Application/chrome.exe'),
      path.join(pf86, 'Google/Chrome/Application/chrome.exe'),
      path.join(local, 'Google/Chrome/Application/chrome.exe'),
      path.join(pf, 'Microsoft/Edge/Application/msedge.exe'),
      path.join(pf86, 'Microsoft/Edge/Application/msedge.exe'),
    ];
  } else if (process.platform === 'darwin') {
    candidates = ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/Applications/Chromium.app/Contents/MacOS/Chromium'];
  } else {
    candidates = ['/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser', '/snap/bin/chromium'];
  }
  const found = candidates.find(p => fs.existsSync(p)) || onPath(process.platform === 'win32'
    ? ['chrome.exe', 'msedge.exe'] : ['google-chrome', 'chromium', 'chromium-browser', 'chrome']);
  if (found) return found;
  throw new Error('Chrome or Chromium was not found. Set PD_CHROME to its executable path.');
}

export const CHROME = findChrome();

// Keep the established Metal path on macOS, use ANGLE/D3D11 on Windows, and
// leave Linux backend selection to Chromium/ANGLE so headless environments can
// choose the driver they actually support.
export const GPU_ARGS = [
  '--mute-audio',
  ...(process.platform === 'darwin' ? ['--use-angle=metal'] : process.platform === 'win32' ? ['--use-angle=d3d11'] : []),
  '--enable-gpu', '--ignore-gpu-blocklist',
];
