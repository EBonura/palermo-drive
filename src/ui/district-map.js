// Same 100 m cells as encounters. Rasterise once on demand, then one blit per map redraw.
import { CELL, X0, Z0, W, H } from '../city/danger-data.js';
import { areaAt, dangerAt } from '../city/danger.js';
import { districtGuide } from '../sciarra/district-guide.js';
import { perks } from '../sciarra/skills.js';

const palette = ['#45bc91', '#9890ed', '#f6c543', '#f58539', '#e84670'];

function bake() {
  const canvas = document.createElement('canvas');
  canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext('2d');
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const x = X0 + (i+.5)*CELL, z = Z0 + (j+.5)*CELL;
    if (!areaAt(x,z)) continue;
    ctx.fillStyle = palette[dangerAt(x,z)-1];
    ctx.fillRect(i,j,1,1);
  }
  return canvas;
}

export function createDistrictMap(host, li) {
  const panel = document.createElement('section');
  panel.className = 'pd-district';
  panel.hidden = true;
  const marker = document.createElement('i');
  marker.className = 'pd-district-target';
  marker.hidden = true;
  host.append(panel, marker);
  let raster, last;
  function shade(g, land) {
    raster ??= bake();
    g.save();
    if (land) g.clip(land);
    g.imageSmoothingEnabled = false;
    g.globalAlpha = .5;
    g.drawImage(raster, X0, Z0, W*CELL, H*CELL);
    g.restore();
  }
  function inspect(x,z,selected) {
    marker.hidden = selected;
    const name = areaAt(x,z), level = name ? dangerAt(x,z) : 0, en = li();
    const id = name + level + en;
    if (last === id) return;
    last = id;
    const own = perks().lv;
    const guide = level && districtGuide(level,en,own);
    const average = own.toFixed(1).replace('.', en ? '.' : ',');
    const scale = palette.map((colour,i) => {
      const g = districtGuide(i+1,en,own);
      return `<b style="--zone:${colour}" class="${level===i+1?'here':''}">${g.recommended}</b>`;
    }).join('');
    panel.innerHTML = `<header><strong></strong><span>${en?'Your level':'Il tuo livello'} ${average}</span></header>
      <div>${guide ? guide.fight + ' · ' + guide.reward : (en?'Centre a district to inspect it':'Centra un quartiere sulla mappa')}</div>
      <footer>${en?'Suggested level':'Livello consigliato'}${scale}</footer>`;
    panel.querySelector('strong').textContent = name || (en?'Sciarra danger':'Pericolo Sciarra');
    panel.style.setProperty('--zone', palette[level-1] || '#fff');
  }
  return {
    shade, inspect,
    set(on) { panel.hidden = marker.hidden = !on; last = null; },
  };
}
