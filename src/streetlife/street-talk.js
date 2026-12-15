// What people say when you stop next to them on foot (Living streets, phase 3; src/streetlife/pedestrians.js noticeWalker).
// PLACEHOLDER lines written by Claude on 6 Dec 2026 at the owner's request ("make up some Sicilian lines for now, we'll review those later"),
// spelled to assets/ORTOGRAFIA.md. The owner reviews and replaces them; his own lines then win, kept exactly as written.
// Tourists speak English or Italian on purpose.
// talkLine(kind, step, hour): step 0 = the greeting, 1..2 = the chat, 3 = goodbye. kind: one of the keys below.
const foundIt = 'attruvavu e mu puittavu';
const L = {
  nonna: {
    hi: [['Bongiornu, figghiu miu!', 'Ou, bieḍḍu ri nonna!'], ['Bonasira, figghiu miu!', 'Ou, bieḍḍu ri nonna!']],
    chat: ['Manciasti? Sì siccu siccu.', 'Unni stai jennu accussì ri cuirsa?', 'Statti accuoitu cu sti màchini.', 'Salutami a tò matri.', 'Ai tiempi mia ccà c’eranu sulu carrozzi.', 'T’ha maritari, ah! Chi aspiatti?'],
    bye: ['Statti bbuonu, figghiu miu.', 'Amunì, un fari tardu.'],
  },
  nonno: {
    hi: [['Bongiornu, picciuattu.', 'Salutamu.'], ['Bonasira, picciuattu.', 'Salutamu.']],
    chat: ['Sta città un cancia mai.', 'Picciuattu, un ti fidari ri nuḍḍu.', 'Ai tiempi mia u Paliaimmu jucava â Favorita e iu c’era sempri.', 'Viri ca a pinsioni un abbasta mai.', 'Un c’è cchiù rispiettu, un c’è.'],
    bye: ['Salutamu.', 'Amunì, ca mi aspiatta me mugghieri.'],
  },
  vendor: {
    hi: [['Bieḍḍu, talìa ccà!', 'Chi ti sièivi?'], ['Bieḍḍu, talìa ccà!', 'Chi ti sièivi?']],
    chat: ['Assaggia, assaggia, un custa nianti!', 'Ppì tia fazzu un prezzu spiciali.', 'Tutta robba frisca ri stamatina!', 'Talìa chi bieḍḍa mircanzìa!'],
    bye: ['Amunì, a prossima vuata accatti!', 'Salutamu, e tuinna!'],
  },
  kid: {
    hi: [['Ou! Cu sì?', 'Ciau!'], ['Ou! Cu sì?', 'Ciau!']],
    chat: ['Mi runi un euru?', 'Ci jucamu a palluni?', 'Tu un sì ri ccà, viaru?', 'Me patri è cchiù fuoitti ri tia.'],
    bye: ['Ciau!', 'Amunì, mi chiama me matri.'],
  },
  young: {
    hi: [['Ou, chi si rici?', 'Tuttu a postu?'], ['Ou, chi si rici?', 'Bonasira!']],
    chat: ['Unni si va stasira?', 'Talìa stu vìdeo, talìa.', 'Ma chi è stu trafficu oggi?', 'Ai na sicaretta?', foundIt],
    bye: ['Amunì, nni viremu.', 'Ciau, frà.'],
  },
  tourist: {
    hi: [['Excuse me!', 'Scusi!'], ['Excuse me!', 'Buonasera!']],
    chat: ['Where is the Cathedral, please?', 'Scusi, dov’è la Vucciria?', 'Is this the way to the sea?', 'Where can I eat arancini?', 'Che caldo, eh?'],
    bye: ['Grazie! Ciao ciao!', 'Thank you!'],
  },
  other: {
    hi: [['Bongiornu.', 'Chi c’è?'], ['Bonasira.', 'Chi c’è?']],
    chat: ['Persi a strata?', 'Ma chi è stu trafficu oggi?', 'Oggi un si rispira.', 'Ma tu un sì chiḍḍu râ televisioni?', foundIt],
    bye: ['Salutamu.', 'Amunì, aju chi fari.'],
  },
};
const pick = a => a[(Math.random() * a.length) | 0];
export function talkLine(kind, step, hour) {
  const k = L[kind] || L.other, eve = hour !== null && (hour < 5 || hour >= 14);
  if (step <= 0) return pick(k.hi[eve ? 1 : 0]);
  if (step >= 3) return pick(k.bye);
  return pick(k.chat);
}
export function talkKind(id) {
  return /^nonna/.test(id) ? 'nonna' : /^(nonno|tifoso_nonno)/.test(id) ? 'nonno' : /^tourist/.test(id) ? 'tourist'
    : /^(vendor|fruttivendolo|pescivendolo|macellaio|carrettiere)/.test(id) ? 'vendor' : /^(kid|tifoso_kid|scuola)/.test(id) ? 'kid'
    : /^(teen|ragazz|nightg|nightb|metal|tuta|hooded|glam|amico)/.test(id) ? 'young' : 'other';
}
