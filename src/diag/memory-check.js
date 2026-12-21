// ?memcheck keeps a bounded trace in this tab only. Add &glrec to estimate
// WebGL allocation sizes. Neither the JS heap nor WebGL counts measure RSS.
const KEY = 'pd.memory-check.v1';
export function startMemoryCheck(renderer, sfida, canvasStats, game) {
  const canvas = renderer.domElement;
  const button = document.createElement('button');
  button.id = 'pd-memory';
  button.type = 'button';
  button.style.cssText = 'position:fixed;top:env(safe-area-inset-top,0px);left:50%;transform:translateX(-50%);z-index:100002;padding:7px 10px;font:bold 12px monospace;background:#1b111be6;color:#ffdc84;border:1px solid #ffdc84;border-radius:12px;white-space:nowrap';
  const panel = document.createElement('div');
  panel.id = 'pd-memory-report';
  panel.style.cssText = 'position:fixed;inset:12% 8% 8%;z-index:100003;background:#201621fa;color:white;border-radius:15px;padding:15px;overflow:auto;font:13px/1.45 monospace;touch-action:pan-y;user-select:text;-webkit-user-select:text';
  panel.hidden = true;
  const close = document.createElement('button'), copy = document.createElement('button');
  const output = document.createElement('div');
  output.style.whiteSpace = 'pre-wrap';
  close.textContent = 'Chiudi'; copy.textContent = 'Copia dati';
  for (const el of [close,copy]) el.style.cssText = 'font:600 15px sans-serif;color:#231621;background:#ffa3c5;border:none;border-radius:10px;padding:10px 18px;margin:0 10px 10px 0';
  panel.append(close,copy,output);
  document.body.append(button,panel);
  const run = {version:document.querySelector('meta[name=pd-version]')?.dataset.name, at:new Date().toISOString(), rows:[], peak2D:0, peakGL:null};
  let previous, saved = true, lastPhase, lastTime = -Infinity;
  try {
    const value = JSON.parse(sessionStorage.getItem(KEY));
    if (Array.isArray(value?.rows)) previous = value;
  } catch { saved = false; }
  const round = n => Math.round(n*10)/10;
  const sample = event => {
    const now = performance.now();
    const phase = sfida.active() ? sfida.debug().phase : sfida.camOn() ? 'leaving' : game.state === 'play' ? 'street' : game.state;
    if (!event && (document.hidden || (lastPhase === phase && now-lastTime < 2000))) return;
    lastPhase = phase; lastTime = now;
    const {textures,geometries} = renderer.info.memory;
    const surface = canvasStats(), gl = window.__glrec?.summary(1);
    const heap = performance.memory?.usedJSHeapSize;
    const row = [round(now/1000),event || phase,textures,geometries,round(surface.mb),
      gl ? round(gl.texMB+gl.bufMB+gl.rbMB) : null, heap ? round(heap/1048576) : null];
    run.peak2D = round(surface.peakMB);
    if (gl) run.peakGL = gl.peakMB.all;
    run.rows.push(row);
    if (run.rows.length > 90) run.rows.shift();
    try { sessionStorage.setItem(KEY,JSON.stringify(run)); } catch { saved = false; }
    button.textContent = 'MEM' + (previous ? ' ↶ ' : ' ') + (gl ? Math.round(row[5])+' MiB GL' : textures+' tex') + (saved ? '' : ' !');
  };
  const report = data => [
    (data.version || 'local')+' · '+data.at,
    'Picchi stimati in MiB · WebGL '+(data.peakGL ?? '—')+' · Canvas 2D '+data.peak2D,
    'Sec · Fase · Texture · Geometrie · Canvas MiB · GL MiB · JS MiB',
    ...data.rows.slice().reverse().map(row=>row.map(v=>v ?? '—').join(' · '))
  ].join('\n');
  button.onclick = () => {
    output.textContent = [
      'Stime separate, non RAM totale. — indica un dato non disponibile.',
      saved ? '' : 'Salvataggio in questa scheda non disponibile.',
      previous ? 'Prima della ricarica\n'+report(previous) : '',
      'Sessione corrente\n'+report(run)
    ].filter(Boolean).join('\n\n');
    panel.hidden = false;
    panel.scrollTop = 0;
    copy.textContent = 'Copia dati';
  };
  close.onclick = () => { panel.hidden = true; };
  copy.onclick = async () => {
    try { await navigator.clipboard.writeText(output.textContent); copy.textContent = 'Copiato'; }
    catch { copy.textContent = 'Seleziona il testo'; }
  };
  canvas.addEventListener('webglcontextlost',()=>sample(document.hidden?'lost-hidden':'lost'));
  canvas.addEventListener('webglcontextrestored',()=>sample('restored'));
  addEventListener('pd-sfida-end',()=>sample('return'));
  addEventListener('pagehide',()=>sample('pagehide'));
  document.addEventListener('visibilitychange',()=>sample(document.hidden?'hidden':'visible'));
  sample('start');
  setInterval(()=>sample(),300);
}
