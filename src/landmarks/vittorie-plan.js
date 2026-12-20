// OSM relation 3067607 in tile -1,-1. The four through
// passages link Maqueda, Bari, Napoli and Borzì.
export const vittorieId = 'r3067607.0';
export const outer = [[-96.5,-232.4],[-11.3,-248.5],[-2.8,-220],[-79.8,-199]];
export const inner = [[-80.7,-224.6],[-18.8,-236.3],[-16.1,-227.4],[-74.2,-211.6]];
export const mix = (a,b,t) => [a[0]+t*(b[0]-a[0]),a[1]+t*(b[1]-a[1])];
export const length = (a,b) => Math.hypot(b[0]-a[0],b[1]-a[1]);
function mouth(ring,i,j,at,width) {
  const a=ring[i], b=ring[j], d=length(a,b), mid=length(a,at)/d;
  return [mix(a,b,mid-width/(2*d)),mix(a,b,mid+width/(2*d))];
}
function opening(i,j,street,hall,width) {
  return { i,j, outside:mouth(outer,i,j,street,width), inside:mouth(inner,i,j,hall,width) };
}
export const passages = [
  opening(0,3,[-88.1,-215.7],[-77.3,-218.3],6.2),
  opening(1,0,[-24.9,-245.9],[-22.4,-235.6],4.5),
  opening(3,2,[-16.9,-216.2],[-19.9,-226.4],4.5),
  opening(2,1,[-6.3,-231.6],[-17.3,-231.6],4.5),
];
const [front,north,south,east]=passages;
const O=outer, I=inner;
export const wings = [
  [O[0],north.outside[1],north.inside[1],I[0],front.inside[0],front.outside[0]],
  [O[3],front.outside[1],front.inside[1],I[3],south.inside[0],south.outside[0]],
  [north.outside[0],O[1],east.outside[1],east.inside[1],I[1],north.inside[0]],
  [east.outside[0],O[2],south.outside[1],south.inside[1],I[2],east.inside[0]],
].map(ring=>ring.flat());
