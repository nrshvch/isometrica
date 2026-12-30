/**
 * A building's fire as something to fight: a view of what the building
 * keeps of it (Building fire, health) - when it started, how much of the
 * building is left - and the one way to put it out (fight), whoever fights
 * it: a fire engine's crew (core/responders), a fire helicopter, firemen.
 * Skill buildings, coming-down.md (Fire).
 */
import Building from "./building";
import BuildingState from "./buildingstate";
import ErrorCode from "./errorcode";

//how sound what burns has to be still, 0..100 (Building getHealth), for a
//fire fought to be put out: under it, too late - it burns down
var SAVE_FROM = 50;

function Fire(building) {
  this.building = building;
}

Fire.SAVE_FROM = SAVE_FROM;

/**
 * The fire of a building - burning, or what is left of it burning on - or
 * null for none.
 *
 * @param building {Building}
 * @param now {number} the game's time, ms
 * @returns {Fire|null}
 */
Fire.of = function (building, now) {
  if (!alight(building, now)) return null;

  return building._fireView || (building._fireView = new Fire(building));
};

//whether a building is on fire still - burning, or what is left of it
//(Building BURNS, REMAINS) - not smouldering, nor being demolished
function alight(building, now) {
  return (
    building !== null &&
    building !== undefined &&
    typeof building.fire === "number" &&
    !building.demolishing &&
    now >= building.fire &&
    now - building.fire < Building.REMAINS
  );
}

Fire.alight = alight;

//when it started, of the game's time, ms
Fire.prototype.startedAt = function () {
  return this.building.fire;
};

//whether the building burns still - not burnt down
Fire.prototype.burning = function () {
  return this.building.getState() === BuildingState.burning;
};

//how sound the building is now, 0..100 (Building getHealth)
Fire.prototype.health = function (now) {
  return this.building.getHealth(now);
};

//whether it can still be put out
Fire.prototype.inTime = function (now) {
  return this.burning() && this.health(now) >= SAVE_FROM;
};

/**
 * Fought, by whatever fights fires: put out if it is in time - the
 * building stands again as sound as the fire left it - or not.
 *
 * @param now {number} the game's time, ms
 * @returns {number} ErrorCode: NONE put out, TOO_LATE it burns down,
 *          NOT_BURNING nothing burns there now
 */
Fire.prototype.fight = function (now) {
  if (!this.burning() || this.building.demolishing)
    return ErrorCode.NOT_BURNING;
  if (!this.inTime(now)) return ErrorCode.TOO_LATE;

  this.building.putOut(now);

  return ErrorCode.NONE;
};

export default Fire;
