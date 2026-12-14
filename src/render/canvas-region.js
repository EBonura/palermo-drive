// WebKit can convert the full source canvas even for a subregion. Both the
// garden and lighting masks are opaque, unflipped canvases, so an integer
// crop overwrites every sampled pixel without carrying over the other mask.
import * as THREE from 'three';

const SIZE = 288;   // a 500 m tile at 2 m/px, including both stroke margins
let scratch;
const sources = new WeakMap();

export function uploadCanvasRegion(renderer, tex, dirty) {
  const x = dirty.min.x, y = dirty.min.y, w = dirty.max.x - x, h = dirty.max.y - y;
  if (w <= 0 || h <= 0) return;
  if (w <= SIZE && h <= SIZE) {
    if (!scratch) {
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = SIZE;
      scratch = { g: canvas.getContext('2d'), src: new THREE.Texture(canvas),
        rect: new THREE.Box2(new THREE.Vector2(), new THREE.Vector2()) };
    }
    const { g, src, rect } = scratch;
    if (g && !g.isContextLost?.()) {
      g.drawImage(tex.image, x, y, w, h, 0, 0, w, h);
      rect.max.set(w, h);
      renderer.copyTextureToTexture(src, tex, rect, dirty.min);
      return;
    }
  }
  // A refresh may cover several city blocks. Copy those directly instead
  // of permanently growing the shared canvas. An independent CPU source
  // prevents Three from copying the old GPU pixels over themselves.
  let source = sources.get(tex.image);
  if (!source) sources.set(tex.image, source = new THREE.Texture(tex.image));
  renderer.copyTextureToTexture(source, tex, dirty, dirty.min);
}
