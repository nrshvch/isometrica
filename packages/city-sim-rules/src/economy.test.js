/**
 * The economy as it is handed to a world: all a world asks of its rules, by the
 * least one goes on (isometrica fixtures/freerules), and nothing it does not.
 */
import { expect, it } from "vitest";
import Terrain from "isometrica/core/terrain";
import FREE from "isometrica/fixtures/freerules";
import { founded, newWorld } from "../fixtures/play";
import rules from "./economy";

it("has every call the world makes, and no other", function () {
  var city = founded(newWorld(), Terrain.convertToIndex(48 * 600, 48 * 700)),
    asked = FREE.open(),
    has = rules.open(city);

  expect(Object.keys(rules).sort()).toEqual(Object.keys(FREE).sort());
  expect(Object.keys(rules.prices).sort()).toEqual(
    Object.keys(FREE.prices).sort(),
  );
  expect(Object.keys(has).sort()).toEqual(Object.keys(asked).sort());
  for (var service in asked)
    for (var call in asked[service])
      expect(typeof has[service][call], service + "." + call).toBe("function");
});
