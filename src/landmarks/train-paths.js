import { STATION_RAILS } from './station-data.js';
import { CENTRALE_TRACKS } from './centrale-data.js';
// Chainage along the existing Geofabrik surface rails, in metres. No
// straight-line joins across hidden track or interpolation through portals.
import { RAILS_CN } from './rail-cn-data.js';
import { RAILS } from './rail-sud-data.js';

function section(name,track,start,end,speed,station) {
  const points=[];
  let d=0;
  for(let i=2;i<track.length && d<end;i+=2) {
    const x=track[i-2],z=track[i-1],dx=track[i]-x,dz=track[i+1]-z;
    const len=Math.hypot(dx,dz);
    if(len>0 && d+len>start) {
      const point=f=>[x+dx*f,z+dz*f];
      if(!points.length) points.push(point(Math.max(0,(start-d)/len)));
      points.push(point(Math.min(1,(end-d)/len)));
    }
    d+=len;
  }
  if(d<end) throw Error('Short surface track for '+name);
  return {name,points,speed,stops:station===undefined?[]:[station-start]};
}

// Speeds are gameplay caps in m/s. Turn back before the first conflicting
// structure, road, or fence. The Brancaccio stop projects the mapped station
// w285401754 onto the unobstructed line behind it. Other trains pass through.
export const TRAIN_PATHS=[
  section('Palermo Brancaccio',RAILS[151],1360,1995,15,1743),
  section('La Malfa',RAILS_CN[0],630,1290,19),
  section('Tommaso Natale',RAILS_CN[0],1865,2775,21),
  section('Scalo Brancaccio',RAILS[39],60,1295,12),
  section('Guadagna',RAILS[21],300,710,9),
  section('Palermo Centrale',CENTRALE_TRACKS[5],32,250,9),
  section('Roccella',STATION_RAILS[64],5,640,14),
  section('Costa est',STATION_RAILS[8],10,1435,21),
  section('Isola delle Femmine',STATION_RAILS[0],5,690,16),
  section('Costa di Sferracavallo',STATION_RAILS[5],6,675,15)
];
