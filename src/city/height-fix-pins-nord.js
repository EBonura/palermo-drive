// Start-pin polish, lane nord. San Lorenzo Colli hall w280108954 (2911 m2) is drawn as a grey corrugated shed (style ind); the aerial shows a plastered hall under a red tile roof: plain `low` style, tiled by ROOF_TILED.
import { STYLE_FIX, HEIGHT_FIX } from './height-fix-ovest.js';
STYLE_FIX.w280108954 = 'low';
import { ROOF_RC } from './roof-fix-aerial.js';
ROOF_RC.w280108954 = 'b0583f';   // aerial: red terracotta tile (the baked colour read as grey-beige)

// Isola delle Femmine, the small square at -9880,-9159 (Mapillary c29, photo near the pose): two-storey yellow and peach houses; the three footprints here had no lidar roof and the generic estimate drew a
// 11 to 15 m block (a red-brick five-storey block with balconies). Two storeys with a parapet is 7.5 m.
HEIGHT_FIX.w263128727 = 7.5; HEIGHT_FIX.w263128751 = 8; HEIGHT_FIX.w1027609193 = 7;
HEIGHT_FIX.w627110229 = 7.5; HEIGHT_FIX.w263128735 = 8; HEIGHT_FIX.w263128755 = 8; HEIGHT_FIX.w263128719 = 8;   // the rest of the ring round the square, same generic 11 to 15 m estimate
