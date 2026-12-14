// Cast street furniture and stone water basins, in metres. Trace an open
// profile, including the inner lip, instead of overlapping capped prisms.
import { Color } from 'three';

function turn(m, count, z = 0) {
  let previous;
  return (y, r, col, shade = 1, insert) => {
    const ring = [];
    for (let i = 0; i < count; i++) {
      const a = .3 - i * 2 * Math.PI / count;
      ring.push([Math.cos(a) * r, y, z + Math.sin(a) * r, shade]);
    }
    if (previous) for (let i = 0; i < count; i++) {
      const j = (i + 1) % count;
      if (insert) m.swatch(insert);
      m.face(col, [previous[i], previous[j], ring[j], ring[i]]);
    }
    previous = ring;
    return ring;
  };
}

export function basin(m) {
  const stone = new Color('#c4bfb0'), cream = new Color('#ded6bf');
  const water = new Color('#509395'), dark = new Color('#385f63');
  const bowl = turn(m, 10);
  bowl(0, 1.45, stone, .58);
  bowl(.44, 1.39, stone, .9);
  bowl(.55, 1.5, cream);
  bowl(.55, 1.26, cream, .9);
  const wet = bowl(.465, 1.25, dark, .75);
  // One continuous ring of shallow water surrounding the centre pedestal.
  // Leave the stone open here. A flat cap would hide the pool completely.
  for (let i = 0; i < wet.length; i++) {
    const j = (i + 1) % wet.length;
    const inner = p => [p[0] * .15, p[1], p[2] * .15, 1.28];
    m.face(water, [wet[i], wet[j], inner(wet[j]), inner(wet[i])]);
  }
  const upper = turn(m, 8);
  upper(.46, .29, stone, .56);
  upper(.69, .18, stone);
  upper(1.22, .12, stone, .72);
  upper(1.48, .60, stone);
  upper(1.60, .59, cream);
  upper(1.60, .48, cream, .93);
  m.face(water, upper(1.54, .46, dark));
}

export function castFountain(m) {
  const iron = new Color('#255744'), shade = new Color('#183e34');
  const brass = new Color('#cc9952'), stone = new Color('#9b9a93');
  m.frust(0, [-.26, -.26, .26, .26], .115, [-.235, -.235, .235, .235], stone, .57, 1, false);
  const post = turn(m, 7);
  post(.115, .17, shade, .65);
  post(.23, .128, iron);
  post(.865, .112, iron, .88, 'cast');
  post(.925, .163, shade);
  post(.978, .163, iron);
  m.face(iron, post(1.08, .046, iron));
  const sink = turn(m, 7, .21);
  sink(.32, .067, shade, .56);
  sink(.42, .147, iron);
  m.face(shade, sink(.425, .112, brass, .65));
  // Brass bib tap with the outlet over the centre of the bowl.
  m.box(-.028, .693, .086, .028, .751, .249, brass);
  m.prism(0, .217, .635, .70, .031, .028, 5, brass, { cap: false, bot: true });
}

export function hydrant(m) {
  const red = new Color('#b6302c'), cap = new Color('#d74832'), iron = new Color('#474c50');
  const body = turn(m, 6);
  body(0, .111, iron, .63);
  body(.105, .085, iron);
  body(.62, .083, red, 1, 'cast');
  body(.668, .108, cap);
  m.face(red, body(.772, .052, red));
  m.cylX(0, .515, 0, .059, .296, 6, iron);
  m.prism(0, 0, .77, .81, .029, .029, 5, iron);
}

export function streetBin(m) {
  const green = new Color('#465750'), dark = new Color('#161d1a');
  const bin = turn(m, 7);
  bin(0, .17, dark, .45);
  bin(.855, .24, green, 1, 'vent');
  bin(.875, .205, dark);
  m.face(dark, bin(.735, .182, dark, .38));
}
