// A drag previews the nearest item. Release settles on a tile and never
// spends stock. Keep the anchor in CSS so rotation needs no resize handler.
export function attachStrip(lane, current, select, circular = false) {
  let drag, sum = 0;
  const index = (i,n) => circular ? ((i % n) + n) % n : Math.max(0,Math.min(n-1,i));
  function settle() {
    lane.classList.remove('sp-drag');
    if (circular) lane.style.removeProperty('--slide');
  }
  const row = () => lane.querySelector('[data-row]:not([hidden])');
  lane.onpointerdown = e => {
    if (!e.isPrimary || e.button || !row()) return;
    const pitch = row().offsetWidth + parseFloat(getComputedStyle(lane).columnGap);
    if (!(pitch > 0)) return;
    drag = {pointer:e.pointerId, x:e.clientX, t:e.timeStamp, start:current(), pitch,
      target:e.target.closest('[data-row]'), n:lane.children.length};
    lane.setPointerCapture(e.pointerId);
  };
  lane.onpointermove = e => {
    if (!drag || drag.pointer!==e.pointerId) return;
    const dx=drag.x-e.clientX;
    if (Math.abs(dx)<5 && !drag.moved) return;
    drag.moved=true;
    const next=drag.start+dx/drag.pitch, snapped=Math.round(next);
    const item=index(snapped,drag.n);
    lane.classList.add('sp-drag');
    if (current()!==item) select(item);
    if (circular) lane.style.setProperty('--slide',drag.n===1?0:next-snapped);
    else lane.style.setProperty('--idx',Math.max(0,Math.min(drag.n-1,next)));
  };
  lane.onpointerup = e => {
    if (!drag || drag.pointer!==e.pointerId) return;
    const d=drag; drag=null;
    settle();
    const delta=(d.x-e.clientX)/d.pitch;
    if (d.moved || Math.abs(delta)>.1) {
      const fling=Math.max(-3,Math.min(3,delta*95/Math.max(75,e.timeStamp-d.t)));
      select(index(Math.round(d.start+delta+fling),d.n));
    } else if (d.target) select(Array.prototype.indexOf.call(lane.children,d.target));
  };
  lane.onlostpointercapture = lane.onpointercancel = () => {
    if (!drag) return;
    settle();
    select(drag.start);
    drag=null;
  };
  lane.onwheel = e => {
    e.preventDefault();
    sum+=Math.abs(e.deltaX)>Math.abs(e.deltaY)?e.deltaX:e.deltaY;
    if (Math.abs(sum)>=30 || e.deltaMode) {
      select(index(current()+Math.sign(sum),lane.children.length));
      sum=0;
    }
  };
}
