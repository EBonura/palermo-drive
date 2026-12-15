// Two printed sprays tucked into the top quadrants of the formerly
// plain white cell 7. The centre still supplies every solid vertex.
// Sizes in pixels of the 1024 by 512 leaf atlas (top-left origin).
export const CITRUS = 832, OLEANDER = 960;
export const SPRAY_Y = 320, SPRAY_RADIUS = 48;
export const CROWN_X = [824, 968], CROWN_Y = 456;

// All colours here are linear, like the leaf atlas. Each spray carries
// its own leaves so the fruit or flowers stay attached at every angle.
export function paintSprays(g) {
  g.save();
  // Two small crown masks below the white centre, built up from shaded
  // clumps. Keep a transparent gutter for minification.
  let s = 381;
  const rnd = () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296;
  for (const cx of CROWN_X) {
    for (let i=0; i<28; i++) {
      const a=i*2.4, r=i<14 ? 25+5*rnd() : 19*rnd();
      const x=cx+r*Math.cos(a), y=CROWN_Y+r*Math.sin(a);
      for (let j=0; j<9; j++) {
        const v=Math.round(142 + rnd()*84 - (y-CROWN_Y)*1.25);
        g.fillStyle = 'rgb('+v+','+v+','+v+')';
        g.beginPath();
        // A shadowed centre and alternating leaf pairs along each shoot.
        const px=x+(rnd()-.5)*19, py=y+(rnd()-.5)*19;
        if (!j) g.arc(px,py,7,0,7);
        else {
          const len=3+4*rnd(), angle=a+(j%2 ? -.68 : .68);
          g.ellipse(px,py,len,len*.55,angle,0,Math.PI*2);
        }
        g.fill();
      }
    }
  }
  g.fillStyle = '#fff';
  g.fillRect(880, 368, 32, 32);
  const oval = (x, y, w, h, a, colour) => {
    g.fillStyle = colour;
    g.beginPath();
    g.ellipse(x, y, w, h, a, 0, Math.PI * 2);
    g.fill();
  };
  for (const x of [CITRUS, OLEANDER]) {
    const citrus = x === CITRUS;
    g.save();
    g.translate(x, SPRAY_Y);
    g.scale(.88, 1);
    for (const sign of [-1, 1, 0]) {
      g.save();
      g.translate(0, 33);
      g.rotate(sign * .54);
      g.strokeStyle = '#291b09';
      g.lineWidth = 1.8;
      g.beginPath(); g.moveTo(0, 5); g.lineTo(0, -54); g.stroke();
      for (let i = 0; i < 10; i++) {
        const side = i % 2 ? 1 : -1, y = -8 - i * 5;
        const a = side * (.43 + i * .055), w = 9 + (i * 7 % 4);
        const cx = side * w * Math.cos(a), cy = y - side * w * Math.sin(a);
        const green = ['#091706','#132b09','#19380c','#0e2307'][(i + 1 + sign) % 4];
        oval(cx, cy, w + 1, citrus ? 5.2 : 2.4, -a, green);
        oval(cx, cy - 1, w * .76, citrus ? 1 : .55, -a, '#254611');
      }
      g.restore();
    }
    if (citrus) {
      // Bitter orange. Sunlit peel and a dark calyx where the stem meets it.
      for (const [cx, cy, r] of [[-19, 6, 5], [7,-15, 6], [16,-8, 5]]) {
        oval(cx, cy, r, r, 0, '#8f2303');
        oval(cx, cy-1, .93*r, .83*r, 0, '#fc5702');
        oval(cx-1, cy-2, .6*r, .5*r, -.3, '#ff8c0c');
        oval(cx, cy-r+1, 2, 1, 0, '#294010');
      }
    } else {
      // Nerium oleander. Five overlapping petals around a pale throat.
      for (const [cx, cy] of [[-27,-10],[1,-23],[25,-12]]) {
        for (const [dx, dy, colour] of [[-5,-3,'#902139'],[5,-5,'#ef4464'],[2,3,'#ff7293'],[-7,5,'#dd3357']]) {
          for (let i = 0; i < 5; i++) {
            const a = i * Math.PI * .4 + dx;
            oval(cx+dx+3*Math.cos(a), cy+dy+3*Math.sin(a), 3.3, 2.5, a+.45, colour);
          }
          oval(cx+dx, cy+dy, 1.4, 1.4, 0, '#ffcc82');
        }
      }
    }
    g.restore();
  }
  g.restore();
}
