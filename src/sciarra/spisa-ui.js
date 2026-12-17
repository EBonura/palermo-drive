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
.sf-pantry section{background:#160c15fa;box-shadow:4px 4px var(--pk);padding:10px;width:min(430px,84vw);color:white;box-sizing:border-box;font-size:17px}
.sf-pantry header{display:flex;align-items:center;justify-content:space-between;font:bold italic 20px var(--pd-cond);padding-left:6px;color:var(--am)}
.sf-pantry header button{background:none;border:0;width:44px;height:40px}
.sf-pantry footer{font-size:14px;text-align:center;padding:6px 0 0;color:#ffdb9a}
.sf-pantry article{overflow:auto;max-height:min(48vh,340px);overscroll-behavior:contain;touch-action:pan-y}
.sf-pantry article button{display:flex;gap:9px;align-items:center;width:100%;padding:6px;text-align:left;background:#33222e;border:2px solid transparent;border-bottom-color:#160c15;line-height:1.12;touch-action:pan-y}
.sf-pantry article button.focus{border-color:var(--am);background:#54233b}
.sf-pantry article small{display:block;color:#ffc2d9;font-size:14px}
.sf-pantry article em{margin-left:auto;font-weight:bold}
.sf-pantry article button:disabled{opacity:.52}
.sf-pantry .spisa-art{display:block;flex:none;width:38px;height:38px}
.sf-pantry .danger small{color:#ffae62}
`;
export function pantry(root,s,bag,ready,use,closeInfo) {
  const d=s.duel, f=d.you.food, limit=f.pvp?1:3;
  const btn=document.createElement('button'), modal=document.createElement('div');
  btn.className='sf-bag'; modal.className='sf-pantry'; modal.hidden=true;
  modal.innerHTML='<section role="dialog" aria-label="Sacchiatta"><header><b></b><button aria-label="Close">×</button></header><article></article><footer></footer></section>';
  root.append(btn,modal);
  const list=modal.querySelector('article');
  let buttons=[], cursor=0;
  const close=()=>{ modal.hidden=true; };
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
    buttons[cursor]?.classList.remove('focus');
    cursor=(cursor+delta+buttons.length)%buttons.length;
    const b=buttons[cursor]; b.classList.add('focus'); b.scrollIntoView({block:'nearest'});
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
    const clock=f.pvp ? T('¼ barra salvu eccezzioni · ','¼ bar unless marked · ')+timing : timing;
    modal.querySelector('footer').textContent=ids.length ? clock : T('Sacchiatta vacanti · Accatta prima','Empty bag · Shop first');
    buttons=[]; cursor=0; list.replaceChildren(); list.scrollTop=0;
    for(const id of ids){
      const b=document.createElement('button'), item=ITEMS[id];
      const danger=f.glasses+(alcohol[id]||0)>=6;
      const base=(f.pvp && pvpEffect(id)) || T(item.fight,item.fightEn);
      const effect=danger ? T('6 bicchieri · KO sicuru!','6 glasses · instant KO!') : base + (item.glasses ? ' · +'+item.glasses+T(' bicch.',' drinks') : '');
      b.innerHTML='<i class="spisa-art" data-item="'+id+'"></i><span><b>'+item.name+'</b><small>'+effect+'</small></span><em>×'+bag.count(id)+'</em>';
      b.disabled=!allowed(d,id);
      if(danger)b.className='danger';
      if(!b.disabled)buttons.push(b);
      b.onclick=()=>{
        if (!open()) return;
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
  return {toggle,close,open,step,paint,confirm:()=>buttons[cursor]?.click()};
}
