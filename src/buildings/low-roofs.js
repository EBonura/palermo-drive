// Each flat ring has one height, normal and colour. Keep the triangulator's
// vertex sharing instead of unrolling all triangles then welding them again.
// Emit in first-use order: unused (collinear) points must not affect bounds.
export function lowRoofs() {
  let pos = new Float32Array(6144), color = new Float32Array(6144);
  let index = new Uint32Array(4096), remap = new Int32Array(64);
  let vertices = 0, used = 0, dockAt = -1, faces;
  function grow(a,n) {
    const b = new a.constructor(Math.max(n,2*a.length));
    b.set(a);
    return b;
  }
  function reserve(n, count) {
    const size = (vertices+n)*3;
    if (size > pos.length) { pos = grow(pos,size); color = grow(color,size); }
    if (used+count > index.length) index = grow(index,used+count);
  }
  function add(pts, roof, r, g, b, baked, tris) {
    const count = baked ? baked.length : tris.length*3;
    reserve(pts.length,count);
    if (pts.length > remap.length) remap = new Int32Array(pts.length);
    remap.fill(-1,0,pts.length);
    for (let i=0;i<count;i+=3) {
      const tr = baked ? null : tris[i/3];
      const a = baked ? baked.charCodeAt(i)-65 : tr[0];
      const v = baked ? baked.charCodeAt(i+1)-65 : tr[1];
      const w = baked ? baked.charCodeAt(i+2)-65 : tr[2];
      const p = pts[a], q = pts[v], s = pts[w];
      const swap = (q[1]-p[1])*(s[0]-p[0]) - (q[0]-p[0])*(s[1]-p[1]) < 0;
      const second = swap ? w : v, third = swap ? v : w;
      for (let k=0;k<3;k++) {
        const id = k===0 ? a : k===1 ? second : third;
        let slot = remap[id];
        if (slot === -1) {
          slot = remap[id] = vertices++;
          const o = slot*3;
          pos[o]=pts[id][0]; pos[o+1]=roof; pos[o+2]=pts[id][1];
          color[o]=r; color[o+1]=g; color[o+2]=b;
        }
        index[used++] = slot;
      }
    }
  }
  // The dock shares this material but needs distinct face normals.
  function dock(list) {
    dockAt = vertices;
    faces = list;
    reserve(list.length*4,list.length*6);
    for (const {points,colour} of list) {
      for (const k of [0,1,2,0,2,3]) index[used++] = vertices+k;
      for (let k=0;k<4;k++) {
        pos.set(points[k],vertices*3); color.set(colour,vertices++*3);
      }
    }
  }
  function finish() {
    const normal = new Float32Array(vertices*3);
    for (let i=1;i<normal.length;i+=3) normal[i]=1;
    if (faces) {
      let i=dockAt*3;
      for (const f of faces) for (let k=0;k<4;k++,i+=3) normal.set(f.normal,i);
    }
    const ids = index.subarray(0,used);
    return {position:pos.slice(0,vertices*3),color:color.slice(0,vertices*3),normal,
      index:vertices<65536 ? new Uint16Array(ids) : ids.slice()};
  }
  return {add,dock,finish};
}
