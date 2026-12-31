/**
 * The building looked at, for what can be done to it over the buttons along
 * the bottom (world/WorldHud): either view's (play.js inspecting on 2D,
 * isometrica-view view/tools on 3D).
 */
import Replacement from "isometrica/core/replacement";
import { store } from "./store";

export function inspected(building) {
  store.setState({
    inspected:
      building && Replacement.replaceable(building)
        ? { tile: building.tile, code: building.buildingCode }
        : null,
  });
}
