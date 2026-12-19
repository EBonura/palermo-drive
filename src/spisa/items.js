// [id, name, euros, street bonus (half a meal), fight copy, English, alcohol units, loading-screen mesh]
const rows = [
  ['calia','Calia e simienza',1,2,'Panza +4 · turnu liberu','+4 HP · free turn'],
  ['pollanca','Pollanca',1.5,0,'Panza +6','+6 HP'],
  ['rollo','Rollò cû wurstel',1.5,4,'Panza +8','+8 HP'],
  ['pizzetta','Pizzetta ri Benny',2,4,'Panza +8 · mezza barra','+8 HP · half bar'],
  ['sfinciuni','Spinciuni',2,5,'Panza +10','+10 HP'],
  ['barchetta','Barchetta con salame',2,5,'Panza +10','+10 HP'],
  ['sticca','Sticca ri stigghiuala',2,0,'Panza +8 · −2 ô prossimu cuippu di ognunu','+8 HP · each foe hits for 2 less once',0,'stigghiuala'],
  ['mangia','Mangia e bevi',2.5,3,'Panza +6 · Ciatu +3','+6 HP · +3 breath',0,'mangiaebevi'],
  ['panelle','Panino panelle e crocchè',2.5,6,'Panza +12','+12 HP',0,'panino'],
  ['accarne','Arancina accarne',3,8,'Panza +16','+16 HP'],
  ['abburru','Arancina abburru',3,5,'Panza +10 · Ciatu +2','+10 HP · +2 breath'],
  ['babbaluci','Babbaluci',3,8,'Panza +4 ora e pi 3 turni','+4 HP now and for 3 turns'],
  ['mieusa','Pani câ mieusa',4,10,'Panza +20','+20 HP'],
  ['pasta','Pasta cû fuinnu',6,15,'Panza +30 · Ricarica Ciatu −30% pi 2 turni','+30 HP · Breath refill −30% for 2 turns',0,'pastafuinnu'],
  ['triplo','Triplo panelle crocchè e milinciani fritti',8,20,'Panza china · Ricarica Ciatu −30% pi 3 turni','Full HP · Breath refill −30% for 3 turns'],
  ['ascarettu','Ascarettu',1.5,0,'Ciatu +2 · leva u rallentamentu','+2 breath · clears slowdown'],
  ['iris','Iris fritta',2.5,0,'Ciatu +2 · Panza +8','+2 breath · +8 HP'],
  ['brioscia','Brioscia cû tuppu',3,0,'Ciatu +2 · Panza +6','+2 breath · +6 HP'],
  ['cannualu','Cannualu câ ricutta',3,0,'Ciatu +3','+3 breath'],
  ['setteveli','Setteveli',3.5,0,'Ciatu +1 ogni 2 turni (×4)','+1 breath every other turn (×4)'],
  ['azzusa','Azzusa',1,0,'Ciatu +2 · leva u rallentamentu','+2 breath · clears slowdown'],
  ['autista','Autista',1.5,0,'Ripristina ricarica Ciatu · turnu liberu','Restores breath refill speed · free turn'],
  ['cafe','Café',1,0,'Ricarica Ciatu +30% pi 3 turni','Breath refill +30% for 3 turns'],
  ['forst','Forst atturrunata',2,0,'Ciatu +2','+2 breath',1],
  ['vinu','Vinu ri paisi',2.5,0,'Danni subiti −30% pi 3 cuippi','Take 30% less for 3 hits',2],
  ['zibibbu','Zibibbu',3,0,'Ciatu +2 · cuippu +30%','+2 breath · next hit +30%',1],
  ['ceres','Ceres con dita',3,0,'3 mossi +30%','3 moves +30%',2],
  ['killer','Cicchetto killer',5,0,'Cuippu duppiu','Next hit ×2',3,'cicchetto'],
  ['pietro','Accendino si chiama Pietro',1,0,'Cuippu nimicu −3 · turnu liberu','Next enemy hit −3 · free turn',0,'accendino'],
  ['arancia','Aranci di Sicilia',1,3,'Panza +6','+6 HP'],
];
const road = {
  pollanca:['Nitro +50%'], sticca:['Nitro supra u chinu','Nitro +80% past full'],
  triplo:['Panza +20 · Vilocità −10% pi 45 s','+20 HP · speed −10% for 45s'],
  ascarettu:['Nitro +25% · si sciogghi in 5 min','Nitro +25% · melts in 5 min'],
  iris:['Nitro +25%'], brioscia:['Nitro +50%'], cannualu:['Nitro chinu','Full nitro'], setteveli:['Nitro chinu','Full nitro'],
  azzusa:['Ripristina vilocità','Restores speed'], autista:['Ripristina vilocità','Restores speed'],
  cafe:['Un bicchieri menu','One less drink'], pietro:['Mprèstalu pi 2 minuti','Lend for 2 minutes'],
};
export const ITEMS = Object.fromEntries(rows.map(([id,name,price,panza,fight,fightEn,glasses=0,model=id],i)=>{
  const family = i<15 || id==='arancia'?'Manciari':i<20?'Cosi duci':i<28?'Vìviri':'Sfizi';
  const [street,streetEn=street] = road[id] || (glasses
    ? ['Bicchieri +'+glasses,'Drinks +'+glasses]
    : ['Panza china +'+panza,'Next fight +'+panza+' HP']);
  return [id,{id,name,price,panza,fight,fightEn,glasses,model,family,street,streetEn}];
}));

// Base prices are multiples of €0.50, so the supermarket premium is exact.
export function unitPrice(id, shop) {
  return ITEMS[id].price * (1 + (shop?.markup || 0) / 100);
}
