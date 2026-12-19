// Race rivals and the garage turntable use a fixed driving pose. Bake it on
// the real rig once. The resulting mesh inherits pitch and lean from the cab
// without retaining a skeleton, animation tracks or any per-frame IK.
import { Mesh, Vector3 } from 'three';
import { createCharacter3D } from './character3d.js';
import { rideVehicle } from './vehicle-rider.js';

export function seatDisplayDriver(rig, spec, light=1, shadows=false) {
  const actor=createCharacter3D(spec);
  rig.pose({t:0,speed:0});
  rideVehicle(actor,rig);
  const mesh=actor.root.children[0].children[0];
  actor.root.updateMatrixWorld(true);
  const geometry=mesh.geometry.clone(), vertex=new Vector3(), positions=geometry.attributes.position;
  for(let i=0;i<positions.count;i++) {
    mesh.getVertexPosition(i,vertex);
    positions.setXYZ(i,vertex.x,vertex.y,vertex.z);
  }
  geometry.deleteAttribute('skinIndex');
  geometry.deleteAttribute('skinWeight');
  geometry.deleteAttribute('normal');
  const material=mesh.material.clone();
  material.map=mesh.material.map.clone();
  material.color.setScalar(light);
  const occupant=new Mesh(geometry,material);
  occupant.name='Seated driver';
  occupant.castShadow=shadows;
  mesh.matrixWorld.decompose(occupant.position,occupant.quaternion,occupant.scale);
  rig.tilt.attach(occupant);
  actor.dispose();
  const dispose=rig.dispose;
  rig.dispose=()=>{
    occupant.removeFromParent();
    geometry.dispose();
    material.map.dispose();
    material.dispose();
    dispose();
  };
}
