// Bake a pool and its wider spill together in one additive canvas pass.
// The red channel retains the original 1.1-radius pool. Green is reserved
// for roads. Blue stores the diffuse contribution for walls and vehicles.
// Opaque stops on the black field avoid premultiplied-alpha differences.
export const lampReach = radius => radius * 2.2;
export function paintLamp(g,x,z,radius) {
  const r=lampReach(radius), gr=g.createRadialGradient(x,z,0,x,z,r);
  gr.addColorStop(0, 'rgb(128,0,166)');
  gr.addColorStop(.25, 'rgb(51,0,101)');
  gr.addColorStop(.5, 'rgb(0,0,43)');
  gr.addColorStop(.75, 'rgb(0,0,11)');
  gr.addColorStop(1, 'rgb(0,0,0)');
  g.fillStyle=gr;
  g.fillRect(x-r,z-r,2*r,2*r);
  return r;
}
