// Per-building facade specs, measured from reference photos (Wikimedia Commons, reference only).
// Keyed by building id from palermo-data.js. src/buildings/buildings.js falls back to its style logic for anything missing.
// Fields (all optional):
//   style: 'bar' | 'n19' | 'res' | 'pw' | 'church'
//   floors: total storeys incl. ground floor; g0: ground floor height m; nobH: piano nobile height m
//   bay: target bay width m; bays: { <b.p edge index>: n } or a number for every street wall
//   win: 'rect' | 'arch' | 'ped'      (upper window type)
//   balc: 'every' | 'alt' | 'nobile' | 'cont' | 'none'; rail: 'rail_a' | 'rail_b'
//   ground: 'shops' | 'arcade' | 'blind' | 'rustic' | 'mixed'; portal: { bay: i, wall?: edgeIndex }
//   corn: cornice projection m (0 = none); stone: true = exposed tufa; col: '#hex' plaster/stone colour; grime: 0..1
//   walls: { <b.p edge index>: { any of bays/ground/portal/balc/win/up } }   per-wall overrides
//   walls[i].bal: [{ f: [first floor, last floor], k: [first bay, last bay + 1], run?: true, w?: half width m of one, rise?: offset in m, rail?, dp? }]   iron balconies as geometry in front of a hand-drawn front (bays counted left to right as the viewer reads the wall, like `bl`; run = one slab over the range)
//   walls[i].canopy: { k: [first bay, last bay + 1] (may be fractional), dy?: m above the first floor line (negative: below), dp?: depth m }   a glazed entrance canopy as geometry
//   src: photo source note (not used by the game)
export default {
  // Via Roma at Via Giovanni da Procida, Mapillary 2098460533640389.
  // Tall restrained palazzi opposite the rotunda. Preserve the surveyed
  // roofs and the storey counts from OSM rather than adding apartment rows.
  'r4779697.0': {style:'n19', floors:4, g0:5.4, bay:3.9, col:'#c1bdb4', stone:true, nob:'bar_nob_seg', up:'n19_up_b', ground:'rustic', balc:'nobile', rail:'rail_b', corn:.57, grime:.12},
  w279882967: {style:'n19', floors:5, g0:5.6, bay:4, stone:false, nob:'bar_nob_tri', up:'n19_up_b', ground:'rustic', balc:'nobile', rail:'rail_a', corn:.65, grime:.15},
  w279883938: {style:'n19', floors:7, g0:4.35, bay:4.3, stone:false, ground:'shops', balc:'alt', rail:'rail_b', corn:.47, grime:.13},
  // Across the side street the low, weathered stone bays have tall portals
  // and narrow iron balconies. Only dress the edges facing the junction.
  w279883618: {style:'bar', stone:true, grime:.43, walls:{16:{bays:3, ground:'mixed', portal:{bay:1}, balc:'every', rail:'rail_b'}}},
  w279885659: {style:'res', grime:.39, walls:{3:{bays:3, ground:'rustic', portal:{bay:1}, balc:'every', rail:'rail_a'}}},
  w279885889: {style:'bar', stone:true, grime:.35, walls:{2:{bays:3, ground:'mixed', portal:{bay:0}, balc:'alt', rail:'rail_b'}}},
  // University campus, Viale delle Scienze: the fronts of src/buildings/uni-facades.js, from street-level photos (reference only). A `bl` at the top level of a spec dresses every wall of the building.
  // Edifici 3, 5 and the mensa have no usable photo of their fronts and keep the district's look.
  'w44331864': { name: 'Residenza universitaria', style: 'pw', balc: 'none', ground: 'blind', floors: 7, g0: 3.6, bay: 4.3, corn: 0.24, col: '#ebe8e0', grime: 0.15, bl: { ground: ['un_res_g'], up: ['un_res'] }, walls: { 3: { bl: { ground: ['un_res_end'], up: ['un_res_end'] } }, 6: { bl: { ground: ['un_res_end'], up: ['un_res_end'] } } } },
  'w44331869': { name: 'Edificio 2', style: 'pw', balc: 'none', ground: 'blind', floors: 5, g0: 3.8, bay: 4.2, corn: 0.1, col: '#e6dcc4', grime: 0.15, bl: { ground: ['un_pan_g'], up: ['un_pan'] } },
  'w44331824': { name: 'Agraria', style: 'pw', balc: 'none', ground: 'blind', floors: 3, g0: 4.2, bay: 4.6, corn: 0.3, col: '#e2d8c0', grime: 0.15, bl: { ground: ['un_agr_g'], up: ['un_agr'] } },
  'w44331834': { name: 'Ingegneria, Edificio 6', style: 'pw', balc: 'none', ground: 'blind', floors: 5, g0: 4.0, bay: 3.6, corn: 0.1, col: '#e4e1d8', grime: 0.15, bl: { ground: ['un_grid_g'], up: ['un_grid'] } },
  'w44333866': { name: 'Ingegneria, Edificio 7', style: 'pw', balc: 'none', ground: 'blind', floors: 4, g0: 4.95, bay: 4.7, corn: 0.4, col: '#e2e0d8', grime: 0.15, bl: { ground: ['un_rib_g'], up: ['un_rib'] } },
  'r15682152.0': { name: 'Ingegneria, Edificio 8', style: 'pw', balc: 'none', ground: 'blind', floors: 2, g0: 4.4, bay: 5.0, corn: 0.1, col: '#e2e0d8', grime: 0.15, bl: { ground: ['un_rib_g'], up: ['un_rib'] } },
  'w44335413': { name: 'Ingegneria, Edificio 10', style: 'pw', balc: 'none', ground: 'blind', floors: 4, g0: 4.6, bay: 4.6, corn: 0.3, col: '#d8b36a', grime: 0.25, bl: { ground: ['un_ing_g'], up: ['un_ing'] } },
  'w44335419': { name: 'Ingegneria, Edificio 10', style: 'pw', balc: 'none', ground: 'blind', floors: 1, g0: 4.5, bay: 4.6, corn: 0.1, col: '#d8b36a', grime: 0.25, bl: { ground: ['un_ing_g'], up: ['un_ing'] } },
  'w44335414': { name: 'Ingegneria, Edificio 9', style: 'pw', balc: 'none', ground: 'blind', floors: 5, g0: 4.2, bay: 4.6, corn: 0.3, col: '#d6b06a', grime: 0.25, bl: { ground: ['un_ing_g'], up: ['un_ing'] } },
  'w44335418': { name: 'Aula magna di Ingegneria', style: 'pw', balc: 'none', ground: 'blind', floors: 3, g0: 3.2, bay: 6.0, corn: 0.4, col: '#dcb970', grime: 0.15, bl: { ground: ['un_hall_g'], up: ['un_hall'] } },
  'w44335431': { name: 'Edificio 11', style: 'pw', balc: 'none', ground: 'blind', floors: 2, g0: 4.5, bay: 4.2, corn: 0.1, col: '#e0c898', grime: 0.15, bl: { ground: ['un_frame_g'], up: ['un_frame'] } },
  'w44335467': { name: 'Lettere', style: 'pw', balc: 'none', ground: 'blind', floors: 3, g0: 4.6, bay: 4.4, corn: 0.1, col: '#e0d2b2', grime: 0.15, bl: { ground: ['un_let_g'], up: ['un_let'] } },
  'r324440.0': { name: 'Scienze economiche', style: 'pw', balc: 'none', ground: 'blind', floors: 4, g0: 3.8, bay: 4.6, corn: 0.1, col: '#e4d6b4', grime: 0.15, bl: { ground: ['un_eco_g'], up: ['un_eco'] }, walls: { 21: { bays: 6, bl: { ground: ['un_eco_g'], up: ['un_eco_fin'] } } } },
  'w34356852': { name: 'Architettura', style: 'pw', balc: 'none', ground: 'blind', floors: 5, g0: 4.85, bay: 5.7, corn: 0.28, col: '#e0ded6', grime: 0.1, bl: { ground: ['un_arch_g'], up: ['un_arch'] } },
  'x70855': { name: 'Architettura, the glass block', style: 'pw', balc: 'none', ground: 'blind', floors: 6, g0: 3.8, bay: 4.0, corn: 0.1, col: '#d0d4d6', grime: 0.05, bl: { ground: ['un_curt'], up: ['un_curt'] } },
  'w34356894': { name: 'Edificio 15', style: 'pw', balc: 'none', ground: 'blind', floors: 9, g0: 3.8, bay: 4.0, corn: 0.1, col: '#dccaa4', grime: 0.15, bl: { ground: ['un_frame_g'], up: ['un_slit'] }, walls: { 1: { bl: { ground: ['un_frame_g'], up: ['un_towr'] } }, 2: { bl: { ground: ['un_frame_g'], up: ['un_towr'] } } } },
  'r324780.0': { name: 'Edificio 16', style: 'pw', balc: 'none', ground: 'blind', floors: 2, g0: 3.0, bay: 4.2, corn: 0, col: '#bbb6a8', grime: 0.3, bl: { ground: ['un_bet'], up: ['un_bet', 'un_bet_s', 'un_bet', 'un_bet', 'un_bet_w', 'un_bet'] } },
  'r324777.0': { name: 'Edificio 17', style: 'pw', balc: 'none', ground: 'blind', floors: 2, g0: 4.2, bay: 4.4, corn: 0, col: '#a8977c', grime: 0.3, bl: { ground: ['un_bet'], up: ['un_bet', 'un_bet', 'un_bet_w', 'un_bet', 'un_bet_s', 'un_bet'] } },
  'r324778.0': { name: 'Edificio 18', style: 'pw', balc: 'none', ground: 'blind', floors: 2, g0: 4.0, bay: 4.4, corn: 0, col: '#a8977c', grime: 0.3, bl: { ground: ['un_bet'], up: ['un_bet', 'un_bet_s', 'un_bet', 'un_bet', 'un_bet_w', 'un_bet'] } },
  'w34356856': { name: 'Polididattico', style: 'pw', balc: 'none', ground: 'blind', floors: 3, g0: 5.0, bay: 4.8, corn: 0.55, col: '#cf9880', grime: 0.15, bl: { ground: ['un_pol_g'], up: ['un_pol'], top: ['un_pol_t'] } },
  // Piazza Marina: bare golden tufa, three storeys of pointed/round-arched windows, banded ground floor, crenellated cornice.
  'r4779985.0': { name: 'Palazzo Galletti', style: 'bar', floors: 3, g0: 4.8, win: 'arch', balc: 'none', ground: 'rustic', corn: 0.5, stone: true, col: '#b5a070', grime: 0.35,
    src: 'https://commons.wikimedia.org/wiki/File:Palazzo_Galletti_-_Piazza_Marina_-_Palermo_-_Italy_2015.JPG' },
  // Piazza Pretoria: pale grey-cream plaster, pedimented windows, iron balconies on the piano nobile, rusticated base.
  'w86870880': { name: 'Palazzo Guggino', style: 'bar', floors: 4, g0: 4.6, nobH: 5.0, win: 'ped', balc: 'nobile', ground: 'rustic', corn: 0.6, col: '#d9d6cc', grime: 0.35,
    src: 'https://commons.wikimedia.org/wiki/File:Palazzo_Guggino_-_Palermo_-_Italy_2015.JPG' },
  // Near Piazza Marina / Corso: near-white plaster, grey stone frames, a small iron balcony per bay on every floor, shops below.
  'r6457022.0': { name: 'Hotel de France', style: 'n19', floors: 5, g0: 4.4, win: 'rect', balc: 'none', ground: 'rustic', bal: [{f:[1,3],run:true,dp:.74}], corn: .82, col: '#f6f4ed', grime: 0.2,
    src: 'https://commons.wikimedia.org/wiki/File:Hotel_de_France_Palermo.jpg' },
  // Piazza Bologni: weathered golden stone and patchy plaster, brown louvred shutters, individual balconies, arched portal.
  'r20108989.0': { name: 'Palazzo Alliata di Villafranca', style: 'bar', floors: 4, g0: 4.8, win: 'ped', balc: 'alt', ground: 'rustic', portal: { bay: 3 }, corn: 0.6, stone: true, col: '#a98a62', grime: 0.6,
    src: 'https://commons.wikimedia.org/wiki/File:Palazzo_Alliata_di_Villafranca_(Palermo)_-_Exterior.jpg' },
  // Albergheria: dark decayed tufa, rusticated ground floor with shutters, heavy balconies on the piano nobile.
  'r3233025.0': { name: 'Palazzo Aiutamicristo', style: 'bar', floors: 4, g0: 5.0, nobH: 5.4, win: 'ped', balc: 'nobile', ground: 'rustic', corn: 0.5, stone: true, col: '#8f8268', grime: 0.7,
    src: 'https://commons.wikimedia.org/wiki/File:Palermo-Palazzo-Aiutamicristo-bjs2007-01.jpg' },
  // Via Marchese Ugo area, near Piazza Marina side: near-white plaster, grey frames, small iron balconies, arcaded ground floor.
  'w174497955': { name: 'Palazzo Fatta', style: 'n19', floors: 5, g0: 4.8, win: 'rect', balc: 'every', ground: 'arcade', corn: 0.5, col: '#e2ded4', grime: 0.25,
    src: 'https://commons.wikimedia.org/wiki/File:Palermo-AP-p1070639.jpg' },
  // Salmon-ochre plaster with pale stone bands, round-arched ground floor, three tall floors.
  'r12541932.0': { name: 'Ex-Collegio Massimo dei Gesuiti', style: 'n19', floors: 2, g0: 6.2, win: 'arch', bay:4.6, balc: 'none', ground: 'arcade', corn: 0.6, col: '#d6ab86', grime: 0.3,
    src: 'https://commons.wikimedia.org/wiki/File:Palermo,_Convitto_Nazionale.jpg' },
  // Corso Vittorio Emanuele: golden stone, a balcony at every window of the piano nobile and the floor above, rusticated ground.
  'r3949534.0': { name: 'Palazzo Celestri di Santa Croce', style: 'bar', floors: 4, g0: 5.0, nobH: 5.4, win: 'ped', balc:'none', bal:[{f:[1,1],run:true,dp:.92},{f:[2,3],dp:.66}], rail:'rail_b', ground: 'rustic', corn: .92, stone: true, col: '#c58f59', grime: 0.45,
    src: 'https://commons.wikimedia.org/wiki/File:Palazzo_Sant%27Elia.jpg' },
  // Courtyard palace: white plaster, yellow-ochre window frames.
  'r403465.0': { name: 'Palazzo Arcivescovile', style: 'bar', floors: 4, g0: 4.8, win: 'ped', balc: 'nobile', ground: 'blind', corn: 0.5, col: '#e6e2d8', grime: 0.2,
    src: 'https://commons.wikimedia.org/wiki/File:Palermo-Palazzo-Arcivescovile-bjs-1.jpg' },
  // Ochre-orange plaster, one continuous balustraded balcony on the piano nobile, pedimented windows, shuttered ground-floor windows.
  'w249119795': { name: 'Palazzo Asmundo', style: 'bar', floors: 4, g0: 5.5, nobH: 6.2, win: 'ped', balc: 'cont', ground: 'blind', corn: 0.6, col: '#d9a86a', grime: 0.35,
    src: 'https://commons.wikimedia.org/wiki/File:Palazzo_asmundo.jpg' },
  // Eroded golden tufa with plaster patches, small balconies, arched portal.
  'w279881853': { name: 'Palazzo Conte Federico', style: 'bar', floors: 3, g0: 5.0, win: 'rect', balc: 'alt', ground: 'rustic', portal: { bay: 1 }, corn: 0.3, stone: true, col: '#b69362', grime: 0.8,
    src: 'https://commons.wikimedia.org/wiki/File:Palazzo_Conte_Federico_02.jpg' },
  // Pale grey-white stone, arched upper windows, central ground-floor portico.
  'w558123501': { name: 'Monte di Pieta (Banca Carige)', style: 'bar', floors: 3, g0: 5.6, win: 'arch', balc: 'none', ground: 'rustic', stone:true, portal: { bay: 3 }, corn: 0.7, col: '#dad6ca', grime: 0.2,
    src: 'https://commons.wikimedia.org/wiki/File:Piazza_Monte_Piet%C3%A0,_Palermo_2026.jpg' },
  // The hand-drawn facades (src/buildings/hero-facades.js) that replace the photo walls. `bl` lists the layer of every bay as the wall reads from the street, left to right.
  // Palazzo Belmonte Riso, Corso Vittorio Emanuele: golden stone, an arcade of five arches with a portal between two columns, tall pedimented windows over a continuous balcony, small windows on iron balconies.
  'w926546486': { name: 'Palazzo Belmonte Riso', style: 'bar', floors: 3, g0: 6.0, nobH: 7.3, balc: 'none', ground:'arcade', rail:'rail_b', corn: 0.9, stone: true, col: '#d9b774', grime: 0.35,
    walls: { 5: { bays: 5, bal: [{f:[1,1], w:1.3, dp:.72}], bl: { ground: ['hr_riso_ga', 'hr_riso_ga', 'hr_riso_gp', 'hr_riso_ga', 'hr_riso_ga'], nob: ['hr_riso_nt', 'hr_riso_ns', 'hr_riso_na', 'hr_riso_ns', 'hr_riso_nt'], up: ['hr_riso_t'] } } },
    src: 'https://commons.wikimedia.org/wiki/File:Palazzo_Belmonte_Riso_Palermo_2024-07-26_11.52.14.jpg' },
  // Palazzo Valguarnera-Gangi, Piazza Croce dei Vespri: cream plaster, terracotta pilasters and frames, a frieze of white swags, a central portal with columns and arms.
  'r4779709.0': { name: 'Palazzo Valguarnera-Gangi', style: 'bar', floors: 3, g0: 4.6, nobH: 7.2, balc: 'none', corn: .92, col: '#ebddc9', grime: 0.3,
    walls: { 8: { bays: 5,
      // The four thresholds sit at row 208 of the 7.2 m piano nobile. Leave the armorial bay clear.
      bare: true, // no domestic washing or planters on the ceremonial front
      bal: [{ f: [1, 1], k: [0, 2], rise: 1.1, dp:.89, w: 1.34, rail: 'rail_a' }, { f: [1, 1], k: [3, 5], rise: 1.1, dp:.89, w: 1.34, rail: 'rail_a' }],
      bl: { ground: ['hr_gangi_gs', 'hr_gangi_gw', 'hr_gangi_gp', 'hr_gangi_gw', 'hr_gangi_gd'], nob: ['hr_gangi_nt', 'hr_gangi_ns', 'hr_gangi_nm', 'hr_gangi_ns', 'hr_gangi_nt'], up: ['hr_gangi_u'] } } },
    src: 'https://commons.wikimedia.org/wiki/File:Palazzo_Gangi_(Palermo)_14_07_2024_01.jpg' },
  // Grand Hotel Piazza Borsa (the former Cassa Centrale di Risparmio): rusticated ground floor of round arches, pedimented windows between pilasters, the bank's name in a frieze, a balustraded cornice.
  'w182675995': { name: 'Grand Hotel Piazza Borsa', style: 'bar', floors: 4, g0: 6.0, nobH: 6.4, balc: 'none', ground: 'arcade', win: 'ped', corn: 1.1, stone: true, col: '#dccfae', grime: 0.4,
    walls: { 8: { bays: 8, bl: { ground: ['hr_borsa_g'], nob: ['hr_borsa_n'], up: ['hr_borsa_s'], top: ['hr_borsa_t0', 'hr_borsa_t1', 'hr_borsa_t2', 'hr_borsa_t3', 'hr_borsa_t4', 'hr_borsa_t5', 'hr_borsa_t6', 'hr_borsa_t7'] } } },
    src: 'https://commons.wikimedia.org/wiki/File:Cassa_di_Risparmio_(Palermo).jpg' },
  // Teatro Biondo, Via Roma: grey-beige stone, a rusticated ground floor of arches (the middle one a lit entrance), a piano nobile of tall round-arched windows between pilasters.
  'w143740363': { name: 'Teatro Biondo', style: 'bar', floors: 3, g0: 5.5, nobH: 8.2, balc: 'none', corn: 0.9, stone: true, col: '#d3c6aa', grime: 0.4,
    walls: { 1: { bays: 9, bal: [{ f: [1, 1], k: [0, 9], w: 1.05, dp: 0.6 }], bl: { ground: ['hr_biondo_g', 'hr_biondo_g', 'hr_biondo_g', 'hr_biondo_g', 'hr_biondo_gc', 'hr_biondo_g', 'hr_biondo_g', 'hr_biondo_g', 'hr_biondo_g'], nob: ['hr_biondo_n'], up: ['hr_biondo_u'] } } },
    src: 'https://commons.wikimedia.org/wiki/File:Facciata_del_Teatro_Biondo.jpg' },
  // Villa Malfitano: pale stone, a four-column portico with a terrace over it, shuttered windows with moulded frames in the wings.
  'w250508063': { name: 'Villa Malfitano', style: 'bar', floors: 2, g0: 6.0, nobH: 8.6, balc: 'none', corn: 1.05, win:'ped', ground:'arcade', col: '#eee5d3', grime: 0.4, wtol: 6.5,
    walls: { 7: { bays: 7, bl: { ground: ['hr_malf_w', 'hr_malf_w', 'hr_malf_pl', 'hr_malf_pc', 'hr_malf_pr', 'hr_malf_w', 'hr_malf_w'], nob: ['hr_malf_wu', 'hr_malf_wu', 'hr_malf_ul', 'hr_malf_uc', 'hr_malf_ur', 'hr_malf_wu', 'hr_malf_wu'], up: ['hr_malf_wu'] } } },
    src: 'https://commons.wikimedia.org/wiki/File:Villa_Malfitano_-_Fa%C3%A7ade_.jpg' },
  // Grand Hotel et des Palmes: cream-yellow facade of five storeys, wings with an iron balcony in every bay (geometry), a centre block with pilasters and one long balcony over a two-bay entrance under a glass canopy (geometry).
  'w278478513': { name: 'Grand Hotel et des Palmes', style: 'n19', floors: 5, g0: 4.4, nobH: 3.9, balc: 'none', win: 'ped', corn: .83, col: '#f0e2ac', grime: 0.3,
    walls: { 2: { bays: 16,
      bal: [{ f: [1, 3], k: [0, 5] }, { f: [1, 3], k: [11, 16] }, { f: [1, 1], k: [5, 11], run: true, dp: 0.8 }], canopy: { k: [7.02, 8.98], dy: -1.05, dp: 2.8 },
      bl: {
      ground: ['hr_palm_gw', 'hr_palm_gw', 'hr_palm_gw', 'hr_palm_gw', 'hr_palm_gw', 'hr_palm_gh', 'hr_palm_gh', 'hr_palm_gel', 'hr_palm_ger', 'hr_palm_gh', 'hr_palm_gh', 'hr_palm_gw', 'hr_palm_gw', 'hr_palm_gw', 'hr_palm_gw', 'hr_palm_gw'],
      nob: ['hr_palm_w', 'hr_palm_w', 'hr_palm_w', 'hr_palm_w', 'hr_palm_w', 'hr_palm_c', 'hr_palm_cb', 'hr_palm_c', 'hr_palm_cb', 'hr_palm_c', 'hr_palm_cb', 'hr_palm_w', 'hr_palm_w', 'hr_palm_w', 'hr_palm_w', 'hr_palm_w'],
      up: ['hr_palm_w', 'hr_palm_w', 'hr_palm_w', 'hr_palm_w', 'hr_palm_w', 'hr_palm_c', 'hr_palm_c', 'hr_palm_c', 'hr_palm_c', 'hr_palm_c', 'hr_palm_c', 'hr_palm_w', 'hr_palm_w', 'hr_palm_w', 'hr_palm_w', 'hr_palm_w'],
      top: ['hr_palm_wt', 'hr_palm_wt', 'hr_palm_wt', 'hr_palm_wt', 'hr_palm_wt', 'hr_palm_ct', 'hr_palm_ct', 'hr_palm_ct', 'hr_palm_ct', 'hr_palm_ct', 'hr_palm_ct', 'hr_palm_wt', 'hr_palm_wt', 'hr_palm_wt', 'hr_palm_wt', 'hr_palm_wt'] } } },
    src: 'https://commons.wikimedia.org/wiki/File:Grand_Hotel_et_des_Palmes_(Palermo)_-_Fa%C3%A7ade.jpg' },
  // Palazzo Jung, Via Lincoln: a long white neoclassical front, brown shutters, small iron balconies on the middle floors, an arched central portal.
  'w279882476': { name: 'Palazzo Jung', style: 'n19', floors: 4, g0: 4.5, nobH: 4.3, balc: 'none', rail:'rail_b', corn: 0.7, col: '#f0ece0', grime: 0.25,
    walls: { 10: { bays: 13, bal: [{f:[1,1], k:[6,7], w:1.77, dp:1.04}], bl: {
      ground: ['hr_jung_g', 'hr_jung_g', 'hr_jung_g', 'hr_jung_g', 'hr_jung_g', 'hr_jung_g', 'hr_jung_gp', 'hr_jung_g', 'hr_jung_g', 'hr_jung_g', 'hr_jung_g', 'hr_jung_g', 'hr_jung_g'],
      nob: ['hr_jung_n', 'hr_jung_ns', 'hr_jung_n', 'hr_jung_ns', 'hr_jung_n', 'hr_jung_ns', 'hr_jung_n', 'hr_jung_ns', 'hr_jung_n', 'hr_jung_ns', 'hr_jung_n', 'hr_jung_ns', 'hr_jung_n'],
      up: ['hr_jung_u'], top: ['hr_jung_t'] } } },
    src: 'https://commons.wikimedia.org/wiki/File:Palermo,_Palazzo_Jung_01.jpg' },
  // Piazzale Castronovo, Borgo Nuovo (photo: Giornale di Sicilia, Jan 2026): the stepped row of case popolari south-west of the square is faded salmon (its end walls are terracotta), the blocks to the east cream
  w279175420: { col: '#dcb39a', grime: 0.35, src: 'gds.it piazzale Castronovo' },
  'r3785554.0': { col: '#f5f2ea', grime: .58, balc:'none', corn:.25, src: 'Bing Images: Faro di Capo Gallo (white keeper house, weathered)' },
  w285429364: { col: '#e8e6df', grime: 0.45, src: 'Bing Images: Faro di Capo Gallo' },
  w279173733: { col: '#dcb39a', grime: 0.35, src: 'gds.it piazzale Castronovo' },
  w279174326: { col: '#dcb39a', grime: 0.35, src: 'gds.it piazzale Castronovo' },
  w279173699: { col: '#dcb39a', grime: 0.35, src: 'gds.it piazzale Castronovo' },
  w279175591: { col: '#dcb39a', grime: 0.35, src: 'gds.it piazzale Castronovo' },
  w279177410: { col: '#dcb39a', grime: 0.35, src: 'gds.it piazzale Castronovo' },
  w279177603: { col: '#dcb39a', grime: 0.35, src: 'gds.it piazzale Castronovo' },
  w279170760: { col: '#e6dac6', grime: 0.4, src: 'gds.it piazzale Castronovo' },
  w279175281: { col: '#e6dac6', grime: 0.4, src: 'gds.it piazzale Castronovo' },
  w279177378: { col: '#e6dac6', grime: 0.4, src: 'gds.it piazzale Castronovo' },
  w279171278: { col: '#e6dac6', grime: 0.4, src: 'gds.it piazzale Castronovo' },
  // The school at x -608, z -2152 (OSM w30930728, type school): four storeys of cream stucco, tall windows at an even spacing, no balconies, behind a low stone plinth with a green iron railing (Mapillary 1148110586027398, 2022).
  w30930728: { name: 'Scuola (w30930728)', style: 'pw', balc: 'none', ground: 'blind', floors: 4, g0: 3.8, bay: 3.4, corn: 0.25, col: '#e6dcc2', grime: 0.2, src: 'Mapillary 1148110586027398' },
  // Liceo Scientifico Cannizzaro (OSM r18803863.0, 16.1 m): a 1950s rationalist school, four storeys of pale plaster with bands of ribbon windows and a flat roof (Commons "Liceo Cannizzaro - Anni '50.jpg", the front on Via Marchese di Villabianca; today's plaster colour not verified, the aerial roof is pale).
  'r18803863.0': { name: 'Liceo Cannizzaro', style: 'pw', balc: 'none', ground: 'blind', floors: 4, g0: 3.8, bay: 3.25, corn: 0.52, col: '#e3ded3', grime: 0.2, bl: { ground: ['un_rib_g'], up: ['un_rib'] }, src: 'https://commons.wikimedia.org/wiki/File:Liceo_Cannizzaro_-_Anni_%2750.jpg' },
};
