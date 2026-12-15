// These seeded layers draw lettering or clips. Start their page-canvas
// work while the pool paints the other layers. Names are scheduling
// hints only. The worker still detects any new text or clip operation.
// Regenerate the list with tools/bench/building-sheet.mjs (page.txt).
const pageLayers = new Set(`
g_arch g_shop_s g_shop_o g_door g_door2 g_win pw_shop g_bar g_tabacchi g_pane g_bottega g_portone
g_farm g_mk_a g_mk_b g_mk_c bar_up_g res_a res_b res_c res_d res_e ch_top ch_door ch_rose st_arch_up
arch_up_g arch_up_b lib_up_a lib_nob g_lobby fis_door fis_win fis_a hr_riso_ns hr_riso_na
hr_borsa_t1 hr_borsa_t2 hr_borsa_t3 hr_borsa_t4 hr_borsa_t5 hr_borsa_t6 hr_borsa_t7 hr_biondo_g
hr_biondo_gc hr_palm_w hr_palm_wt hr_palm_c hr_palm_cb hr_palm_gel hr_palm_ger hr_jung_n hr_jung_ns
hr_malf_wu hr_malf_ul hr_malf_uc blank_v_1 blank_v_6 g_blank_4 g_blank_5 old_wall_1 old_wall_4
g_shops_0 g_shops_1 g_shops_2 g_shops_3 old_up_1 old_up_2 old_up_5 old_nob_0 old_nob_2 old_nob_3
old_top_2 og_door_0 og_door_1 og_door_2 og_door_3 og_door_4 og_shop_0 og_shop_1 og_shop_2 og_low_0
og_low_1 g_gars_0 g_gars_1 g_gars_2 pwg_0 pwg_1 pwg_2 pwg_3 ost_up_0 ost_up_1 ost_up_2 ost_up_3
ost_nob_0 ost_nob_1 ost_nob_2 g_sub_0 g_sub_1 g_sub_3 g_sub_4 g_sub_5 g_sub_7 blade_bar_0
blade_pane_0 blade_tabacchi_0 blade_farm_0 blade_market_0
`.trim().split(/\s+/));

export function atlasPlan(layers) {
  const page = [], jobs = [];
  let run;
  for (let i=0; i<layers.length; i++) {
    if (pageLayers.has(layers[i].name)) {
      page.push(i);
      run = null;
      continue;
    }
    if (!run || i-run.from === 8) {
      run = { from:i, to:i };
      jobs.push(run);
    }
    run.to++;
  }
  return { page, jobs };
}
