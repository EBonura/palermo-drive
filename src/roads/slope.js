import {rng} from '../core/rng.js';

// Seamless soil for scrubland and road cuts. Vertex colours still supply
// vegetation type. Fold the low bands into irregular seams of exposed rock.
export function paintSlope(g,size) {
  const im=g.createImageData(size,size), p=im.data, rand=rng(37019);
  const grid=new Float32Array(128*128);
  for(let i=0;i<grid.length;i++) grid[i]=rand()-.5;
  function noise(x,y,mask,offset) {
    const ix=x|0, iy=y|0, u=x-ix, v=y-iy;
    const a=ix&mask,b=(ix+1)&mask,c=(iy&mask)*128+offset,d=((iy+1)&mask)*128+offset;
    return (1-v)*(grid[c+a]*(1-u)+grid[c+b]*u)+v*(grid[d+a]*(1-u)+grid[d+b]*u);
  }
  for(let y=0,i=0;y<size;y++) for(let x=0;x<size;x++,i+=4) {
    const a=noise(x/64,y/64,7,0), b=noise(x/16,y/16,31,2048);
    const c=noise(x/4+21,y/4+69,127,0), grain=rand()-.5;
    const seam=Math.max(0,.11-Math.abs(a+b*.48+c*.22+grain*.09));
    const light=22*a+22*b+24*c+30*grain+seam*82;
    p[i]=222+light;
    p[i+1]=220+light;
    p[i+2]=209+light+10*b;
    p[i+3]=255;
  }
  g.putImageData(im,0,0);
}
