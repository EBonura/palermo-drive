import * as THREE from 'three';

// Keep the scratch canvas at one row so long destinations cannot spill
// onto the adjacent boards. Only the atlas is uploaded to the GPU.
export function busDisplay(rows, freeCanvas) {
  const cv = document.createElement('canvas'), W = 128, H = 16;
  cv.width = W; cv.height = H * rows.length;
  const g = cv.getContext('2d'), tmp = document.createElement('canvas'), tg = tmp.getContext('2d');
  tmp.width = W; tmp.height = H;
  const paintRows = () => rows.forEach((r, i) => {
    tg.fillStyle = '#080604'; tg.fillRect(0, 0, W, H);
    const text = (r.ref + ' ' + r.to).trim().toUpperCase().replace(/^(PARCHEGGIO|PIAZZALE|STAZIONE) /, m => m.slice(0, 4) + '. ');
    let px = 11; tg.textBaseline = 'middle';
    do { tg.font = `bold ${px}px monospace`; px--; } while (tg.measureText(text).width > W - 6 && px > 6);
    tg.fillStyle = '#ffae1a'; tg.fillText(text, 3, H / 2 + 1);
    g.drawImage(tmp, 0, i * H);
  });
  paintRows();
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  freeCanvas(tex, paintRows);
  const mat = new THREE.MeshBasicMaterial({ map: tex, toneMapped: false });
  mat.onBeforeCompile = sh => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float row;')
      .replace('#include <uv_vertex>', `#include <uv_vertex>\n#ifdef USE_MAP\nvMapUv.y = ( ${rows.length}.0 - row - 1.0 + uv.y ) / ${rows.length}.0;\n#endif`);
    // The old LED atlas repeated each pixel of a 128 × 16 sign in a 2 × 2 block.
    // Keep its flat centres and half-width linear transitions in one sample.
    // Gradients retain the original nearest/linear switch at the same distance.
    sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', `
      vec2 boardSize = vec2( textureSize( map, 0 ) );
      vec2 dx = 2.0 * dFdx(vMapUv), dy = 2.0 * dFdy(vMapUv);
      vec2 f = fract(vMapUv * boardSize);
      vec2 uv = vMapUv + clamp(0.5 - f, f - 1.0, f) / boardSize;
      diffuseColor *= textureGrad(map, uv, dx, dy);
    `);
  };
  mat.customProgramCacheKey = () => 'bus-led-native-' + rows.length;
  return mat;
}
