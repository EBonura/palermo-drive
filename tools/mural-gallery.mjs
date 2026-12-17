// Run with Node 22+ after rendering the paired captures in data/reconstruction/murales.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { MURALS as centro } from '../src/landmarks/murals-ballaro.js';
import { MURALS as kalsa } from '../src/landmarks/murals-kalsa.js';
import { MURALS as periferia } from '../src/landmarks/murals-periphery.js';

const directory = new URL('../data/reconstruction/', import.meta.url);
const file = name => new URL(name, directory);
const cams = JSON.parse(readFileSync(new URL('./bench/mural-views.json', import.meta.url)));
const walls = [...centro, ...kalsa, ...periferia];
const pair = periferia.filter(w => w.id.startsWith('giganti-'));
const views = [...pair, ...walls.filter(w => !pair.includes(w))];
const works = views.filter(w => w !== pair[1]);
const station = { id:'aerial', title:'Palermo Centrale', street:'Piazza Giulio Cesare' };
const credits = {
  giganti: 'RZZS · Wikimedia Commons', franco: 'Vincenzo Russo · Terradamare',
  rosalia: 'Street Art Cities', ciccio: 'Balarm', bakitha: 'Sky TG24',
  federico: 'Street Art Cities', sergio: 'Street Art Factory · Sky TG24',
  puglisi: 'Comune di Palermo', adduma: 'Sperone167',
};
const escape = s => s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;');
const number = i => String(i+1).padStart(2,'0');
function staging(id) {
  const v = cams.find(c => c[0] === id);
  if (!v) return '';
  const [,x,z,tx,tz] = v;
  const yaw = Math.atan2(tx-x,tz-z).toFixed(5);
  return `<a href="https://stg.palermo-drive.it/?play&amp;time=13&amp;weather=clear&amp;at=${x},${z},${yaw}">Apri in staging ↗</a>`;
}

function figure(m, name, src, source = '') {
  const alt = escape(m.title + ' · ' + name);
  return `<figure>
    <button aria-label="Ingrandisci · ${alt}"><img alt="${alt}" src="${escape(src)}"></button>
    <figcaption>${name} ${source}</figcaption>
  </figure>`;
}

function section(m, i) {
  const { id, source, photo } = m;
  const label = pair.includes(m) ? ['01a','01b'][i] : number(i-1);
  const credit = photo ? `<a href="${escape(source)}">${credits[pair.includes(m) ? 'giganti' : id]} ↗</a>` : '';
  const license = pair.includes(m) ? ' · <a href="https://creativecommons.org/licenses/by-sa/4.0/">CC BY-SA 4.0</a>' : '';
  return `<article id="${id}">
    <div class="row"><span class="index">${photo ? label : '+'}</span>
      <div><h2>${escape(m.title)}</h2>
      <p>${photo ? escape(m.artist) + ' · ' : 'Vista aerea · '}${escape(m.street)}</p></div>
      ${staging(id)}
    </div>
    <div class="photos">
      ${photo ? figure(m, 'Palermo', photo, credit + license) : ''}
      ${figure(m, 'Prima', 'murales/'+id+'b.jpg')}
      ${figure(m, 'Dopo', 'murales/'+id+'a.jpg')}
    </div>
  </article>`;
}

const page = `<!doctype html>
<html lang="it"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>I murales di Palermo · Palermo Drive</title>
<style>
*{box-sizing:border-box}
body{margin:auto;color:#142e39;background:#faf7ef;font:16px/1.4 system-ui,sans-serif}
main,header{width:min(94%,1400px);margin:auto}
header{padding:30px 0 13px}
.row,.mast{display:flex;align-items:center;gap:18px;flex-wrap:wrap}
.mast{border-top:5px solid;padding:12px 0;justify-content:space-between;text-transform:uppercase;font:bold 12px monospace;letter-spacing:.1em}
h1,h2,p,figure{margin:0}
h1,h2{font:normal clamp(46px,6vw,100px)/1.03 Georgia,serif;letter-spacing:-.05em}
h2{font-size:clamp(29px,3vw,46px);letter-spacing:-.035em}
p{color:#47595e;margin-top:6px}
strong,.index,summary{color:#ae391c}
nav{display:flex;flex-wrap:wrap;gap:6px 21px;margin-top:22px;font-size:14px}
a{color:inherit;text-decoration-color:#afafa1;text-underline-offset:4px}
a:hover,button:hover{color:#c3431f}
article{border-top:1px solid #a6b0ac;padding:24px 0 36px;scroll-margin-top:8px}
.index{font:italic 40px Georgia}
.row>a{margin-left:auto;font-size:14px}
.photos{display:grid;grid-auto-flow:column;grid-auto-columns:minmax(0,1fr);gap:10px;margin-top:18px}
button{background:none;color:inherit;border:0;padding:0;font:inherit;cursor:pointer}
figure button{width:100%;aspect-ratio:1050/800;display:block;background:#142e39;color:#fff;cursor:zoom-in}
img{display:block;object-fit:contain;width:100%;height:100%}
figure button:hover{outline:3px solid #c3431f}
figcaption{font-size:13px;margin-top:6px;font-weight:650}
figcaption a{font-weight:400;margin-left:5px}
details{margin:15px 0 10px;font-size:14px;max-width:780px}
summary{cursor:pointer}
dialog{border:none;padding:0;background:#132833;color:#fff;max-width:98vw;max-height:98dvh}
dialog::backdrop{background:#071b21eb}
dialog img{width:94vw;height:79dvh}
dialog .row{justify-content:space-between;padding:8px 15px}
dialog button{font-size:22px;padding:5px}
dialog span{text-align:center;flex:1;font-size:14px}
@media(max-width:740px){
 .photos{grid-auto-flow:row;gap:16px}
 .row,.mast{gap:8px}.row>div{flex:1}
 .row>a{width:100%}.index{font-size:28px}
 header{padding-top:12px}nav{display:grid;grid-template-columns:1fr 1fr;gap:8px}
 dialog img{height:69dvh}
}
</style>
<header id="inizio">
<div class="mast"><span>Palermo Drive / Atlante urbano</span><strong>Confronto locale</strong></div>
<h1>I murales di Palermo</h1>
<p><strong>${works.length} opere su ${walls.length} pareti.</strong> I ritratti di Falcone e Borsellino formano <i>La porta dei Giganti</i>. Le ricostruzioni artistiche si ispirano alle foto. Alcune posizioni sono stimate.</p>
<nav aria-label="Indice delle opere">${works.map((m,i)=>`<a href="#${m.id}"><strong>${number(i)}</strong> ${escape(m.title.split(' · ')[0])}</a>`).join('')}
<a href="#aerial"><strong>+</strong> Palermo Centrale</a></nav>
<details><summary>Come leggere il confronto e verificare le posizioni</summary>
<p>Ogni foto di Palermo rimanda alla fonte. Nel gioco le opere sono reinterpretazioni artistiche. Le pareti di Franco Franchi, Ciccio Ingrassia e Padre Pino Puglisi sono stime. Anche le dimensioni e la posizione delle opere sulle facciate sono indicative.</p>
<p>Le immagini prima e dopo mostrano la stessa inquadratura nelle versioni locali. Seleziona una foto per ingrandirla e usa le frecce per confrontarla con le altre. Le foto delle fonti richiedono una connessione.</p>
${cams.length ? '<p>I link di staging aprono il gioco a livello stradale. La versione online può differire dalle immagini locali.</p>' : ''}
</details></header>
<main>${views.map(section).join('\n')}
<div class="mast">Fuori percorso · La stazione</div>
${section(station)}
<a href="#inizio">↑ Torna all’indice</a><br><br></main>
<dialog aria-label="Confronto ingrandito">
<div class="row"><button aria-label="Precedente">←</button><span></span><button aria-label="Successiva">→</button><button aria-label="Chiudi">✕</button></div>
<img alt="">
</dialog>
<script>
const dialog = document.querySelector('dialog');
const [prev,next,closeButton] = dialog.querySelectorAll('button');
let group, index;
function show(step) {
  index = (index + step + group.length) % group.length;
  const img = group[index];
  dialog.querySelector('img').src = img.src;
  dialog.querySelector('img').alt = dialog.querySelector('span').textContent = img.alt;
}
for (const image of document.querySelectorAll('figure img')) {
  const button = image.parentElement;
  const fail = () => {
    button.disabled = true;
    button.style.cursor = 'default';
    button.textContent = image.src.startsWith('https:') ? 'Foto non disponibile · vedi la fonte' : 'Immagine locale mancante';
  };
  image.onerror = fail;
  if (image.complete && !image.naturalWidth) fail();
  button.onclick = () => {
    group = [...button.closest('article').querySelectorAll('img')];
    index = group.indexOf(image);
    show(0);
    dialog.showModal();
  };
}
prev.onclick = () => show(-1);
next.onclick = () => show(1);
closeButton.onclick = () => dialog.close();
dialog.onkeydown = e => {
  if (e.key==='ArrowLeft') show(-1);
  if (e.key==='ArrowRight') show(1);
};
</script></html>`;
writeFileSync(file('Murales.html'),page);
const pending = [...views,station].flatMap(m=>['b','a'].map(s=>m.id+s+'.jpg')).filter(f=>!existsSync(file('murales/'+f)));
if(pending.length) console.warn('Immagini in attesa:',pending.join(', '));
