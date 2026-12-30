/* global world3d */
// two worlds of one city: what the page has at the city, by host. node diag-server.mjs <repo> <query> [seed]
import path from "node:path";
import { pathToFileURL } from "node:url";
const { launch, seeded } = await import(
  pathToFileURL(
    path.resolve(process.argv[2], "packages/isometrica/tools/world/page.mjs"),
  ).href
);
const b = await launch(),
  p = await (
    await b.newContext({ viewport: { width: 800, height: 600 } })
  ).newPage();
p.on("pageerror", (e) => console.log("pageerror", e.message));
await p.addInitScript(seeded(+(process.argv[4] || 9)));
await p.goto("http://localhost:8787/?debug=off" + process.argv[3]);
await p.waitForFunction(
  "window.world3d && world3d.core && world3d.core.cities.getCities()[0]",
  null,
  { timeout: 120000 },
);
await p.waitForTimeout(5000);
console.log(
  process.argv[3],
  await p.evaluate(async function () {
    const w = world3d,
      c = w.core,
      T = c.terrain.constructor,
      city = c.cities.getCities()[0],
      t = city.tile(),
      x = T.extractX(t),
      y = T.extractY(t);
    const n = { taken: 0, sea1: 0, scenery: 0, free: 0 };
    let first = -1;
    for (let r = 4; r < 40; r++)
      for (let dx = -r; dx <= r; dx++) {
        const k = T.convertToIndex(x + dx, y + r);
        if (c.buildingService.get(k)) n.taken++;
        else if (c.terrain.getTerrainType(x + dx, y + r) === 1) n.sea1++;
        else if (c.envService.hasScenery(k)) n.scenery++;
        else {
          n.free++;
          if (first < 0) first = k;
        }
      }
    const out = {
      city: [x, y],
      n,
      first,
      height: c.terrain.getGridPointHeight
        ? c.terrain.getGridPointHeight(t)
        : null,
      buildings: c.buildingService.getBuildings ? undefined : undefined,
    };
    // roads asked of the world, wherever the page says free grass (its own rule), and what came of each
    const answers = {};
    let asked = 0;
    for (let r = 4; r < 40 && asked < 12; r += 1)
      for (let dx = -r; dx <= r && asked < 12; dx += 3) {
        const k = T.convertToIndex(x + dx, y + r);
        if (
          c.buildingService.get(k) ||
          c.envService.hasScenery(k) ||
          c.terrain.getTerrainType(x + dx, y + r) === 0
        )
          continue;
        asked++;
        await new Promise((res) => {
          const q = setTimeout(() => {
            answers.none = (answers.none || 0) + 1;
            res();
          }, 4000);
          w.host.command(
            { type: "build", code: 4, tile: k, rotation: 0 },
            (a) => {
              clearTimeout(q);
              const s =
                (c.buildingService.get(k) ? "built " : "not built ") +
                JSON.stringify(
                  a && a.error !== undefined ? { error: a.error } : typeof a,
                ).slice(0, 80);
              answers[s] = (answers[s] || 0) + 1;
              res();
            },
          );
        });
      }
    await new Promise((r) => setTimeout(r, 6000));
    const m =
      w.host.mirror ||
      (w.host.client && w.host.client.copies.get(w.host.home).mirror);
    out.diverged = m ? m.diverged : "no mirror";
    out.asked = asked;
    out.answers = answers;
    return JSON.stringify(out);
  }),
);
await b.close();
