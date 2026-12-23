// A single local Original driver. The caller owns world position, camera and
// gameplay. The inner group is animated in shoe space or cab space (+Z ahead).
import {
  AnimationClip, Bone, BufferGeometry, CanvasTexture, DoubleSide, Euler, Float32BufferAttribute,
  Group, MeshBasicMaterial, MeshDepthMaterial, NearestFilter, Object3D, Quaternion, QuaternionKeyframeTrack, SRGBColorSpace,
  Skeleton, SkinnedMesh, Uint16BufferAttribute, Vector3, VectorKeyframeTrack
} from 'three';
import { poseIdle } from './character/idle-moments.js';
import { clean, params } from './character/garage.js';
import { build } from './character/parts-original.js';
import { motions, setStature } from './character/rig.js';
import { turnRate, waterline } from './character/locomotion.js';
import { doorAt, drivePitch, poseLapa } from './character/lapa-motion.js';
export { doorAt };

// The lab takes a Three namespace. Keep the rest of Three tree-shakeable.
const T = {
  AnimationClip, Bone, BufferGeometry, CanvasTexture, DoubleSide, Euler, Float32BufferAttribute,
  Group, MeshBasicMaterial, NearestFilter, Quaternion, QuaternionKeyframeTrack, SRGBColorSpace,
  Skeleton, SkinnedMesh, Uint16BufferAttribute, Vector3, VectorKeyframeTrack
};
const stepping = { Walk: 1, Jog: 1, Sprint: 1, Backpedal: 1 };
// The figures' own shadow material, made as three makes the one it draws every other caster with. On that one, the change from a stiff caster to a figure that bends and back
// made three look its program up again and rebuild its list of uniforms twice a frame (as for the instanced casters in src/render/engine-lean.js).
const shadow = new MeshDepthMaterial();
let library;
const moment = new Object3D();
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

// Bind directly to the 13 known bones. One track set is sampled per frame,
// plus four upper-body channels during a slap. No action graph or pose copies.
function bind(actor) {
  library ??= motions(T, true);
  const result = {};
  for (const clip of library) {
    const channels = clip.tracks.map(track => {
      const [name, key] = track.name.split('.');
      return { target: actor.getObjectByName(name)[key], sampler: track.createInterpolant() };
    });
    result[clip.name] = { duration: clip.duration, channels };
  }
  return result;
}

function sample(clip, t) {
  const channels = clip.channels;
  for (let i = 0; i < channels.length; i++) {
    const { target, sampler } = channels[i];
    target.fromArray(sampler.evaluate(t));
  }
}

export function createCharacter3D(look) {
  const root = new Group();
  root.name = 'Local driver';
  const state = {};
  let actor, clips, bones, previous, oldHeight;
  let still = 0;   // seconds on the spot
  let gait, cycle, fade, slapTime, lastCab, lastSteer;
  function release() {
    if (!actor) return;
    const mesh = actor.children[0];
    mesh.skeleton.dispose();
    mesh.geometry.dispose();
    mesh.material.map?.dispose();
    mesh.material.dispose();
    root.remove(actor);
    actor = bones = previous = clips = lastCab = null;
  }
  function setLook(spec) {
    const next = build(T, params(clean(spec)));
    const tracks = bind(next);
    release();
    actor = next;
    clips = tracks;
    const mesh = actor.children[0];
    mesh.castShadow = true;
    mesh.customDepthMaterial = shadow;
    bones = mesh.skeleton.bones;
    previous = bones.map(() => new Quaternion());
    root.add(actor);
    root.userData.triangles = actor.userData.triangles;
    gait = null;
    cycle = fade = 0;
    slapTime = -1;
    foot(0, 0);
  }

  function foot(dt, speed, jumpPhase = null, turn = 0, swimming = false, swing = -1) {
    const v = Math.abs(speed), wet = +swimming;
    let name, tempo = 1;
    if (wet >= .5) {
      name = v > .2 ? 'Swim' : 'Tread water';
      if (v > .2) tempo = clamp(v / 1.6, .7, 1.65);
    } else if (jumpPhase != null) {
      name = 'Jump';
    } else if (v > .15) {
      name = speed < 0 ? 'Backpedal' : v > 7 ? 'Sprint' : v > 4.6 ? 'Jog' : 'Walk';
      const nominal = speed < 0 ? 2 : v > 7 ? 10 : v > 4.6 ? 6 : 4;
      tempo = clamp(v / nominal, .32, 1.42);
    } else if (Math.abs(turn) > .2) {
      name = turn > 0 ? 'Turn left' : 'Turn right';
      tempo = Math.abs(turn) / turnRate;
    } else name = 'Idle';

    root.userData.gait = swing < 0 ? name : 'Slap';
    const clip = clips[name];
    if (gait !== name) {
      oldHeight = bones[0].position.y;
      for (let i = 0; i < bones.length; i++) previous[i].copy(bones[i].quaternion);
      // Keep left/right contacts in phase through acceleration.
      if (!gait || name === 'Idle' || gait === 'Idle' || gait === 'Jump') cycle = 0;
      fade = gait ? 1 : 0;
      gait = name;
    }
    lastCab = null;
    setStature(actor.children[0], 1 - wet);
    actor.position.set(0, -wet * waterline, 0);
    actor.quaternion.identity();
    if (name === 'Jump') {
      // Use just the airborne interval, with the arc supplied by game physics.
      sample(clip, .21 + .56 * clamp(jumpPhase, 0, 1));
      bones[0].position.y = .807;
    } else {
      const half = cycle >= .5;
      cycle = (cycle + dt * tempo / clip.duration) % 1;
      // A foot lands at 0 and at .5 of every gait (locomotion.js): counted for its sound.
      if (stepping[name] && half !== (cycle >= .5)) root.userData.steps = (root.userData.steps || 0) + 1;
      sample(clip, cycle * clip.duration);
    }
    still = name === 'Idle' && swing < 0 ? still + dt : 0;
    if (still) poseIdle(bones, still, moment);
    if (fade > 0) {
      fade = Math.max(0, fade - dt * 9);
      const weight = fade * fade * (3 - 2 * fade);
      bones[0].position.y += (oldHeight - bones[0].position.y) * weight;
      for (let i = 0; i < bones.length; i++) bones[i].quaternion.slerp(previous[i], weight);
    }
    // Follow the same three swing windows as slap.pose(), independent of gait.
    if (swing < 0) slapTime = -1;
    else {
      const t = slapTime < 0 ? 0 : slapTime + dt;
      slapTime = swing === 0 ? Math.min(.077, t) : swing === 1 ? clamp(t, .077, .255) : clamp(t, .255, .34);
      sample(clips.Slap, slapTime);
    }
  }

  function ride(anchors, action, phase = 0, side = 1, steer = 0, time = 0) {
    still = 0;
    root.userData.gait = action;
    gait = null;
    slapTime = -1;
    // Reuse solved hips, feet and hands on straight stretches. The chest
    // moves at most a few millimetres between handlebar corrections.
    if (action === 'drive' && anchors === lastCab && Math.abs(steer - lastSteer) < .004) {
      bones[1].rotation.x = .144 + drivePitch(steer, time);
      return 0;
    }
    state.action = action;
    state.phase = phase;
    state.side = side;
    state.steer = steer;
    state.time = time;
    poseLapa(T, actor, anchors, state);
    lastCab = action === 'drive' ? anchors : null;
    lastSteer = steer;
    return doorAt(action, phase);
  }

  setLook(look);
  return {
    root, setLook, foot, ride,
    // Vehicle-specific seats and combat poses drive the same skeleton.
    beginPose(standing = 1) {
      setStature(actor.children[0], standing);
      gait = lastCab = null;
      still = 0;
      slapTime = -1;
      return actor;
    },
    get material() { return actor.children[0].material; },
    dispose() { release(); root.removeFromParent(); }
  };
}
