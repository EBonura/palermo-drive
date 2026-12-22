// Visual transitions for the local player. Collision, ownership and the
// network pose stay with the existing walker, car and coasting vehicle.
import { createTransferDoor } from './vehicle-door.js';
import { rideVehicle, boardingPoint } from './vehicle-rider.js';
import { drawFighter } from '../sciarra/fight-pose.js';
import { Vector3, Quaternion } from 'three';
import { createCharacter3D, doorAt } from './character3d.js';

const ease = t => (t = Math.min(1, Math.max(0, t)), t*t*(3-2*t));
const yawDelta = a => Math.atan2(Math.sin(a), Math.cos(a));
const duration = { enter: 1.55, exit: 1.35, bail: 1.15 };
const releaseFraction = .30;

export function localDriver({ scene, vehicle, driver, car, sun, shadow }) {
  const model = createCharacter3D(driver.spec());
  const { root } = model;
  scene.add(root);
  const controls = { door: 0, otherDoor: 0, steer: 0 };
  const offset = new Vector3(), upright = new Quaternion(), up = new Vector3(0,1,0);
  const releasePosition = new Vector3(), releaseRotation = new Quaternion();
  let current = null, motion = null, time = 0, look = driver.spec();
  driver.onChange(() => {
    if (look !== driver.spec()) model.setLook(look = driver.spec());
  });

  function reset() {
    motion?.door?.release();
    motion = null;
    car.boarding = false;
    vehicle.camState.doorView = 0;
    vehicle.camState.doorForward = 0;
    if (current) {
      controls.door = controls.otherDoor = 0;
      current.update(controls);
    }
  }
  function syncCab() {
    const cab = vehicle.lapaCab();
    if (cab !== current) {
      reset();
      current?.setDriver3D(false);
      current = cab;
      cab?.setDriver3D(true);
    }
    return cab;
  }
  // The bus driver sits several metres ahead of the vehicle centre.
  // The collision-safe exit should start by that door, not at mid-wheelbase.
  function doorZ() {
    const cab=vehicle.lapaCab();
    if (cab) return cab.anchors.exit[2];
    const rig=vehicle.rig;
    return rig ? boardingPoint(rig,vehicle.riderBody,vehicle.riderId,1)?.z || 0 : 0;
  }
  function start(action, x, y, z, heading) {
    const cab = syncCab();
    reset();
    if (!vehicle.rig) return false;
    const dx = x-car.x, dz = z-car.z, c = Math.cos(car.th), s = Math.sin(car.th);
    const side = dx*c-dz*s < 0 ? -1 : 1;
    const mount=cab ? null : boardingPoint(vehicle.rig,vehicle.riderBody,vehicle.riderId,side);
    if (!cab && !mount) return false;
    const ex=mount ? mount.edge : cab.anchors.exit[0], ez=mount ? mount.z : cab.anchors.exit[2];
    const approach = Math.hypot(dx*c-dz*s-side*ex, dx*s+dz*c-ez);
    // Allow a longer run-up when boarding a bus from mid-wheelbase.
    const lead = action==='enter' && approach>.42 ? Math.min(.8,Math.max(approach/8,Math.min(.55,approach/4))) : 0;
    // The walking camera already follows the exit. The vehicle camera is
    // centre-based, so frame the cab while boarding long vehicles.
    vehicle.camState.doorForward = action==='enter' && ez>2 ? ez : 0;
    motion = {action, mount, side, x, y, z, heading, lead, t:-lead, phase:0,
      approach, th:car.th, cx:car.x, cz:car.z, speed:Math.hypot(car.vx,car.vz)};
    car.boarding = action==='enter';
    return true;
  }
  function advance(dt, interrupted) {
    const m = motion;
    if (!m) return;
    const entering = m.action==='enter';
    const changed=m.mount ? m.mount.rig!==vehicle.rig || m.mount.body!==vehicle.riderBody : !current;
    if (interrupted || changed || entering===car.onFoot ||
        Math.hypot(car.x-m.cx, car.z-m.cz)>8 && (!entering || car.boarding)) {
      reset();
      return;
    }
    m.t += dt;
    // At speed the vehicle keeps coasting. Release the door in the first
    // metre, then finish the roll in the walker's collision-safe frame.
    if (m.action==='bail') {
      const release = Math.min(duration.bail*releaseFraction, 1.15/m.speed);
      m.phase = m.t<release ? releaseFraction*m.t/release : releaseFraction+(m.t-release)/duration.bail;
    } else m.phase = Math.max(0,m.t/duration[m.action]);
    if (m.phase>=1) { reset(); return; }
    if (entering && m.phase>=.70) car.boarding = false;
    const k = entering ? m.phase : 1-m.phase;
    if(m.mount && !m.mount.saddle && !m.mount.rig.stripped) {
      const opening=ease((k-.07)/.235)*ease((.95-k)/.17);
      if(opening>0) {
        m.door ||= createTransferDoor(m.mount,vehicle.riderId);
        m.door.update(opening);
      } else if(m.door) {
        m.door.release();
        m.door=null;
      }
    }
    vehicle.camState.doorView = m.action==='bail' ? 0 : m.side*ease(k/.34)*ease((1-k)/.32);
  }
  function board(dt) {
    const m=motion, b=m.mount, entering=m.action==='enter', bail=m.action==='bail';
    const pose=b.body || b.rig.root;
    b.rig.driver.visible=false;
    root.visible=pose.visible && !vehicle.riderCockpit;
    if (!root.visible) return;
    if (m.t<0) {
      const k=1+m.t/m.lead;
      pose.localToWorld(offset.set(b.side*b.edge,0,b.z));
      const facing=Math.atan2(offset.x-m.x,offset.z-m.z);
      root.position.set(m.x,m.y,m.z).lerp(offset,k);
      const yaw=m.heading+yawDelta(facing-m.heading)*ease(k/.33);
      root.rotation.set(0,yaw+yawDelta(m.th-.81*b.side-yaw)*ease((k-.5)*2),0);
      root.scale.setScalar(1);
      model.foot(dt,Math.min(8,m.approach/m.lead));
      return;
    }
    b.progress=entering ? m.phase : 1-m.phase;
    rideVehicle(model,b.rig,car.steer,time,b.body,vehicle.riderId,car.spin,b);
    // At speed leave the rolling vehicle after the first push. Finish on
    // the safe patch chosen by gameplay, even at a kerb or on a slope.
    if (bail) {
      if (m.released) {
        root.position.copy(releasePosition);
        root.quaternion.copy(releaseRotation);
      } else {
        releasePosition.copy(root.position);
        releaseRotation.copy(root.quaternion);
        m.released=m.phase>=releaseFraction;
      }
    }
    const k=entering && m.lead ? 0 : ease(1-b.progress/(bail?.73:.36));
    if (k>0) {
      const yaw=entering?m.heading:car.th;
      upright.setFromAxisAngle(up,m.th+yawDelta(yaw-m.th+.81*b.side)*ease((k-.42)/.58));
      root.quaternion.slerp(upright,k);
      offset.set(b.side*b.edge,0,b.z).applyQuaternion(root.quaternion);
      offset.set((entering?m.x:car.x)-offset.x,m.y-offset.y,(entering?m.z:car.z)-offset.z);
      root.position.lerp(offset,k);
    }
    if (!entering) {
      shadow.visible=k>.35;
      shadow.position.set(car.x,m.y+.025,car.z);
    }
  }
  function ride(cab, dt) {
    const m = motion, side = m?.side || 1, phase = m?.phase || 0, action = m?.action || 'drive';
    const door = doorAt(action,phase);
    controls.steer = Math.max(-1,Math.min(1,car.steer/.62));
    controls.door = side>0 ? door : 0;
    controls.otherDoor = side<0 ? door : 0;
    cab.update(controls);
    root.visible = !cab.cockpit;
    if (!root.visible) return;
    // Keep ownership in the scene. A parked rig can be detached, cloned
    // or disposed when switching vehicles, without taking our skin with it.
    cab.root.updateWorldMatrix(true,false);
    cab.root.matrixWorld.decompose(root.position,root.quaternion,root.scale);
    if (action==='bail') {
      // The unoccupied Lapa may cover tens of metres during the roll.
      // Stop inheriting its translation and lean at the last hand contact.
      if (!m.released) {
        releasePosition.copy(root.position);
        releaseRotation.copy(root.quaternion);
        m.released = phase>=releaseFraction;
      } else {
        root.position.copy(releasePosition);
        root.quaternion.copy(releaseRotation);
      }
    }
    if (m && m.t<0) {
      const k = 1+m.t/m.lead, [ex,,ez] = cab.anchors.exit;
      offset.set(side*ex,0,ez).applyQuaternion(root.quaternion).add(root.position);
      const facing = Math.atan2(offset.x-m.x,offset.z-m.z);
      root.position.set(m.x,m.y,m.z).lerp(offset,k);
      const yaw = m.heading+yawDelta(facing-m.heading)*ease(k/.33);
      root.rotation.set(0,yaw+yawDelta(m.th-.86*side-yaw)*ease((k-.5)*2),0);
      model.foot(dt,Math.min(8,m.approach/m.lead));
      return;
    }
    model.ride(cab.anchors,action,phase,side,controls.steer,time);
    if (!m || (m.action==='enter' && m.lead)) return;

    // The nearest clear patch of street may be higher or farther out than
    // the lab floor. Register the feet to it while away from the handle.
    const bail = action==='bail', enter = action==='enter';
    const k = bail ? ease((phase-.30)/.29) : ease(1-(enter ? phase : 1-phase)/.34);
    if (k>0) {
      const [ex,,ez] = cab.anchors.exit;
      const angle = m.th-.86*side;
      upright.setFromAxisAngle(up, m.th + yawDelta((enter ? m.heading : car.th)-angle) *
        ease((k-.55)/.45));
      root.quaternion.slerp(upright,k);
      offset.set(side*(bail ? 1.722 : ex),0,bail ? -1.084 : ez).applyQuaternion(root.quaternion);
      offset.set((enter ? m.x : car.x)-offset.x,m.y-offset.y,(enter ? m.z : car.z)-offset.z);
      root.position.lerp(offset,k);
      if (!enter) {
        shadow.visible = k>.35;
        shadow.position.set(car.x,m.y+.025,car.z);
      }
    } else shadow.visible = false;
  }
  function draw(dt, sprite, jump, turn, water, swing, fight, hop) {
    time += dt;
    model.material.color.setScalar(.45 + .55 * Math.min(1,sun.intensity/2.9));
    const cab = syncCab();
    root.visible = false;
    if (fight) {
      root.visible = true;
      root.position.copy(sprite.position);
      root.scale.setScalar(fight.size);
      drawFighter(model,dt,car.th,fight.roll,fight);
      return;
    }
    if (motion?.mount) {
      board(dt);
    } else if (cab && (motion || !car.onFoot)) {
      ride(cab,dt);
    } else if (car.onFoot || hop) {
      root.visible = true;
      root.position.copy(sprite.position);
      root.rotation.set(0,car.th,sprite.rotation.z,'YXZ');
      root.scale.copy(sprite.scale);
      model.foot(dt,car.vf,jump,turn,water,swing);
    } else {
      const rig = vehicle.rig;
      // The camera code already suppresses its seated driver in cockpit views.
      if (rig?.driver.visible && (vehicle.riderBody || rig.root).visible) {
        root.visible = true;
        rideVehicle(model,rig,car.steer,time,vehicle.riderBody,vehicle.riderId,car.spin);
      }
    }
  }
  return { start, reset, advance, draw, doorZ, busy:()=>!!motion,
    get steps() { return root.userData.steps || 0; },
    get doorOpen() { return Math.max(Math.abs(controls.door || 0), Math.abs(controls.otherDoor || 0)); },
    walkingLocked:()=>motion?.action==='exit' && motion.phase<.85,
    state:()=>({action:motion?.action || (car.onFoot ? root.userData.gait : current ? 'drive' : 'seated'),
      phase:motion?.phase,side:motion?.side,door:controls.door,otherDoor:controls.otherDoor,
      steer:controls.steer,visible:root.visible,triangles:root.userData.triangles}) };
}
