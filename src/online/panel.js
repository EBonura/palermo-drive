// The multiplayer section on the street: one dark capsule bottom left (the HUD zone "social", src/ui/hud.js) that says how many players are connected and how many of them are
// close enough to hear you, with the talk button that opens the wheel (src/p2p/wheel.js). Above it, the last few things said, each line as: name said "phrase", fading after a few seconds.
// It exists only while the player is online (the owner of the page calls set({ show })), so solo mode has no trace of it in the page's picture.
// Names come from other players: every word here is set with textContent, never as HTML.
//   const panel = createPanel({ zone, onTalk });
//   panel.set({ show, title, sub, label, idle, open, tone, msg });   (strings are made by the page, in the language shown; tone: '' connected, or 'wait' | 'full' | 'done' | 'off' for the colour of the capsule when there is nobody to talk to, and msg the sentence that says why)
//   panel.line(name, verb, text, mine);   panel.clear();   panel.talk is the button
const LINE_MS = 7000, FADE_MS = 900, MAX_LINES = 3;
const CSS = `
.mpx { display: none; flex-direction: column; align-items: flex-start; gap: 6px; max-width: 100%; }
.mpx.on { display: flex; }
.mpx-feed { display: flex; flex-direction: column; align-items: flex-start; gap: 4px; max-width: min(240px, 44vw); pointer-events: none; }
.mpx-line { box-sizing: border-box; max-width: 100%; padding: 4px 10px 4px 8px; border-radius: 12px; border-left: 3px solid #e8559a; background: rgba(13,7,10,.8); box-shadow: 0 2px 10px rgba(0,0,0,.3);
  color: #fff; font: 600 13px/1.25 var(--pd-sans, system-ui, sans-serif); overflow-wrap: anywhere; transition: opacity ${FADE_MS}ms ease; }
.mpx-line.mine { border-left-color: rgba(255,255,255,.55); }
.mpx-line.old { opacity: 0; }
.mpx-n { display: inline-block; max-width: 8.5em; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; vertical-align: bottom; color: #ff6fae; font-weight: 700; unicode-bidi: isolate; }   /* a long name gives way, the words stay */
.mpx-line.mine .mpx-n { color: #fff; }
.mpx-v { opacity: .72; font-weight: 500; }
.mpx-box { box-sizing: border-box; border-radius: 20px; background: rgba(13,7,10,.8); box-shadow: 0 2px 10px rgba(0,0,0,.3); color: #fff; overflow: hidden; transition: border-radius .15s ease; }   /* the capsule and, when it opens, the list under it: one card that grows in place */
.mpx.list .mpx-box { width: min(300px, 46vw); border-radius: 18px; background: rgba(13,7,10,.92); box-shadow: 0 8px 24px rgba(0,0,0,.45), inset 0 0 0 1px rgba(245,169,201,.22); }
.mpx-cap { display: flex; align-items: center; gap: 8px; height: 40px; box-sizing: border-box; padding: 0 3px 0 12px; color: #fff; pointer-events: none; }
.mpx.list .mpx-txt { flex: 1; }
.mpx-ring { flex: none; width: 10px; height: 10px; box-sizing: border-box; border-radius: 50%; border: 2.5px solid #00e1ff; }
.mpx-txt { display: flex; flex-direction: column; justify-content: center; min-width: 0; font: 700 14px/1.1 var(--pd-cond, system-ui, sans-serif); letter-spacing: .03em; white-space: nowrap; }
.mpx-txt small { margin-top: 1px; font: 600 10.5px/1.1 var(--pd-cond, system-ui, sans-serif); letter-spacing: .06em; opacity: .72; }
.mpx-msg { display: none; box-sizing: border-box; max-width: min(300px, 60vw); padding: 6px 10px 6px 8px; border-radius: 12px; border-left: 3px solid var(--mpx-tone, #8a949a); background: rgba(13,7,10,.88); box-shadow: 0 2px 10px rgba(0,0,0,.3);
  color: #fff; font: 600 12.5px/1.3 var(--pd-sans, system-ui, sans-serif); pointer-events: none; }
.mpx-msg.on { display: block; }
.mpx.t-wait { --mpx-tone: #8a949a; } .mpx.t-full { --mpx-tone: #ffb020; } .mpx.t-done { --mpx-tone: #ff5a5a; } .mpx.t-off { --mpx-tone: #b5a0ff; }   /* waiting: grey, relay full: amber, finished for today: red, cannot reach it: violet */
.mpx.t-wait .mpx-ring { border-color: rgba(138,148,154,.8); border-style: dotted; }
.mpx.t-full .mpx-ring, .mpx.t-done .mpx-ring, .mpx.t-off .mpx-ring { background: var(--mpx-tone); border-color: var(--mpx-tone); }
.mpx.t-wait .mpx-talk, .mpx.t-full .mpx-talk, .mpx.t-done .mpx-talk, .mpx.t-off .mpx-talk { display: none; }   /* nobody to talk to */
.mpx.t-wait .mpx-cap, .mpx.t-full .mpx-cap, .mpx.t-done .mpx-cap, .mpx.t-off .mpx-cap { padding-right: 12px; }
@media (max-height: 460px) { .mpx-msg { max-width: min(300px, 46vw); padding: 4px 8px 4px 7px; font-size: 12px; line-height: 1.25; } }
.mpx-talk { width: auto; gap: 6px; margin-left: 2px; padding: 0 12px 0 9px; border-radius: 17px; pointer-events: auto; touch-action: manipulation; }   /* an icon and a word */
.mpx-tw { font: 700 12px/1 var(--pd-cond, system-ui, sans-serif); letter-spacing: .08em; text-transform: uppercase; }
.mpx-talk::before { inset: -8px !important; }   /* a bigger target for a thumb */
.mpx-talk.idle { opacity: .55; }
.mpx .mpx-talk { background: transparent; color: #f5c4da; box-shadow: inset 0 0 0 1.5px rgba(245,169,201,.3); transition: background .15s ease, color .15s ease; }   /* a quiet outlined pill: the capsule stays the loud part */
.mpx .mpx-talk:active { background: rgba(245,169,201,.26); }
@media (hover: hover) { .mpx .mpx-talk:hover { background: rgba(245,169,201,.14); color: #fff; } }
.mpx .mpx-talk[aria-expanded=true] { background: #e8559a; color: #0d0709; box-shadow: none; }
.mpx-talk::after { content: ''; position: absolute; inset: 0; border-radius: inherit; pointer-events: none; opacity: 0; background: rgba(245,169,201,.14); box-shadow: inset 0 0 0 1.5px rgba(245,169,201,.8); }
.mpx-talk.call::after { animation: mpx-breathe 3.6s ease-in-out infinite; }   /* somebody is within shouting range and the wheel is shut: a slow soft glow (class set when that changes, never per frame) */
@keyframes mpx-breathe { 0%, 55%, 100% { opacity: 0; } 25% { opacity: 1; } }
html.touch .mpx-talk { height: 40px; border-radius: 20px; padding: 0 14px 0 11px; }   /* a thumb: at least 40 px high, filling the 40 px capsule so nothing under it moves */
@media (pointer: coarse) { .mpx-talk { height: 40px; border-radius: 20px; padding: 0 14px 0 11px; } }
@media (max-width: 720px) { .mpx.wheel .mpx-feed { opacity: 0; } }   /* the ring of the wheel reaches this far left on a small screen */
@media (max-height: 460px) { .mpx-feed > :nth-last-child(n+3) { display: none; } .mpx, .mpx-feed { gap: 3px; } .mpx-line { padding-top: 3px; padding-bottom: 3px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; } }   /* a short screen has room for two single lines, under the mission card and its messages */
@media (prefers-reduced-motion: reduce) { .mpx-line { transition: none; } .mpx-talk.call::after { animation: none; } }
.mpx-cap { pointer-events: auto; cursor: pointer; touch-action: manipulation; -webkit-tap-highlight-color: transparent; }   /* manipulation: no wait for a double tap */
.mpx-list, .mpx-go { touch-action: manipulation; -webkit-tap-highlight-color: transparent; }
.mpx-chev { flex: none; width: 14px; height: 14px; margin-left: -2px; opacity: .6; transition: transform .15s ease; }
.mpx.list .mpx-chev { transform: rotate(180deg); }
.mpx-list { display: none; box-sizing: border-box; max-height: min(290px, calc(100vh - 190px)); overflow: auto; padding: 2px 6px 6px; border-top: 1px solid rgba(255,255,255,.09); pointer-events: auto; overscroll-behavior: contain; }
.mpx.list .mpx-list { display: block; }
.mpx-le { padding: 8px; font: 500 12px/1.3 var(--pd-sans, system-ui, sans-serif); opacity: .75; }
.mpx-r { display: flex; align-items: center; gap: 8px; padding: 6px 6px 6px 8px; }
.mpx-r + .mpx-r { border-top: 1px solid rgba(255,255,255,.07); }
.mpx-rt { flex: 1; min-width: 0; }
.mpx-rn { display: flex; align-items: baseline; gap: 6px; min-width: 0; }
.mpx-rn b { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font: 700 14px/1.15 var(--pd-cond, system-ui, sans-serif); letter-spacing: .03em; color: #ff6fae; unicode-bidi: isolate; }
.mpx-rn b { flex: 0 1 auto; min-width: 2ch; }
.mpx-rn small { flex: 0 1000 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font: 500 10.5px/1.2 var(--pd-sans, system-ui, sans-serif); opacity: .6; }   /* the vehicle's name gives way before the player's does (names were cut to five letters on a phone) */
html.touch .mpx-go:not(.mpx-sf) { gap: 3px; padding: 0 8px 0 6px; font-size: 10px; letter-spacing: .03em; }   /* a phone: the button was 42% of the row */
html.touch .mpx-r { gap: 6px; }
.mpx-rl { margin-top: 1px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font: 500 11px/1.25 var(--pd-sans, system-ui, sans-serif); opacity: .85; }
.mpx-rl .near { color: #00e1ff; font-weight: 700; }
.mpx-go { flex: none; display: flex; align-items: center; gap: 5px; height: 26px; padding: 0 10px 0 8px; border: 0; border-radius: 13px; background: linear-gradient(90deg, #e8559a, #f5a9c9); color: #1a0b12; font: 700 11px/26px var(--pd-cond, system-ui, sans-serif); letter-spacing: .06em; text-transform: uppercase; cursor: pointer; }
.mpx-go svg { flex: none; width: 13px; height: 13px; fill: none; stroke: currentColor; stroke-width: 2.6; stroke-linecap: round; stroke-linejoin: round; }
.mpx-go.near { background: #00c8f0; color: #04161c; }   /* Segui: the blue of the way on the map */
.mpx-go.fol { background: none; box-shadow: inset 0 0 0 1.5px #00c8f0; color: #00e1ff; }   /* Smetti */
.mpx-sf { margin-left: -2px; } .mpx-sf[hidden] { display: none; }
.mpx-sf.hot { animation: mpx-sfhot .7s ease-in-out infinite; }   /* after a bump: the button shakes and glows */
@keyframes mpx-sfhot { 0%, 100% { transform: none; box-shadow: 0 0 0 0 rgba(232,85,154,.8); } 20% { transform: translateX(-2px) rotate(-5deg); } 50% { transform: scale(1.12); box-shadow: 0 0 0 7px rgba(232,85,154,0); } 80% { transform: translateX(2px) rotate(5deg); } }
@media (prefers-reduced-motion: reduce) { .mpx-sf.hot { animation: none; box-shadow: 0 0 0 2px #fff; } }
.mpx-go:disabled { background: rgba(255,255,255,.1); color: rgba(255,255,255,.5); cursor: default; }
@media (max-height: 460px) { .mpx-list { max-height: calc(100vh - 170px); } .mpx-r { padding-top: 4px; padding-bottom: 4px; } }
.mpx-txt small { text-transform: uppercase; }
.mpx.t-drop { --mpx-tone: #ffb020; }   /* dropped and coming back: amber, turning */
.mpx.t-drop .mpx-ring { border-color: #ffb020; border-style: dotted; }
.mpx.t-wait .mpx-ring, .mpx.t-drop .mpx-ring { animation: mpx-spin 1.6s linear infinite; }
@keyframes mpx-spin { to { transform: rotate(360deg); } }
.mpx.t-drop .mpx-talk { display: none; } .mpx.t-drop .mpx-cap { padding-right: 12px; }
.mpx-stat { padding: 9px 8px 6px; }
.mpx-steps { display: flex; gap: 4px; }
.mpx-st { flex: 1; display: flex; flex-direction: column; gap: 4px; font: 600 10.5px/1 var(--pd-cond, system-ui, sans-serif); letter-spacing: .07em; text-transform: uppercase; }
.mpx-st i { display: block; height: 4px; border-radius: 2px; background: rgba(255,255,255,.14); }
.mpx-st.ok i { background: #3ddc84; } .mpx-st.ok { color: #bff3d5; }
.mpx-st.now i { background: linear-gradient(90deg, #8a949a 0 55%, rgba(255,255,255,.14) 55%); }
.mpx-st.bad i { background: var(--mpx-tone); } .mpx-st.bad { color: var(--mpx-tone); }
.mpx-st.off { opacity: .45; }
.mpx-sm { margin: 9px 0 0; font: 600 12.5px/1.35 var(--pd-sans, system-ui, sans-serif); }
.mpx-sm:empty { display: none; }
.mpx-srow { display: flex; align-items: center; gap: 8px; margin-top: 8px; }
.mpx-srow[hidden] { display: none; }
.mpx-bar { flex: 1; height: 5px; border-radius: 3px; background: rgba(255,255,255,.12); overflow: hidden; }
.mpx-bar b { display: block; height: 100%; background: var(--mpx-tone); transition: width .25s linear; }
.mpx-bar[hidden] { display: none; }
.mpx-cnt { flex: none; font: 700 11.5px/1 var(--pd-cond, system-ui, sans-serif); letter-spacing: .05em; color: var(--mpx-tone); }
.mpx-note { flex: 1; font: 500 11.5px/1.2 var(--pd-sans, system-ui, sans-serif); opacity: .8; }
.mpx-note:empty, .mpx-cnt:empty { display: none; }
.mpx-retry { flex: none; height: 26px; padding: 0 11px; border: 0; border-radius: 13px; background: none; box-shadow: inset 0 0 0 1.5px rgba(245,169,201,.45); color: #f5c4da; font: 700 11px/26px var(--pd-cond, system-ui, sans-serif); letter-spacing: .06em; text-transform: uppercase; cursor: pointer; pointer-events: auto; touch-action: manipulation; }
.mpx-retry.hot { background: #e8559a; color: #1a0b12; box-shadow: none; }
.mpx-retry[hidden] { display: none; }
.mpx-stat:not([hidden]) + .mpx-le, .mpx-stat:not([hidden]) + .mpx-le + .mpx-r { border-top: 1px solid rgba(255,255,255,.07); }
@media (prefers-reduced-motion: reduce) { .mpx.t-wait .mpx-ring, .mpx.t-drop .mpx-ring { animation: none; } }
/* One round button beside the menu's (the owner, 7 Dec 2026): the section is closed to a round button with the count of players, top left on the row of the menu button (src/ui/ui.js, .pd-bar), and a tap
   springs it open into the card with the list. The megaphone is a round button of its own beside it, there only while somebody is within reach (or, on a wide screen, while the card is open), so a shout
   stays one tap. While the menu's card is open the buttons step right of it on a wide screen and wait hidden on a narrow one, and the lines said hide: nothing stands on anything else. */
.mpx { --S: calc(50px * var(--ui-z, 1) / var(--tk, 1)); }
.mpx-row { display: flex; align-items: flex-start; gap: calc(var(--S) * .12); margin-left: calc(var(--S) * 1.12); margin-top: calc(-1 * var(--pt, 0px)); transition: transform .24s cubic-bezier(.5, 0, .8, .4) .08s, opacity .15s, visibility 0s; }
.mpx .mpx-box { flex: none; width: var(--S); border-radius: calc(var(--S) / 2); transition: width .24s cubic-bezier(.5, 0, .8, .4), border-radius .2s; }
.mpx.list .mpx-box { width: calc((var(--bar-w) - 56px * var(--ui-z, 1)) / var(--tk, 1)); border-radius: calc(var(--S) / 2) calc(var(--S) / 2) 18px 18px; transition: width .46s cubic-bezier(.3, 1.45, .45, 1); }
.mpx .mpx-cap { position: relative; height: var(--S); padding: 0 18px 0 0 !important; gap: 6px; }
.mpx.list .mpx-box { min-width: max-content; }   /* the words of the head never reach the edge: the card grows to hold them with the same room on the right as on the left (the owner, 7 Dec 2026) */
.mpx.list .mpx-list { width: 0; min-width: 100%; }   /* (the rows take the card's width, they do not make it) */
.mpx:not(.list) .mpx-cap { padding: 0 !important; }
.mpx-ico { flex: none; position: relative; width: var(--S); height: var(--S); }
.mpx-ico::before { content: ''; position: absolute; inset: 16%; border-radius: 50%; background: rgba(255,255,255,.16); transition: background .12s; }
.mpx-cap:active .mpx-ico::before { background: rgba(255,255,255,.4); }
@media (hover: hover) { .mpx-cap:hover .mpx-ico::before { background: rgba(255,255,255,.26); } }
.mpx-ico svg { position: absolute; inset: 30%; width: 40%; height: 40%; fill: none; stroke: currentColor; stroke-width: 2.2; stroke-linecap: round; stroke-linejoin: round; transition: transform .36s cubic-bezier(.34, 1.4, .5, 1), opacity .16s; }
.mpx-ico .x { opacity: 0; transform: rotate(-90deg) scale(.4); }
.mpx.list .mpx-ico .p { opacity: 0; transform: rotate(90deg) scale(.4); } .mpx.list .mpx-ico .x { opacity: 1; transform: none; }
.mpx-bdg { position: absolute; left: calc(var(--S) - 25px); top: 5px; min-width: 16px; height: 16px; box-sizing: border-box; padding: 0 4px; border-radius: 8px; background: #e8559a; box-shadow: 0 0 0 2px #1a0e14; color: #fff; font: 700 11px/16px var(--pd-cond, system-ui, sans-serif); font-style: normal; text-align: center; transition: transform .2s; }
.mpx-bdg:empty { display: none; } .mpx.list .mpx-bdg { transform: scale(0); }
.mpx:not(.list) .mpx-ring { position: absolute; left: calc(var(--S) - 15px); top: 4px; background-color: #1a0e14; box-shadow: 0 0 0 2px #1a0e14; }
.mpx:not(.list) .mpx-bdg:not(:empty) + .mpx-ring, .mpx:not(.list) .mpx-txt, .mpx-chev, .mpx-tw { display: none; }
.mpx.list .mpx-txt, .mpx.list .mpx-ring { animation: mpx-in .42s cubic-bezier(.3, 1.5, .5, 1) .12s backwards; }
@keyframes mpx-in { from { opacity: 0; transform: translateX(-14px) scale(.9); } }
.mpx.list .mpx-list { animation: mpx-drop .44s cubic-bezier(.3, 1.5, .45, 1) .1s backwards; }
@keyframes mpx-drop { from { max-height: 0; opacity: 0; } }
.mpx .mpx-talk { flex: none; width: var(--S); height: var(--S) !important; margin: 0; padding: 0 !important; border-radius: 50% !important; background: rgba(13,7,10,.8); box-shadow: 0 2px 10px rgba(0,0,0,.3), inset 0 0 0 2px rgba(245,169,201,.55);
  transition: transform .4s cubic-bezier(.3, 1.6, .5, 1), opacity .2s, visibility 0s, background .15s ease, color .15s ease; }
.mpx .mpx-talk svg { width: 44%; height: 44%; }
.mpx:not(.list) .mpx-talk.idle { transform: scale(0); opacity: 0; visibility: hidden; transition: transform .2s ease-in, opacity .2s, visibility 0s .2s; }   /* nobody within reach: no megaphone on the street */
/* (one :has, not two: a :has inside a :has is dropped, and the tape offer's case with it) */
:root:has(#pd-ui[data-st=play] :is(.pd-bar.hud-open, .pd-bar .pd-tapeoffer.on)) .mpx-row { transform: translateX(calc((var(--bar-w) - 50px * var(--ui-z, 1)) / var(--tk, 1))); transition: transform .46s cubic-bezier(.3, 1.45, .45, 1), opacity .15s, visibility 0s; }
:root:has(#pd-ui[data-st=play] .pd-bar.hud-open.open) .mpx-row { transform: translateX(calc((max(var(--bar-w), min(340px, calc(var(--vw, 1vw) * 50) - 14px) * var(--ui-z, 1) * var(--bk, 1)) - 50px * var(--ui-z, 1)) / var(--tk, 1))); }   /* the card with the title opened wide too (a tap on the title, a new station): the buttons clear that width */
:root:has(#pd-ui[data-st=play] :is(.pd-bar.hud-open, .pd-bar .pd-tapeoffer.on)) :is(.mpx-feed, .mpx-msg) { opacity: 0; visibility: hidden; }
.mpx.list :is(.mpx-feed, .mpx-msg) { opacity: 0; visibility: hidden; }
@media (max-width: 600px) {   /* (a phone held upright; wider than that, a phone on its side included, the buttons step right of the card as on a desktop: the owner, 9 Dec 2026) */
  :root:has(#pd-ui[data-st=play] :is(.pd-bar.hud-open, .pd-bar .pd-tapeoffer.on)) .mpx-row { transform: none; opacity: 0; visibility: hidden; transition: opacity .12s, visibility 0s .12s; }
}
@media (max-width: 960px) {
  .mpx.list .mpx-talk { transform: scale(0); opacity: 0; visibility: hidden; }
}
/* Somebody is within reach (the owner, 7 Dec 2026): the megaphone says so, it rocks and a ring leaves it, so you know you can shout. What is said comes in with a bounce from the buttons and is bigger, now that the corner has the room. */
.mpx .mpx-talk.call svg { transform-origin: 30% 60%; animation: mpx-rock 2.2s ease-in-out infinite; }
@keyframes mpx-rock { 0%, 40%, 100% { transform: none; } 8%, 24% { transform: rotate(-16deg) scale(1.12); } 16%, 32% { transform: rotate(10deg) scale(1.12); } }
.mpx .mpx-talk.call::after { opacity: 1; background: none; box-shadow: 0 0 0 2px #f06fae; animation: mpx-ringout 2.2s ease-out infinite; }
@keyframes mpx-ringout { 0% { transform: scale(1); opacity: .9; } 45%, 100% { transform: scale(1.7); opacity: 0; } }
.mpx .mpx-feed { max-width: min(100%, 340px); gap: 5px; }
.mpx .mpx-line { padding: 7px 13px 7px 10px; border-radius: 15px; border-left-width: 4px; font-size: 16px; line-height: 1.25; transform-origin: 20px -10px; animation: mpx-say .5s cubic-bezier(.3, 1.5, .45, 1) backwards; }
.mpx .mpx-line:not(.mine) { box-shadow: 0 2px 10px rgba(0,0,0,.3), 0 0 0 0 rgba(240,111,174,0); animation: mpx-say .5s cubic-bezier(.3, 1.5, .45, 1) backwards, mpx-heard .9s ease-out .1s; }
@keyframes mpx-say { from { opacity: 0; transform: translateY(-14px) scale(.55); } }
@keyframes mpx-heard { 0% { box-shadow: 0 2px 10px rgba(0,0,0,.3), 0 0 0 0 rgba(240,111,174,.9); } 100% { box-shadow: 0 2px 10px rgba(0,0,0,.3), 0 0 0 12px rgba(240,111,174,0); } }
@media (max-height: 460px) { .mpx .mpx-line { padding: 4px 11px 4px 9px; font-size: 14px; } }
@media (prefers-reduced-motion: reduce) { .mpx .mpx-line, .mpx .mpx-talk.call svg, .mpx .mpx-talk.call::after { animation: none; } }
@media (prefers-reduced-motion: reduce) { .mpx-row, .mpx .mpx-box, .mpx .mpx-talk, .mpx-ico svg { transition: none !important; } .mpx.list :is(.mpx-txt, .mpx-ring, .mpx-list) { animation: none; } }
`;
const GO = { follow: '<path d="M12 3l7 17-7-4-7 4z"/>', join: '<path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.800 12 21 12 21z"/><circle cx="12" cy="9.500" r="2.300"/>', stop: '<path d="M6 6l12 12M18 6L6 18"/>', wait: '<circle cx="12" cy="12" r="8"/><path d="M12 7.500V12l3 2"/>' };
const ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 10.5L15 5v14L3 13.5z"/><path d="M6 14.5l1.2 5h3L9.500 16"/><path d="M18 9l3-1.500M18.500 12H22M18 15l3 1.500"/></svg>';   // a megaphone with lines coming out: the button is for shouting

export function createPanel({ zone, onTalk, onList, onGo, onRetry, onSciarra }) {
  const css = document.createElement('style'); css.textContent = CSS; document.head.appendChild(css);
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const root = el('div', 'mpx pd-p2p'); root.setAttribute('role', 'group');   // pd-p2p: hidden in the Garage by the page rule in src/p2p/p2p.js
  const feed = el('div', 'mpx-feed'); feed.setAttribute('role', 'log'); feed.setAttribute('aria-live', 'polite');
  const cap = el('div', 'mpx-cap'), ring = el('span', 'mpx-ring'), txt = el('div', 'mpx-txt'), t1 = el('span'), t2 = el('small');
  txt.append(t1, t2);
  const talk = el('button', 'pd-bbtn mpx-talk'); talk.type = 'button'; talk.innerHTML = ICON; const tw = el('span', 'mpx-tw'); talk.appendChild(tw); talk.setAttribute('aria-haspopup', 'true'); talk.setAttribute('aria-expanded', 'false');
  const msg = el('div', 'mpx-msg'); msg.setAttribute('role', 'status');   // the sentence that says why there is nobody (relay full, over for today, cannot be reached)
  const chev = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); chev.setAttribute('viewBox', '0 0 24 24'); chev.setAttribute('class', 'mpx-chev'); chev.innerHTML = '<path d="M6 9l6 6 6-6" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"/>';
  const list = el('div', 'mpx-list'); list.setAttribute('role', 'list');
  // no T chip beside the button: the key is in the Controls screen (the owner, 2 Dec 2026)
  const ico = el('span', 'mpx-ico'); ico.innerHTML = '<svg class="p" viewBox="0 0 24 24" aria-hidden="true"><circle cx="9" cy="8.5" r="3.2"/><path d="M2.8 19.5c.6-3.600 3-5.400 6.200-5.400s5.600 1.800 6.200 5.400"/><circle cx="17" cy="9.5" r="2.4"/><path d="M17.500 14.300c2.200.3 3.500 1.800 3.900 4.200"/></svg><svg class="x" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';
  const bdg = el('i', 'mpx-bdg');   // how many are online, on the closed button
  cap.append(ico, bdg, ring, txt, chev); const box = el('div', 'mpx-box'); box.append(cap, list); const row = el('div', 'mpx-row'); row.append(box, talk); root.append(row, msg, feed);   // the round button (the card when open) and the megaphone on one row, what is said under them
  addEventListener('pd-hud-card', () => { if (root.classList.contains('list')) onList?.(); });   // the menu's card opened by itself (a new station): one card at a time
  (zone || document.body).appendChild(root);
  // Taps act on the press, not on the click: a phone's click waits for the finger to lift without moving, and a thumb on the move while driving often fails that,
  // so the talk button, the capsule and the list's buttons took two or three tries. A mouse or the keyboard still uses click (Enter, Space).
  const press = (elx, fn, only) => {   // only(e): the press counts only on these targets (the list scrolls under a finger anywhere else)
    let at = 0;
    elx.addEventListener('pointerdown', e => { if (e.pointerType === 'mouse' || e.button > 0 || (only && !only(e))) return; e.preventDefault(); e.stopPropagation(); at = performance.now(); fn(e); });
    elx.addEventListener('click', e => { if (performance.now() - at < 800) { e.preventDefault(); return; } fn(e); });
  };
  press(talk, e => { e.stopPropagation?.(); talk.blur(); onTalk(); });   // blur: the arrow keys go on driving
  press(cap, e => { if (talk.contains(e.target)) return; onList?.(); });   // the capsule opens the list of everybody online (the talk button keeps its own job)
  list.addEventListener('touchmove', e => e.stopPropagation(), { passive: true });   // the touch UI cancels every touchmove on the document (src/ui/mobile.js): stopped here, the list scrolls under a finger
  // The list's own buttons are the one place where a finger acts as it lifts: the list scrolls, and its buttons fill a good part of every row, so a scroll that began on one jumped to that
  // player (multiplayer review, 12 Dec 2026). A finger that lifts on the button it went down on, having moved less than TAP_PX, is a tap (far looser than a phone's own click, which is why
  // the press was there); one that moves is the list scrolling. A mouse and the keyboard use click.
  const TAP_PX = 14; let tapAt = 0, tap = null;
  const rowDo = t => { const f = t.closest('.mpx-sf'); if (f) { if (!f.disabled) onSciarra?.(+f.dataset.h); return; } const b = t.closest('.mpx-go'); if (b && !b.disabled) onGo?.(+b.dataset.h); };
  list.addEventListener('pointerdown', e => { const b = e.pointerType !== 'mouse' && !(e.button > 0) && e.target.closest('.mpx-go'); tap = b ? { b, id: e.pointerId, x: e.clientX, y: e.clientY } : null; if (b) e.stopPropagation(); });
  list.addEventListener('pointermove', e => { if (tap && e.pointerId === tap.id && Math.hypot(e.clientX - tap.x, e.clientY - tap.y) > TAP_PX) tap = null; });
  list.addEventListener('pointercancel', () => { tap = null; });   // the browser took the finger for a scroll
  list.addEventListener('pointerup', e => { const t = tap; tap = null; if (!t || e.pointerId !== t.id || Math.hypot(e.clientX - t.x, e.clientY - t.y) > TAP_PX) return; e.preventDefault(); e.stopPropagation(); tapAt = performance.now(); rowDo(t.b); });
  list.addEventListener('click', e => { if (!e.target.closest('.mpx-go')) return; if (performance.now() - tapAt < 800) { e.preventDefault(); return; } rowDo(e.target); });
  const timers = new Set();
  let last = '';
  function set(s) {
    root.classList.toggle('on', !!s.show);
    const sig = [s.title, s.sub, s.label, s.word, s.idle, s.open, s.tone, s.msg, s.count].join('|');
    if (sig !== last) {
      last = sig; bdg.textContent = s.count > 1 ? String(s.count) : ''; msg.textContent = s.msg || ''; msg.classList.toggle('on', !!s.msg);
      root.className = root.className.replace(/ t-\w+/g, '') + (s.tone ? ' t-' + s.tone : ''); t1.textContent = s.title; t2.textContent = s.sub; tw.textContent = s.word || s.label || ''; talk.title = s.label; talk.setAttribute('aria-label', s.label); root.setAttribute('aria-label', s.title + ', ' + s.sub);
      talk.classList.toggle('idle', !!s.idle); talk.classList.toggle('call', !s.idle && !s.open); talk.setAttribute('aria-expanded', String(!!s.open)); root.classList.toggle('wheel', !!s.open);
    }
  }
  // the list: { open, head, empty, rows: [{ h, name, veh, place, dist, near, go, goLabel }] }, every word from another player set as text
  // The rows are kept and only their words change: rebuilding them four times a second while players move swallowed a tap that fell between a press and its release.
  let listSig = '';
  const emptyEl = el('div', 'mpx-le'), rowsBy = new Map();
  // the connection status at the top of the open card: three steps (Internet, Server, City) lit as far as the connection gets, a sentence, and a countdown or a count with Retry where it helps
  const stat = el('div', 'mpx-stat'), steps = el('div', 'mpx-steps'), stEls = [0, 1, 2].map(() => { const d = el('div', 'mpx-st'); d.append(el('i'), el('span')); steps.appendChild(d); return d; });
  const sMsg = el('p', 'mpx-sm'), sRow = el('div', 'mpx-srow'), bar = el('div', 'mpx-bar'), barB = el('b'), cnt = el('span', 'mpx-cnt'), note = el('span', 'mpx-note'), retry = el('button', 'mpx-retry');
  retry.type = 'button'; bar.appendChild(barB); sRow.append(bar, note, cnt, retry); stat.append(steps, sMsg, sRow); stat.setAttribute('role', 'status');
  press(retry, e => { e.stopPropagation?.(); retry.blur(); onRetry?.(); });
  list.append(stat, emptyEl);
  function setStat(S) {
    // three green steps say nothing the dot and the line above do not (the owner, 6 December 2026): the status shows only when a step is not green or it has something to say
    stat.hidden = !S || (S.steps.every(k => k === 'ok') && !S.msg && S.bar == null && !S.cnt && !S.note && !S.retry); if (stat.hidden) return;
    S.steps.forEach((k, i) => { stEls[i].className = 'mpx-st ' + k; stEls[i].lastChild.textContent = S.labels[i]; });
    sMsg.textContent = S.msg || '';
    const hasBar = S.bar != null; bar.hidden = !hasBar; if (hasBar) barB.style.width = Math.round(Math.max(0, Math.min(1, S.bar)) * 100) + '%';
    cnt.textContent = S.cnt || ''; note.textContent = S.note || '';
    retry.hidden = !S.retry; retry.textContent = S.retry || ''; retry.classList.toggle('hot', !!S.hot);
    sRow.hidden = !hasBar && !S.cnt && !S.note && !S.retry;
  }
  function rowFor(h) {
    let r = rowsBy.get(h); if (r) return r;
    const row = el('div', 'mpx-r'), t = el('div', 'mpx-rt'), n = el('div', 'mpx-rn'), l = el('div', 'mpx-rl'), name = el('b'), veh = el('small'), place = el('span'), dist = el('span'), b = el('button', 'mpx-go');
    row.setAttribute('role', 'listitem'); b.type = 'button'; b.dataset.h = h; const bi = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); bi.setAttribute('viewBox', '0 0 24 24'); bi.setAttribute('aria-hidden', 'true'); const bt = el('span'); b.append(bi, bt);
    const f = el('button', 'mpx-go mpx-sf'); f.type = 'button'; f.dataset.h = h; f.hidden = true; f.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.5 12V8.5a1.5 1.5 0 0 1 3 0V11M9.5 10.5V7a1.5 1.5 0 0 1 3 0v3.5M12.5 10.5V7.5a1.5 1.5 0 0 1 3 0v3.5M15.5 11V9.5a1.5 1.5 0 0 1 3 0V14c0 3.5-2.6 6-6 6s-6-2-6-5.2V12.5a1.5 1.5 0 0 0-2.5-1"/></svg><span>Sciarra</span>';   // the challenge, on the row of a player close enough for it (the owner, 11 Dec 2026)
    n.append(name, veh); l.append(place, document.createTextNode(' · '), dist); t.append(n, l); row.append(t, b, f);
    r = { row, name, veh, place, dist, b, bi, bt, f, ik: '' }; rowsBy.set(h, r); return r;
  }
  function setList(L) {
    if (L.open && !root.classList.contains('list')) dispatchEvent(new Event('pd-online-card'));   // the call's card folds back to its telephone (src/jobs/call-card.js)
    root.classList.toggle('list', !!L.open);
    if (!L.open) { listSig = ''; return; }
    const sig = JSON.stringify(L); if (sig === listSig) return; listSig = sig;
    setStat(L.status); emptyEl.textContent = L.empty || ''; emptyEl.hidden = L.rows.length > 0 || !L.empty;
    const keep = new Set();
    L.rows.forEach((d, i) => {
      const r = rowFor(d.h); keep.add(d.h);
      if (r.name.textContent !== d.name) r.name.textContent = d.name;
      if (r.veh.textContent !== d.veh) r.veh.textContent = d.veh;
      if (r.place.textContent !== d.place) r.place.textContent = d.place;
      if (r.dist.textContent !== d.dist) r.dist.textContent = d.dist;
      r.dist.className = d.near ? 'near' : '';
      if (r.bt.textContent !== d.goLabel) r.bt.textContent = d.goLabel;
      if (r.ik !== d.kind) { r.ik = d.kind; r.bi.innerHTML = GO[d.kind] || ''; }
      r.b.className = 'mpx-go' + (d.fol ? ' fol' : d.near ? ' near' : ''); r.b.disabled = !d.go;
      r.f.hidden = !d.sf; r.f.classList.toggle('hot', !!d.sfHot);
      if (list.children[i + 2] !== r.row) list.insertBefore(r.row, list.children[i + 2] || null);   // in order, moved only when the order changed
    });
    for (const [h, r] of rowsBy) if (!keep.has(h)) { r.row.remove(); rowsBy.delete(h); }
  }
  function drop(l) { l.remove(); }
  function line(name, verb, text, mine) {
    const l = el('div', 'mpx-line' + (mine ? ' mine' : ''));
    l.append(el('span', 'mpx-n', name), document.createTextNode(' '), el('span', 'mpx-v', verb), document.createTextNode(' “' + text + '”'));
    feed.appendChild(l);
    while (feed.children.length > MAX_LINES) drop(feed.firstElementChild);
    const a = setTimeout(() => { l.classList.add('old'); const b = setTimeout(() => { drop(l); timers.delete(b); }, FADE_MS); timers.add(b); timers.delete(a); }, LINE_MS);
    timers.add(a);
  }
  function clear() { for (const t of timers) clearTimeout(t); timers.clear(); feed.textContent = ''; }
  return { root, talk, set, setList, line, clear, get lines() { return [...feed.children].map(l => l.textContent); } };
}
