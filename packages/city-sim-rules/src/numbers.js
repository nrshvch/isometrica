/**
 * What the game's economy goes by, in numbers: money for everything there is to
 * put up, what each makes, costs to keep and is paid by who lives in it; the
 * ground; a road by what it is laid in; an upgrade. What a building holds - its
 * beds, its jobs - is the world's (isometrica data/). Read by code in prices.js;
 * what they come to in the game is held by value (fixtures/prices.js).
 */

/**
 * By code: cost, money to put it up; made, a tick with all its people at work;
 * keep, a tick; tax, a tick for each who lives in it. What is not there is
 * nothing. A variant (a tree, a heap of rubble) goes by its type's.
 */
export var BUILDINGS = {
  //the first town hall, only in the saves of before there were others: it came
  //with the city, and keeping it is a flat sum, which the taxes of a single
  //house just cover: the second one starts earning
  3: { keep: 40 }, //town hall
  //in asphalt, the others a share of it (ROADS); nothing to keep up: a lane out
  //to a farm costs what it costs to lay and no more
  4: { cost: 1000 }, //road
  //a pump station waters three times as far as a tower, at four times its keep
  10: { cost: 2500, keep: 50 }, //water tower 1x1
  11: { cost: 12000, keep: 200 }, //pump station 2x2
  //a sapling costs a little less than felling a grown tree (GROUND clearTile)
  28: { cost: 200 }, //tree
  31: {}, //rubble

  //flats: a block's cost goes by how many tiles it covers, however high it goes up
  //and whatever is round it - the more ground, the more flats on every tile of it,
  //for a little more a head. Their people's work is what the treasury gets out of
  //them, not their taxes
  //   tiles  heads    cost   heads  cost
  //                          /tile  /head
  //     1      11    15000    11    1364
  //     2      24    32000    12    1333
  //     3      38    52000    12.7  1368
  //     4      52    72000    13    1385
  //     6      82   116000    13.7  1415
  120: { cost: 15000, tax: 10 }, //2-storey tower
  130: { cost: 15000, tax: 10 }, //3-storey tower
  140: { cost: 15000, tax: 10 }, //4-storey tower
  220: { cost: 32000, tax: 10 }, //2-storey tower with a yard
  230: { cost: 32000, tax: 10 }, //3-storey tower with a yard
  240: { cost: 32000, tax: 10 }, //4-storey tower with a yard
  320: { cost: 32000, tax: 10 }, //2-storey block
  330: { cost: 32000, tax: 10 }, //3-storey block
  340: { cost: 32000, tax: 10 }, //4-storey block
  420: { cost: 72000, tax: 10 }, //2-storey block with a yard
  430: { cost: 72000, tax: 10 }, //3-storey block with a yard
  440: { cost: 72000, tax: 10 }, //4-storey block with a yard
  520: { cost: 52000, tax: 10 }, //2-storey long block
  530: { cost: 52000, tax: 10 }, //3-storey long block
  540: { cost: 52000, tax: 10 }, //4-storey long block
  620: { cost: 116000, tax: 10 }, //2-storey long block with a yard
  630: { cost: 116000, tax: 10 }, //3-storey long block with a yard
  640: { cost: 116000, tax: 10 }, //4-storey long block with a yard
  720: { cost: 52000, tax: 10 }, //2-storey tower with a court
  730: { cost: 52000, tax: 10 }, //3-storey tower with a court
  740: { cost: 52000, tax: 10 }, //4-storey tower with a court
  820: { cost: 116000, tax: 10 }, //2-storey block with a court
  830: { cost: 116000, tax: 10 }, //3-storey block with a court
  840: { cost: 116000, tax: 10 }, //4-storey block with a court
  8020: { cost: 32000, tax: 10 }, //2-storey tower with a yard beside it
  8030: { cost: 32000, tax: 10 }, //3-storey tower with a yard beside it
  8040: { cost: 32000, tax: 10 }, //4-storey tower with a yard beside it
  8120: { cost: 52000, tax: 10 }, //2-storey tower with yards beside it
  8130: { cost: 52000, tax: 10 }, //3-storey tower with yards beside it
  8140: { cost: 52000, tax: 10 }, //4-storey tower with yards beside it

  //offices: 7 money a job, and the more ground, the more jobs on every tile of it,
  //for a little more a job
  //   tiles  jobs    cost   money   payback
  //                         /tile
  //     2     44    31000    154      101
  //     3     70    50000    163      102
  //     4     96    69000    168      103
  //     6    150   108000    175      103
  1130: { cost: 31000, made: 308 }, //3-storey office tower
  1240: { cost: 69000, made: 672 }, //4-storey office block
  2126: { cost: 50000, made: 490 }, //6-storey office tower with a plaza
  2204: { cost: 31000, made: 308 }, //4-storey office block on the street
  2226: { cost: 108000, made: 1050 }, //6-storey office towers
  2304: { cost: 50000, made: 490 }, //4-storey office row
  2315: { cost: 108000, made: 1050 }, //5-storey office headquarters
  2524: { cost: 31000, made: 308 }, //4-storey office tower with a yard beside it
  2534: { cost: 50000, made: 490 }, //4-storey office tower with yards beside it

  //shops, by their tier and tiles: small ones
  3011: { cost: 9000, made: 120 }, //corner shop 1x1
  3012: { cost: 19000, made: 260 }, //shop with parking 1x2
  3113: { cost: 30000, made: 400 }, //shop with a big car park 1x3
  3121: { cost: 19000, made: 260 }, //parade of shops 2x1
  3122: { cost: 42000, made: 550 }, //shops with parking 2x2
  3123: { cost: 66000, made: 860 }, //shops with a big car park 2x3
  3131: { cost: 30000, made: 400 }, //row of shops 3x1
  3132: { cost: 66000, made: 860 }, //strip of shops 3x2
  3631: { cost: 30000, made: 400 }, //shop with side parking 3x1
  //stores
  3022: { cost: 81000, made: 860 }, //superstore 2x2
  3023: { cost: 126000, made: 1320 }, //shopping centre 2x3
  3212: { cost: 38000, made: 410 }, //department store 1x2
  3213: { cost: 59000, made: 630 }, //department store with parking 1x3
  3221: { cost: 38000, made: 410 }, //store on the street 2x1
  3231: { cost: 59000, made: 630 }, //big store on the street 3x1
  3232: { cost: 126000, made: 1320 }, //retail park 3x2
  3721: { cost: 38000, made: 410 }, //store with side parking 2x1
  //and markets
  3312: { cost: 12000, made: 280 }, //farmers' market 1x2
  3313: { cost: 18500, made: 435 }, //deep farmers' market 1x3
  3321: { cost: 12000, made: 280 }, //farmers' market on the street 2x1
  3322: { cost: 25500, made: 595 }, //market square 2x2
  3323: { cost: 40000, made: 915 }, //market hall 2x3
  3331: { cost: 18500, made: 435 }, //long farmers' market 3x1
  3332: { cost: 40000, made: 915 }, //great market 3x2

  //the old town
  7012: { cost: 6000, made: 80 }, //old town lane 1x2
  7013: { cost: 9500, made: 126 }, //old town street 1x3
  7022: { cost: 13000, made: 176 }, //old town square 2x2
  7023: { cost: 20000, made: 270 }, //old town quarter 2x3
  7033: { cost: 31000, made: 414 }, //old town centre 3x3

  //houses, by their tier and tiles: they earn nothing by standing there, it is the
  //people in them who pay - more a head in a house of their own than in a block of
  //flats. At around 750 to 1800 money a head one earns itself back in 40 to 90
  //ticks once it fills up (a block, dense as it is, takes 150). A village's
  4011: { cost: 1800, tax: 20 }, //village house 1x1
  4012: { cost: 4500, tax: 20 }, //farmstead 1x2
  4013: { cost: 8000, tax: 20 }, //croft 1x3
  4021: { cost: 4500, tax: 20 }, //cottages 2x1
  4022: { cost: 12000, tax: 20 }, //farm 2x2
  4023: { cost: 20000, tax: 20 }, //long farm 2x3
  4031: { cost: 8000, tax: 20 }, //hamlet 3x1
  4032: { cost: 20000, tax: 20 }, //wide farm 3x2
  4531: { cost: 8000, tax: 20 }, //croft along the street 3x1
  //houses in town
  4112: { cost: 13000, tax: 25 }, //town house 1x2
  4113: { cost: 22000, tax: 25 }, //house with long garden 1x3
  4121: { cost: 13000, tax: 25 }, //bungalow with garage 2x1
  4131: { cost: 22000, tax: 25 }, //terrace 3x1
  4222: { cost: 31000, tax: 25 }, //semi-detached houses 2x2
  4223: { cost: 50000, tax: 25 }, //semi-detached with gardens 2x3
  4232: { cost: 50000, tax: 25 }, //terrace with gardens 3x2
  //and villas
  4312: { cost: 30000, tax: 75 }, //town villa 1x2
  4313: { cost: 50000, tax: 75 }, //town villa with garden 1x3
  4321: { cost: 30000, tax: 75 }, //villa on the street 2x1
  4322: { cost: 70000, tax: 75 }, //villa with garden 2x2
  4323: { cost: 112000, tax: 75 }, //villa with grounds 2x3
  4331: { cost: 50000, tax: 75 }, //long villa 3x1
  4332: { cost: 112000, tax: 75 }, //grand villa 3x2
  4333: { cost: 175000, tax: 75 }, //villa estate 3x3

  //parks, and the town's own
  5011: { cost: 3000, keep: 10 }, //pocket park 1x1
  5012: { cost: 6000, keep: 20 }, //park 1x2
  5013: { cost: 9000, keep: 30 }, //long park 1x3
  5022: { cost: 12000, keep: 40 }, //town park 2x2
  5023: { cost: 18000, keep: 60 }, //city park 2x3
  5033: { cost: 27000, keep: 90 }, //central park 3x3
  9011: { cost: 1200, keep: 3 }, //town square 1x1
  9112: { cost: 15000, keep: 25 }, //church 1x2
  9212: { cost: 30000, keep: 60 }, //town hall 1x2
  9221: { cost: 30000, keep: 60 }, //town hall along the street 2x1
  9322: { cost: 20000, keep: 50 }, //firehouse 2x2
};

/** A tick for each who lives in a house whose row says no other. */
export var TAX = 20;

/** The ground, money a tile. */
export var GROUND = {
  //to take one tile's worth of anything off the map, whether that is a
  //bulldozed tile or a tree or rock a construction site has to make way for
  clearTile: 250,
  //a block of rock dug out, or put back (isometrica core/hollows)
  digTile: 5000,
  //to raise, lower or flatten one tile of land, counting every tile the ground
  //moves under - any tree or rock on it is cleared on top of that, at clearTile
  terraformTile: 10000,
  //times more, to raise the bottom of the sea
  terraformWater: 10,
};

/**
 * What a road of each kind costs to lay, a share of asphalt's: gravel the least,
 * then cobbles - none of them anything to keep.
 */
export var ROADS = { gravel: 0.5, cobble: 0.7, asphalt: 1 };

/**
 * An upgrade of a block: the first costs so much of what the block cost to put
 * up, each after it so many times the one before.
 */
export var UPGRADE = { first: 0.5, grows: 2 };
