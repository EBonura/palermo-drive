import { assignRenderTrial } from './render-trial.js';
// Gameplay field measurements. No player name, stable identifier or physical location.
// Gaps are measured on drawn frames, independently of the simulation's 100 ms clamp.
import { gpuFamily } from './gpu-family.js';

const endpoint = typeof __PD_FIELD__ === 'string' ? __PD_FIELD__ : '';
const bounds = [16.7,20,25,33.34,40,50,67,100,150,250,500,1000,2000,5000];
export function accumulator(send) {
  const hist = new Uint32Array(bounds.length + 1), rows = [];
  let last = NaN, current, elapsed = 0, batch = 0, skips = 0;
  function flush() {
    if (!rows.length) return;
    // No ordered trail. The same cell, activity and play-age bucket share one row.
    rows.sort((a,b) => a[0]-b[0] || a[1]-b[1] || a[2]-b[2] || a[3]-b[3]);
    for (const row of rows) for (let j=5; j<=11; j++) row[j] = Math.round(row[j]);
    send('batch', {hist:Array.from(hist), cells:rows.slice(), skips});
    rows.length = batch = skips = 0;
    hist.fill(0); current = null;
  }
  return {
    flush,
    reset() { last = NaN; },
    skip() { if (last === last) skips++; },
    frame(now, car, active, walking, pixels) {
      if (!active) { last = NaN; return; }
      const gap = now - last;
      last = now;

      const x = Math.floor(car.x/500), z = Math.floor(car.z/500);
      const mode = walking ? 0 : car.flying ? 2 : 1;
      const age = elapsed < 60000 ? 0 : elapsed < 300000 ? 1 : elapsed < 600000 ? 2 : elapsed < 1200000 ? 3 : 4;
      this.x = x; this.z = z; this.mode = mode; this.age = age;
      if (!(gap > 0)) return;
      let r = current;
      if (!r || r[0] !== x || r[1] !== z || r[2] !== mode || r[3] !== age) {
        r = null;
        for (const prev of rows) if (prev[0] === x && prev[1] === z && prev[2] === mode && prev[3] === age) { r = prev; break; }
        if (!r) {
          if (rows.length >= 24) flush();
          r = [x,z,mode,age,0,0,0,0,0,0,0,0]; rows.push(r);
        }
        current = r;
      }
      let i = 0;
      while (i < bounds.length && gap > bounds[i]) i++;
      hist[i]++;
      r[4]++; r[5] += gap;
      r[6] += Math.max(0,gap-1000/60); r[7] += Math.max(0,gap-1000/30);
      if (gap >= 100) r[8]++;
      if (gap >= 250) r[9]++;
      r[10] = Math.max(r[10],gap);
      r[11] += (pixels-r[11])/r[4];
      elapsed += gap; batch += gap;
      if (batch >= 60000) flush();
    }
  };
}
// Attach compact one-minute windows to the existing play log. Keep the queue
// bounded even when somebody stands still for an hour before their first join.
export function fieldQueue() {
  const rows = [];
  let bytes = 2;
  return {
    push(event) {
      // Field metadata and keys are all ASCII. Budget the JSON separators too.
      const size = JSON.stringify(event).length + 1;
      if (size > 4096) return;
      while (rows.length >= 16 || bytes + size > 12288) {
        const probe = rows.findIndex(r=>r.event.t==='probe');
        bytes -= rows.splice(probe < 0 ? 0 : probe,1)[0].size;
      }
      rows.push({event,size});
      bytes += size;
    },
    take() {
      bytes = 2;
      return rows.splice(0).map(r=>r.event);
    }
  };
}
// One read per existing batch, never per frame. Only counters leave the client.
export function netDeltas(read, readStreet) {
  const keys=['tx','combined','predictions','corrections','errorCm','sleepMs'];
  // Observe existing peer checks only. No new probes, packets or actor identifiers.
  const sync=readStreet ? ['lagChecks','lagMismatch','lagErrorMs','lagSevere','walkerRepairs','wreckRepairs','applied','ignored','expired','limited'] : [];
  let previous=keys.concat(sync).map(()=>0);
  return () => {
    try {
      const stats=read();
      const next=keys.map(k=>Math.round(stats[k]));
      if (readStreet) {
        const street=readStreet();
        for (const key of sync) next.push(Math.round(street[key]));
      }
      if (!next.every(v=>Number.isSafeInteger(v)&&v>=0)) return;
      const delta=next.map((v,i)=>Math.min(2e9,v>=previous[i]?v-previous[i]:v));
      previous=next;
      return delta.some(Boolean)?delta:undefined;
    } catch { return undefined; }
  };
}

function start() {
  if (navigator.globalPrivacyControl || navigator.doNotTrack === '1') return null;
  const inline = !endpoint.includes('joinlog-stg-');
  const queue = fieldQueue();
  const local = !inline
    ? location.hostname !== 'stg.palermo-drive.it'
    : !['palermo-drive.it','www.palermo-drive.it'].includes(location.hostname) || navigator.webdriver;
  const vid = Array.from(crypto.getRandomValues(new Uint8Array(8)), b=>b.toString(16).padStart(2,'0')).join('');
  const ua = navigator.userAgent;
  const browser = /Firefox|FxiOS/i.test(ua) ? 'firefox' : /Chrome|CriOS/i.test(ua) ? 'chrome' : /Safari/i.test(ua) ? 'safari' : 'other';
  const meta = {v:2,vid,g:document.querySelector('meta[name=pd-version]')?.dataset.name || '0.5.dev',
    d:matchMedia('(pointer: coarse)').matches ? 'phone':'desktop', gpu:'other',browser,sample:1};
  let seq = 0, canvas, played = false, lost = false, recovering = false, losses = 0;
  // Staging has no play log. Send only the anonymous diagnostics envelope
  // to its own receiver and follow the same pacing header as live reports.
  let interval = 60000, sentAt = 0;
  function upload(beacon) {
    if (inline || local) return;
    const rows = queue.take();
    if (!rows.length) return;
    sentAt = performance.now();
    const body = JSON.stringify(rows);
    if (beacon && navigator.sendBeacon?.(endpoint,body)) return;
    fetch(endpoint,{method:'POST',body,keepalive:true,credentials:'omit',mode:'cors',referrerPolicy:'origin'})
      .then(r=>{
        const seconds = Number(r.headers.get('X-Report-Seconds'));
        interval = r.ok && [60,180,300].includes(seconds) ? seconds*1000 : 300000;
      }).catch(()=>{interval=300000;});
  }
  let network;
  function send(t, data) {
    try {
      const event = {...meta,seq:seq++,ms:Math.round(performance.now()),hid:+document.hidden,t,...data};
      if (network && t==='batch') {
        const delta=network();
        if (delta) event.net=delta;
      }
      queue.push(event);
      if (!inline && (t==='play' || t==='error' || t==='lost' || event.ms-sentAt>=interval)) upload(false);
    } catch { /* Unavailable storage, quota and network errors never stop gameplay. */ }
  }
  const counts = accumulator(send);
  function suspend() { counts.reset(); counts.flush(); try { upload(true); } catch {} }
  document.addEventListener('visibilitychange',()=>document.hidden ? suspend() : counts.reset());
  addEventListener('pagehide',suspend);
  addEventListener('pageshow',counts.reset);
  screen.orientation?.addEventListener?.('change',counts.reset);
  send('boot');
  return {
    counts, skip:counts.skip, stage:send,
    timing: true,
    queueProbe: true, // one non-blocking observation per random baseline if GPU timing is unavailable
    multiplayer(read, readStreet) { network=netDeltas(read, readStreet); },
    take(final) {
      if (final) counts.flush();
      return queue.take();
    },
    ready(renderer) {
      canvas = renderer.domElement;
      meta.gpu = gpuFamily(renderer, meta);
      meta.chip ||= meta.gpu;
      assignRenderTrial(meta);
      send('ready');
      canvas.addEventListener('webglcontextlost',()=>{
        lost = true; recovering = false; suspend();
        if (++losses <= 3) send('lost');
      });
      canvas.addEventListener('webglcontextrestored',()=>{
        if (!lost) return;
        lost = false; recovering = true; counts.reset();
        if (losses <= 3) send('restored');
      });
    },
    frame(now,car,active,walking) {
      if (active && !lost) {
        if (!played) { played = true; send('play'); }
        if (recovering) { recovering = false; if (losses <= 3) send('recovered'); }
      }
      counts.frame(now,car,active && !lost,walking,canvas.width*canvas.height);
    },
    probe(data) {
      const event = {kind:data.kind};
      for (const [k,v] of Object.entries(data)) if (Number.isFinite(v)) event[k] = Math.round(v*100)/100;
      send('probe',event);
    }
  };
}
function safeStart() { try { return start(); } catch { return null; } }
export const field = endpoint ? safeStart() : null;
