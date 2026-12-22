import { previewItem } from '../spisa/item-pose.js';
import { attachStrip } from '../spisa/strip.js';
import { menuStep } from '../ui/menu-feedback.js';
import { ITEMS } from '../spisa/items.js';
import { allowed, alcohol, FIGHT_ITEM_LIMIT, drinkPower, rate } from './spisa-rules.js';
import { T } from '../core/lang.js';

export const foodCss = `
.sf-root .sf-bag{position:absolute;left:max(18px,env(safe-area-inset-left));bottom:max(14px,env(safe-area-inset-bottom));pointer-events:auto;background:var(--ink);border:2px solid var(--am);box-shadow:3px 3px var(--pk);padding:6px 11px;transform:skew(-8deg);font:bold italic calc(17 * var(--u)) var(--pd-cond);min-height:43px;max-width:162px;line-height:1.1}
.sf-effects{position:absolute;bottom:calc(100% + 6px);left:0;right:0;display:flex;flex-wrap:wrap-reverse;gap:3px;pointer-events:none}
.sf-effects span{color:#8ff4ce;background:#140c14f2;padding:3px 7px;border-left:3px solid;font:700 clamp(12px,calc(14 * var(--u)),20px)/1.15 var(--pd-cond)}
.sf-effects .bad{color:#ff9cb4}
html.pd-gp .sf-root .sf-bag{white-space:nowrap;max-width:none}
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
// Show effects separately from the item button, including after the last use.
export function fightEffects(you,foe) {
  const f=you.food;
  let html='';
  const add=(text,bad=false)=>{html+='<span'+(bad?' class="bad"':'')+'>'+text+'</span>';};
  const turns=n=>n+T(n===1?' turnu':' turni',n===1?' turn':' turns');
  const hits=n=>n+T(n===1?' cuippu':' cuippi',n===1?' hit':' hits');
  if(f.heavy || f.coffee){
    const pct=Math.round(100*(rate(you)-1));
    const source=f.heavy ? T('Abbuffatu','Stuffed') : T('Café','Coffee');
    const left=f.heavy && f.coffee ? Math.min(f.heavy,f.coffee) : f.heavy || f.coffee;
    add(source+(f.heavy && f.coffee?T(' + Café',' + coffee'):'')+' · '+T('Ricarica Ciatu ','Breath refill ')+(pct<0?'−':'+')+Math.abs(pct)+'% · '+turns(left),pct<0);
  }
  if(you.weak)add(T('Tò prossimu cuippu','Your next hit')+' −'+you.weak,true);
  if(foe?.weak && !foe.down)add(T('Prossimu cuippu nimicu','Next enemy hit')+' −'+foe.weak);
  if(f.boost || f.glasses) {
    const duration=f.boost?' · '+f.boost+T(f.boost===1?' mossa':' mossi',f.boost===1?' move':' moves'):'';
    add(T('Attaccu','Attack')+' +'+Math.round((drinkPower(f)-1)*100)+'%'+duration);
  }
  if(f.shield)add(T('Danni subiti','Incoming damage')+' −30% · '+hits(f.shield));
  if(f.snails)add(T('Panza +4 a turnu','HP +4 per turn')+' · '+turns(f.snails));
  if(f.layers)add(T('Ciatu +1 ogni 2 turni','Breath +1 every 2 turns')+' · '+turns(f.layers));
  if(f.glasses){
    add(T('Parata','Parry')+' −'+6*f.glasses+'% · '+f.glasses+'/6 '+T('bicchieri','glasses')+' → KO',true);
  }
  return html;
}
export function pantry(root,s,bag,ready,use,closeInfo) {
  const d=s.duel, f=d.you.food, limit=FIGHT_ITEM_LIMIT;
  const btn=document.createElement('button'), modal=document.createElement('div');
  btn.className='sf-bag'; modal.className='sf-pantry'; modal.hidden=true;
  modal.innerHTML='<section role="dialog" aria-label="Sacchiatta"><header><b></b><button aria-label="Close">×</button></header><article></article><div class="sf-choice"><span aria-live="polite"></span><button>'+T('Usa','Use')+'</button></div><footer></footer></section>';
  root.append(btn,modal);
  const effects=document.createElement('div');
  effects.className='sf-effects';
  effects.setAttribute('role','status');
  s.el.pYou.append(effects);
  let lastEffects='';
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
    const current=fightEffects(d.you,d.foes[s.target?.k ?? 0]);
    if (lastEffects!==current) effects.innerHTML=lastEffects=current;
    const label='<i class="pdk" data-k="X"></i><span class="pd-nokey">5 · </span>Sacchiatta '+f.uses+'/'+limit+(s.eating?'<small>'+T('Manciannu…','Eating…')+'</small>':'');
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
    clock=s.pvp || s.coop
      ? T('A sciarra cuntinua mentri scegli','The fight continues while you choose')
      : T('Un turnu, si un è scrittu autru','Costs a turn unless marked free');
    modal.querySelector('footer').textContent=ids.length ? clock : T('Sacchiatta vacanti · Accatta prima','Empty bag · Shop first');
    choice.style.display=list.style.display=ids.length?'':'none';
    buttons=[]; cursor=0; list.replaceChildren(); list.scrollTop=0;
    for(const id of ids){
      const b=document.createElement('button'), item=ITEMS[id];
      const danger=f.glasses+(alcohol[id]||0)>=6;
      const base=T(item.fight,item.fightEn);
      const effect=danger ? T('6 bicchieri · KO sicuru!','6 glasses · instant KO!') : base + (item.glasses ? ' · +'+item.glasses+T(' bicch.',' drinks')+T(' · Attaccu +',' · Attack +')+item.glasses*6+T('% · Parata −','% · Parry −')+item.glasses*6+'%' : '');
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
          modal.querySelector('footer').textContent=T('Premi arrè ppì vìviri e pèrdiri','Press again to drink and lose');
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
