// One WebSocket message for up to four already-due frames. Never wait for
// the next tick, queue handshake traffic or send past the link's high water mark.
import { MAX_FRAME, OUT } from './wire.js';

export function createUplink(link,stats) {
  const buf=new Uint8Array(MAX_FRAME);
  let first=null, count=0, end=1, collecting=false;
  function transmit(frame) {
    if(!link.send(frame))return false;
    stats.tx++;stats.txBytes+=frame.length;
    return true;
  }
  function append(f){
    buf[end++]=f.length;
    buf.set(f,end);end+=f.length;
  }
  function flush(){
    if(!count)return true;
    const ok=transmit(count===1 ? first : buf.subarray(0,end));
    if(ok)stats.combined+=count-1;
    count=0;first=null;end=1;
    return ok;
  }
  function send(f){
    if(!collecting || f[0]===OUT.HELLO || f[0]===OUT.FLEET || f.length>MAX_FRAME-2)
      return flush() && transmit(f);
    if(count && (count===4 || end+1+f.length>MAX_FRAME) && !flush())return false;
    if(!link.canSend())return false;
    if(count===0){
      first=f;end=2+f.length;
    }else{
      if(count===1){buf[0]=OUT.BUNDLE;end=1;append(first);}
      append(f);
    }
    count++;
    return true;
  }
  return {send,canAppend(n){return collecting && count>0 && count<4 && end+1+n<=MAX_FRAME;},begin(){collecting=true;},end(){collecting=false;return flush();}};
}
