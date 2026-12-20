// Where the music files live: the car radio (src/audio/radio.js) and the pub songs (src/streetlife/pubs.js). The files are only in the R2 bucket palermo-drive-music (served as
// music.palermo-drive.it); the repo keeps their credits in assets/music/CREDITS.md. Empty: next to the game, in assets/music/, which then needs the files copied back.
// A full https address ending in /: a public bucket (Cloudflare R2), and then tools/build/build.mjs leaves the audio out of the published site and lets the page's policy play from there.
// The bucket must answer cross-origin requests (CORS) for the game's address: the radio plays through Web Audio, which stays silent on audio from another origin without it.
// A local run (localhost or 127.0.0.1 only) may point at a folder of its own with ?musicbase=http://127.0.0.1:PORT/ (files not yet uploaded to the bucket).
import { assetUrl } from '../core/asset-url.js';
const local = typeof location !== 'undefined' && /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname) ? new URLSearchParams(location.search).get('musicbase') : null;
export const MUSIC_BASE = local && /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?\//.test(local) ? local : 'https://music.palermo-drive.it/';
const previews = typeof __PD_PREVIEW_TRACKS__ !== 'undefined' && __PD_PREVIEW_TRACKS__;
export const musicUrl = file => previews && previews.includes(file)
  ? assetUrl('music/' + file) : (MUSIC_BASE || assetUrl('music/')) + file;
export const musicCross = !!MUSIC_BASE;   // the audio elements then ask with CORS (crossOrigin 'anonymous')
