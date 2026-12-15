// Detail textures: a dozen small pictures of Palermo's surfaces, drawn from photographs of its streets (plaster with rain streaks and hairline cracks, calcarenite
// in courses, dusty car paint with the rings dried rain leaves, the tar membrane of the flat roofs, boards, bumper plastic, patched asphalt, balate of Billiemi,
// its kerb stones, louvred shutters, the pavements' irregular grey slabs). Each is 128 texels square, 16 colours, tileable, and a MULTIPLIER: 128 is 1.0, so a
// red car stays red and a yellow palazzo yellow. They are laid with no uvs: a surface takes the picture along the axis it faces most (one read, a texture per face
// as on the PS1), in the world for the city and in the model's own space for a vehicle. Read unfiltered up close, the texels stay square.
// The pictures are one strip, assets/textures/detail/palermo.png (source: tools/textures/gen.py); until it has loaded every layer is 1.0 (nothing).
// ?detail=off: none of it (src/render/city-surface.js reads DETAIL_ON).
import * as THREE from 'three';
import { assetUrl } from '../core/asset-url.js';

const QS = new URLSearchParams(location.search);
export const DETAIL_ON = QS.get('detail') !== 'off' && QS.get('msurf') !== 'off';
export const DS = 128;
export const DL = { plaster: 0, stone: 1, paint: 2, roof: 3, wood: 4, plastic: 5, asphalt: 6, balate: 7, kerb: 8, shutter: 9, paving: 10, earth: 11 };
const SOURCE_LAYERS = 13;
export const DETAIL_LAYERS = 12;

// Both asphalt patterns use the same coordinates and filtering, and their
// sixteen-colour palettes are nearly grey. Retain red and blue for each
// one. Green lies a third of the way between them (see asphalt-pack.mjs).
// DataArrayTexture stores raw bytes, without alpha premultiplication.
export function packDetails(src, dst) {
  const stride = DS * DS * 4, pair = DL.asphalt * stride;
  dst.set(src.subarray(0,11*stride));
  for (let i = 0; i < stride; i += 4) {
    dst[pair+i+1] = src[pair+i+2];
    dst[pair+i+2] = src[11*stride+i];
    dst[pair+i+3] = src[11*stride+i+2];
  }
  dst.set(src.subarray(12*stride),DL.earth*stride);
}

let TEX = null;
export function detailTexture() {
  if (TEX) return TEX;
  const data = new Uint8Array(DS * DS * 4 * DETAIL_LAYERS).fill(128);
  const t = new THREE.DataArrayTexture(data, DS, DS, DETAIL_LAYERS);
  t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.NearestFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true;
  const img = new Image();
  img.onload = () => {
    const c = document.createElement('canvas'); c.width = DS; c.height = DS * SOURCE_LAYERS;
    const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0);
    packDetails(g.getImageData(0, 0, DS, DS * SOURCE_LAYERS).data, data); t.needsUpdate = true;
  };
  img.src = assetUrl('textures/detail/' + (typeof __PD_DETAIL__ === 'undefined' ? 'palermo.png' : __PD_DETAIL__));
  TEX = t; return t;
}
