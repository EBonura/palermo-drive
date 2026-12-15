// The Oreto through the southern suburbs. Long green reflections break up
// in the shallows, with a strip of ochre silt and gravel at each margin.
// Each channel has two surfaces. Both use the same centreline and end taper.
import * as THREE from 'three';

function surface(wet) {
  const w = 128, h = 64, pixels = new Uint8Array(w * h * 4);
  let seed = wet ? 49 : 782;
  const rnd = () => ((seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296);
  for (let y = 0; y < h; y++) {
    const edge = Math.abs((y + .5) / h - .5) * 2;
    const shade = 2 + rnd() * 3;
    for (let x = 0; x < w; x++) {
      const t = x * Math.PI * 2 / w, k = 4 * (x + y * w);
      const warp = .6 * Math.sin(2 * t - .35 * y) + .35 * Math.sin(5 * t + .18 * y);
      const ripple = Math.sin(13 * t + .8 * Math.sin(y * .7 + t) + 2 * warp + .24 * y);
      const band = Math.sin(t + y * .29 + warp);
      const bank = Math.max(0, edge - .62 + band * .06) * 2.3;
      const grain = rnd() - .5;
      if (wet) {
        const light = shade + ripple * 5 + band * 8 + grain * 9 + Math.max(0, ripple - .91) * (100 + 95 * warp);
        pixels[k] = 67 + light + bank * 12;
        pixels[k+1] = 108 + light - bank * 18;
        pixels[k+2] = 100 + light - bank * 38;
      } else {
        const silt = shade + band * 12 + ripple * 6 + grain * 46 + bank * 18;
        pixels[k] = 108 + silt;
        pixels[k+1] = 102 + silt;
        pixels[k+2] = 78 + silt;
      }
      pixels[k+3] = 255;
    }
  }
  const map = new THREE.DataTexture(pixels, w, h);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.generateMipmaps = true;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.magFilter = THREE.LinearFilter;
  map.needsUpdate = true;
  return new THREE.MeshStandardMaterial(wet
    ? { map, roughness: .26, transparent: true, opacity: .82 }
    : { map, roughness: 1 });
}

let water, gravel;
export function riverStrip() {
  const pos = [], uv = [], indices = [];
  let previous = -1;
  return {
    section(x, z, dx, dz, y, u, start) {
      const i = pos.length / 3;
      pos.push(x + dx, y, z + dz, x - dx, y, z - dz);
      uv.push(u, 0, u, 1);
      // Preserve the original diagonal, including at the tapered ends.
      if (!start) indices.push(previous, i, i + 1, previous, i + 1, previous + 1);
      previous = i;
    },
    mesh(wet) {
      const geometry = new THREE.BufferGeometry();
      geometry.setIndex(indices);
      geometry.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      const normals = new Int8Array(pos.length);
      for (let i = 1; i < normals.length; i += 3) normals[i] = 127;
      geometry.setAttribute('normal', new THREE.BufferAttribute(normals, 3, true));
      return new THREE.Mesh(geometry, wet ? (water ||= surface(true)) : (gravel ||= surface(false)));
    }
  };
}
