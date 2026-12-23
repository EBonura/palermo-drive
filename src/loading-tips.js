// Tips on the loading screen. A classic script with no imports, deferred from index.html: it runs on its own as soon as the page is parsed, before the game's
// bundle (and the data it waits for) has arrived, so the tips are there for the whole of a slow download. One tip at a time, every few seconds, in the language of
// the Options (the saved setting, or ?lang=), in that language only, as everywhere in the game. It reads nothing but localStorage, fetches
// one item preview, and stops by itself when main.js takes #loading away. The build copies it, minified, to js/ (tools/build/build.mjs); the CSP allows it ('self').
// Every tip says something the game really does (checked against the code); the first one is always about the two upgrades of the Garage.
(function () {
  'use strict';
  // The game's own script did not arrive (a lost request, or a page older than the release on the server): the page is loaded again, once. An onerror on the
  // tag would be stopped by the CSP, and this script runs before the browser gets to that one. tools/build/runtime/loader.js does the same for the data files, with the same mark.
  // Once a visit, and never when the script did arrive (window.__pdStarted, set by its first line): on an iPhone an error came on the tag with the game already running, and
  // the mark was wiped at every start, so the page loaded again every two seconds for ever (23 Dec 2026).
  var errors = window.__pdErrors = [];   // what went wrong since the page opened
  addEventListener('error', function (e) {
    var tag = e.target && e.target.tagName;
    if (errors.length < 8) errors.push((tag ? tag + ' ' + (e.target.src || e.target.href || '') : String(e.message) + ' ' + (e.filename || '') + ':' + e.lineno + ':' + e.colno).slice(0, 300));
  }, true);
  addEventListener('unhandledrejection', function (e) { if (errors.length < 8) errors.push(('promise ' + (e.reason && (e.reason.stack || e.reason.message) || e.reason)).slice(0, 300)); });
  // Staging only: the title has not come up, so what went wrong is written over the loading screen, to be read from a screenshot (a phone has no console).
  if (typeof __PD_STAGING__ !== 'undefined' && __PD_STAGING__) setInterval(function () {
    var box = document.getElementById('loading'), pre = document.getElementById('pd-errors'), up = !box || box.classList.contains('gone'), t = performance.now();
    if (up || t < (errors.length ? 8000 : 25000)) { if (pre && up) pre.remove(); return; }
    if (!pre) {
      pre = document.createElement('pre'); pre.id = 'pd-errors';
      pre.style.cssText = 'position:fixed;left:0;right:0;top:0;z-index:99999;margin:0;padding:max(10px,env(safe-area-inset-top)) max(12px,env(safe-area-inset-right)) 10px max(12px,env(safe-area-inset-left));background:#000;color:#fff;font:12px/1.35 monospace;white-space:pre-wrap;word-break:break-all;text-align:left;pointer-events:none';
      document.body.appendChild(pre);
    }
    var app = document.querySelector('script[type=module]');
    pre.textContent = 'STAGING ' + (app ? app.src.split('/').pop() : '') + '  ' + Math.round(t / 1000) + ' s  script ' + (window.__pdStarted ? 'yes' : 'no') + '  data ' + (window.PALERMO_DATA ? 'yes' : 'no') + '\n' + (errors.length ? errors.join('\n') : 'no error seen');
  }, 1000);
  addEventListener('error', function (e) {
    if (!e.target || e.target.tagName !== 'SCRIPT' || e.target.type !== 'module' || window.__pdStarted) return;
    try { if (sessionStorage.getItem('pd-boot-again')) return; sessionStorage.setItem('pd-boot-again', '1'); } catch (_) { return; }
    setTimeout(function () { if (!window.__pdStarted) location.reload(); }, 1500);
  }, true);
  // The traffic's vehicles are worked out by a worker while the game's own script is still on its way (src/traffic/model-set.js takes them, or builds them itself). Only in the build:
  // the worker is a file it makes. The switches that change what a vehicle looks like are read from the page's address, which a worker does not see: with one of them it is not used.
  // Not on an iPhone or iPad (src/core/gentle.js, the same test): there it would take its memory at the moment the page reads the game's own file.
  var asked = /[?&]gentle=(on|off)(&|$)/.exec(location.search);
  var gentle = asked ? asked[1] === 'on' : /iP(hone|od|ad)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  if (typeof __PD_CAR_WORKER__ !== 'undefined' && !gentle && window.Worker && !/[?&](workers|vsurf|vehicleLOD)=off(&|$)/.test(location.search)) try {
    var cars = window.__pdCars = { started: false, worker: new Worker(__PD_CAR_WORKER__, { type: 'module' }) };
    cars.done = new Promise(function (r) {
      cars.worker.onmessage = function (e) { if (e.data === 'started') cars.started = true; else r(e.data && e.data.geos ? e.data : null); };
      cars.worker.onerror = function (e) { e.preventDefault(); r(null); };
    });
    cars.worker.postMessage('traffic');
  } catch (e) { window.__pdCars = null; }
  var TIPS = [   // [Palermitan, English]: what there is to do in the game, not which key does it (the owner, 6 December 2026)
    ['Ô Garage ti poi accattari i galleggianti: cu chiḍḍi guidi supra u mari.', 'You can buy floats in the Garage: with them you drive on the sea.'],
    ['Ô Garage c’è macari i ali: vuli supra a città fora ri missioni.', 'The Garage also sells wings: fly over the city in free roam.'],
    ['Puaitta i turisti e guadagni euru: ô Garage ti accatti mezzi nuavi e pezzi.', 'Drive tourists and earn euros: spend them on new vehicles and parts in the Garage.'],
    ['Ô Garage poi cangiari culuri, cerchi, alettuni, neon e macari u clacson.', 'In the Garage you can change colours, rims, spoilers, neon and even the horn.'],
    ['U telèfunu sona mentri guidi: rispunni e parti na missioni.', 'The phone rings while you drive: answer it and a mission starts.'],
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
    ['Paliaimmu avi tanti segreti: nta Collezioni sunnu ??? finu a quannu un li trovi.', 'Palermo has plenty of secrets: they show as ??? in Collections until you find them.'],
    ['Si fai truappu buiḍḍiellu arriva a pulizzìa: si ti fiaimmi ti fannu puru a multa.', 'Cause too much chaos and the police come: if you stop, they fine you too.'],
    ['Nni truavi nni Istagramm: @bonnie_studios_.', 'Find us on Instagram: @bonnie_studios_.'],
  ];
  // The thing turning on the left (the owner, 11 Dec 2026, in the way of Skyrim's loading screens): one of the items of the item system, drawn from src/events/item-art.js and baked by tools/loading/bake-items.mjs
  // into assets/ui/loading/<key>.bin (centred, packed positions, vertex colours and surface type). three.js is not there while the game loads, so the item is drawn by a few lines of plain WebGL: one buffer, one
  // draw call, no lighting (the items are unlit in the game too), a small canvas at the screen's pixel ratio, turned by the clock so a slow frame does not slow the turn. Without WebGL there is no model, only the
  // name and the tip. The names are the item system's own, as the owner wrote them (standard spelling).
  var ITEMS = [['calia', 'Calia e simienza'], ['pollanca', 'Pollanca'], ['rollo', 'Rollò cû wurstel'], ['pizzetta', 'Pizzetta ri Benny'], ['sfinciuni', 'Spinciuni'], ['barchetta', 'Barchetta con salame'],
    ['stigghiuala', 'Sticca ri stigghiuala'], ['mangiaebevi', 'Mangia e bevi'], ['panino', 'Panino panelle e crocchè'], ['accarne', 'Arancina accarne'], ['abburru', 'Arancina abburru'], ['babbaluci', 'Babbaluci'],
    ['mieusa', 'Pani câ mieusa'], ['pastafuinnu', 'Pasta cû fuinnu'], ['triplo', 'Triplo panelle, crocchè e milinciani fritti'], ['ascarettu', 'Ascarettu'], ['iris', 'Iris fritta'], ['brioscia', 'Brioscia cû tuppu'],
    ['cannualu', 'Cannualu câ ricutta'], ['cassatina', 'Cassatina'], ['setteveli', 'Setteveli'], ['azzusa', 'Azzusa'], ['autista', 'Autista'], ['cafe', 'Café'], ['forst', 'Forst atturrunata'], ['vinu', 'Vinu ri paisi'], ['zibibbu', 'Zibibbu'],
    ['ceres', 'Ceres con dita'], ['cicchetto', 'Cicchetto killer'], ['accendino', 'Accendino si chiama Pietro'], ['arancia', 'Aranci di Sicilia']];
  var EVERY = 4500, FADE = 320, FONT_WAIT = 1200, refresh = function () {};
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
  // ---- the model: plain WebGL, see above
  var modelCanvas = document.createElement('canvas'), M = null, sheetReady = false, mkey = '', mrun = false, mt0 = 0, mdim = 0;
  var mmul = function (a, b, o) { var i, j, k, t; for (i = 0; i < 4; i++) for (j = 0; j < 4; j++) { t = 0; for (k = 0; k < 4; k++) t += a[k * 4 + j] * b[i * 4 + k]; o[i * 4 + j] = t; } return o; };
  // Only yaw changes while the preview spins. Keep the projection and
  // scratch matrices for the lifetime of this small loading renderer.
  var ce = Math.cos(.38), se = Math.sin(.38), fov = 1 / Math.tan(Math.PI / 12), d = .98 / Math.sin(Math.PI / 12), nr = .5, fr = 10;
  var view = mmul(new Float32Array([fov,0,0,0, 0,fov,0,0, 0,0,(nr+fr)/(nr-fr),-1, 0,0,2*nr*fr/(nr-fr),0]),
    new Float32Array([1,0,0,0, 0,1,0,0, 0,0,1,0, 0,0,-d,1]), new Float32Array(16));
  var pitch = new Float32Array([1,0,0,0, 0,ce,se,0, 0,-se,ce,0, 0,0,0,1]);
  var yaw = new Float32Array(16), rotation = new Float32Array(16), transform = new Float32Array(16);
  yaw[5] = yaw[15] = 1;
  var mini = function () {
    var gl = modelCanvas.getContext('webgl', { antialias: true, alpha: true, depth: true, powerPreference: 'low-power' }); if (!gl) return null;
    var sh = function (t, src) { var o = gl.createShader(t); gl.shaderSource(o, src); gl.compileShader(o); return o; }, pr = gl.createProgram();
    gl.attachShader(pr, sh(gl.VERTEX_SHADER, `
      attribute vec3 p;
      attribute vec4 c;
      uniform mat4 m;
      varying vec3 v;
      varying vec2 uv;
      void main(){
        v=c.rgb;
        float code=floor(c.a*255.+.5);
        if(code>47.) code=0.; // cached untextured model
        float tile=floor(code/3.), axis=code-3.*tile;
        vec2 q=axis<.5?p.xy:axis<1.5?p.xz:p.zy;
        uv=(vec2(mod(tile,4.),floor(tile/4.))*64.+32.+q*29.)/256.;
        gl_Position=m*vec4(p,1.);
      }`));
    gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, `
      precision mediump float;
      varying vec3 v;
      varying vec2 uv;
      uniform sampler2D sheet;
      void main(){gl_FragColor=vec4(v*texture2D(sheet,uv).rgb*(255./160.),1.);}`));
    gl.linkProgram(pr); if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) return null;
    gl.useProgram(pr); gl.enable(gl.DEPTH_TEST); gl.enable(gl.CULL_FACE); gl.clearColor(0, 0, 0, 0);
    // Start with a neutral texel. The first model never waits on a texture.
    gl.bindTexture(gl.TEXTURE_2D,gl.createTexture());
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array([160,160,160,255]));
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
    var sheet=new Image();
    // With reduced motion, draw just once even when the binary arrives first.
    function finishSheet(){ if(!sheetReady){sheetReady=true;wakeModel();} }
    sheet.onerror=finishSheet;
    if(still) setTimeout(finishSheet,350);
    sheet.onload=function(){
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,sheet);
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
      finishSheet();
    };
    sheet.src='assets/ui/loading/surfaces.webp';
    return { gl: gl, pr: pr, p: gl.getAttribLocation(pr, 'p'), c: gl.getAttribLocation(pr, 'c'), m: gl.getUniformLocation(pr, 'm'), pb: gl.createBuffer(), cb: gl.createBuffer(), n: 0 };
  };
  function bindModel(buf) {
    var n = new Uint32Array(buf, 0, 1)[0], gl = M.gl;
    // Existing caches can still return the original float32 assets.
    var packed = buf.byteLength === 4 + 10*n;
    if (!packed && buf.byteLength !== 4 + 16*n) return false;
    gl.bindBuffer(gl.ARRAY_BUFFER, M.pb);
    gl.bufferData(gl.ARRAY_BUFFER, packed ? new Int16Array(buf,4,n*3) : new Float32Array(buf,4,n*3), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(M.p); gl.vertexAttribPointer(M.p, 3, packed ? gl.SHORT : gl.FLOAT, packed, 0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, M.cb); gl.bufferData(gl.ARRAY_BUFFER, new Uint8Array(buf, 4 + n * (packed ? 6 : 12), n * 4), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(M.c); gl.vertexAttribPointer(M.c, 4, gl.UNSIGNED_BYTE, true, 4, 0);
    M.n = n; return n > 0;
  }
  function drawModel(gl, a, projection, tilt) {
    var cy = Math.cos(a), sy = Math.sin(a);
    yaw[0] = yaw[10] = cy; yaw[2] = -sy; yaw[8] = sy;
    gl.uniformMatrix4fv(M.m, false, mmul(projection, mmul(tilt, yaw, rotation), transform));
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.drawArrays(gl.TRIANGLES, 0, M.n);
  }
  var mframe = function (now) {
    if (!mrun) return;
    mrun = false;
    if (!lboxEl || lboxEl.classList.contains('gone')) return;
    if (!M || !M.n || lboxEl.classList.contains('out')) return;   // nothing loaded yet, or the screen is faded out: no drawing
    var gl = M.gl, dpr = Math.min(window.devicePixelRatio || 1, 2), w = Math.round(modelCanvas.clientWidth * dpr);
    if (w !== mdim && w > 0) { mdim = w; modelCanvas.width = modelCanvas.height = w; gl.viewport(0, 0, w, w); }
    drawModel(gl, still ? 0.5 : 0.5 + (now - mt0) / 1000 * (Math.PI * 2 / 14), view, pitch);
    if (!still) { mrun = true; requestAnimationFrame(mframe); }
  };
  var wakeModel = function () {
    if (M && M.n && !mrun && (!still || sheetReady)) { mrun = true; mt0 = performance.now(); requestAnimationFrame(mframe); }
  };
  var showModel = function (key) {
    if (!M && M !== false) M = mini() || false;
    if (!M) return;
    mkey = key; modelCanvas.className = '';
    fetch('assets/ui/loading/' + key + '.bin').then(function (r) { return r.arrayBuffer(); }).then(function (buf) {
      if (mkey !== key) return;
      if (!bindModel(buf)) return;
      modelCanvas.className = 'on';
      wakeModel();
    }).catch(function () { /* no model */ });
  };
  // The loading screen and Sacchiatta never need to spin an item at the
  // same time. Lend the existing canvas, depth buffer and shader to one tile.
  var releasePreview, ortho = new Float32Array([.97,0,0,0, 0,.97,0,0, 0,0,-.97,0, 0,0,0,1]);
  function previewItem(tile, key, pose) {
    if (releasePreview) releasePreview();
    if (!tile || !M || still || !spin || M.gl.isContextLost()) return;
    var timer, frame, observer, request = new AbortController();
    function stop() {
      clearTimeout(timer);
      cancelAnimationFrame(frame);
      if (observer) observer.disconnect();
      request.abort();
      tile.classList.remove('sp-live');
      if (modelCanvas.parentNode === tile) {
        modelCanvas.className = '';
        spin.appendChild(modelCanvas);
        M.n = 0;
      }
      releasePreview = null;
    }
    releasePreview = stop;
    // Skip intermediate selections during a swipe. The baked mesh render
    // remains visible until the first live frame, also on slow connections.
    pd.idle.then(function () {
      if (request.signal.aborted) return;
      timer = setTimeout(async function () {
        if (!tile.isConnected || !lboxEl.classList.contains('gone')) return stop();
        try {
          var response = await fetch('assets/ui/loading/' + key + '.bin', {signal:request.signal});
          var buf = await response.arrayBuffer();
          if (request.signal.aborted) return;
          if (!response.ok || !tile.isConnected || !bindModel(buf)) return stop();
          var c=Math.cos(pose.pitch), s=Math.sin(pose.pitch);
          var tilt=new Float32Array([1,0,0,0, 0,c,s,0, 0,-s,c,0, 0,0,0,1]);
          var gl=M.gl, start=performance.now(), next=start;
          mkey = '';
          tile.appendChild(modelCanvas);
          mdim = Math.min(tile.closest(".sp-window") ? 384 : 240, Math.max(128, Math.ceil(tile.clientWidth * 2.3)));
          modelCanvas.width = modelCanvas.height = mdim;
          gl.viewport(0,0,mdim,mdim);
          function tick(now) {
            if (!tile.isConnected || gl.isContextLost()) return stop();
            if (now >= next) {
              drawModel(gl, pose.yaw + (now-start)*.00145, ortho, tilt);
              next = Math.max(next+1000/24, now);
            }
            frame = requestAnimationFrame(tick);
          }
          // A shop or finder row may be scrolled completely out of view.
          if (window.IntersectionObserver) {
            observer = new IntersectionObserver(function (entries) {
              if (request.signal.aborted) return;
              cancelAnimationFrame(frame);
              if (entries[entries.length-1].isIntersecting) frame=requestAnimationFrame(tick);
            });
            observer.observe(tile);
          }
          tick(start);
          if (!request.signal.aborted) tile.classList.add('sp-live');
        } catch (e) { if (!request.signal.aborted) stop(); }
      }, 85);
    });
  }
  var lboxEl = document.getElementById('loading');
  try {
    var box = document.getElementById('loading'), el = document.getElementById('tip');
    if (!box || !el) return;
    // the turning item and its name, on the left; the tip moves to the right of it (a row under the title and the bar)
    var row, nm, pickItem = function () { return ITEMS[Math.floor(Math.random() * ITEMS.length)]; };
    try {
      var q = /[?&]item=([a-z]+)/.exec(location.search), pick = pickItem(), k;
      if (q) for (k = 0; k < ITEMS.length; k++) if (ITEMS[k][0] === q[1]) pick = ITEMS[k];
      var fig = document.createElement('div'), spin = document.createElement('div');
      row = document.createElement('div'); nm = document.createElement('div');
      row.id = 'lrow'; fig.id = 'litem'; spin.id = 'lspin'; nm.id = 'lname'; nm.textContent = pick[1];
      spin.appendChild(modelCanvas); fig.appendChild(spin); fig.appendChild(nm); row.appendChild(fig); box.appendChild(row); row.appendChild(el);
      showModel(pick[0]);
    } catch (e) { /* no model: the tip alone, as before */ }
    var lang = 'it', m = /[?&]lang=(it|en)(&|$)/.exec(location.search);
    try { var saved = JSON.parse(localStorage.getItem('palermoDrive.settings.v1') || 'null'); if (saved && (saved.lang === 'it' || saved.lang === 'en')) lang = saved.lang; } catch (e) { /* storage unavailable: Italian */ }
    if (m) lang = m[1];
    // the "turn your phone" prompt (src/ui/mobile.js) does not exist until the game's code has arrived, and the loading screen must never be the only thing seen in portrait on a phone (the owner, 11 Dec 2026):
    // the same prompt is put up here at once, over the loading screen (src/mobile.css .rot[data-early]); mobile.js takes it away when it brings its own, which looks the same
    try {
      if (matchMedia('(pointer: coarse)').matches || (navigator.maxTouchPoints > 0 && matchMedia('(hover: none)').matches) || /[?&]touch\b/.test(location.search)) {
        var rot = document.createElement('div'), en = lang === 'en';
        rot.className = 'rot'; rot.setAttribute('data-early', '');
        rot.innerHTML = '<div class="rot-ring"><svg class="rot-arc" viewBox="0 0 120 120" aria-hidden="true"><path d="M24 40 A42 42 0 0 1 96 36"/><path class="rot-head" d="M97 20 L97 38 L79 36"/></svg>' +
          '<svg class="rot-phone" viewBox="0 0 64 64" aria-hidden="true"><rect x="19" y="5" width="26" height="54" rx="6"/><path d="M28 10h8"/><circle cx="32" cy="53" r="1.8"/></svg></div>' +
          '<div class="rot-t"></div><div class="rot-card"><i aria-hidden="true">i</i><p class="rot-it"></p></div>';
        rot.querySelector('.rot-t').textContent = en ? 'Turn your phone sideways' : 'Gira u telèfunu ri latu';
        rot.querySelector('.rot-it').textContent = en ? 'If the page doesn\'t rotate (it happens inside Instagram or Facebook), open it in your phone\'s browser: menu \u22ee or \u22ef, then "Open in browser".' : 'Se la pagina non gira (succede aprendo il link da Instagram o Facebook), àprila nel browser del telefono: menu \u22ee o \u22ef, poi "Apri nel browser".';
        document.body.appendChild(rot);
      }
    } catch (e) { /* no early prompt: the game's own comes with its code */ }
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
    // The same screen comes back over a long screen transition (pdLoading.content, below): another item, another tip.
    refresh = function () {
      if (!begun || !nm) return;
      var again = pickItem(); nm.textContent = again[1]; showModel(again[0]);
      show(); el.className = 'on'; rotate();
    };
    // The tip is set in Barlow and Barlow Condensed (font-display: swap): shown at once it would start in the fallback face and jump when the real one arrives. The fonts are
    // preloaded by index.html; the tip stays invisible until document.fonts has them, but never longer than FONT_WAIT, so a slow network still gets its text. Nothing else waits.
    if (document.fonts && document.fonts.load) {
      setTimeout(go, FONT_WAIT);
      try { Promise.all(['600 1em Barlow', 'italic 400 1em Barlow', '700 1em "Barlow Condensed"'].map(function (f) { return document.fonts.load(f); })).then(go, go); } catch (e) { go(); }
    } else go();
  } catch (e) { /* the tips are a nicety: never let them break loading */ }
  // The squares and the order of things (the owner, 11 Dec 2026): the pink and black squares of the screen transitions flip in over the page and, as the wave is half way, the shade, item, name and tip fade
  // in under it; on the way out they fade out and the squares flip away behind them. The first load, main.js (pdLoading.leave) and every screen transition (src/ui/transition.js: cover, content, leave) all go
  // through here, so the whole game has the one loading screen. Each square is an element with its own transform animation (Web Animations, delayed along the diagonal), which the browser runs on the
  // compositor: a phone with its main thread busy loading the world still flips them smoothly. #lsq is a black sheet from the first paint; the screen itself (#loading) has no background but its shade.
  var sq = document.getElementById('lsq'), lbox = document.getElementById('loading'), sqs = [], COLS = 14, SQFLIP = 0.42, shownOnce = false, still = false;
  try { still = matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { /* squares flip */ }
  var build = function () {
    // Keep the same animated nodes through a turn. A square centred on
    // the longer viewport axis covers portrait and landscape even while
    // JS is busy decoding the city and resize events are still queued.
    var rows = COLS, span = 2 * COLS - 2, r, c, d, frag = document.createDocumentFragment();
    sq.textContent = ''; sqs.length = 0;
    sq.style.setProperty('--tile', 'calc(100vmax / ' + COLS + ')');
    for (r = 0; r < rows; r++) for (c = 0; c < COLS; c++) {
      d = document.createElement('i');
      d.style.cssText = 'left:calc(50% + var(--tile) * ' + (c-COLS/2) + ');top:calc(50% + var(--tile) * ' + (r-rows/2) + ');background:' + ((c + r) & 1 ? '#0b0709' : '#e8559a');
      d._k = (c + r) / span; frag.appendChild(d); sqs.push(d);
    }
    sq.appendChild(frag);
  };
  var flip = function (dir, ms) {   // dir 1: every square from nothing to whole, -1: whole to nothing; resolves when the last one is done
    var from = dir > 0 ? 0 : 1, to = 1 - from, all = [];
    sqs.forEach(function (d) {
      var a = d.animate([{ transform: 'scaleX(' + from + ')' }, { transform: 'scaleX(' + to + ')' }],
        { duration: still ? 1 : ms * SQFLIP, delay: still ? 0 : d._k * (1 - SQFLIP) * ms, fill: 'both', easing: dir > 0 ? 'ease-out' : 'ease-in' });
      all.push(a.finished.catch(function () { /* cancelled */ }));
    });
    return Promise.all(all);
  };
  var settle = function (ms) { return new Promise(function (res) { setTimeout(res, ms); }); };
  var pd = window.pdLoading = {
    previewItem: previewItem,
    covered: Promise.resolve(),   // the squares are all up (or no cover was asked for)
    idle: Promise.resolve(),      // nothing is flipping away
    // over: a screen transition, the squares go over the running game (and the screen waits unseen until content(true)); false: the first load, over the black sheet
    cover: function (ms, over) {
      if (!sq || !lbox) return Promise.resolve();
      return pd.idle.then(function () {
        if (releasePreview) releasePreview();
        if (over) { lbox.classList.remove('gone'); lbox.classList.add('again', 'out'); sq.className = 'on over'; }
        build();
        return (pd.covered = flip(1, ms));
      });
    },
    content: function (on) {   // the shade, the title, the item with its name and the tip fade in or out (the CSS transition of #loading)
      if (!lbox) return Promise.resolve();
      if (on && releasePreview) releasePreview();
      if (on) { if (shownOnce) refresh(); shownOnce = true; lbox.classList.remove('out'); wakeModel(); }
      else lbox.classList.add('out');
      return settle(on ? 0 : 420);
    },
    // out: the text starts to fade and, a little later, the squares flip away behind it; onReveal is called when they start
    leave: function (onReveal, ms) {
      if (!sq || !lbox) return Promise.resolve();
      return (pd.idle = pd.covered.then(function () {
        lbox.classList.add('out');
        return settle(200);
      }).then(function () {
        if (onReveal) onReveal();
        sq.classList.add('rev');
        return flip(-1, ms || 560);
      }).then(function () { sq.className = ''; sq.textContent = ''; sqs.length = 0; lbox.classList.remove('again'); lbox.classList.add('out', 'gone'); }));
    }
  };
  if (still) window.addEventListener('resize', function () { wakeModel(); });
  // the first screen: the squares flip in and the text fades in when the wave is half way
  if (sq && lbox) {
    // the fade is a delayed animation fixed at the start (the compositor runs it), not a timer: while the game loads the main thread is busy and a timer fires late, which left a gap after the squares
    pd.cover(560, false);
    lbox.classList.remove('out');
    try { lbox.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 500, delay: 250, fill: 'backwards', easing: 'ease-out' }); } catch (e) { /* the CSS transition fades it */ }
    shownOnce = true;
  }
}());
