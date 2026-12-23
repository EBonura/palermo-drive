// An iPhone or iPad closes a page that takes too much memory at once and opens it again from the start. There the first load does one thing after the other, for the same picture a few seconds later:
// no tile out of view is built behind the loading screen (src/city/world.js held), one worker of the pool instead of up to four (src/workers/work-pool.js), and the traffic's models are built by the
// page and not by a worker while the game's file is being read (src/loading-tips.js, which has this same test: it runs before any module). ?gentle=on and ?gentle=off for comparing.
const asked = /[?&]gentle=(on|off)(&|$)/.exec(location.search)?.[1];
export const GENTLE = asked ? asked === 'on' : /iP(hone|od|ad)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
// the first loading screen is up (or the city is not there yet)
export const firstLoad = () => !window.__pdHurry || window.__pdHurry() === 2;
