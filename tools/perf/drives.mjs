// Scenes: a place, a heading, and for a drive the line to follow (x, z pairs from the tile roads) and a speed in m/s.
export const SCENES = {
  hillTrail: { name: 'Trail across the hillside', at: [-8069.34,-8471.65,-.00635], hold: true },
  cliffTrail: { name: 'Clifftop footpath', at: [-9009.075,-7534.61,2.67], hold: true },
  danteDrive: { name: "Via Dante", v: 10, line: [-1036.3,-852.6,-1070.7,-841.4,-1082.2,-838.0,-1178.7,-808.9,-1188.7,-805.8,-1200.6,-802.3,-1240.0,-790.4,-1266.7,-782.4,-1275.3,-779.8,-1286.7,-776.3,-1321.4,-765.9,-1352.8,-756.4,-1371.1,-750.9,-1378.4,-748.6,-1447.4,-727.8,-1458.0,-724.6,-1465.6,-722.3,-1500.0,-711.9,-1519.4,-706.1,-1525.1,-704.4,-1573.6,-689.8,-1579.9,-687.9,-1604.3,-680.5,-1653.2,-665.7,-1688.0,-655.3,-1775.2,-629.0,-1782.9,-626.7,-1806.4,-619.6,-1807.7,-619.2,-1812.6,-617.7] },
  aprileDrive: { name: "Corso Finocchiaro Aprile", v: 10, line: [-1142.2,-327.6,-1234.7,-308.7,-1328.6,-285.4,-1382.9,-274.5,-1389.9,-273.0,-1400.0,-272.0,-1448.6,-269.5,-1454.1,-269.2,-1466.9,-268.7,-1489.4,-269.9,-1500.0,-271.7,-1516.3,-274.5,-1527.5,-276.6,-1585.5,-289.5,-1597.8,-292.5,-1644.1,-304.7,-1647.7,-307.6,-1653.2,-312.1,-1677.1,-333.2,-1690.6,-345.9] },
  aversaDrive: { name: "Via Tommaso Aversa", v: 10, line: [-2484.9,-874.2,-2439.7,-865.5,-2355.3,-878.7,-2302.8,-898.4,-2250.6,-913.7,-2205.2,-932.4,-2158.3,-951.1,-2147.6,-955.4,-2066.1,-987.9,-2035.9,-1000.0,-2013.5,-1009.0,-2000.0,-1014.4,-1955.9,-1032.0] },
  antigoneDrive: { name: "Via Antigone", v: 10, line: [-4027.9,-8825.3,-4064.7,-8797.0,-4121.0,-8753.4,-4232.0,-8666.3,-4255.2,-8646.5,-4302.7,-8604.7,-4359.9,-8553.0,-4371.4,-8542.1,-4398.9,-8518.3,-4411.7,-8501.1,-4412.3,-8500.0,-4420.9,-8485.0,-4429.0,-8466.2,-4430.3,-8463.8,-4436.1,-8452.8,-4471.3,-8419.5,-4474.3,-8416.0,-4479.1,-8410.5,-4479.8,-8401.1,-4478.7,-8381.6,-4480.8,-8364.1,-4483.5,-8346.7,-4489.2,-8323.2,-4500.0,-8309.8] },
  paolaDrive: { name: "Piazza San Francesco di Paola", v: 10, line: [-657.2,-629.9,-731.5,-644.6,-813.5,-660.7] },
  savoiaDrive: { name: "Viale Margherita di Savoia", v: 10, line: [-2575.6,-8934.2,-2572.9,-8908.9,-2572.6,-8906.1,-2569.5,-8884.3,-2565.5,-8849.2,-2559.0,-8796.6,-2557.3,-8781.7,-2551.1,-8727.5,-2543.3,-8668.8,-2542.5,-8663.4,-2540.7,-8648.5,-2538.3,-8628.9,-2537.6,-8622.3,-2535.8,-8607.7,-2533.9,-8591.1,-2533.6,-8588.6,-2522.8,-8500.0,-2522.4,-8496.7,-2521.2,-8486.9,-2520.0,-8477.0,-2512.1,-8412.5,-2507.1,-8370.9,-2504.5,-8350.0,-2500.5,-8320.7,-2500.0,-8317.0] },
  colonnaDrive: { name: "Via Colonna Rotta", v: 10, line: [-1282.6,102.0,-1260.9,117.1,-1234.5,136.2,-1224.3,145.7,-1212.0,160.7,-1206.3,171.8,-1201.2,181.7,-1191.2,197.5,-1185.2,207.9,-1175.4,225.4,-1166.4,238.0,-1160.1,246.8,-1139.2,266.9,-1133.6,272.1,-1100.2,294.7,-1057.6,322.9,-1008.8,355.9,-1000.0,361.9,-951.6,395.0,-927.0,410.3,-924.5,411.9,-915.9,415.1,-905.5,418.7,-895.4,420.8,-883.8,422.5,-870.6,423.2,-857.1,420.9,-846.6,416.5,-812.3,398.5] },
  materDrive: { name: "Via Mater Dolorosa", v: 10, line: [-2971.3,-6277.3,-2957.6,-6287.9,-2955.1,-6289.7,-2921.5,-6305.9,-2868.9,-6331.5,-2863.3,-6334.1,-2819.0,-6354.5,-2788.6,-6368.3,-2741.3,-6390.1,-2724.7,-6397.8,-2670.5,-6423.1,-2590.0,-6459.0,-2576.4,-6465.2,-2530.0,-6487.4,-2504.2,-6500.0,-2500.0,-6502.0] },
  amedeoDrive: { name: "Corso Alberto Amedeo", v: 10, line: [-915.1,-354.4,-914.3,-346.4,-913.8,-340.4,-904.5,-241.9,-904.8,-231.2,-905.5,-204.9,-909.8,-177.0,-916.5,-156.0,-930.1,-114.0,-927.3,-96.9,-872.1,0.0,-871.7,0.7,-868.2,6.9,-860.1,20.8,-831.9,83.7,-820.9,102.4,-814.4,115.4,-809.6,125.5,-784.7,178.1,-779.9,192.0,-777.5,203.0,-775.8,215.0,-775.8,227.0,-776.7,237.8,-777.3,241.2,-778.7,248.8,-781.0,260.7,-789.5,296.5,-809.5,375.0,-812.8,389.0,-812.3,398.5] },
  pazienzaDrive: { name: "Via Pazienza", v: 10, line: [-3797.9,-9290.8,-3764.5,-9328.6,-3693.9,-9408.1,-3647.5,-9469.8,-3637.2,-9481.9,-3631.8,-9488.2,-3620.1,-9500.0,-3617.2,-9502.9,-3615.6,-9504.5,-3602.9,-9515.8,-3569.5,-9543.3,-3555.8,-9554.8,-3531.5,-9574.3] },
  // Approaches and outer districts, following the baked road centrelines.
  favoritaDrive: { name: "Favorita, Viale Ercole", v: 17, line: [-2167,-5650.7,-2132.1,-5590.9,-2092.7,-5522.2,-2080,-5500,-2063.4,-5471,-2007.9,-5374.9,-2000,-5361.5,-1786.3,-5000,-1742.5,-4926,-1693.8,-4840.4,-1662.2,-4784.7] },
  villabateDrive: { name: "Villabate, Via Giulio Cesare", v: 11, line: [6510.1,3818.3,6513.2,3811.8,6522.6,3799.2,6531.1,3792.8,6545.4,3785.8,6566.3,3777.1,6582,3773,6600.6,3770.6,6620.9,3770.6,6645.9,3775.9,6675.1,3789.3,6730.3,3820,6744.6,3827.9,6803.4,3869.3,6849.3,3901.6,6873.2,3918.2,6890.6,3931.1,6899.7,3937,6910,3942.2,6923.2,3947.1,6982.1,3966.4,6998.9,3971.9,7000,3972.3,7025.1,3980.6,7032.2,3982.8,7039.4,3985.6,7076.7,4000,7138,4023.7] },
  monrealeDrive: { name: "Monreale, Via Pietro Novelli", v: 11, line: [-6250,3816.8,-6258,3820.5,-6271.1,3824.9,-6274.4,3825.6,-6282.1,3827.4,-6295.7,3830.7,-6325.5,3837.7,-6356.2,3843.6,-6407.8,3861.4,-6433.2,3863.6,-6451.2,3869.1,-6457,3870.8,-6487.3,3883.6,-6500,3889,-6508.5,3892.6,-6525,3900.6,-6540.4,3907.2,-6557.5,3915.4,-6575,3923.7,-6624.1,3943.4,-6643.5,3951.2,-6662,3958.6,-6695.7,3972.5,-6705,3976.4,-6711.6,3980.2,-6737.4,4000,-6795.5,4044.7,-6832.9,4073.3,-6847.2,4086.3,-6896.7,4134.1,-7000,4232.4,-7002.7,4235,-7084.6,4281.7] },
  isolaDrive: { name: "Isola delle Femmine, Viale Marino", v: 11, line: [-10291.7,-9190.8,-10293.2,-9144.6,-10293.4,-9131.1,-10293.6,-9116.3,-10293.8,-9106.7,-10295.5,-9000,-10296,-8967,-10296.4,-8936,-10296.3,-8921.1,-10296.3,-8909.4,-10296,-8897.1,-10294.7,-8883.4,-10292.9,-8867.2,-10276.5,-8724.1,-10274.3,-8714,-10271,-8706.3,-10251.7,-8668.3,-10248.2,-8660.9,-10246.7,-8653.8,-10245.9,-8604.2,-10245.2,-8549.1,-10243.3,-8516.9,-10243.5,-8506.3] },
  bellolampoDrive: { name: "Bellolampo, Via Belvedere", v: 11, line: [-8016.4,-2627,-8002.1,-2582,-8000,-2578.6,-7977.3,-2541.8,-7964.3,-2518.1,-7960.6,-2500,-7954.8,-2471.7,-7959.1,-2441.5,-7966.9,-2421.5,-7974.3,-2402.4,-7989.6,-2381.9,-7986,-2377.4,-7924.3,-2237.7] },
  belmonteDrive: { name: "Belmonte Mezzagno, Via Don Pino Puglisi", v: 11, line: [2464.8,7568.8,2487.6,7571.8,2495.5,7572.9,2500,7573.4,2509.7,7574.5,2515.5,7575.2,2557.7,7581,2559.9,7581.3,2604.3,7587.7,2658.1,7595.8,2684.5,7598.8,2724.8,7601.1,2729.3,7601.5,2805.4,7607.4,2838.5,7611,2853.9,7613.1,2893.8,7615.6,2913.9,7616.6,2927.7,7618.1,2935.2,7619.4,2942.3,7620.7,2948.3,7623.1,2952.1,7625.3,3000,7661.1,3072.7,7715.4] },
  capaciDrive: { name: "Capaci, Via Monsignor Salvatore Siino", v: 11, line: [-10740.7,-6071.4,-10751.1,-6072.9,-10756.5,-6073.9,-10764.3,-6075.1,-10786.6,-6078.6,-10810.5,-6080,-10836.2,-6081.4,-10896.5,-6084.2,-10926,-6085.6,-10936.3,-6085.9,-11000,-6087.9,-11000.2,-6087.9,-11031,-6089.2,-11040.3,-6089.6,-11052,-6090.1,-11053.7,-6090.2,-11057.3,-6090.2,-11073.5,-6090.8,-11079.6,-6091,-11084.6,-6091.2,-11088,-6091.3,-11144.5,-6093.6,-11150.3,-6093.9,-11152.2,-6093.9,-11154.9,-6094,-11183.9,-6095.2,-11204.5,-6096.1,-11216.9,-6096.6,-11221.3,-6096.8] },
  acquasantaDrive: { name: "Acquasanta, Via Comandante Simone Gulì", v: 11, line: [593.9,-3172.8,593.6,-3164.6,591.3,-3154.8,587.4,-3146,586.4,-3144.5,581.5,-3137.4,559.6,-3110.6,550.7,-3097,546.3,-3090.2,530.8,-3062.5,527.8,-3045.3,525.8,-3033.8,519.1,-3000,508.4,-2946.5,500,-2904.4,495.8,-2883.4,493.4,-2873.2,495.2,-2866.2,500,-2856.6,505.8,-2844.9,524.3,-2806.2,534.4,-2784.7,549,-2749.1,552.8,-2736.9,560.7,-2706.9,567.2,-2677.1,567.5,-2659.9,567.6,-2643.9,570,-2569.2] },
  cruillasDrive: { name: "Cruillas, Via Cruillas", v: 11, line: [-2981.8,-2766.2,-3000,-2782,-3001.6,-2783.4,-3051.6,-2820.5,-3099.5,-2855.5,-3128.1,-2873.4,-3132.8,-2875.8,-3181.9,-2892,-3217.3,-2905.4,-3291.7,-2932.2,-3376.9,-2964,-3413.1,-2973.9,-3490.7,-2996.2,-3500,-2999.8,-3500.6,-3000,-3516.3,-3006,-3540.1,-3016.5,-3608.4,-3046.7,-3628.6,-3055.5,-3671.6,-3074.3,-3676.9,-3077.4,-3711,-3096.5,-3748.9,-3121.1,-3799.1,-3153.4,-3824.6,-3167.3,-3860.9,-3183.7,-3901.1,-3203.8,-3935.5,-3220.3] },
  zen: { name: 'San Filippo Neri, Via Patti', v: 12, line: [-3940.7, -6500, -3968.1, -6532.4, -3981.4, -6549, -3999.8, -6573.7, -4032.7, -6617.8, -4049.6, -6649.7, -4084.7, -6729.8, -4112.4, -6800.7, -4121.7, -6825.9, -4144.1, -6900.5, -4153.6, -6938.6, -4160.9, -6964.8, -4161.8, -6968.3] },
  sperone: { name: 'Sperone, Via Sperone', v: 12, line: [3043.1, 1818.7, 3098.5, 1813.6, 3149.1, 1805.7, 3180.1, 1801.4, 3209.9, 1798.7, 3243.7, 1797.1, 3259.9, 1797.1, 3275.5, 1797.2, 3311.5, 1799.4, 3327.1, 1801.2, 3352.4, 1805.8, 3405.2, 1816.2, 3452.8, 1825.9, 3476.2, 1830.5, 3500, 1833.4, 3518.1, 1835.9, 3556.3, 1841.4, 3608, 1846.7, 3632.6, 1850.2, 3654, 1855.6, 3674.3, 1861, 3698.4, 1867, 3712.9, 1869.6, 3749.6, 1872] },
  brancaccio: { name: 'Brancaccio, Via Brancaccio', v: 12, line: [1932.7, 2259.6, 1906.6, 2208.9, 1880.9, 2157.2, 1872.6, 2140.3, 1859.1, 2107.8, 1846.2, 2071.4, 1839.2, 2052, 1834.1, 2029.7, 1823.2, 2000, 1817.1, 1983.2, 1801.3, 1941, 1787.1, 1905.2, 1772.6, 1872.1, 1767.9, 1858.7, 1762, 1841.9, 1755.4, 1822.6, 1748.7, 1806.2, 1730, 1771.9, 1713.4, 1749, 1688.3, 1719.5, 1648.2, 1669, 1624.6, 1642, 1604.8, 1623] },
  cep: { name: 'Borgo Nuovo, Via Tindari', v: 12, line: [-5450.6, -1475.8, -5494.4, -1475.3, -5631.4, -1472.1, -5649.1, -1467.4, -5702.1, -1447.6, -5747.6, -1429.5, -5809.8, -1403, -5855, -1383.8, -5983.4, -1396.1] },
  sferra: { name: 'Sferracavallo, Via Sferracavallo', v: 12, line: [-7000, -8705.8, -6986.3, -8719.3, -6996.5, -8737.3, -7017.7, -8757.2, -7049.4, -8785.9, -7061, -8796, -7080.2, -8812.5, -7096.4, -8825.4, -7118.7, -8841, -7134.4, -8851.2, -7149.6, -8861, -7170.7, -8875, -7194.2, -8890.2, -7213.8, -8903.2, -7234.8, -8919.8, -7294.9, -8976.8, -7320.2, -9000, -7333.6, -9012.3, -7376.1, -9053.4] },
  arenella: { name: 'Arenella, Via Papa Sergio Primo', v: 12, line: [812.9, -4332.3, 814.2, -4277.4, 816.3, -4245.1, 818.3, -4211.8, 820, -4108.7, 820.7, -4069.9, 822.1, -4039, 822.9, -4013.7, 824.7, -3967.5, 826.2, -3931.6, 827.5, -3898.5, 830.7, -3833.4, 832.5, -3814.1, 834.3, -3783.1, 834.9, -3716.7, 835.1, -3694.2, 836.6, -3646.3, 834.7, -3597.4, 831, -3581.2, 822.3, -3550.6, 817.8, -3533.5, 809.1, -3500, 807.9, -3495.3] },
  uditore: { name: 'Uditore, Via Uditore', v: 12, line: [-3489.1, -2069.5, -3440, -2002.3, -3414.5, -1967.5, -3381.9, -1923.6, -3354.3, -1886.2, -3296.5, -1809.4, -3249.3, -1746.6, -3214.9, -1703.1, -3189.9, -1671.4, -3151.2, -1617.2, -3129.5, -1587.2, -3105, -1553, -3067.5, -1500, -3045, -1468.3, -3000, -1410.4] },
  tn: { name: 'Tommaso Natale, Via Partanna Mondello', v: 12, line: [-5746.8, -8104.7, -5731.1, -8108.3, -5715.8, -8112.9, -5701.5, -8117, -5676.7, -8120.9, -5639, -8125.1, -5595.5, -8131.8, -5536.2, -8147.8, -5500, -8158.9, -5476.4, -8166.3, -5463.2, -8172.4, -5427.3, -8193.1, -5403, -8207.7, -5377.1, -8226.2, -5363.4, -8239.6, -5328.5, -8289.6, -5311.4, -8317.2, -5270, -8386.1, -5258.9, -8404.2, -5221.8, -8459.8, -5190.6, -8500, -5152, -8544.7] },
  oreto: { name: 'Oreto, Via Oreto', v: 12, line: [589, 1117.1, 608.7, 1155.7, 617.5, 1172.9, 643.6, 1224.1, 685, 1305.4, 721.8, 1374.6, 746.8, 1423.2, 783.7, 1499.8, 821.2, 1570.2, 821.6, 1593, 832.9, 1615.6, 849.1, 1648, 858.2, 1666.1, 874.4, 1698.5, 903.2, 1756.1, 933.1, 1816] },
  villini: { name: 'Valdesi, Viale Giunone', v: 12, line: [-3178.2, -9188.7, -3184.6, -9175.2, -3295.3, -9033.3, -3322, -9000, -3372.4, -8937.6, -3441.7, -8852.9, -3495.6, -8787.2, -3501.8, -8779.7] },
  foroBack: { name: 'Foro Italico towards Porta Felice', v: 14, line: [1434, 243.9, 1394.6, 176.1, 1331.3, 68.8, 1321.4, 54.9, 1259.8, 0, 1158, -88, 1127.2, -118, 1081.7, -167.7, 1043.5, -216.7, 1000, -284.6, 973.2, -332.3, 909.4, -444.5] },
  portaFelice: { name: 'Porta Felice to the port', v: 14, line: [1081.7, -167.7, 1043.5, -216.7, 1000, -284.6, 973.2, -332.3, 909.4, -444.5] },
  liberta: { name: 'Via della Libertà past Giardino Inglese towards Politeama', v: 17, line: [-1267.1, -2500, -1217, -2402, -1166.8, -2304.1, -1113.2, -2199.6, -1046.7, -2070, -1011.1, -2000, -1000, -1978.1, -938.2, -1857.8, -879.9, -1744.3, -846.6, -1680.3, -805.6, -1602, -753.4, -1500, -699.8, -1395.2, -636.7, -1271.9, -589.6, -1179.7, -511.7, -1027.4] },
  politeama: { name: 'Piazza Politeama facing the theatre', at: [-458, -1014, 2.04] },
  fanteDrive: { name: 'Viale del Fante past the stadium car park', v: 17, line: [-1853.4,-4174.1,-1820.1,-4108.2,-1813.8,-4095.6,-1790.8,-4053.9,-1789.5,-4051.4,-1781.9,-4037.4,-1780.4,-4034.7,-1772,-4019.4,-1761.5,-4000,-1737.2,-3954.9,-1716.8,-3921.1] },
  barbera: { name: 'Stadio Renzo Barbera, on the pitch', at: [-1666, -4097, Math.PI] },
  giardino: { name: 'Giardino Inglese, standing', at: [-830, -1830, 0] },
  magione: { name: 'Magione, outside the crowd spawn radius', at: [590, 156, 1] },
  // Look across the lawn towards the stage. Use time 23 and dancehall=on for the full crowd.
  magioneCrowd: { name: 'Magione, facing the stage', at: [788, 172, -2.513274] },
  qc: { name: 'Quattro Canti, standing', at: [17.5, 0, 0] },
  guadagna: { name: 'Via Guadagna, standing', at: [500, 1540, -2.31] },
  belmonte: { name: 'Belmonte Mezzagno, Corso Aldo Moro, standing', at: [2618, 7431, 0] },
  vucciria: { name: 'Vucciria, Piazza Garraffello, standing', at: [321.4, -245.4, 0] },
  shelf: { name: 'Vergine Maria, the rock shelf, standing', at: [-240, -8300, -2.62] },
  barcarello: { name: 'Barcarello, the rock shore, standing', at: [-7118, -9797, 2.09] },
  erasmo: { name: "Sant'Erasmo, the quay and its boulders, standing", at: [1581, 352, -2.06] },
  monreale: { name: 'Monreale, the Duomo square, standing', at: [-6125, 3752, 1.25] },
  maqueda: { name: 'Via Maqueda, driving through Quattro Canti', v: 12, line: [133, 229, 102, 169, 78, 121, 63, 92, 44, 55, 30, 28, 16, 0, 0, -30, -50, -126, -69, -164, -94, -214, -115, -254, -136, -296, -179, -379, -211, -443, -240, -500, -255, -529, -277, -573, -297, -609] },
  vturn: { name: 'Vucciria, Via Vittorio Emanuele and the turn into Via Roma', v: 9, line: [117, -47, 145, -61, 184, -81, 204, -91, 196, -111, 178, -156, 174, -167, 144, -245, 122, -302] },
  ballaro: { name: 'Ballaro, Via Albergheria at market speed', v: 7, line: [-285, 645, -264, 630, -245, 618, -227, 608, -209, 599, -189, 588, -169, 578, -131, 558, -113, 544, -96, 533, -68, 513, -49, 500, -8, 469, 25, 489, 50, 500] },
  viale: { name: 'Viale Regione, driving fast (streaming)', v: 26, line: [-2826, -627, -2809, -818, -2791, -1000, -2775, -1176, -2751, -1449, -2728, -1514, -2724, -1579, -2712, -1692, -2705, -1763, -2692, -1890, -2685, -1958, -2677, -2022, -2670, -2089, -2656, -2212, -2646, -2298, -2637, -2387, -2624, -2506, -2614, -2570, -2602, -2635] },
  mondello: { name: 'Mondello seafront, Viale Regina Elena', v: 14, line: [-2682, -9072, -2722, -9110, -2769, -9157, -2802, -9194, -2833, -9228, -2864, -9262, -2898, -9299, -2928, -9333, -2961, -9377, -2994, -9436, -3017, -9482, -3024, -9521, -3055, -9582, -3075, -9623, -3103, -9655, -3123, -9692, -3149, -9745, -3161, -9797, -3168, -9851, -3173, -9892, -3174, -9943, -3166, -9986, -3143, -10034] },
};

// Reuse the shoreline route and steer through the two reported troughs.
SCENES.foroFlight = {
  name: 'Foro Italico, low flight past Palazzo Butera', v: 45, altitude: 16,
  line: [...SCENES.foroBack.line.slice(0,14),1092,-163,984,-291,932,-344,911,-405,907,-488,907,-765],
};

export const PAGE_DRIVER = () => {
  const G = window.game, keys = G.keys, car = G.car; let timer = null, S = null;
  const wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const stop = () => {
    if (timer) clearInterval(timer);
    timer = null;
    if (S?.altitude) {
      keys.KeyF = false;
      G.vehicle.garage.look = S.savedLook;
      car.wings = S.wings;
      G.vehicle.preview(null);
      S = null;
    }
    keys.ArrowUp = keys.ArrowDown = keys.ArrowLeft = keys.ArrowRight = false;
  };
  function tick() {
    const P = S.P; S.fr++;
    if (S.altitude) {
      keys.KeyF = !car.flying || car.agl + car.fvy * .5 < S.altitude;
      if (car.agl > 5) S.air++;
      if (car.agl > 5 && car.vf > 33) S.fast++;
      S.peak = Math.max(S.peak, car.agl || 0);
      for (const m of S.markers) m.miss = Math.min(m.miss, Math.hypot(car.x-m.x,car.z-m.z));
    }
    while (S.i < P.length - 2 && Math.hypot(P[S.i] - car.x, P[S.i + 1] - car.z) < clamp(car.vf * 0.8, 10, 40)) S.i += 2;
    const e = wrap(Math.atan2(P[S.i] - car.x, P[S.i + 1] - car.z) - car.th), v = Math.hypot(car.vx, car.vz), fwd = car.vx * Math.sin(car.th) + car.vz * Math.cos(car.th);
    S.dist += Math.hypot(car.x - S.x, car.z - S.z); S.x = car.x; S.z = car.z;
    if (S.rev > 0) { S.rev -= 1 / 30; keys.ArrowUp = false; keys.ArrowDown = true; keys.ArrowLeft = e < 0; keys.ArrowRight = e > 0; if (S.rev <= 0) keys.ArrowDown = false; return; }
    if (v < 0.8) { if ((S.slow += 1 / 30) > 2.5) { S.slow = 0; S.rev = 1.6; S.backs++; } } else S.slow = 0;
    const duty = Math.min(1, Math.abs(e) / 0.25), pulse = (S.fr % 4) < duty * 4 + 0.001 && duty > 0.05, cap = Math.abs(e) > 0.5 ? Math.min(S.v, 6) : S.v;
    keys.ArrowLeft = pulse && e > 0; keys.ArrowRight = pulse && e < 0; keys.ArrowUp = fwd < cap * 0.98; keys.ArrowDown = fwd > cap * 1.25;
  }
  window.__drv = {
    start(P, v, altitude) {
      stop();
      S = { P, v, i: 2, fr: 0, slow: 0, rev: 0, backs: 0, dist: 0, x: car.x, z: car.z };
      if (altitude) {
        // Only the benchmark page changes. No garage purchase or save edits.
        const look = G.vehicle.look();
        Object.assign(S, { altitude, wings: car.wings, air: 0, fast: 0, peak: 0,
          markers: [{x:1092,z:-163,miss:Infinity},{x:932,z:-344,miss:Infinity}] });
        // Cash awards also notify the garage while the test is running.
        // Return the winged preview on sync, leaving the save data intact.
        S.savedLook = G.vehicle.garage.look;
        G.vehicle.garage.look = () => ({...look, parts:{...look.parts, fly:'ali'}});
        G.vehicle.preview(G.vehicle.garage.look());
        car.wings = true;
      }
      timer = setInterval(tick, 33);
    },
    stop, status: () => S && { dist: Math.round(S.dist), backs: S.backs, x: Math.round(car.x), z: Math.round(car.z), v: +Math.hypot(car.vx, car.vz).toFixed(1), i: S.i,
      flight: S.altitude ? { peak: S.peak, airborne: S.air / S.fr, fast: S.fast / S.fr, markers: S.markers } : undefined },
  };
};

// Sent directly into Chrome or WebKit. Add sections&frameprobe for nonblocking GPU completion checks.
export const measureFrames = async (seconds, sections = false) => {
  const g = window.game, r = g.renderer, render = r.render, frames = [];
  const concert = window.__dancehall?.state();
  let began, raf, costs;
  const reads = sections ? {} : undefined;
  const links = sections && new URLSearchParams(location.search).has('shadertrace') ? [] : undefined;
  const glLinks = links ? [] : undefined;
  const uploads = sections && new URLSearchParams(location.search).has('uploads');
  const buffers = uploads && new URLSearchParams(location.search).has('meshtrace') ? [] : undefined;
  const updates = buffers ? [] : undefined;
  const textures = uploads ? [] : undefined;
  let lastSlow = sections ? g.world.stats().slow?.at(-1) : null;
  const restore = [];
  // Optional tracer. A posted task runs after the animation callback returns.
  // Poll the fence only on the following animation tick, never wait for it.
  let checkpoint, poll;
  if (sections && new URLSearchParams(location.search).has('frameprobe')) {
    const { port1, port2 } = new MessageChannel();
    const gl = r.getContext();
    let fence, owner;
    port1.onmessage = e => { frames[e.data].taskAt = performance.now(); };
    const clear = () => {
      if (fence) gl.deleteSync(fence);
      fence = null;
    };
    checkpoint = () => {
      clear();
      owner = frames.at(-1);
      fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      port2.postMessage(frames.length - 1);
    };
    poll = () => {
      if (!fence) return;
      const status = gl.clientWaitSync(fence, 0, 0);
      if (status === gl.WAIT_FAILED) owner.pollFailed = true;
      else owner.ready = status === gl.ALREADY_SIGNALED || status === gl.CONDITION_SATISFIED;
      owner.pollMs = performance.now() - began;
      clear();
    };
    restore.push(() => { clear(); port1.close(); port2.close(); });
  }
  if (sections) {
    const watch = (obj, key, label) => {
      if (!obj?.[key]) return;
      const fn = obj[key];
      obj[key] = function (...args) {
        const t = performance.now();
        try { return fn.apply(this, args); }
        finally {
          const ms = performance.now() - t;
          if (label === 'pixelRead') {
            const key = args[2] + 'x' + args[3];
            const row = reads[key] ||= { count: 0, total: 0, max: 0 };
            row.count++;
            row.total += ms;
            row.max = Math.max(ms, row.max);
          }
          if (costs && ms) costs[label] = (costs[label] || 0) + ms;
        }
      };
      restore.push(() => { obj[key] = fn; });
    };
    for (const key of ['world', 'traffic', 'pedestrians', 'clouds', 'dayNight', 'missions', 'tapes', 'sea']) watch(g[key], 'update', key);
    watch(window.__pdMinimap, 'draw', 'map');
    watch(CanvasRenderingContext2D.prototype, 'getImageData', 'pixelRead');
    watch(g.vehicle, 'updateVisual', 'vehicle');
    watch(g.traffic, 'draw', 'trafficDraw');
    for (const key of ['props', 'traffic', 'pedestrians']) watch(g[key], 'collidePlayer', key + 'Collision');
    for (const key of ['sfida', 'cityAudio', 'ambience', 'drunk', 'suca', 'ramps', 'markets', 'gg']) watch(g[key], 'update', key);
    watch(g.pedestrians, 'draw', 'pedestrianDraw');
    watch(g.vehicle, 'drawCockpitDisplays', 'cockpit');
    if (links) {
      // A draw can link a variant without renderer.compile, even on a
      // frame where another program was disposed and the count is flat.
      const gl = r.getContext(), link = gl.linkProgram;
      gl.linkProgram = function (program) {
        const start = performance.now();
        const result = link.call(this, program);
        glLinks.push({ frame: frames.length, ms: performance.now() - start,
          x: Math.round(g.car.x), z: Math.round(g.car.z) });
        return result;
      };
      restore.push(() => { gl.linkProgram = link; });
      const compile = r.compile;
      r.compile = function (o, ...args) {
        const n = r.info.programs.length;
        const result = compile.call(this, o, ...args);
        if (r.info.programs.length > n) {
          const m = o.material || {};
          links.push({ frame: frames.length, name: o.name, parent: o.parent?.name, material: m.type,
            instanced: !!o.isInstancedMesh, instanceColor: !!o.instanceColor, receive: o.receiveShadow,
            map: !!m.map, color: m.vertexColors, side: m.side, alpha: m.alphaTest, transparent: m.transparent,
            attributes: Object.keys(o.geometry?.attributes || {}), keys: r.info.programs.slice(n).map(p => p.cacheKey) });
        }
        return result;
      };
      restore.push(() => { r.compile = compile; });
    }
    watch(r, 'compile', 'compile');
    // ?sections&uploads records buffer traffic and texture uploads. Use
    // the WebGL overloads' source offsets and element counts, without a GPU sync.
    if (uploads) {
      const gl = r.getContext();
      // Optional attribution pass. Index arrays while the lean renderer
      // exposes the projected scene, including detached upload proxies.
      const owners = buffers && new WeakMap();
      if (buffers) {
        const seen = new WeakMap(), before = g.scene.onBeforeRender;
        g.scene.onBeforeRender = function (...args) {
          before.apply(this, args);
          this.traverse(o => {
            const geo = o.geometry;
            // A detached upload proxy can stage different subsets of the
            // same geometry on consecutive frames. Attribute identity is
            // stable for ordinary meshes, so these still skip the scan.
            if (!geo || seen.get(geo) === geo.attributes) return;
            seen.set(geo, geo.attributes);
            const name = o.name || o.parent?.name || o.material?.type || o.type;
            for (const [key, a] of Object.entries({ ...geo.attributes, index: geo.index })) {
              const array = a?.isInterleavedBufferAttribute ? a.data.array : a?.array;
              if (array) owners.set(array, [geo.id, name, key, array.constructor.name]);
            }
          });
        };
        restore.push(() => { g.scene.onBeforeRender = before; });
      }
      for (const key of ['bufferData', 'bufferSubData']) {
        const fn = gl[key], sub = key === 'bufferSubData', label = sub ? 'changed' : 'newBytes';
        gl[key] = function (...args) {
          const data = args[sub ? 2 : 1];
          if (costs && data) {
            const bytes = typeof data === 'number' ? data :
              args[4] ? args[4] * data.BYTES_PER_ELEMENT : data.byteLength - (args[3] || 0) * (data.BYTES_PER_ELEMENT || 1);
            if (buffers && bytes >= 32768) (sub ? updates : buffers).push([frames.length, bytes, ...(owners.get(data) || [])]);
            costs[label] = (costs[label] || 0) + bytes;
            costs.buffers = (costs.buffers || 0) + 1;
          }
          return fn.apply(this, args);
        };
        restore.push(() => { gl[key] = fn; });
        watch(gl, key, 'uploadMs');
      }
      for (const key of ['texImage2D', 'texSubImage2D', 'texSubImage3D', 'generateMipmap']) {
        const fn = gl[key];
        gl[key] = function (...args) {
          const t = performance.now();
          const result = fn.apply(this, args);
          const ms = performance.now() - t;
          if (ms && costs) costs.textureMs = (costs.textureMs || 0) + ms;
          if (key !== 'generateMipmap') {
            const src = args.at(-1);
            const w = key === 'texImage2D' ? 3 : key === 'texSubImage2D' ? 4 : 5;
            const implicit = args.length === w + 3;
            textures.push([frames.length, key, ms, implicit ? src?.width : args[w],
              implicit ? src?.height : args[w + 1], key === 'texSubImage3D' ? args[7] : 1]);
          }
          return result;
        };
        restore.push(() => { gl[key] = fn; });
      }
    }
    watch(g.scene, 'onBeforeRender', 'prepare');
  }
  let programCount = r.info.programs.length;
  const frame = g.perf.frame;
  const ticks = sections ? [] : undefined;
  const initialRefresh = g.perf.stats().refreshMs;
  const leanStart = sections && g.lean?.stats();
  const tiles = sections && g.props?.tileStats;
  const streaming = tiles && g.world?.propsPending ? { built: tiles.built, initial: tiles.queued(), nearSamples: 0, pendingNear: 0 } : undefined;
  const worldStart = streaming && g.world.stats();
  if (streaming) streaming.lowDetailFrames = 0;
  // Match full-detail tile sets before comparing streaming bursts. A small
  // steering change can move the last tile across the triangle budget.
  const detailTiles = buffers && streaming ? new Set() : null;
  if (detailTiles) streaming.detail = [];
  // A failed tick, a different camera, and a stalled WebView all look like
  // a gap when counting only completed draws. Keep independent counts.
  const events = { ticks: 0, errors: 0, samples: [], maxGap: 0 };
  let lastTick;
  const recordError = e => {
    events.errors++;
    if (events.samples.length < 3) events.samples.push({
      time: performance.now(), message: String(e.message || e.reason).slice(0, 200),
      stack: String(e.error?.stack || e.reason?.stack || '').slice(0, 400)
    });
  };
  window.addEventListener('error', recordError);
  window.addEventListener('unhandledrejection', recordError);
  let skipped = 0;
  g.perf.frame = function (now) {
    events.ticks++;
    if (lastTick !== undefined) events.maxGap = Math.max(events.maxGap, now - lastTick);
    lastTick = now;
    began = performance.now(); raf = now; if (sections) costs = {};
    poll?.();
    const skip = frame.call(this, now);
    if (skip) skipped++;
    if (ticks) ticks.push(now);
    return skip;
  };
  // The game's frame probe installs its own shadow wrapper before each
  // draw. Leaving a second wrapper between frames makes the two call
  // each other recursively. Time only the synchronous render and restore
  // its entry point before the next animation tick.
  let shadowRender;
  function measureShadow(...args) {
    const t = performance.now();
    try { return shadowRender.apply(this, args); }
    finally { if (costs) costs.shadow = (costs.shadow || 0) + performance.now() - t; }
  }
  r.render = function (scene, camera) {
    const start = performance.now();
    const map = sections && r.shadowMap;
    if (map?.render && map.render !== measureShadow) {
      shadowRender = map.render;
      map.render = measureShadow;
      try { render.call(this, scene, camera); }
      finally { if (map.render === measureShadow) map.render = shadowRender; }
    } else render.call(this, scene, camera);
    if (scene !== g.scene || camera !== g.camera) return;
    const prev = frames[frames.length - 1];
    const renderMs = performance.now() - start;
    // Faster streaming is only useful if the car stays on full-detail
    // tiles. Count even single-frame misses while crossing a tile edge.
    if (streaming && g.world.detailAt(g.car.x, g.car.z) !== 2) streaming.lowDetailFrames++;
    if (streaming && frames.length % 15 === 0) {
      streaming.nearSamples++;
      if (detailTiles) {
        for (const tile of g.world.tiles.values()) {
          if (tile.lod !== 2 || detailTiles.has(tile.id)) continue;
          detailTiles.add(tile.id);
          streaming.detail.push([tile.id, frames.length]);
        }
      }
      if (g.world.propsPending(g.car.x, g.car.z)) streaming.pendingNear++;
    }
    // Read diagnostic counters only after an expensive frame. The world
    // retains task steps over 6 ms, including work during the load screen.
    let task;
    if (costs?.world > 6) {
      const slow = g.world.stats().slow?.at(-1);
      if (slow && slow !== lastSlow && Math.abs(slow[0] - costs.world) < 3) task = slow;
      lastSlow = slow;
    }
    const programs = r.info.programs;
    const added = sections && programs.length > programCount ? programs.slice(programCount).map(p => p.name || p.cacheKey?.slice(0, 120)) : undefined;
    programCount = programs.length;
    frames.push({ start, began, raf, costs, task, added, gap: prev ? start - prev.start : 0, render: renderMs,
      calls: r.info.render.calls, triangles: r.info.render.triangles, x: Math.round(g.car.x), z: Math.round(g.car.z) });
    checkpoint?.();
  };
  try { await new Promise(resolve => setTimeout(resolve, seconds * 1000)); }
  finally {
    window.removeEventListener('error', recordError);
    window.removeEventListener('unhandledrejection', recordError);
    r.render = render; g.perf.frame = frame; for (const undo of restore.reverse()) undo(); }
  if (frames.length < 2) throw Error('Insufficient main camera frames');
  // A long interval between render starts can be a late animation tick,
  // simulation work before the draw, or a slow previous draw. Compare
  // the timestamps already captured in the loop after recording ends.
  // A slow draw can miss a submission deadline even with regular render
  // starts. Keep both frames so these stalls survive summary filtering.
  const late = sections ? [] : undefined;
  const cadence = {};
  for (const key of ['raf', 'submitted', 'cpu']) {
    const samples = [];
    for (let i = 1; i < frames.length; i++) {
      const f = frames[i], prev = frames[i - 1];
      const ms = key === 'raf' ? f.raf - prev.raf : key === 'cpu' ? f.start + f.render - f.began :
        (f.start + f.render) - (prev.start + prev.render);
      if (late && key === 'submitted' && ms > 25) {
        late.push({ interval: ms, animation: f.raf - prev.raf, previous: prev, current: f });
      }
      samples.push(ms);
    }
    samples.sort((a, b) => a - b);
    cadence[key] = { p99: +samples[Math.ceil(samples.length * .99) - 1].toFixed(2),
      max: +samples.at(-1).toFixed(2), over25: samples.filter(ms => ms > 25).length };
  }
  const gaps = frames.slice(1).sort((a, b) => a.gap - b.gap);
  const pct = p => +gaps[Math.ceil(gaps.length * p) - 1].gap.toFixed(2);
  const avg = key => +(frames.reduce((sum, f) => sum + f[key], 0) / frames.length).toFixed(2);
  const leanEnd = leanStart && g.lean.stats();
  const count = leanEnd && leanEnd.fr - leanStart.fr;
  const culling = count > 0 ? { frames: count, fanMs: (leanEnd.fanT - leanStart.fanT) / count,
    leafMs: (leanEnd.leafT - leanStart.leafT) / count } : undefined;
  if (streaming) {
    const worldEnd = g.world.stats();
    streaming.fetched = worldEnd.fetched - worldStart.fetched;
    streaming.errors = worldEnd.errors - worldStart.errors;
    streaming.built = tiles.built - streaming.built;
    streaming.final = tiles.queued();
    if (leanEnd) streaming.rebuilds = leanEnd.rebuilds - leanStart.rebuilds;
  }
  const probe = checkpoint ? {
    polled: frames.filter(f => f.ready !== undefined).length,
    failed: frames.filter(f => f.pollFailed).length,
    unsignaled: frames.filter(f => f.ready === false).length,
    lateTasks: frames.filter(f => f.taskAt - f.start - f.render > 8).length,
    costlyPolls: frames.filter(f => f.pollMs > 1).length,
  } : undefined;
  // The first frame has no preceding interval, so it is absent from cadence.
  const first = sections ? { loopMs: frames[0].start + frames[0].render - frames[0].began,
    renderMs: frames[0].render, costs: frames[0].costs } : undefined;
  return { events, culling, streaming, probe, first, hud: document.querySelector('#framecheck')?.textContent, frames: frames.length, fps: +(1000 * gaps.length / (frames.at(-1).start - frames[0].start)).toFixed(2),
    cadence, p50: pct(.5), p95: pct(.95), p99: pct(.99), max: pct(1), over25: gaps.filter(f => f.gap > 25).length,
    over50: gaps.filter(f => f.gap > 50).length, render: avg('render'), calls: avg('calls'), triangles: avg('triangles'),
    // Compact rows keep long drives within WebKit's message limit.
    buffers, updates, textures, transfers: uploads ? frames.map(f => [f.render, f.costs?.newBytes || 0, f.costs?.changed || 0, f.costs?.buffers || 0, f.costs?.uploadMs || 0, f.costs?.textureMs || 0, f.costs?.prepare || 0, f.costs?.shadow || 0, f.x, f.z]) : undefined,
    refresh: { initial: initialRefresh, final: g.perf.stats().refreshMs, skipped }, ticks,
    reads, links, glLinks, late,
    concert: concert && { start: concert, end: window.__dancehall.state() },
    busy: sections ? frames.filter(f => f.start - f.began >= 8 || f.render >= 10 || f.gap > 25) : undefined,
    worst: gaps.slice(-8).reverse().map(f => ({ ...f, previous: frames[frames.indexOf(f) - 1] })) };
};
