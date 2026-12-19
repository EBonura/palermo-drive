import { previewItem } from '../spisa/item-pose.js';
import { attachStrip } from '../spisa/strip.js';
import { menuStep } from '../ui/menu-feedback.js';
import { pvpEffect } from '../spisa/pvp-effect.js';
import { ITEMS } from '../spisa/items.js';
import { allowed, alcohol } from './spisa-rules.js';
import { T } from '../core/lang.js';

export const foodCss = `
.sf-root .sf-bag{position:absolute;left:max(18px,env(safe-area-inset-left));bottom:max(14px,env(safe-area-inset-bottom));pointer-events:auto;background:var(--ink);border:2px solid var(--am);box-shadow:3px 3px var(--pk);padding:6px 11px;transform:skew(-8deg);font:bold italic calc(17 * var(--u)) var(--pd-cond);min-height:43px;max-width:162px;line-height:1.1}
.sf-root .sf-bag small{display:block;color:var(--am);font-size:12px}
html.touch .sf-bag .pd-nokey{display:none}
.sf-root .sf-bag:disabled{opacity:.72}
@media(max-width:810px){.sf-root .sf-bag{bottom:auto;top:max(10px,env(safe-area-inset-top));left:calc(env(safe-area-inset-left) + 56px);font-size:15px;max-width:140px}}
.sf-root .sf-pantry{position:absolute;inset:0;z-index:12;pointer-events:auto;display:grid;place-items:center;background:#0f06105c}
.sf-root .sf-pantry[hidden],.sf-root:not(.sf-fight) .sf-bag{display:none}
.sf-pantry section{background:#160c15fa;box-shadow:4px 4px var(--pk);padding:10px;width:min(780px,88vw);border-radius:18px;overflow:hidden;color:white;box-sizing:border-box;font-size:17px}
.sf-pantry header{display:flex;align-items:center;justify-content:space-between;font:bold italic 20px var(--pd-cond);padding-left:6px;color:var(--am)}
.sf-pantry header button{background:none;border:0;width:44px;height:40px}
.sf-pantry footer{font-size:14px;text-align:center;padding:6px 0 0;color:#ffdb9a}
.sf-pantry article{--tile:clamp(54px,min(19vw,20vh),112px);display:flex;align-items:center;height:calc(var(--tile)*1.5);padding-left:calc(50% - var(--tile)/2);gap:10px;touch-action:none;cursor:grab;overflow:clip}
.sf-pantry article button{position:relative;left:calc(-1 * var(--idx,0) * (var(--tile) + 10px));transition:left .18s,transform .15s;display:grid;place-items:center;flex:none;width:var(--tile);height:var(--tile);padding:0;background:#33222e;border:2px solid #ffffff47;border-radius:18%;touch-action:none;box-sizing:border-box}
.sf-pantry article.sp-drag button{transition:none}
.sf-pantry article button.focus{border-color:white;box-shadow:0 0 0 3px var(--am),0 5px 0 4px #64302b;transform:scale(1.15) rotate(-3deg);background:#fff0bd;z-index:1}
.sf-pantry article em{position:absolute;right:0;bottom:-5%;background:#221620;border-radius:12px;padding:2px 6px;font:bold 16px var(--pd-cond);color:white}
.sf-pantry article button:disabled{opacity:.48}
.sf-pantry .spisa-art{display:block;width:88%;aspect-ratio:1}
.sf-pantry .sf-choice{display:flex;align-items:center;justify-content:center;gap:14px;text-align:center;min-height:46px}
.sf-pantry .sf-choice small{display:block;color:#ffdb9a;font:600 16px var(--pd-cond)}
.sf-pantry .sf-choice button{padding:0 22px;min-height:44px;background:var(--pk);color:#190d14;border:0;border-radius:30px;font:20px var(--pd-race)}
.sf-pantry .sf-choice button:disabled{opacity:.48}
.sf-pantry .sf-choice.danger small{color:#ffae62}
@media(prefers-reduced-motion:reduce){.sf-pantry article button{transition:none}}
`;
export function pantry(root,s,bag,ready,use,closeInfo) {
  const d=s.duel, f=d.you.food, limit=f.pvp?1:3;
  const btn=document.createElement('button'), modal=document.createElement('div');
  btn.className='sf-bag'; modal.className='sf-pantry'; modal.hidden=true;
  modal.innerHTML='<section role="dialog" aria-label="Sacchiatta"><header><b></b><button aria-label="Close">×</button></header><article></article><div class="sf-choice"><span aria-live="polite"></span><button>'+T('Usa','Use')+'</button></div><footer></footer></section>';
  root.append(btn,modal);
  const list=modal.querySelector('article');
  const choice=modal.querySelector('.sf-choice'), confirm=choice.querySelector('button');
  let buttons=[], cursor=0, clock;
  function select(i) {
    if(!buttons[i])return;
    if(cursor!==i)menuStep();
    const prev=buttons[cursor];
    if(prev){prev.classList.remove('focus');delete prev.dataset.warned;}
    cursor=i;
    const b=buttons[i]; b.classList.add('focus');
    previewItem(b,ITEMS[b.dataset.item]);
    list.style.setProperty('--idx',i);
    choice.querySelector('span').innerHTML='<b>'+b.dataset.name+'</b><small>'+b.dataset.effect+'</small>';
    choice.classList.toggle('danger',b.classList.contains('danger'));
    confirm.disabled=b.disabled;
    modal.querySelector('footer').textContent=clock;
  }
  attachStrip(list,()=>cursor,select);
  confirm.onclick=()=>buttons[cursor]?.consume();
  const close=()=>{ if(!modal.hidden) previewItem(); modal.hidden=true; };
  const open=()=>!modal.hidden;
  function paint(){
    const status=[f.glasses && T('Bicchieri ','Glasses ')+f.glasses, f.heavy && 'Abbuffatu '+f.heavy,
      f.coffee && 'Café '+f.coffee, f.boost && '×'+f.mult+' · '+f.boost, f.shield && 'Vinu '+f.shield,
      f.snails && '♥ '+f.snails, f.layers && '◆ '+f.layers].filter(Boolean).join(' · ');
    const label='<i class="pdk" data-k="X"></i><span class="pd-nokey">5 · </span>Sacchiatta '+f.uses+'/'+limit+'<small>'+(s.eating ? T('Manciannu…','Eating…') : status)+'</small>';
    if(btn.innerHTML!==label)btn.innerHTML=label;
    btn.disabled=!ready() || !!s.cur || f.uses>=limit;
    if(btn.disabled || s.infoEl) close();
  }
  function step(delta){
    if(!buttons.length)return;
    const dir=delta||1;
    let i=cursor;
    for(let n=0;n<buttons.length;n++){
      if(n||delta)i=(i+dir+buttons.length)%buttons.length;
      if(!buttons[i].disabled)break;
    }
    select(i);
  }
  function toggle(){
    if(open())return close();
    if(btn.disabled || !ready() || s.cur)return;
    closeInfo(); modal.hidden=false;
    modal.querySelector('b').textContent='Sacchiatta · '+f.uses+'/'+limit;
    const ids=bag.stock().filter(id=>ITEMS[id] && bag.count(id)>0);
    const timing=s.pvp || s.coop
      ? T('A sciarra cuntinua mentri scegli','The fight continues while you choose')
      : T('Un turnu, si un è scrittu autru','Costs a turn unless marked free');
    clock=f.pvp ? T('¼ barra salvu eccezzioni · ','¼ bar unless marked · ')+timing : timing;
    modal.querySelector('footer').textContent=ids.length ? clock : T('Sacchiatta vacanti · Accatta prima','Empty bag · Shop first');
    choice.style.display=list.style.display=ids.length?'':'none';
    buttons=[]; cursor=0; list.replaceChildren(); list.scrollTop=0;
    for(const id of ids){
      const b=document.createElement('button'), item=ITEMS[id];
      const danger=f.glasses+(alcohol[id]||0)>=6;
      const base=(f.pvp && pvpEffect(id)) || T(item.fight,item.fightEn);
      const effect=danger ? T('6 bicchieri · KO sicuru!','6 glasses · instant KO!') : base + (item.glasses ? ' · +'+item.glasses+T(' bicch.',' drinks') : '');
      b.innerHTML='<i class="spisa-art" data-item="'+id+'"></i><em>×'+bag.count(id)+'</em>';
      b.disabled=!allowed(d,id);
      if(danger)b.className='danger';
      b.dataset.item=id; b.dataset.name=item.name; b.dataset.effect=effect;
      b.setAttribute('aria-label',item.name+' · '+effect);
      const index=buttons.push(b)-1;
      b.onclick=()=>select(index);
      b.consume=()=>{
        if (!open() || b.disabled) return;
        if (index!==cursor) return select(index);
        if (danger && !b.dataset.warned) {
          b.dataset.warned='1';
          modal.querySelector('footer').textContent=T('Premi arrè pi vìviri e pèrdiri','Press again to drink and lose');
          return;
        }
        close(); use(id);
      };
      list.append(b);
    }
    step(0);
  }
  btn.onclick=toggle;
  modal.querySelector('button').onclick=close;
  modal.onclick=e=>{if(e.target===modal)close();};
  modal.addEventListener('touchmove',e=>e.stopPropagation(),{passive:true});
  for(const el of [btn,modal])for(const evt of ['pointerdown','touchstart','touchend'])el.addEventListener(evt,e=>e.stopPropagation(),{passive:true});
  return {toggle,close,open,step,paint,confirm:()=>confirm.click()};
}
