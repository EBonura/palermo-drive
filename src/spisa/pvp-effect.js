import { T } from '../core/lang.js';

// Values that differ from the standard street-fight description.
export function pvpEffect(id) {
  const hp=T('Panza +4','+4 HP'), breath=T('Ciatu +1','+1 breath');
  switch(id) {
    case 'calia': return T('Panza +1 · turnu liberu','+1 HP · free turn');
    case 'autista': case 'pietro': return '';
    case 'pizzetta': case 'pasta': case 'triplo': return hp;
    case 'sticca': return hp+T(' · cuippu nimicu −2',' · next enemy hit −2');
    case 'mangia': case 'iris': case 'abburru': case 'brioscia': return T('Panza +2','+2 HP')+' · '+breath;
    case 'babbaluci': return T('Panza +1 ora e pi 3 turni','+1 HP now and for 3 turns');
    case 'ascarettu': case 'azzusa': return breath+T(' · leva l’abbuffata',' · clears stuffed');
    case 'cannualu': case 'forst': return breath;
    case 'setteveli': return breath+T(' doppu 2 turni',' after 2 turns');
    case 'cafe': return T('Barra +15% pi 3 turni','Bar +15% for 3 turns');
    case 'vinu': return T('Danni −20% pi 2 cuippi','Take 20% less for 2 hits');
    case 'zibibbu': return breath+T(' · cuippu +10%',' · next hit +10%');
    case 'ceres': return T('3 mossi +10%','3 moves +10%');
    case 'killer': return T('Cuippu +20%','Next hit +20%');
    default: return hp;
  }
}
