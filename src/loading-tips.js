// Tips on the loading screen. A classic script with no imports, deferred from index.html: it runs on its own as soon as the page is parsed, before the game's
// bundle (and the data it waits for) has arrived, so the tips are there for the whole of a slow download. One tip at a time, every few seconds, in the language of
// the Options (the saved setting, or ?lang=), in that language only, as everywhere in the game. It reads nothing but localStorage, fetches
// nothing, and stops by itself when main.js takes #loading away. The build copies it, minified, to js/ (tools/build/build.mjs); the CSP allows it ('self').
// Every tip says something the game really does (checked against the code); the first one is always about the two upgrades of the Garage.
(function () {
  'use strict';
  var TIPS = [   // [Palermitan, English]: what there is to do in the game, not which key does it (the owner, 6 December 2026)
    ['Ô Garage ti poi accattari i galleggianti: cu chiḍḍi guidi supra u mari.', 'You can buy floats in the Garage: with them you drive on the sea.'],
    ['Ô Garage c’è macari i ali: cu chiḍḍi vuli supra a città.', 'The Garage also sells wings: with them you fly over the city.'],
    ['Puaitta i turisti e guadagni euru: ô Garage ti accatti mezzi nuavi e pezzi.', 'Drive tourists and earn euros: spend them on new vehicles and parts in the Garage.'],
    ['Ô Garage poi cangiari culuri, cerchi, alettuni, neon e macari u clacson.', 'In the Garage you can change colours, rims, spoilers, neon and even the horn.'],
    ['U telefunu sona mentri guidi: rispunni e parti na missioni.', 'The phone rings while you drive: answer it and a mission starts.'],
    ['Cu jetta a munnizza nta strata o lassa a màchina in terza fila? Scinni e dàcci na buaffa.', 'Someone dumping rubbish or parked in triple file? Get out and give them a slap.'],
    ['Duni troppi buaffi e a genti ti rispunni: parti a Sciarra, cû quaittiari ca fa u tifu.', 'Slap too many people and they slap back: a Sciarra starts, with the whole street cheering.'],
    ['A piari, unni u pirìculu è avutu, ti fannu u fiaimmu: si un vinci a Sciarra ti futtinu i pìcciuli.', 'On foot, where the danger is high, people stop you: lose the Sciarra and they take your money.'],   // DRAFT for the owner (11 Dec 2026)
    ['A piari ti poi jittari a mari e natari.', 'On foot you can jump in the sea and swim.'],
    ['Ri notti i pub su apierti: fèrmati â puaitta e pìgghiati na birra. Doppu tri, a strata abballa.', 'At night the pubs are open: stop at the door for a beer. After three, the street starts to dance.'],
    ['Ô Fistinu passa vicinu ô carru râ Santuzza: ti fa u miràculu.', 'At the Festino, drive close to the Santuzza’s carro: she grants you a miracle.'],
    ['Pâ città ci sunnu 31 cassetti ammucciati: pìgghiali e sèntili nta radio.', '31 cassette tapes are hidden around the city: pick them up and play them on the radio.'],
    ['Tri radio ppì tri gusti: Abbanniata, Lamiera e Palifornia.', 'Three radio stations for three tastes: Abbanniata, Lamiera and Palifornia.'],
    ['Ri jornu l’arrotinu gira u so quaittiari cû megafonu: u senti prima ri vìdirlu.', 'By day the knife-grinder tours his quarter with a loudspeaker: you hear him before you see him.'],
    ['Nta via Notarbartolo c’è l’Àrbulu Falcone: passacci chianu chianu.', 'On Via Notarbartolo stands the Albero Falcone: go past it slowly.'],
    ['Online a città è china ri genti: nta lista viri unn’è ognunu, e cu Raggiungi ci arrivi.', 'Online the city fills up: the list shows where everyone is, and Raggiungi takes you there.'],
    ['Ô stadiu Barbera c’è un palluni: spìngilu cû lapa e fai gol.', 'At the Barbera stadium there is a ball: push it with the lapa and score.'],
    ['Reti, muretti e siepi ri giardinu si ruimpinu si ci vai fuaitti.', 'Fences, garden walls and hedges break if you hit them hard enough.'],
    ['Paliaimmu ha tanti segreti: nta Collezioni sunnu ??? finu a quannu un li trovi.', 'Palermo has plenty of secrets: they show as ??? in Collections until you find them.'],
    ['Si fai truappu buiḍḍiellu arriva a pulizzìa: si ti fiaimmi ti fannu puru a multa.', 'Cause too much chaos and the police come: if you stop, they fine you too.'],
    ['Nni truavi nni Istagramm: @bonnie_studios_.', 'Find us on Instagram: @bonnie_studios_.'],
  ];
  // The thing turning on the left (the owner, 11 Dec 2026, in the way of Skyrim's loading screens): one of the 29 items of the item system, drawn from src/events/item-art.js and baked to a strip of
  // 48 views (assets/ui/loading/<key>.webp, tools/loading/render-items.mjs). A CSS animation steps through the strip, so there is no three.js, no canvas and no script work while the game loads;
  // only the one strip picked is fetched, about 100 KB beside a bundle of megabytes. The names are the item system's own, as the owner wrote them (standard spelling).
  var ITEMS = [['calia', 'Calia e simienza'], ['pollanca', 'Pollanca'], ['rollo', 'Rollò cû wurstel'], ['pizzetta', 'Pizzetta ri Benny'], ['sfinciuni', 'Sfinciuni'], ['barchetta', 'Barchetta con salame'],
    ['stigghiuala', 'Sticca ri stigghiuala'], ['mangiaebevi', 'Mangia e bevi'], ['panino', 'Panino panelle e crocchè'], ['accarne', 'Arancina accarne'], ['abburru', 'Arancina abburru'], ['babbaluci', 'Babbaluci'],
    ['mieusa', 'Pani câ mieusa'], ['pastafuinnu', 'Pasta cû fuinnu'], ['triplo', 'Triplo panelle, crocchè e milinciani fritti'], ['ascarettu', 'Ascarettu'], ['iris', 'Iris fritta'], ['brioscia', 'Brioscia cû tuppu'],
    ['cannualu', 'Cannualu câ ricutta'], ['setteveli', 'Setteveli'], ['azzusa', 'Azzusa'], ['autista', 'Autista'], ['cafe', 'Café'], ['forst', 'Forst atturrunata'], ['vinu', 'Vinu ri paisi'], ['zibibbu', 'Zibibbu'],
    ['ceres', 'Ceres con dita'], ['cicchetto', 'Cicchetto killer'], ['accendino', 'Accendino si chiama Pietro']];
  var EVERY = 4500, FADE = 320, FONT_WAIT = 1200;
  // One more tip, only for a phone in a browser tab: how to pin the game to the home screen (full screen, no browser bar). Not on a computer, not once it runs standalone or fullscreen;
  // the iPhone gets its own steps. The menu names are the browser's own (Italian ones, as the phone shows them).
  try {
    var phone = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window,
      pinned = matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches || navigator.standalone === true,
      ios = /iP(hone|od|ad)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    if (phone && !pinned) TIPS.push(ios
      ? ['Mèttiti Palermo Drive nta schermata Home: Condividi, «Aggiungi alla schermata Home», e s’apri a schermu sanu comu n’app.', 'Pin Palermo Drive to your home screen: Share, “Add to Home Screen”, and it opens full screen like an app.']
      : ['Mèttiti Palermo Drive nta schermata Home: menu rû browser (⋮), «Aggiungi a schermata Home», e s’apri a schermu sanu comu n’app.', 'Pin Palermo Drive to your home screen: browser menu (⋮), “Add to Home screen”, and it opens full screen like an app.']);
  } catch (e) { /* no media queries: no tip */ }
  try {
    var box = document.getElementById('loading'), el = document.getElementById('tip');
    if (!box || !el) return;
    // the turning item and its name, on the left; the tip moves to the right of it (a row under the title and the bar)
    var row, pic, nm, pickItem = function () { return ITEMS[Math.floor(Math.random() * ITEMS.length)]; };
    try {
      var q = /[?&]item=([a-z]+)/.exec(location.search), pick = pickItem(), k;
      if (q) for (k = 0; k < ITEMS.length; k++) if (ITEMS[k][0] === q[1]) pick = ITEMS[k];
      var fig = document.createElement('div'), spin = document.createElement('div');
      row = document.createElement('div'); pic = new Image(); nm = document.createElement('div');
      row.id = 'lrow'; fig.id = 'litem'; spin.id = 'lspin'; nm.id = 'lname'; nm.textContent = pick[1];
      pic.alt = ''; pic.decoding = 'async'; pic.onload = function () { pic.className = 'on'; }; pic.src = 'assets/ui/loading/' + pick[0] + '.webp';
      spin.appendChild(pic); fig.appendChild(spin); fig.appendChild(nm); row.appendChild(fig); box.appendChild(row); row.appendChild(el);
    } catch (e) { /* no model: the tip alone, as before */ }
    var lang = 'it', m = /[?&]lang=(it|en)(&|$)/.exec(location.search);
    try { var saved = JSON.parse(localStorage.getItem('palermoDrive.settings.v1') || 'null'); if (saved && (saved.lang === 'it' || saved.lang === 'en')) lang = saved.lang; } catch (e) { /* storage unavailable: Italian */ }
    if (m) lang = m[1];
    var big = lang === 'en' ? 1 : 0;
    // the order: one of the two upgrade tips first, then the others shuffled
    var first = Math.random() < 0.5 ? 0 : 1, rest = [], i, j, t;
    for (i = 2; i < TIPS.length; i++) rest.push(i);
    for (i = rest.length - 1; i > 0; i--) { j = Math.floor(Math.random() * (i + 1)); t = rest[i]; rest[i] = rest[j]; rest[j] = t; }
    var order = [first].concat(rest, [1 - first]), at = 0;
    var kicker = document.createElement('span'), l1 = document.createElement('span');
    kicker.className = 'tip-k'; l1.className = 'tip-1';
    kicker.textContent = lang === 'en' ? 'Tip' : 'Cunsigghiu';
    el.appendChild(kicker); el.appendChild(l1);
    var show = function () {
      var tip = TIPS[order[at]]; at = (at + 1) % order.length;
      l1.textContent = tip[big];
      l1.lang = big ? 'en' : 'it';
    };
    var timer = 0, begun = false;
    var rotate = function () {   // the rotation of the tips, until the screen goes away (main.js takes it off, or a transition is over)
      clearInterval(timer);
      timer = setInterval(function () {
        if (!document.getElementById('loading') || box.classList.contains('out')) { clearInterval(timer); return; }
        el.className = '';
        setTimeout(function () { show(); el.className = 'on'; }, FADE);
      }, EVERY);
    };
    var go = function () {   // the first tip and then the rotation, once the fonts it is set in have arrived (or FONT_WAIT has passed)
      if (begun || !document.getElementById('loading')) return;
      begun = true;
      show(); el.className = 'on'; rotate();
    };
    // The same screen comes back over a long screen transition (src/ui/transition.js, 'pd-loading-show'): another item, another tip.
    addEventListener('pd-loading-show', function () {
      if (!begun || !pic) return;
      var again = pickItem(), url = 'assets/ui/loading/' + again[0] + '.webp'; if (pic.getAttribute('src') !== url) { pic.className = ''; pic.src = url; } nm.textContent = again[1];
      show(); el.className = 'on'; rotate();
    });
    // The tip is set in Barlow and Barlow Condensed (font-display: swap): shown at once it would start in the fallback face and jump when the real one arrives. The fonts are
    // preloaded by index.html; the tip stays invisible until document.fonts has them, but never longer than FONT_WAIT, so a slow network still gets its text. Nothing else waits.
    if (document.fonts && document.fonts.load) {
      setTimeout(go, FONT_WAIT);
      try { Promise.all(['600 1em Barlow', 'italic 400 1em Barlow', '700 1em "Barlow Condensed"'].map(function (f) { return document.fonts.load(f); })).then(go, go); } catch (e) { go(); }
    } else go();
  } catch (e) { /* the tips are a nicety: never let them break loading */ }
}());
