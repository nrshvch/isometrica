/**
 * Round 07 - where a city starts, as the game's startSpot
 * (src/terragen/index.js) over any Earth, with the options' rule: o.near -
 * water (the sea, or a river or lake: earth.water) within that many tiles,
 * not under the town itself (o.clear tiles dry round the spot); o.sea -
 * the sea only (a harbour town).
 */
import D from "shared/detmath";
import Climate from "../../../src/core/climate.js";

export function startSpotOf(earth, random, o = {}) {
  var best = null,
    wet = (x, y) =>
      earth.height(x, y) <= 0 ||
      (!o.sea && earth.water && earth.water(x + 0.5, y + 0.5));

  for (var i = 0; i < 4000; i++) {
    var a = random() * Math.PI * 2,
      r = 4500 + random() * 16000,
      x = Math.round(32768 + D.cos(a) * r),
      y = Math.round(32768 - Math.abs(D.sin(a)) * r),
      h = earth.height(x, y);

    if (y > 30768) continue;
    if (h < 2 || h > 30) continue;
    if (Climate.zoneAt(x, y).id !== "temperate") continue;

    //the game's: the land round it low, not a sliver between two seas -
    //at o.ring tiles (120 in the game; a harbour town wants it nearer)
    var ok = 0,
      R = o.ring ?? 120;

    for (var k = 0; k < 8; k++) {
      var hk = earth.height(
        x + Math.round(D.cos((k * Math.PI) / 4) * R),
        y + Math.round(D.sin((k * Math.PI) / 4) * R),
      );

      if (hk > 0 && hk < 40) ok++;
    }
    if (ok < (o.ringOk ?? 5)) continue;

    if (o.near) {
      if (!nearWater(x, y)) continue;
      return [x, y];
    }
    if (ok >= 7) return [x, y];
    if (best === null) best = [x, y];
  }

  return best || [32768, 27000];

  //water within o.near tiles (16 directions, every 4 tiles out), none
  //within o.clear
  function nearWater(x, y) {
    var clear = o.clear ?? 6;

    for (var k = 0; k < 16; k++) {
      var dx = D.cos((k * Math.PI) / 8),
        dy = D.sin((k * Math.PI) / 8);

      if (wet(Math.round(x + dx * clear), Math.round(y + dy * clear)))
        return false;
    }
    for (var s = clear + 4; s <= o.near; s += 4)
      for (k = 0; k < 16; k++)
        if (
          wet(
            Math.round(x + D.cos((k * Math.PI) / 8) * s),
            Math.round(y + D.sin((k * Math.PI) / 8) * s),
          )
        )
          return true;
    return false;
  }
}
