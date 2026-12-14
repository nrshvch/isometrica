/**
 * Finds a spot of each landform in a source that exports probe(x, y)
 * (round 02 world.mjs landforms): land, the landform strong, walls there,
 * near the middle. Usage: node terrain/tools/find.mjs <abs path of source>
 */
//find one spot per landform: land, the landform strong, the most wall there
const m = await import(process.argv[2]);
const src = m.default,
  probe = m.probe;
let best = {};
let seed = 7;
const rand = () =>
  (seed = (Math.imul(seed, 1103515245) + 12345) >>> 0) / 4294967296;
for (let t = 0; t < 120000; t++) {
  const x = Math.floor(rand() * 60000) + 2768,
    y = Math.floor(rand() * 60000) + 2768;
  const h = src.height(x, y);
  if (h <= 0) continue;
  const p = probe(x, y);
  const kinds = {
    massif: p.massif > 0.3,
    escarp: Math.abs(p.escarp - 0.245) < 0.01 && p.massif < 0.05,
    mesa: p.mesa > 0.3 && p.massif < 0.05,
    cliff: p.cliff > 0.4 && p.massif < 0.05,
  };
  let wall = 0;
  for (let k = -8; k <= 8; k += 4)
    wall = Math.max(
      wall,
      Math.abs(src.height(x + k, y) - src.height(x + k + 1, y)),
      Math.abs(src.height(x, y + k) - src.height(x, y + k + 1)),
    );
  // sea cliffs: want sea nearby
  if (kinds.cliff) {
    let sea = false;
    for (let k = -40; k <= 40; k += 10)
      if (src.height(x + k, y) <= 0 || src.height(x, y + k) <= 0) sea = true;
    if (!sea) kinds.cliff = false;
  }
  for (const k in kinds) {
    const sc = Math.min(wall, 30) - Math.hypot(x - 32768, y - 32768) / 1500;
    if (kinds[k] && wall >= 6 && (!best[k] || sc > best[k].sc))
      best[k] = { x, y, wall, h, sc };
  }
}
console.log(JSON.stringify(best));
