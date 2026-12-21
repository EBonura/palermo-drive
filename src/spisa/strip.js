// A drag previews the nearest item. Release settles on a tile and never
// spends stock. Keep the anchor in CSS so rotation needs no resize handler.
export function attachStrip(lane, current, select, {fan=false,loop=false} = {}) {
  let drag, sum = 0;
  const index = (i,n) => loop ? ((i % n) + n) % n : Math.max(0,Math.min(n-1,i));
  function settle() {
    lane.classList.remove('sp-drag');
    if (fan) lane.style.removeProperty('--slide');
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
    const raw=drag.start+dx/drag.pitch;
    const next=loop ? raw : index(raw,drag.n), snapped=Math.round(next);
    const item=index(snapped,drag.n);
    lane.classList.add('sp-drag');
    if (current()!==item) select(item);
    if (fan) lane.style.setProperty('--slide',next-snapped);
    else lane.style.setProperty('--idx',next);
  };
  lane.onpointerup = e => {
    if (!drag || drag.pointer!==e.pointerId) return;
    const d=drag; drag=null;
    settle();
    const delta=(d.x-e.clientX)/d.pitch;
    if (d.moved || Math.abs(delta)>.1) {
      // Keep the fan on the previewed tile. Velocity used to add up to
      // three unseen steps on release, even on a one-tile swipe.
      const fling=fan ? 0 : Math.max(-3,Math.min(3,delta*95/Math.max(75,e.timeStamp-d.t)));
      const target=index(Math.round(d.start+delta+fling),d.n);
      if (!fan || target!==current()) select(target);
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
    const delta=Math.abs(e.deltaX)>Math.abs(e.deltaY)?e.deltaX:e.deltaY;
    if (sum*delta<0) sum=0;
    sum+=delta;
    if (Math.abs(sum)>=30 || e.deltaMode) {
      const target=index(current()+Math.sign(sum),lane.children.length);
      if (target!==current()) select(target);
      sum=0;
    }
  };
}
