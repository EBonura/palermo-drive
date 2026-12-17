// Mapped OSM footprints. Mapillary image IDs are references for shapes only.
// Heights, hidden returns and rear walls inferred. Reuse existing tile materials.
import { Shape } from 'three';
import { begin,end,initShared,groundY,groundRange,frame,bx,box,prism,archShape,extrude,
  panel,gable,pyramid,cyl,rotY,lathe,mul,tr,pairsOf } from './lmc-kit.js';

const sites = [
  // Mapillary 1666518417071841
  ["w87015602", "Santa Maria degli Angeli", [-4375.95, -8903.55, 0.0989, 0.9951], 9.5, [-4384.9, -8926.8, -4383.3, -8916.1, -4383.5, -8902.8, -4368.4, -8904.3, -4371.2, -8916.7, -4367.6, -8917.0, -4368.1, -8923.3, -4372.8, -8922.9, -4374.8, -8929.2]],
  // Mapillary 1923978311100311
  ["w170024807", "Cappella sul lungomare", [-10210.6, -8436.5, 0.421, -0.907], 6, [-10218.5, -8426.9, -10212.9, -8424.3, -10207.8, -8435.2, -10213.4, -8437.8]],
  // Mapillary 176112614381981
  ["w272386923", "Cappella di Via Marchese di Villabianca", [-959.55, -2439.35, -0.8967, 0.4427], 13, [-961.5, -2443.3, -957.6, -2435.4, -941.3, -2443.3, -945.2, -2451.2]],
  // Mapillary 298032501876522
  ["w279174211", "San Francesco di Sales", [-1748.55, -1719.65, -0.277, -0.961], 11.5, [-1750.0, -1713.1, -1751.5, -1718.8, -1745.6, -1720.5, -1743.5, -1715.2, -1739.2, -1716.9, -1737.4, -1712.5, -1739.8, -1709.6, -1736.1, -1709.9, -1735.7, -1708.1, -1738.0, -1705.5, -1734.4, -1705.5, -1733.7, -1703.8, -1736.3, -1700.7, -1732.6, -1701.3, -1731.9, -1699.4, -1734.1, -1696.5, -1730.6, -1696.6, -1729.8, -1694.5, -1732.4, -1692.0, -1728.6, -1692.1, -1727.9, -1690.0, -1730.1, -1687.4, -1726.5, -1687.5, -1724.5, -1681.6, -1728.8, -1680.0, -1727.5, -1673.5, -1728.8, -1673.0, -1732.9, -1671.7, -1737.0, -1670.4, -1738.3, -1669.9, -1741.1, -1676.0, -1742.6, -1675.6, -1745.6, -1674.8, -1747.4, -1680.7, -1744.4, -1682.8, -1747.7, -1683.6, -1748.4, -1685.7, -1745.3, -1687.8, -1748.9, -1688.4, -1749.4, -1690.5, -1746.6, -1692.4, -1750.1, -1693.5, -1750.6, -1695.4, -1747.3, -1697.2, -1751.2, -1698.1, -1751.6, -1699.9, -1748.7, -1702.0, -1752.1, -1702.8, -1752.8, -1704.5, -1749.7, -1706.4, -1753.4, -1707.3, -1754.5, -1712.0]],
  // Mapillary 824695725097742
  ["w1251258115", "Maria Santissima Regina degli Apostoli", [547.5, -5496.25, 0.0862, -0.9963], 10.2, [552.7, -5495.8, 542.3, -5496.7, 540.0, -5476.8, 539.9, -5473.8, 541.8, -5471.9, 543.4, -5471.7, 546.1, -5471.5, 548.3, -5472.2, 549.9, -5473.0]],
];

function church([id,name,[x,z,nx,nz],h,footprint]){
  const ring=pairsOf(footprint);
  const radius=2+Math.ceil(Math.max(...ring.map(([a,b])=>Math.hypot(a-x,b-z))));
  function build(){
    initShared();
    const y=groundY(x,z), F=frame(x,y,z,nx,nz);
    begin(y);
    const trim='#e2cfa7', dark='#302d31', wood='#583329', chalk='#f1e7d0';
    const block=(cx,w,lo,hi,d,c=trim,depth=.24)=>bx('flat',F,cx-w/2,cx+w/2,lo,hi,d-depth,d,{c});
    const cross=(cx,base,d)=>{
      block(cx,.105,base,base+1.4,d,dark,.11);
      block(cx,.87,base+.91,base+1.03,d,dark,.12);
    };
    const door=(cx,w,height,d)=>{
      block(cx,w+.4,0,height+.25,d,trim);
      block(cx,w,0,height,d+.02,wood);
      block(cx,.05,0,height,d+.06,dark);
      for(const s of [-1,1]){
        block(cx+s*w*.25,w*.4,.3,height-.26,d+.06,'#442824');
        block(cx+s*.11,.06,1,1.3,d+.12,'#d7a762');
      }
    };
    const disc=(cx,cy,r,d,c)=>cyl('flat',r,r,.07,24,{M:F,p:[cx,cy,d],rx:Math.PI/2,c});
    const at=(a,b)=>mul(F,tr(a,0,b));
    const chapel=id==='w272386923', sales=id==='w279174211';
    prism('plaster',ring,Math.min(y,groundRange(ring).lo)-1,y+h,{c:chapel?'#dfa644':sales?'#a6a298':'#f2dfb6'});
    prism('flat',ring,y+h,y+h+.1,{c:'#8e8173'});
    if(id==='w87015602'){
      // Mondello. The left aisle is lower than the central pediment.
      gable('tile','flat',at(-.35,-10),9.3,20,h,1.82,{wc:'#f3ddb6',ov:.18});
      block(-1.75,11.6,-.5,1.12,.1,'#524945');
      for(const s of [-1,1]){
        const a=-.35+s*4.24;
        block(a,.54,1.1,9.25,.21);
        block(a,.76,8.87,9.16,.31,chalk);
        block(a,.76,1.1,1.44,.3,chalk);
      }
      block(-.35,9.45,9.15,9.42,.31,chalk);
      door(-.35,2.18,3.96,.25);
      disc(-.35,5.66,.96,.12,trim);
      disc(-.35,5.66,.77,.21,'#43505b');
      for(const a of [4.22,6.85]){
        block(-.35,3.68,a,a+.18,.44);
        gable('flat','flat',at(-.35,.2),3.68,.53,a+.18,.53,{ov:.07,th:.12,wc:trim,c:chalk});
      }
      cross(-.35,11.4,0);
      const t=5.87;
      block(t,3.25,-.4,10.15,.17,'#e5cba2',3.5);
      for(const b of [1.7,4.45]) block(t,2.25,b,b+1.5,.22,'#766a5d');
      disc(t,8.25,.86,.21,'#625752');
      disc(t,8.25,.74,.3,chalk);
      for(let i=0;i<12;i++){
        const a=i*Math.PI/6;
        block(t+.61*Math.cos(a),.09,8.2+.61*Math.sin(a),8.3+.61*Math.sin(a),.44,dark);
      }
      block(t,.055,8.25,8.79,.45,dark);
      block(t+.18,.37,8.23,8.29,.46,dark);
      for(const b of [10,13.4])block(t,3.55,b,b+.31,.3,trim,3.77);
      for(const s of [-1,1])for(const d of [.14,-2.67])block(t+s*1.32,.6,10.3,13.4,d,trim,.6);
      lathe('flat',[[.7,0],[.54,.18],[.39,.85],[0,1.1]],10,{M:F,p:[t,11.12,-1.5],c:'#5e5042'});
      pyramid('tile',3.55,3.77,2.91,{M:F,p:[t,13.71,-1.59]});
      door(-6.21,1.6,3.6,.18);
    } else if(id==='w170024807'){
      gable('tile','flat',at(0,-6),6.22,12,h,1.3,{wc:'#eddcb1',ov:.14});
      block(0,6.4,h-.28,h,.19,chalk);
      for(const s of [-1,1])block(s*2.84,.38,-.2,h,.17);
      for(let i=0;i<3;i++)block(0,2.7,.09*i,.09*(i+1),1.09-i*.3,'#999184',.4);
      door(0,1.81,3.62,.17);
      cross(0,7.43,.1);
    } else if(chapel){
      gable('flat','flat',at(0,-9),8.85,18,h,1.94,{wc:'#dea54b',ov:.15,c:dark});
      for(const s of [-1,1])block(s*3.79,1.2,-.15,h,.33,dark);
      block(0,9,h-.44,h,.38,dark);
      extrude('flat',archShape(5,7.62),.21,{M:F,c:dark});
      extrude('flat',archShape(4.1,7.05),.23,{M:F,c:chalk});
      door(0,3.22,4.3,.29);
      disc(0,10.04,1.31,.08,dark);
      disc(0,10.04,1.05,.16,'#405267');
      cross(0,15,0);
    } else if(sales){
      // The paired concrete blades meet at the crown. The nave sits well
      // below that point. Railway elevation in Commons photos 01 and 02:
      // https://commons.wikimedia.org/wiki/File:Chiesa_parrocchiale_di_San_Francesco_di_Sales_(Palermo)_01.jpg
      const concrete='#82796f', reveal='#49413f';
      function fin(M,points,depth,c){
        const shape=new Shape();
        points.forEach(([a,b],i)=>i?shape.lineTo(a,b):shape.moveTo(a,b));
        shape.closePath();
        extrude('plaster',shape,depth,{M,c});
      }
      // Keep the wall inside the blades and the porch open on both ends.
      fin(at(0,-4.2),[[-6,0],[6,0],[0,22.5]],4.4,'#ede7d9');
      for(const s of [-1,1]){
        fin(at(0,-5.8),[[s*8,-.5],[s*5.9,-.5],[0,21.7],[0,24.5]],6.92,concrete);
        fin(at(0,1.13),[[s*6.1,0],[s*5.7,0],[0,21.7]],.06,reveal);
      }
      block(0,10.9,0,3.6,.32,reveal);
      for(const a of [-3.55,0,3.55])door(a,2.48,3.16,.49);
      for(let j=0;j<5;j++)block(0,11.65,0,.12*(j+1),4.25-.35*j,'#aaa392',4.3-.35*j);
      for(const a of [-5.26,-1.8,1.8,5.26])block(a,.32,.55,4.08,2.48,chalk,.42);
      block(0,11.8,3.95,4.17,2.88,'#8a8078',2.8);
      block(0,12,4.17,4.5,3.06,'#fcf6e9',3.1);
      // Deep circular reveal and pierced concrete lattice in front of glass.
      disc(0,8.48,4.02,.32,concrete);
      disc(0,8.48,3.89,.42,'#40383a');
      disc(0,8.48,3.72,.52,'#24232b');
      for(let j=-10;j<=10;j++){
        const a=j*.351,b=Math.sqrt(13.82-a*a);
        // Only the front of each narrow bar is visible from the street.
        panel('flat',.066,2*b,{M:F,p:[a,8.48-b,.67],c:j%3?'#968b7c':'#c1ac92'});
        panel('flat',2*b,.07,{M:F,p:[0,8.445+a,.7],c:'#afa193'});
      }
      cross(0,24.35,.54);
      // Each of the six sawtooth bays has a dark clerestory and a
      // projecting buttress. Repeat geometry within the shared city batch.
      block(0,12.7,h,14.88,-5.8,'#aca499',35.6);
      block(0,13.1,14.87,15.26,-5.64,'#d2b993',36);
      for(const s of [-1,1]){
        const side=mul(F,rotY(s*Math.PI/2));
        for(let j=0;j<6;j++){
          const z=-6.2-j*5.72;
          block(s*7.06,1.58,0,11.6,z,j%2?'#c3bbae':'#d0c8ba',5.72);
          block(s*7.9,.12,0,11.6,z,reveal,.12);
          box('flat',.18,3.75,5.63,{M:F,p:[s*7.85,11.5,z-2.86],rz:s*.41,c:'#655f59'});
          fin(mul(side,tr(-s*z,0,6.3)),[[-.7,0],[.65,0],[.4,15.14],[-.23,15.14]],2.32,concrete);
        }
      }
    } else {
      block(0,10.6,h-.3,h,.25,chalk);
      door(0,2.5,4.2,.3);
      cross(0,h+.1,.09);
      const lancet = new Shape();
      lancet.moveTo(-.53,0);
      lancet.lineTo(.53,0);
      lancet.lineTo(.53,1.88);
      lancet.quadraticCurveTo(.51,2.36,0,2.73);
      lancet.quadraticCurveTo(-.51,2.36,-.53,1.88);
      lancet.closePath();
      for(const s of [-1,1]) {
        block(4.85*s,.46,0,h,.25);
        for(let j=0;j<3;j++){
          const M=mul(at(s*5.3,-3.3-j*6.1),rotY(s*Math.PI/2));
          extrude('flat',lancet,.24,{M,p:[0,4.45,0],c:dark});
        }
      }
    }
    return end(name);
  }
  return {name,x,z,radius,skipIds:[id],build};
}
export const CHURCHNORTH=sites.map(church);
