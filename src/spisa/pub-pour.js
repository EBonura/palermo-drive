import { unitPrice } from './items.js';

// House drinks share the one-glass inventory slot. Taverna pours its
// own Zibibbu. Free rounds apply only to drinks consumed at the bar.
const DRINK = { krust: 'Moretti', whisky: 'Whisky', taverna: 'Zibibbu', punkfunk: 'Birra', magione: 'Birra', lizard: 'Birra', monkey: 'Paulaner', sanlorenzo: 'Birra artigianali', polacco: 'Birra polacca', drunks: 'Shot', mindhouse: 'Birra', castigamatti: 'Cocktail', beta: 'Cocktail' };
export function pubPour(id) {
  const item=id==='taverna'?'zibibbu':'forst';
  return {item, name:DRINK[id] || 'Birra', price:unitPrice(item)};
}
