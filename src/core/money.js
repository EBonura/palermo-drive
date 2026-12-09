// One way to write money everywhere (the owner, 5 December 2026): the sign first, then €, a dot every three digits, a comma and always two decimals: "€ 2.440,25", "−€ 3,50".
// parts() gives the pieces for a display that styles them apart (the wallet in the speed panel, src/ui/wallet-hud.js).
export const thousands = n => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
export function parts(v) {
  const n = Math.round(Math.abs(v) * 100);
  return { neg: v < 0 && n > 0, whole: thousands(Math.floor(n / 100)), cents: String(n % 100).padStart(2, '0') };
}
export function eur(v) { const p = parts(v); return `${p.neg ? '−' : ''}€ ${p.whole},${p.cents}`; }
// a gain: "+€ 0,25"
export const plusEur = v => '+' + eur(Math.abs(v));
