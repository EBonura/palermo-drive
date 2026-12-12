// The banks of the Oreto where roads cross or run beside it (12 Dec 2026, outskirts lane ovest). The game's banks were bare ground. Mapillary photos (looked at, not copied) of Via Oreto and
// Ponte Oreto (1_2 area, 3078756179010173, 884737062144613: scrub and tall cane tufts, a tangle of bushes over the guard rail, rubbish at the foot), Ponte Bailey and Via Oreto beside the river
// (825900814640842, 827594863698165: a bank thick with cane and pampas-like plumes beside the road, bushes over a concrete retaining wall with a chain-link fence) and the Corso dei Mille bridge
// (509765923723603, 196177502413798: concrete parapets, no plants on the street side) show a narrow stream between banks grown with cane (Arundo), bramble and scrub. At the Ponte dell'Ammiraglio
// (2611853099111372, 877028472923385) the bed is short grass: that stretch is left alone (it has no river line in the tile data).
// Rule: every bridge over the river carries the river's centre line (struct.rv) with the channel width (rw). Along that line, only within DECK_R of the bridge deck (the cost stays low), on both
// sides of the channel, a station every 1.2 to 2.8 m puts a 2D cane tuft (the SPR_CANE sprites of props.js), a bush or a small tree on the bank strip between the channel edge and 5 m beyond it. Not on
// buildings, asphalt, the deck, water or a wall. Dedup: parallel decks (the five Corso dei Mille bridges) share one 1.5 m grid of stations. Each plant is placed by position hashes, so it is the same on
// every visit. Not verified: the real species mix (cane, bramble and scrub read by eye), where the banks are bare rather than grown, the density.
const hyp = Math.hypot;
const DECK_R = 150, CAP = 900;
const NORB = typeof location !== 'undefined' && location.search.includes('norb');   // ?norb: no river banks (for before / now pictures)

// Calls E.cane(x, z, k, h1, h2, h3), E.shrub(x, z, k, h1) and E.tree(x, z, k, h1). E: { S, inB, asphalt, nearBridge, nearWall, hash3, over, groundY, noRiver }
export function* riverBanks(E) {
  const { S, hash3 } = E, d = S.fenceCtx, structs = (d && d.structs) || [];
  let any = false; for (const s of structs) if (s.rv && s.rv.length) { any = true; break; }
  if (!any || NORB) return 0;
  const seen = new Set(); let n = 0;
  for (const s of structs) {
    if (!s.rv || !s.rv.length || !s.p || n >= CAP) continue;
    const deck = []; for (let i = 0; i + 3 < s.p.length; i += 2) deck.push([s.p[i], s.p[i + 1], s.p[i + 2], s.p[i + 3]]);
    if (!deck.length) continue;
    const nearDeck = (x, z) => { let m = 1e9; for (const g of deck) { const dx = g[2] - g[0], dz = g[3] - g[1], l2 = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((x - g[0]) * dx + (z - g[1]) * dz) / l2)); m = Math.min(m, hyp(x - g[0] - dx * t, z - g[1] - dz * t)); } return m; };
    const hw = (s.rw || 5) / 2 + 1.3;   // the channel edge: half the water width and the 1.2 m the bridge code digs each side
    for (const line of s.rv) {
      for (let i = 0; i + 3 < line.length && n < CAP; i += 2) {
        const ax = line[i], az = line[i + 1], dx = line[i + 2] - ax, dz = line[i + 3] - az, L = hyp(dx, dz); if (L < 0.5) continue;
        if (ax < S.x0 - 30 || ax > S.x1 + 30 || az < S.z0 - 30 || az > S.z1 + 30) continue;
        const nx = -dz / L, nz = dx / L;
        for (let t = 0, q = 0; t < L; q++) {
          const h1 = hash3(ax * 0.41 + q, az * 0.77, 31.3), h2 = hash3(ax * 0.13, az * 0.59 + q, 32.7), h3 = hash3(q * 1.9 + ax, ax - az, 33.1);
          t += 1.2 + h1 * 1.6;
          for (const sd of [-1, 1]) {
            const o = hw + 0.2 + Math.pow(hash3(q * 0.7 + sd, ax + az, 34.4), 1.4) * 5, x = ax + dx * Math.min(t, L) / L + nx * sd * o, z = az + dz * Math.min(t, L) / L + nz * sd * o;
            if (!S.inBounds(x, z)) continue;
            const key = Math.round(x / 1.5) * 100003 + Math.round(z / 1.5); if (seen.has(key)) continue; seen.add(key);
            if (E.groundY(x, z) < 1.6 || E.inB(x, z) || E.asphalt(x, z) || E.nearBridge(x, z) || E.nearWall(x, z, 0.8) || nearDeck(x, z) > DECK_R) continue;
            const g = hash3(x * 0.9, z * 1.3, 35.5);
            if (g < 0.55) E.cane(x, z, 0.9 + h2 * 0.7, h1, h2, h3);
            else if (g < 0.8) E.shrub(x, z, 0.9 + h1 * 0.8, h3);
            else if (g < 0.86) E.tree(x, z, h1, h2);
            else if (g < 0.97) E.cane(x, z, 0.7 + h3 * 0.6, h2, h3, h1);
            n++;
          }
        }
        if (E.over()) yield;
      }
    }
  }
  return n;
}
