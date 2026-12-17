// Via Fazello. Long bays run between the two bus-only service roads.
// Axes from OSM ways 1210241940–47. The short parallel spaces follow
// the western access aisle of lot 683133537. Occupancy is illustrative.
export const spaces=[];
function space(x,z,hx,hz,length,width,model,paint){
  const angle=Math.atan2(hx,hz),sn=Math.sin(angle),cs=Math.cos(angle);
  const p=[[-1,-1],[1,-1],[1,1],[-1,1]].flatMap(([i,j])=>[
    x+i*sn*length/2+j*cs*width/2,z+i*cs*length/2-j*sn*width/2]);
  spaces.push({x,z,angle,p,length,width,model,paint});
}
for(const [x,z,dx,dz,paint] of [
  [514.6,815.2,-17.7,3.7,'#fbf7ec'],[522,820.5,-17.9,3.8,null],
  [529.8,826.4,-17.2,4.2,'#96bada'],[537.7,832.3,-17.1,4.2,'#f4ede3'],
  [544.1,837.2,-16.3,4.8,null],[550.5,841.6,-15.9,5.2,'#e1a348'],
  [556.9,846.4,-15.4,5.6,null],[563.7,851.4,-15.2,5.9,'#d3d5db']
])space(x,z,dx,dz,14.4,3.55,paint?'tourCoach':null,paint);
for(const [i,model,paint] of [
  [0,'panda','#e9eaec'],[1,'punto','#a23932'],[2,null],[3,'smart','#204771'],
  [4,'panda','#d2dadf'],[5,'van','#faf4ea'],[6,null],[7,'punto','#43464a'],
  [8,'panda','#fbf9ef'],[9,null],[10,'smart','#94bdcf'],[11,'punto','#b6b6b1']
])space(505.2+4.6*i,835.8+3.54*i,.792,.61,5.55,2.28,model,paint);

export function fazello(d,id){
  if(id!=='1_1'||!d.streets)return;
  const {streets:s,signage}=d;
  // Replace the fragmented islands and old kerb between the rows.
  const inside=(x,z)=>x>=500&&x<570&&z>810&&z<883&&z-.77*x<450&&z-.77*x>409;
  const internal=p=>p.every((v,i)=>i%2||inside(v,p[i+1]));
  s.raised=s.raised.filter(([p])=>!internal(p));
  s.curbs=s.curbs.filter(p=>!internal(p));
  s.asphalt.push([[500,812,520.6,807.1,577,849,580,863,571,874,500,821]]);
  s.asphalt.push([[500,835,500,828,563,876,562,883]]);
  if(!signage)return;
  signage.lots=signage.lots?.filter(l=>l.oid!==683133537);
  const bays=signage.bays ||= [];
  for(const {p,length} of spaces){
    const use=length>10 ? {access:'reserved'} : {fee:'yes',parallel:true};
    bays.push({p,kind:'marking',sourceKind:'fazello',...use});
  }
}
