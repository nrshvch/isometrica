import { test } from "vitest";
import { Rows } from "./index.js";

var N = 10000,
  row = [1, 2, 3, 4],
  out = [0, 0, 0, 0];

test("Rows beside a Map of arrays", async function ({ bench }) {
  var rows = Rows(Int16Array, 4),
    map = new Map(),
    none = Rows(Int16Array, 4);

  for (var i = 0; i < N; i++) {
    rows.set(i * 65, row);
    map.set(i * 65, row.slice());
  }

  var over = Rows(Int16Array, 4, rows);

  await bench.compare(
    bench("Rows, 10k keys set", function () {
      for (var i = 0; i < N; i++) rows.set(i * 65, row);
    }),
    bench("Map, 10k keys set", function () {
      for (var i = 0; i < N; i++) map.set(i * 65, row.slice());
    }),
    bench("Rows, 10k keys read", function () {
      for (var i = 0; i < N; i++) rows.read(i * 65, out);
    }),
    bench("Rows over Rows, 10k keys read", function () {
      for (var i = 0; i < N; i++) over.read(i * 65, out);
    }),
    bench("Map, 10k keys read", function () {
      for (var i = 0; i < N; i++) out = map.get(i * 65);
    }),
    bench("Rows with none, 10k keys read", function () {
      for (var i = 0; i < N; i++) none.read(i * 65, out);
    }),
  );
});
