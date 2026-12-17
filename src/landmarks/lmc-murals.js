// Wall images are baked offline. Use the landmark streamer so an unloaded
// district costs no texture fetch, canvas painting or per-frame callbacks.
import * as THREE from 'three';
import {assetUrl} from '../core/asset-url.js';
import {begin, end, frame, panel, defMat, groundY} from './lmc-kit.js';
import {MURAL_SITES} from './mural-sites.js';

export const MURALS = MURAL_SITES.map(({id,x,z,nx,nz,width,height,bottom}) => {
  const name = 'murale-' + id;
  let map;
  return {name,x,z,radius:Math.ceil(width/2)+1,build() {
    if (!map) {
      // Upload once, at final dimensions. Resizing an already uploaded 1px
      // placeholder leaves immutable WebGL storage at the wrong size.
      map = new THREE.TextureLoader().load(assetUrl('textures/mural-'+id+'.webp'));
      map.colorSpace = THREE.SRGBColorSpace;
      map.anisotropy = 4;
      defMat(name,0,0,[1,1],null,{map,noShadow:true,alphaTest:.4});
    }
    const y = groundY(x,z);
    begin(y);
    panel(name,width,height,{M:frame(x,y,z,nx,nz),p:[0,bottom,.085]});
    return end(name);
  }};
});
