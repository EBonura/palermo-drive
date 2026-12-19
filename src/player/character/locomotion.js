// All distances are metres. The simulation owns heading and world displacement.
// One full gait cycle starts at left contact and includes the right step.
export const speeds = {
  Idle:0, Walk:1.36, Jog:2.7, Sprint:4.65, Backpedal:1.25,
  'Strafe left':1.45, 'Strafe right':1.45, 'Turn left':0, 'Turn right':0,
  Jump:0, Swim:1.6, 'Tread water':0
}
export const waterline = 1.305
export const turnRate = Math.PI / 1.6

const {sin,cos,PI,max,min,atan2,acos}=Math
const tau=2*PI, clamp=x=>max(0,min(1,x)), smooth=x=>clamp(x)**2*(3-2*clamp(x))
const sides=[-1,1]
const suffix=d=>d>0?'L':'R'
const phase=(t,d)=>(t+(d<0 ? .5 : 0))%1

export function locomotion(T,street=false){
  const clips=[]
  const q=(x=0,y=0,z=0,order='YXZ')=>new T.Quaternion().setFromEuler(new T.Euler(x,y,z,order))
  function bake(name,seconds,steps,sample){
    const times=[], tracks=[], channels={}
    for(let i=0;i<=steps;i++){
      const frame=sample(i/steps)
      times.push(seconds*i/steps)
      for(const [joint,rotation] of Object.entries(frame)){
        const key=joint==='height'?'Hips.position':joint+'.quaternion'
        const data=channels[key]??=[]
        if(joint==='height')data.push(0,rotation,0)
        else data.push(...rotation.toArray())
      }
    }
    for(const [key,data] of Object.entries(channels)){
      const Track=key==='Hips.position'?T.VectorKeyframeTrack:T.QuaternionKeyframeTrack
      tracks.push(new Track(key,times,data))
    }
    clips.push(new T.AnimationClip(name,seconds,tracks))
  }

  // Solve against the actual tilted rest bones once at clip creation. The two
  // builds differ by <6 mm at the thigh; the shared tracks use the midpoint.
  const hip=.1165, upper=.314, lower=.399
  const unbend=(dx,dy,dz)=>new T.Quaternion().setFromUnitVectors(
    new T.Vector3(dx,-dy,dz).normalize(),new T.Vector3(0,-1,0))
  const rest=sides.map(d=>[unbend(d*hip*.08,upper,.006),unbend(d*hip*.1,lower,-.006)])
  function plant(p,d,x,z,clear=0,pitch=0,yaw=0){
    const id=suffix(d), foot=q(pitch,yaw)
    // Tip onto the toe at push-off, land on the heel. Keep the pivot fixed.
    const pivot=pitch>0 ? .233 : -.118
    const dz=pivot*(1-cos(pitch))+.1*sin(pitch)
    const joint=new T.Vector3(d*hip,-.006,0).applyQuaternion(p.Hips)
    const dx=x+dz*sin(yaw)-joint.x, forward=z+dz*cos(yaw)-joint.z
    const down=p.height+joint.y-(.10*cos(pitch)+pivot*sin(pitch)+clear)
    const vertical=Math.hypot(down,dx)
    const distance=min(upper+lower-.0001,max(.10,Math.hypot(vertical,forward)))
    const bend=acos((upper*upper+lower*lower-distance*distance)/(2*upper*lower))
    const pitchA=atan2(-forward,vertical)-acos((upper*upper+distance*distance-lower*lower)/(2*upper*distance))
    const [thighRest,shinRest]=rest[d>0?1:0]
    const spread=atan2(dx,down)
    const thigh=q(pitchA,0,spread,'ZXY').multiply(thighRest)
    const shin=q(pitchA+PI-bend,0,spread,'ZXY').multiply(shinRest)
    p['Thigh'+id]=p.Hips.clone().invert().multiply(thigh)
    p['Knee'+id]=thigh.invert().multiply(shin)
    p['Ankle'+id]=shin.invert().multiply(foot)
  }
  function arm(p,d,swing,flex,spread=-.16,yaw=0){
    const id=suffix(d)
    p['Arm'+id]=q(swing,yaw,d*spread)
    p['Elbow'+id]=q(-flex)
  }
  bake('Idle',3.2,32,t=>{
    const breath=sin(t*tau), glance=sin(t*tau+.6)*smooth(sin(PI*t))
    const p={height:.807+.005*breath,Hips:q(),Chest:q(.019*breath,-.04*glance,.017*glance),
      Head:q(-.026*breath,.27*glance,-.035*glance)}
    for(const d of sides){
      plant(p,d,d*.153,-d*.036,0,0,d*.06)
      arm(p,d,.045+d*.043*glance,.13+.021*breath,-.185+.022*breath)
    }
    return p
  })

  // Constant ground velocity through stance. The recovery curve has the
  // same endpoint velocities, even on the first and last frames of a loop.
  function stride(s,duty){
    if(s<=duty)return .5-s/duty
    const u=(s-duty)/(1-duty)
    return -.5+smooth(u)-(1-duty)/duty*u*(1-u)*(1-2*u)
  }

  function gait(name,period,duty,effort,direction=1,speed=speeds[name]){
    const range=period*duty*speed, run=effort>0
    bake(name,period,48,t=>{
      const f=tau*t, contact=cos(f), beat=cos(2*(f-PI*duty))
      const yaw=-direction*(.095+.024*effort)*contact
      const p={height:run ? .701+.071*effort-(.054+.019*effort)*beat:.762+.036*beat,
        Hips:q(0,yaw),Chest:q(direction*(.046+.22*effort)-.024*beat,-yaw*2.18,-.046*sin(f)),
        Head:q(-direction*(.03+.18*effort)+.018*beat,yaw*.97,.031*sin(f))}
      for(const d of sides){
        const s=phase(t,d), u=clamp((s-duty)/(1-duty)), lift=sin(PI*u)
        const swing=cos(tau*s-.23)*direction
        // Toe roll before departure, then fold the trailing shin under the body.
        const release=smooth((s/duty-.7)/.3), strike=1-smooth(s/duty/.17)
        const toe=.31+.27*effort, heel=-.09+.068*effort
        const pitch=direction>0?
          (s<=duty?toe*release+heel*strike:toe+(heel-toe)*smooth(u)+(.28+.4*effort)*sin(tau*u)*lift*(1-effort*smooth((u-.47)/.16))):
          (s<=duty ? .16*strike-.055*release:-.055+.215*smooth(u))
        // Hold the lead foot up through late swing to avoid snapping the knee straight.
        const carry=effort*.114*smooth((u-.52)/.23)*(1-smooth((u-.84)/.16))
        const clearance=(.061+.188*effort)*lift*lift*(1+.36*cos(PI*u))+carry
        plant(p,d,d*(.135+.017*lift),direction*range*stride(s,duty)-.05*effort,clearance,pitch)
        arm(p,d,.08+.14*effort+(.42+.59*effort)*swing,
          .18+1.03*effort-(.126+.08*effort)*swing,-.153+.051*effort,-.12*d*effort)
      }
      return p
    })
  }
  if(street){
    // The game moves at 4/6/10 m/s. Shorten stance as well as the cycle so
    // a planted shoe travels at street speed without stretching the leg.
    gait('Walk',.52,.34,0,1,4)
    gait('Jog',.43,.27,.62,1,6)
    gait('Sprint',.35,.20,1,1,10)
    gait('Backpedal',.56,.54,0,-1,2)
  }else{
    gait('Walk',.88,.55,0)
    gait('Jog',.70,.34,.62)
    gait('Sprint',.56,.24,1)
    gait('Backpedal',.86,.54,0,-1)
  }

  for(const side of sides){
    const name=side>0?'left':'right'
    if(!street)bake('Strafe '+name,.76,40,t=>{
      const sway=sin(t*tau)
      const p={height:.682-.017*cos(t*tau*2),Hips:q(0,.09*side),
        Chest:q(.14,-.13*side,-.11*side+.045*sway),Head:q(-.09,.30*side,.045*side)}
      for(const d of sides){
        const s=phase(t,d),u=clamp((s-.32)/.68)
        const x=d*.306+side*.76*1.45*.32*stride(s,.32)
        plant(p,d,x,d*.065,.109*sin(u*PI)**2,0,d*.093)
        arm(p,d,.16+.16*d*sway,.72+.11*d*sway,-.048+.15*d*sway)
      }
      return p
    })
    bake('Turn '+name,.8,40,t=>{
      const p={height:.773+.017*cos(2*tau*t),Hips:q(0,.043*sin(t*tau)),
        Chest:q(.055,.115*side,.024*sin(t*tau)),Head:q(-.05,.23*side)}
      for(const d of sides){
        const s=phase(t,d),u=clamp((s-.52)/.48)
        const yaw=side*.52*PI/2*stride(s,.52)
        plant(p,d,d*.174*cos(yaw),-d*.174*sin(yaw),.076*sin(u*PI)**2,0,yaw)
        arm(p,d,.072+d*.14*cos(tau*t),.26,-.16)
      }
      return p
    })
  }

  bake('Jump',1.05,60,t=>{
    const sec=t*1.05, flight=clamp((sec-.21)/.56)
    const spring=sin(PI*flight)
    const load=smooth(sec/.13)*(1-smooth((sec-.13)/.08))
    const land=smooth((sec-.77)/.082)*(1-smooth((sec-.852)/.198))
    const tuck=load+land, reach=smooth((sec-.13)/.2)*(1-smooth((sec-.56)/.32))
    const p={height:.807+.49*flight*(1-flight)*4-.18*tuck,
      Hips:q(),Chest:q(.44*tuck+.15*spring),Head:q(-.32*tuck-.15*reach)}
    for(const d of sides){
      const fold=.49*flight*(1-flight)*4+(.174+d*.047)*spring
      plant(p,d,.15*d,d*.16*spring,fold,spring*(.54-.32*d))
      arm(p,d,.055+.89*load-2.26*reach-.38*land,.15+.39*reach,.26*reach+.23*land-.17)
    }
    return p
  })

  bake('Swim',1.24,48,t=>{
    const roll=sin(t*tau)
    const p={height:waterline-.169+.017*cos(2*tau*t),Hips:q(1.27),
      Chest:q(-.095,.35*roll),Head:q(-.62,-.32*roll+.7*max(0,roll)**2)}
    for(const d of sides){
      const s=phase(t,d),kick=sin(3*tau*s)
      const side=suffix(d), recover=sin(PI*clamp((s-.52)/.48))
      // Front crawl. The bent elbow clears the surface on the return.
      arm(p,d,-PI+tau*s,.18+.65*sin(PI*clamp(s/.52))+.93*recover,.23*recover-.12)
      p['Thigh'+side]=q(.045+.18*kick)
      p['Knee'+side]=q(.12+.26*max(0,-cos(3*tau*s)))
      p['Ankle'+side]=q(.68)
    }
    return p
  })
  bake('Tread water',2,40,t=>{
    const p={height:waterline-.462+.029*sin(2*tau*t),Hips:q(-.09),
      Chest:q(.12,.08*sin(t*tau)),Head:q(-.02,-.11*sin(t*tau))}
    for(const d of sides){
      const side=suffix(d),f=tau*phase(t,d),scull=cos(2*f)
      arm(p,d,-.25+.48*scull,.8+.37*sin(2*f),.47+.21*scull,.49*d*scull)
      p['Thigh'+side]=q(-.49+.42*sin(f),0,.22*d)
      p['Knee'+side]=q(.75+.6*cos(f))
      p['Ankle'+side]=q(.25)
    }
    return p
  })
  return clips
}
