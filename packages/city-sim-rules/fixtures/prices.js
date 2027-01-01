/**
 * What the economy comes to, by value: src/prices.test.js asks it of a city.
 * Changed and meant to be: the failed test says what to write here.
 */

//a code and its name -> what it costs to put up (a road by what it is laid
//in), to clear away and to replace with another of it; money a tick, all its
//people there: made, upkeep, tax a resident; who it has room for, `jobless`
//those who move in with no job; each upgrade's price from the level it is put
//up at, and at levels 1, 5 and 10 what it makes, its beds and its jobs
export var PRICES = {
  "0 oak": "cost 200, clearing 250",
  "1 beech": "cost 200, clearing 250",
  "3 town hall": "cost 0, clearing 250, replaced 250, upkeep 40, jobs 4",
  "4 road":
    "cost 1000, cost in gravel 500, cost in cobble 700, cost in asphalt 1000, clearing 250",
  "10 water tower": "cost 2500, clearing 250, replaced 2750, upkeep 50",
  "11 pump station": "cost 12000, clearing 1000, replaced 13000, upkeep 200",
  "28 tree": "cost 200, clearing 250",
  "31 rubble": "cost 0, clearing 250",
  "120 2-storey tower":
    "cost 15000, clearing 250, replaced 15250, beds 11, tax 10, upgrades 7500 15000 30000 60000 120000 240000 480000 960000 1920000, at1and5and10 0,11,0 0,33,0 0,61,0",
  "130 3-storey tower":
    "cost 15000, clearing 250, replaced 15250, beds 11, tax 10, upgrades 7500 15000 30000 60000 120000 240000 480000 960000, at1and5and10 0,7,0 0,22,0 0,40,0",
  "140 4-storey tower":
    "cost 15000, clearing 250, replaced 15250, beds 11, tax 10, upgrades 7500 15000 30000 60000 120000 240000 480000, at1and5and10 0,6,0 0,17,0 0,30,0",
  "220 2-storey tower with a yard":
    "cost 32000, clearing 500, replaced 32500, beds 24, tax 10, upgrades 16000 32000 64000 128000 256000 512000 1024000 2048000 4096000, at1and5and10 0,24,0 0,72,0 0,132,0",
  "230 3-storey tower with a yard":
    "cost 32000, clearing 500, replaced 32500, beds 24, tax 10, upgrades 16000 32000 64000 128000 256000 512000 1024000 2048000, at1and5and10 0,16,0 0,48,0 0,88,0",
  "240 4-storey tower with a yard":
    "cost 32000, clearing 500, replaced 32500, beds 24, tax 10, upgrades 16000 32000 64000 128000 256000 512000 1024000, at1and5and10 0,12,0 0,36,0 0,66,0",
  "320 2-storey block":
    "cost 32000, clearing 500, replaced 32500, beds 24, tax 10, upgrades 16000 32000 64000 128000 256000 512000 1024000 2048000 4096000, at1and5and10 0,24,0 0,72,0 0,132,0",
  "330 3-storey block":
    "cost 32000, clearing 500, replaced 32500, beds 24, tax 10, upgrades 16000 32000 64000 128000 256000 512000 1024000 2048000, at1and5and10 0,16,0 0,48,0 0,88,0",
  "340 4-storey block":
    "cost 32000, clearing 500, replaced 32500, beds 24, tax 10, upgrades 16000 32000 64000 128000 256000 512000 1024000, at1and5and10 0,12,0 0,36,0 0,66,0",
  "420 2-storey block with a yard":
    "cost 72000, clearing 1000, replaced 73000, beds 52, tax 10, upgrades 36000 72000 144000 288000 576000 1152000 2304000 4608000 9216000, at1and5and10 0,52,0 0,156,0 0,286,0",
  "430 3-storey block with a yard":
    "cost 72000, clearing 1000, replaced 73000, beds 52, tax 10, upgrades 36000 72000 144000 288000 576000 1152000 2304000 4608000, at1and5and10 0,35,0 0,104,0 0,191,0",
  "440 4-storey block with a yard":
    "cost 72000, clearing 1000, replaced 73000, beds 52, tax 10, upgrades 36000 72000 144000 288000 576000 1152000 2304000, at1and5and10 0,26,0 0,78,0 0,143,0",
  "520 2-storey long block":
    "cost 52000, clearing 750, replaced 52750, beds 38, tax 10, upgrades 26000 52000 104000 208000 416000 832000 1664000 3328000 6656000, at1and5and10 0,38,0 0,114,0 0,209,0",
  "530 3-storey long block":
    "cost 52000, clearing 750, replaced 52750, beds 38, tax 10, upgrades 26000 52000 104000 208000 416000 832000 1664000 3328000, at1and5and10 0,25,0 0,76,0 0,139,0",
  "540 4-storey long block":
    "cost 52000, clearing 750, replaced 52750, beds 38, tax 10, upgrades 26000 52000 104000 208000 416000 832000 1664000, at1and5and10 0,19,0 0,57,0 0,105,0",
  "620 2-storey long block with a yard":
    "cost 116000, clearing 1500, replaced 117500, beds 82, tax 10, upgrades 58000 116000 232000 464000 928000 1856000 3712000 7424000 14848000, at1and5and10 0,82,0 0,246,0 0,451,0",
  "630 3-storey long block with a yard":
    "cost 116000, clearing 1500, replaced 117500, beds 82, tax 10, upgrades 58000 116000 232000 464000 928000 1856000 3712000 7424000, at1and5and10 0,55,0 0,164,0 0,301,0",
  "640 4-storey long block with a yard":
    "cost 116000, clearing 1500, replaced 117500, beds 82, tax 10, upgrades 58000 116000 232000 464000 928000 1856000 3712000, at1and5and10 0,41,0 0,123,0 0,226,0",
  "720 2-storey tower with a court":
    "cost 52000, clearing 750, replaced 52750, beds 38, tax 10, upgrades 26000 52000 104000 208000 416000 832000 1664000 3328000 6656000, at1and5and10 0,38,0 0,114,0 0,209,0",
  "730 3-storey tower with a court":
    "cost 52000, clearing 750, replaced 52750, beds 38, tax 10, upgrades 26000 52000 104000 208000 416000 832000 1664000 3328000, at1and5and10 0,25,0 0,76,0 0,139,0",
  "740 4-storey tower with a court":
    "cost 52000, clearing 750, replaced 52750, beds 38, tax 10, upgrades 26000 52000 104000 208000 416000 832000 1664000, at1and5and10 0,19,0 0,57,0 0,105,0",
  "820 2-storey block with a court":
    "cost 116000, clearing 1500, replaced 117500, beds 82, tax 10, upgrades 58000 116000 232000 464000 928000 1856000 3712000 7424000 14848000, at1and5and10 0,82,0 0,246,0 0,451,0",
  "830 3-storey block with a court":
    "cost 116000, clearing 1500, replaced 117500, beds 82, tax 10, upgrades 58000 116000 232000 464000 928000 1856000 3712000 7424000, at1and5and10 0,55,0 0,164,0 0,301,0",
  "840 4-storey block with a court":
    "cost 116000, clearing 1500, replaced 117500, beds 82, tax 10, upgrades 58000 116000 232000 464000 928000 1856000 3712000, at1and5and10 0,41,0 0,123,0 0,226,0",
  "1130 3-storey office tower":
    "cost 31000, clearing 500, replaced 31500, made 308, jobs 44, upgrades 15500 31000 62000 124000 248000 496000 992000 1984000, at1and5and10 205.33333333333331,0,29 616,0,88 1129.3333333333333,0,161",
  "1240 4-storey office block":
    "cost 69000, clearing 1000, replaced 70000, made 672, jobs 96, upgrades 34500 69000 138000 276000 552000 1104000 2208000, at1and5and10 336,0,48 1008,0,144 1848,0,264",
  "2126 6-storey office tower with a plaza":
    "cost 50000, clearing 750, replaced 50750, made 490, jobs 70, upgrades 25000 50000 100000 200000 400000, at1and5and10 163.33333333333331,0,23 490,0,70 898.3333333333333,0,128",
  "2204 4-storey office block on the street":
    "cost 31000, clearing 500, replaced 31500, made 308, jobs 44, upgrades 15500 31000 62000 124000 248000 496000 992000, at1and5and10 154,0,22 462,0,66 847,0,121",
  "2226 6-storey office towers":
    "cost 108000, clearing 1500, replaced 109500, made 1050, jobs 150, upgrades 54000 108000 216000 432000 864000, at1and5and10 350,0,50 1050,0,150 1925,0,275",
  "2304 4-storey office row":
    "cost 50000, clearing 750, replaced 50750, made 490, jobs 70, upgrades 25000 50000 100000 200000 400000 800000 1600000, at1and5and10 245,0,35 735,0,105 1347.5,0,193",
  "2315 5-storey office headquarters":
    "cost 108000, clearing 1500, replaced 109500, made 1050, jobs 150, upgrades 54000 108000 216000 432000 864000 1728000, at1and5and10 420,0,60 1260,0,180 2310,0,330",
  "2524 4-storey office tower with a yard beside it":
    "cost 31000, clearing 500, replaced 31500, made 308, jobs 44, upgrades 15500 31000 62000 124000 248000 496000 992000, at1and5and10 154,0,22 462,0,66 847,0,121",
  "2534 4-storey office tower with yards beside it":
    "cost 50000, clearing 750, replaced 50750, made 490, jobs 70, upgrades 25000 50000 100000 200000 400000 800000 1600000, at1and5and10 245,0,35 735,0,105 1347.5,0,193",
  "3011 corner shop":
    "cost 9000, clearing 250, replaced 9250, made 120, jobs 16",
  "3012 shop with parking":
    "cost 19000, clearing 500, replaced 19500, made 260, jobs 34",
  "3022 superstore":
    "cost 81000, clearing 1000, replaced 82000, made 860, jobs 118",
  "3023 shopping centre":
    "cost 126000, clearing 1500, replaced 127500, made 1320, jobs 182",
  "3113 shop with a big car park":
    "cost 30000, clearing 750, replaced 30750, made 400, jobs 52",
  "3121 parade of shops":
    "cost 19000, clearing 500, replaced 19500, made 260, jobs 34",
  "3122 shops with parking":
    "cost 42000, clearing 1000, replaced 43000, made 550, jobs 72",
  "3123 shops with a big car park":
    "cost 66000, clearing 1500, replaced 67500, made 860, jobs 112",
  "3131 row of shops":
    "cost 30000, clearing 750, replaced 30750, made 400, jobs 52",
  "3132 strip of shops":
    "cost 66000, clearing 1500, replaced 67500, made 860, jobs 112",
  "3212 department store":
    "cost 38000, clearing 500, replaced 38500, made 410, jobs 56",
  "3213 department store with parking":
    "cost 59000, clearing 750, replaced 59750, made 630, jobs 86",
  "3221 store on the street":
    "cost 38000, clearing 500, replaced 38500, made 410, jobs 56",
  "3231 big store on the street":
    "cost 59000, clearing 750, replaced 59750, made 630, jobs 86",
  "3232 retail park":
    "cost 126000, clearing 1500, replaced 127500, made 1320, jobs 182",
  "3312 farmers' market":
    "cost 12000, clearing 500, replaced 12500, made 280, jobs 20",
  "3313 deep farmers' market":
    "cost 18500, clearing 750, replaced 19250, made 435, jobs 31",
  "3321 farmers' market on the street":
    "cost 12000, clearing 500, replaced 12500, made 280, jobs 20",
  "3322 market square":
    "cost 25500, clearing 1000, replaced 26500, made 595, jobs 42",
  "3323 market hall":
    "cost 40000, clearing 1500, replaced 41500, made 915, jobs 66",
  "3331 long farmers' market":
    "cost 18500, clearing 750, replaced 19250, made 435, jobs 31",
  "3332 great market":
    "cost 40000, clearing 1500, replaced 41500, made 915, jobs 66",
  "3631 shop with side parking":
    "cost 30000, clearing 750, replaced 30750, made 400, jobs 52",
  "3721 store with side parking":
    "cost 38000, clearing 500, replaced 38500, made 410, jobs 56",
  "4011 village house":
    "cost 1800, clearing 250, replaced 2050, beds 2, tax 20, jobless true",
  "4012 farmstead":
    "cost 4500, clearing 500, replaced 5000, beds 5, tax 20, jobless true",
  "4013 croft":
    "cost 8000, clearing 750, replaced 8750, beds 8, tax 20, jobless true",
  "4021 cottages":
    "cost 4500, clearing 500, replaced 5000, beds 5, tax 20, jobless true",
  "4022 farm":
    "cost 12000, clearing 1000, replaced 13000, beds 11, tax 20, jobless true",
  "4023 long farm":
    "cost 20000, clearing 1500, replaced 21500, beds 17, tax 20, jobless true",
  "4031 hamlet":
    "cost 8000, clearing 750, replaced 8750, beds 8, tax 20, jobless true",
  "4032 wide farm":
    "cost 20000, clearing 1500, replaced 21500, beds 17, tax 20, jobless true",
  "4112 town house": "cost 13000, clearing 500, replaced 13500, beds 8, tax 25",
  "4113 house with long garden":
    "cost 22000, clearing 750, replaced 22750, beds 13, tax 25",
  "4121 bungalow with garage":
    "cost 13000, clearing 500, replaced 13500, beds 8, tax 25",
  "4131 terrace": "cost 22000, clearing 750, replaced 22750, beds 13, tax 25",
  "4222 semi-detached houses":
    "cost 31000, clearing 1000, replaced 32000, beds 18, tax 25",
  "4223 semi-detached with gardens":
    "cost 50000, clearing 1500, replaced 51500, beds 28, tax 25",
  "4232 terrace with gardens":
    "cost 50000, clearing 1500, replaced 51500, beds 28, tax 25",
  "4312 town villa": "cost 30000, clearing 500, replaced 30500, beds 5, tax 75",
  "4313 town villa with garden":
    "cost 50000, clearing 750, replaced 50750, beds 8, tax 75",
  "4321 villa on the street":
    "cost 30000, clearing 500, replaced 30500, beds 5, tax 75",
  "4322 villa with garden":
    "cost 70000, clearing 1000, replaced 71000, beds 11, tax 75",
  "4323 villa with grounds":
    "cost 112000, clearing 1500, replaced 113500, beds 17, tax 75",
  "4331 long villa": "cost 50000, clearing 750, replaced 50750, beds 8, tax 75",
  "4332 grand villa":
    "cost 112000, clearing 1500, replaced 113500, beds 17, tax 75",
  "4333 villa estate":
    "cost 175000, clearing 2250, replaced 177250, beds 26, tax 75",
  "4531 croft along the street":
    "cost 8000, clearing 750, replaced 8750, beds 8, tax 20, jobless true",
  "5011 pocket park": "cost 3000, clearing 250, replaced 3250, upkeep 10",
  "5012 park": "cost 6000, clearing 500, replaced 6500, upkeep 20",
  "5013 long park": "cost 9000, clearing 750, replaced 9750, upkeep 30",
  "5022 town park": "cost 12000, clearing 1000, replaced 13000, upkeep 40",
  "5023 city park": "cost 18000, clearing 1500, replaced 19500, upkeep 60",
  "5033 central park": "cost 27000, clearing 2250, replaced 29250, upkeep 90",
  "6002 oak": "cost 200, clearing 250",
  "6012 beech": "cost 200, clearing 250",
  "6021 ash": "cost 200, clearing 250",
  "6022 ash": "cost 200, clearing 250",
  "6031 alder": "cost 200, clearing 250",
  "6032 alder": "cost 200, clearing 250",
  "6041 birch": "cost 200, clearing 250",
  "6042 birch": "cost 200, clearing 250",
  "6051 pine": "cost 200, clearing 250",
  "6052 pine": "cost 200, clearing 250",
  "6061 spruce": "cost 200, clearing 250",
  "6062 spruce": "cost 200, clearing 250",
  "6071 dead tree": "cost 200, clearing 250",
  "6072 dead tree": "cost 200, clearing 250",
  "6081 stump": "cost 200, clearing 250",
  "6082 stump": "cost 200, clearing 250",
  "6091 fallen tree": "cost 200, clearing 250",
  "6092 fallen tree": "cost 200, clearing 250",
  "6101 fallen trees": "cost 200, clearing 250",
  "6102 fallen trees": "cost 200, clearing 250",
  "6111 snowy spruce": "cost 200, clearing 250",
  "6112 snowy spruce": "cost 200, clearing 250",
  "6121 snowy pine": "cost 200, clearing 250",
  "6122 snowy pine": "cost 200, clearing 250",
  "6131 snowy dead tree": "cost 200, clearing 250",
  "6132 snowy dead tree": "cost 200, clearing 250",
  "6141 snowy stump": "cost 200, clearing 250",
  "6142 snowy stump": "cost 200, clearing 250",
  "6151 snowy fallen tree": "cost 200, clearing 250",
  "6152 snowy fallen tree": "cost 200, clearing 250",
  "6161 snowy fallen trees": "cost 200, clearing 250",
  "6162 snowy fallen trees": "cost 200, clearing 250",
  "6171 dried-out tree": "cost 200, clearing 250",
  "6172 dried-out tree": "cost 200, clearing 250",
  "6181 dry stump": "cost 200, clearing 250",
  "6182 dry stump": "cost 200, clearing 250",
  "6191 dry fallen tree": "cost 200, clearing 250",
  "6192 dry fallen tree": "cost 200, clearing 250",
  "6201 dry fallen trees": "cost 200, clearing 250",
  "6202 dry fallen trees": "cost 200, clearing 250",
  "6211 cactus": "cost 200, clearing 250",
  "6212 cactus": "cost 200, clearing 250",
  "6221 prickly pear": "cost 200, clearing 250",
  "6222 prickly pear": "cost 200, clearing 250",
  "6901 rubble": "cost 0, clearing 250",
  "6902 rubble": "cost 0, clearing 250",
  "6903 rubble": "cost 0, clearing 250",
  "6904 rubble": "cost 0, clearing 250",
  "7012 old town lane":
    "cost 6000, clearing 500, replaced 6500, made 80, jobs 10",
  "7013 old town street":
    "cost 9500, clearing 750, replaced 10250, made 126, jobs 16",
  "7022 old town square":
    "cost 13000, clearing 1000, replaced 14000, made 176, jobs 22",
  "7023 old town quarter":
    "cost 20000, clearing 1500, replaced 21500, made 270, jobs 34",
  "7033 old town centre":
    "cost 31000, clearing 2250, replaced 33250, made 414, jobs 52",
  "8020 2-storey tower with a yard beside it":
    "cost 32000, clearing 500, replaced 32500, beds 24, tax 10, upgrades 16000 32000 64000 128000 256000 512000 1024000 2048000 4096000, at1and5and10 0,24,0 0,72,0 0,132,0",
  "8030 3-storey tower with a yard beside it":
    "cost 32000, clearing 500, replaced 32500, beds 24, tax 10, upgrades 16000 32000 64000 128000 256000 512000 1024000 2048000, at1and5and10 0,16,0 0,48,0 0,88,0",
  "8040 4-storey tower with a yard beside it":
    "cost 32000, clearing 500, replaced 32500, beds 24, tax 10, upgrades 16000 32000 64000 128000 256000 512000 1024000, at1and5and10 0,12,0 0,36,0 0,66,0",
  "8120 2-storey tower with yards beside it":
    "cost 52000, clearing 750, replaced 52750, beds 38, tax 10, upgrades 26000 52000 104000 208000 416000 832000 1664000 3328000 6656000, at1and5and10 0,38,0 0,114,0 0,209,0",
  "8130 3-storey tower with yards beside it":
    "cost 52000, clearing 750, replaced 52750, beds 38, tax 10, upgrades 26000 52000 104000 208000 416000 832000 1664000 3328000, at1and5and10 0,25,0 0,76,0 0,139,0",
  "8140 4-storey tower with yards beside it":
    "cost 52000, clearing 750, replaced 52750, beds 38, tax 10, upgrades 26000 52000 104000 208000 416000 832000 1664000, at1and5and10 0,19,0 0,57,0 0,105,0",
  "9011 town square": "cost 1200, clearing 250, replaced 1450, upkeep 3",
  "9112 church": "cost 15000, clearing 500, replaced 15500, upkeep 25, jobs 2",
  "9212 town hall":
    "cost 30000, clearing 500, replaced 30500, upkeep 60, jobs 14",
  "9221 town hall along the street":
    "cost 30000, clearing 500, replaced 30500, upkeep 60, jobs 14",
  "9322 firehouse":
    "cost 20000, clearing 1000, replaced 21000, upkeep 50, jobs 10",
};

//the rest: what is paid; foundingWithin what each of eight would, and its error
export var OTHER = {
  start: {
    money: 100000,
  },
  foundingWithin:
    "31000:0 31000:0 31000:0 31000:3 31000:3 31000:3 31000:3 31000:3",
  paving: [500, 700, 1000],
  raised: 90000,
  dug: 5000,
  filled: 5000,
  outOfTheSea: 540000,
  deeper: 90000,
  amongTrees: 12500,
  amongTreesShort: 0,
  amongTreesPaid: 12500,
  tree: 250,
};

//a house of 31000, money a tick at 0, 10, 11, 35, 60, 61 and 200 years
export var MAINTENANCE = [
  0, 0, 0.4246575342465754, 10.616438356164384, 21.232876712328768,
  21.232876712328768, 21.232876712328768,
];
