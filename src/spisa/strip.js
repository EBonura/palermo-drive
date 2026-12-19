// A drag previews the nearest item. Release settles on a tile and never
// spends stock. Keep the anchor in CSS so rotation needs no resize handler.
export function attachStrip(lane, current, select) {
  let drag, sum = 0;
  const row = () => lane.querySelector('[data-row]');
  lane.onpointerdown = e => {
    if (!e.isPrimary || e.button || !row()) return;
    const pitch = row().offsetWidth + parseFloat(getComputedStyle(lane).columnGap);
    drag = {pointer:e.pointerId, x:e.clientX, t:e.timeStamp, start:current(), pitch,
      target:e.target.closest('[data-row]'), n:lane.children.length};
    lane.setPointerCapture(e.pointerId);
  };
  lane.onpointermove = e => {
    if (!drag || drag.pointer!==e.pointerId) return;
    const dx=drag.x-e.clientX;
    if (Math.abs(dx)<5 && !drag.moved) return;
    drag.moved=true;
    const next=Math.max(0,Math.min(drag.n-1,drag.start+dx/drag.pitch));
    if (current()!==Math.round(next)) select(Math.round(next));
    lane.classList.add('sp-drag');
    lane.style.setProperty('--idx',next);
  };
  lane.onpointerup = e => {
    if (!drag || drag.pointer!==e.pointerId) return;
    const d=drag; drag=null;
    lane.classList.remove('sp-drag');
    const delta=(d.x-e.clientX)/d.pitch;
    if (d.moved || Math.abs(delta)>.1) {
      const fling=Math.max(-3,Math.min(3,delta*95/Math.max(75,e.timeStamp-d.t)));
      select(Math.max(0,Math.min(d.n-1,Math.round(d.start+delta+fling))));
    } else if (d.target) select(Array.prototype.indexOf.call(lane.children,d.target));
  };
  lane.onlostpointercapture = lane.onpointercancel = () => {
    if (!drag) return;
    lane.classList.remove('sp-drag');
    select(drag.start);
    drag=null;
  };
  lane.onwheel = e => {
    e.preventDefault();
    sum+=Math.abs(e.deltaX)>Math.abs(e.deltaY)?e.deltaX:e.deltaY;
    if (Math.abs(sum)>=30 || e.deltaMode) {
      select(Math.max(0,Math.min(lane.children.length-1,current()+Math.sign(sum))));
      sum=0;
    }
  };
}
