// Shared exterior surfaces, in vehicle metres. Callers batch the quads into
// either the street shader's vertex stream or the articulated rig's palette.
export function transitPanels(emit, old=false, coach=false) {
  const front=(x,y,z,w,h,mat)=>{
    const a=w*Math.sign(z)/2,b=h/2;
    emit(mat,[x-a,y-b,z],[x+a,y-b,z],[x+a,y+b,z],[x-a,y+b,z]);
  };
  const side=(x,y,z,w,h,mat)=>{
    const a=w*Math.sign(x)/2,b=h/2;
    emit(mat,[x,y-b,z+a],[x,y-b,z-a],[x,y+b,z-a],[x,y+b,z+a]);
  };
  // Keep the route boards planar. Return the glass and fascia to their
  // original mounting points under the destination box and corner posts.
  const at=(u,y,d=0)=>[u*1.109,y,5.914+d+(1-u**4)*(old ? .07:.165)*Math.min(1,(2.64-y)/1.49)];
  if(!coach) {
    const rows=[[.314,.41,'black'],[.41,.72,'blue'],[.72,.784,'black'],[.784,1.16,'orange'],
      [1.16,1.255,'black'],[1.255,1.87,'glass'],[1.87,2.55,'glass'],[2.55,2.635,'black']];
    for(let i=-7;i<7;i++) for(const [lo,hi,m] of rows) {
      const a=i/7,b=(i+1)/7;
      emit(m,at(a,lo),at(b,lo),at(b,hi),at(a,hi));
    }
    for(const s of [-1,1]) {
      const fascia=(u,v,x,y,m,d)=>{
        for(let j=0;j<4;j++) {
          const a=s*(u+(v-u)*j/4),b=s*(u+(v-u)*(j+1)/4);
          const h=t=>x+(old?0:.09)*(Math.abs(t)-u);
          const p=[at(a,h(a),d),at(b,h(b),d),at(b,h(b)+y,d),at(a,h(a)+y,d)];
          emit(m,...(s>0?p:p.reverse()));
        }
      };
      fascia(.47,.973,.808,.291,'black',.024);
      fascia(.516,.927,.844,.207,'silver',.035);
      fascia(.554,.808,.864,.157,'lamp',.046);
      fascia(.822,.913,.864,.157,'amber',.047);
      fascia(.72,.92,.477,.076,'lamp',.024);
      // Two jointed wiper blades follow the bowed glass.
      for(let j=0;j<5;j++) {
        const blade=(k,y)=>at(s*(.08+.145*k),1.294+.056*k+y,.037);
        const p=[blade(j,0),blade(j+1,0),blade(j+1,.029),blade(j,.029)];
        emit('black',...(s>0?p:p.reverse()));
      }
    }
    for(let j=0;j<3;j++)front(0,.902+j*.048,old?6.004:6.1,.71,.024,'black');
    front(0,1.017,old?6.013:6.107,.114,.115,'silver');
    front(0,.566,old?6.011:6.11,.56,.163,'black');
  }
  for(const s of [-1,1]) {
    // Radiused wheel brows and graded end markers.
    for(const z of [3.2,coach?-2.7:-2.82])for(let j=0;j<12;j++) {
      const lip=(i,k)=>[s*1.269,(coach ? .52:.5)+k*Math.sin(i*Math.PI/12),z+s*k*Math.cos(i*Math.PI/12)];
      emit('black',lip(j,.56),lip(j+1,.56),lip(j+1,.619),lip(j,.619));
    }
    for(let i=0;i<4;i++) {
      const y=(coach?1.05:.865)+.166*i;
      front(s*1.111,y,-5.929,.185,.156,'black');
      front(s*1.111,y,-5.936,.138,.115,['tail','lamp','amber','tail'][i]);
    }
    for(const z of [-5.11,-3.92,-1.95,.82,2.28,4.08,5.37])
      side(s*1.282,.657,z,.116,.049,'amber');
    if(coach) {
      for(let j=0;j<7;j++)side(s*1.275,.744+.076*j,-4.58,1.88,.027,'silver');
      for(const z of [1.74,.24,-1.26])side(s*1.27,1.104,z,.227,.05,'silver');
    }
  }
  for(const z of coach?[4.75]:old?[4.8,-.2]:[4.8,-.2,-4.3]) {
    side(-1.273,1.451,z,1.247,1.98,'black');
    for(const s of [-1,1]) {
      side(-1.281,1.51,z+s*.304,.523,1.754,'door');
      side(-1.287,1.482,z+s*.122,.033,1.04,'amber');
      side(-1.291,1.17,z+s*.304,.564,.062,'black');
    }
    side(-1.289,.473,z,1.21,.047,'amber');
  }
  if(!coach) {
    // Radiused fairings over the two roof pods. Follow the edge of each
    // pod so the ribs remain clear of the driver's route display.
    for(const [z0,z1,x,h] of [[.5,4.9,.98,3.3],[-3.4,-.9,.8,3.26]]) {
      for(const s of [-1,1]) {
        const rim=(j,z)=>[s*(x-.116+.129*Math.cos(j*Math.PI/12)),3+(h-3)*Math.sin(j*Math.PI/12),z];
        for(let j=0;j<6;j++) {
          const a=s>0?z1-.24:z0+.24,b=z1+z0-a;
          emit('silver',rim(j,a),rim(j,b),rim(j+1,b),rim(j+1,a));
        }
      }
    }
    // Nose returns close the gap from the wrapped lower glass to the apron.
    for(let j=-7;j<7;j++) {
      const a=j/7,b=(j+1)/7;
      emit('black',at(a,.314),[1.109*a,.32,5.89],[1.109*b,.32,5.89],at(b,.314));
    }
    front(0,1.515,-5.92,1.726,.074,'silver');
    for(const y of [1.05,1.145,1.24,1.335,1.43,1.525,1.62])
      side(1.288,y,-5.31,.813,.043,'black');
  }
  for(const s of [-1,1]) {
    // Thin bright rim, inset side glass and a continuous roof rail.
    const top=coach?3.24:2.853;
    side(s*1.263,top,-.214,10.91,.056,'black');
    side(s*1.267,top+.034,-.214,10.91,.019,'silver');
    for(const z of [-5.17,-3.68,-2.2,-.72,.76,2.24,3.72]) {
      const y=coach?2.566:2.123;
      side(s*1.266,y,z,1.37,.037,'black');
      side(s*1.268,y+.024,z,1.36,.011,'silver');
    }
    for(const z of [3.2,coach?-2.7:-2.82]) {
      const x=coach?1.283:1.276;
      for(let j=0;j<12;j++) {
        const bolt=(u,v)=>[s*x,(coach?.52:.5)+v*Math.cos(u*Math.PI/6),z+s*v*Math.sin(u*Math.PI/6)];
        emit(j%2?'black':'silver',bolt(j,.11),bolt(j,.214),bolt(j+1,.214),bolt(j+1,.11));
      }
    }
  }
  if(coach) {
    // Coach screen rakes back above the luggage deck.
    for(let j=-8;j<8;j++) {
      const glass=(i,y,d=0)=>[1.084*i/8,y,5.916-(y-1.3)*.36+.103*(1-(i/8)**4)*(2.79-y)/1.49+d];
      for(const [y,Y,m] of [[1.3,1.39,'black'],[1.39,1.89,'glass'],[1.89,2.744,'glass'],[2.744,2.79,'black']])
        emit(m,glass(j,y),glass(j+1,y),glass(j+1,Y),glass(j,Y));
      const v=i=>1.414+Math.abs(i)*.038;
      emit('black',glass(j,v(j),.023),glass(j+1,v(j+1),.023),glass(j+1,v(j+1)+.034,.023),glass(j,v(j)+.034,.023));
    }
    for(const s of [-1,1]) {
      front(s*.815,.823,5.932,.506,.27,'black');
      front(s*.815,.826,5.947,.403,.157,'silver');
      for(const x of [.72,.894]) front(s*x,.825,5.957,.132,.106,'lamp');
    }
    front(0,.43,5.927,1.6,.215,'black');
    for(let i=0;i<4;i++)front(0,.368+i*.046,5.934,1.49,.018,'silver');
  }
}

export function apePanels(emit,rig,operable=false) {
  if(rig) {
    // Form the shoulders of the pressed nose around the single central
    // lamp. All four longitudinal rows share their vertices at the seam.
    const prow=(i,j)=>{
      const u=i/8, k=Math.abs(u), v=[0,.19,.78,1][j];
      return [u*(.5+.012*Math.sin(Math.PI*v)*(1-k)),.52+.5*v+(1-k*k)*(.035-.078*v),
        1.3+(.3+.013*Math.sin(Math.PI*v))*(1-u**4)];
    };
    for(let i=-8;i<8;i++){
      for(let j=0;j<3;j++)emit('body',prow(i,j),prow(i+1,j),prow(i+1,j+1),prow(i,j+1));
      emit('body',prow(i,3),prow(i+1,3),[(i+1)/16,1.02,1.282],[i/16,1.02,1.282]);
      emit('black',prow(i,0),[i/16,.52,1.284],[(i+1)/16,.52,1.284],prow(i+1,0));
    }
  }
  // A tapered crown rolled down over a narrow rain gutter. The two cab
  // frames differ in rake and length, with the same stamped cross section.
  const y=rig?1.84:1.57, front=rig ? .924:.604, rear=rig?-.17:-.14;
  const roof=(i,v,k=1)=>{
    const u=i/6;
    return [u*((rig ? .61:.584)-.104*v),y+k*(.025+.072*(1-u*u)),rear+(front-rear)*v+(v-.5)*.052*(1-u*u)];
  };
  for(let j=-6;j<6;j++){
    emit('body',roof(j,0),roof(j,1),roof(j+1,1),roof(j+1,0));
    for(const v of [0,1]){
      const a=v?j:j+1,b=v?j+1:j;
      emit('body',roof(a,v,0),roof(b,v,0),roof(b,v),roof(a,v));
      emit('black',roof(a,v,-.16),roof(b,v,-.16),roof(b,v,0),roof(a,v,0));
    }
  }
  for(const s of [-1,1]){
    const a=s>0?1:0,b=1-a;
    emit('body',roof(6*s,a,0),roof(6*s,b,0),roof(6*s,b),roof(6*s,a));
    const z0=rig?1.288:.932, z1=rig ? .881:.532, low=rig?1.02:.95;
    const screen=(t,u)=>[s*((rig ? .482:.5)-.05*t)*u,low+(y-low)*t,z0+(z1-z0)*t+.013];
    const strip=[screen(0,.892),screen(0,1),screen(1,1),screen(1,.892)];
    emit('black',...(s>0?strip:strip.reverse()));
    if (operable) continue; // Door trim rides on the hinge.
    const side=(z,h,o)=>[s*((rig ? .62:.6)-(z+.14)*(rig ? .083:.096)+o),h,z];
    for(const [z,Z,h,H,m] of [[.035,.743,.406,.449,'black'],[.035,.743,.46,.477,'silver'],
      [.05,.228,.764,.816,'black'],[.06,.215,.797,.821,'silver'],[.018,.756,low-.046,low-.017,'black']]){
      const q=[side(Z,h,.017),side(z,h,.017),side(z,H,.017),side(Z,H,.017)];
      emit(m,...(s>0?q:q.reverse()));
    }
  }
}
