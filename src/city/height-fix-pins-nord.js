// Start-pin polish, lane nord. San Lorenzo Colli hall w280108954 (2911 m2) is drawn as a grey corrugated shed (style ind); the aerial shows a plastered hall under a red tile roof: plain `low` style, tiled by ROOF_TILED.
import { STYLE_FIX } from './height-fix-ovest.js';
STYLE_FIX.w280108954 = 'low';
import { ROOF_RC } from './roof-fix-cannizzaro.js';
ROOF_RC.w280108954 = 'b0583f';   // aerial: red terracotta tile (the baked colour read as grey-beige)
