/**
 * What goes along the bottom: the bar of buttons, the card of what to do or
 * of the building looked at, and a new release ready.
 * See city-sim/.claude/skills/ui/screens.md (Bottom).
 */
import { useEffect, useState } from "react";
import Events from "events";
import Data from "isometrica/data/buildings";
import BuildingClassCode from "isometrica/data/classcode";
import Replacement from "isometrica/core/replacement";
import { describe } from "isometrica/view/worth";
import Numeral from "numeral";
import { displayName } from "../catalogue/buildings";
import { BarButton, Container, Icon, cx } from "../kit";
import {
  demolish,
  explode,
  fireUp,
  getClient,
  goReplace,
  upgrade,
} from "../session";
import { useGame } from "../store";
import UpdateReady from "./UpdateReady";

//what a button says under it, when what puts it up does not say - the
//toggles of what is being done (isometrica client/buildman, terrainman),
//by the name of their icon, whichever way a road goes
var LABELS = {
  asphalt: "Asphalt",
  gravel: "Gravel",
  cobble: "Cobbles",
  clear: "Clear",
  raise: "Raise",
  lower: "Lower",
  dig: "Dig",
  fill: "Fill",
};

function labelOf(b) {
  return b.label || LABELS[b.icon.split("-")[0]] || "";
}

/**
 * The line of what to do: by the icon of the toggle that is on, if one is -
 * what a road is laid in, say - or the sign for a hint.
 */
function Hint({ text, on }) {
  return (
    <div className="card flex items-center gap-3 p-2.5 pr-4">
      <span className={cx("tile", on ? "tile-gold" : "tile-home")}>
        <Icon
          name={on ? on.icon : "info"}
          size={22}
          strokeWidth={on ? undefined : 1.75}
        />
      </span>
      <div className="flex min-w-0 flex-col gap-0.5">
        <span className="label">{on ? labelOf(on) : "What to do"}</span>
        <span className="leading-snug font-extrabold text-balance">{text}</span>
      </div>
    </div>
  );
}

/**
 * What the building looked at is worth (isometrica view/worth
 * describe), read again every tick while it is looked at - or null, for
 * none, or one gone.
 *
 * @param inspected {{tile: number, code: number}|null} (store)
 */
function useDescribed(inspected) {
  var [seen, setSeen] = useState(null);

  useEffect(
    function () {
      var client = getClient();

      if (!inspected || !client) {
        setSeen(null);
        return;
      }

      //on the world's tick, as the words over the world are read again
      //(isometrica client/serviceman) - the same figures at the same time
      var core = client.core;

      function read() {
        var b = client.core.buildingService.get(inspected.tile),
          next = b !== null ? describe(b.getCity(), b) : null;

        setSeen(function (was) {
          return JSON.stringify(was) === JSON.stringify(next) ? was : next;
        });
      }

      var ticked = Events.on(core, core.events.tick, read);

      read();

      return function () {
        Events.off(core, core.events.tick, ticked);
      };
    },
    [inspected],
  );

  return seen;
}

//what a tick of it comes to: +$100, -$40
function perTick(amount) {
  return (
    (amount < 0 ? "-" : "+") + "$" + Numeral(Math.abs(amount)).format("0,0")
  );
}

//a figure of the card, what it is of in front of it
function Figure({ label, icon, className, children }) {
  return (
    <span className={cx("pill bg-inset px-2 py-1 text-xs", className)}>
      {icon && <Icon name={icon} size={14} strokeWidth={2} />}
      {label && <span className="font-semibold text-muted">{label}</span>}
      {children}
    </span>
  );
}

/**
 * How sound the building looked at is (isometrica core/building
 * getHealth): a bar of it, green, gold as it gets low, red when it is
 * nearly gone - knocked about by a blast, burning down.
 */
function Health({ value }) {
  var v = Math.max(0, Math.min(100, value === undefined ? 100 : value));

  return (
    <span className="mt-0.5 flex items-center gap-1.5" title="Health">
      <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-inset">
        <span
          className={cx(
            "block h-full rounded-full",
            v >= 60 ? "bg-green" : v >= 30 ? "bg-gold" : "bg-red",
          )}
          style={{ width: v + "%" }}
        />
      </span>
      <span className="text-[11px] font-bold text-muted tabular-nums">
        {v + "%"}
      </span>
    </span>
  );
}

/**
 * The building looked at: what it is, how sound it is, and what it is
 * worth - going up, how far along; standing, what it makes a tick, who
 * lives or works in it and what it goes without.
 */
function Focus({ inspected, seen }) {
  var data = Data[Replacement.kindOf(inspected.code)],
    going = seen.progress !== null,
    raising = seen.upgrade !== null,
    fire = seen.fire;

  return (
    <div className="card flex items-center gap-3 p-2.5 pr-3">
      <span
        className={cx(
          "tile",
          fire ? "tile-red" : going || raising ? "tile-gold" : "tile-home",
        )}
      >
        <Icon
          name={
            fire
              ? "fire"
              : raising
                ? "upgrade"
                : going
                  ? "build"
                  : seen.classCode === BuildingClassCode.house
                    ? "home"
                    : "city"
          }
          size={22}
        />
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="label">
          {fire === "burning"
            ? "On fire"
            : fire === "ruin"
              ? "Burnt down"
              : going
                ? "Going up"
                : raising
                  ? "Upgrading to level " + (seen.level + 1)
                  : seen.levels > 0
                    ? "Level " + seen.level + " of " + seen.levels
                    : "Building"}
        </span>
        <span className="truncate leading-snug font-extrabold">
          {data
            ? //a block as high as it has been upgraded (core/levels)
              displayName(
                seen.levels > 0
                  ? Object.assign({}, data, { name: seen.name })
                  : data,
              )
            : seen.name}
        </span>
        {!going && <Health value={seen.health} />}
      </div>
      <div className="flex max-w-[60%] flex-wrap justify-end gap-1.5">
        {fire ? null : going ? (
          <Figure icon="clock">{Math.floor(seen.progress * 100) + "%"}</Figure>
        ) : (
          <>
            <Figure
              icon={seen.income < 0 ? "trend-down" : "trend-up"}
              className={seen.income < 0 ? "text-bad" : "text-good"}
            >
              <span title="A tick">{perTick(seen.income)}</span>
            </Figure>
            {seen.parts > 0 && seen.standing < seen.parts && (
              <Figure label="Standing" className="text-bad">
                {seen.standing + "/" + seen.parts}
              </Figure>
            )}
            {seen.capacity > 0 && (
              <Figure icon="people">
                {seen.residents + "/" + seen.capacity}
              </Figure>
            )}
            {seen.jobs > 0 && (
              <Figure label="Jobs">{seen.workers + "/" + seen.jobs}</Figure>
            )}
            {raising ? (
              <Figure icon="clock">
                {Math.floor(seen.upgrade * 100) + "%"}
              </Figure>
            ) : (
              seen.upgradeCost >= 0 && (
                <Figure icon="upgrade">
                  <span title="The next level">
                    {shortMoney(seen.upgradeCost)}
                  </span>
                </Figure>
              )
            )}
            {seen.wants && (
              <Figure icon="alert" className="text-bad">
                {seen.wants.charAt(0).toUpperCase() + seen.wants.slice(1)}
              </Figure>
            )}
          </>
        )}
      </div>
    </div>
  );
}

//what the next level comes to, short for the card: $26k, $1.2m
function shortMoney(amount) {
  return "$" + Numeral(amount).format(amount < 1000 ? "0,0" : "0.[0]a");
}

/**
 * What can be done to the building looked at, in the bar in the place of
 * its tools: a block of flats or offices standing finished upgraded a level,
 * for what the card says - faded while a storey more goes up on it, or at
 * the top level; put something else up in its place, clear it away - the
 * bulldozers bringing it down where it stands - blow it up, or set it on
 * fire; on fire or burnt down already, all but that; being demolished,
 * only put something else up in its place or send the bulldozers again.
 */
function focusButtons(inspected, seen) {
  var demolishing = seen !== null && seen.demolishing === true,
    standing = !demolishing && (!seen || !seen.fire),
    levelled =
      standing && seen !== null && seen.levels > 0 && seen.progress === null;

  return [
    levelled && {
      icon: "upgrade",
      label: "Upgrade",
      //a storey more going up on it, or at the top level
      disabled: seen.upgrade !== null || seen.upgradeCost < 0,
      action: function () {
        upgrade(inspected.tile);
      },
    },
    {
      icon: "replace",
      label: "Replace",
      action: function () {
        goReplace(inspected.tile);
      },
    },
    {
      icon: "clear",
      label: "Demolish",
      action: function () {
        demolish(inspected.tile);
      },
    },
    !demolishing && {
      icon: "explode",
      label: "Blow up",
      action: function () {
        explode(inspected.tile);
      },
    },
    standing && {
      icon: "fire",
      label: "Fire up",
      action: function () {
        fireUp(inspected.tile);
      },
    },
  ].filter(Boolean);
}

export default function WorldHud() {
  var hint = useGame(function (s) {
      return s.hint;
    }),
    //a new release ready, the page to be reloaded on it (ui/updates.js)
    update = useGame(function (s) {
      return s.update;
    }),
    buttons = useGame(function (s) {
      return s.buttons;
    }),
    //a building looked at, while nothing else is going on
    inspected = useGame(function (s) {
      return s.busy ? null : s.inspected;
    }),
    seen = useDescribed(inspected),
    shown = inspected ? focusButtons(inspected, seen) : buttons.filter(Boolean),
    on = shown.find(function (b) {
      return b.on;
    });

  return (
    <Container className="flex flex-1 flex-col justify-end pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:pb-4">
      <div className="mx-auto flex w-full flex-col gap-2 sm:max-w-xl">
        {update && <UpdateReady />}
        {hint && <Hint text={hint} on={on} />}
        {inspected && seen && <Focus inspected={inspected} seen={seen} />}
        {shown.length > 0 && (
          <div className="card flex w-full justify-center px-1 pt-2 pb-2.5">
            {shown.map(function (b) {
              return (
                <BarButton
                  key={b.icon + labelOf(b)}
                  icon={b.icon}
                  label={labelOf(b)}
                  on={b.on}
                  go={b.go}
                  disabled={b.disabled}
                  onClick={b.action}
                />
              );
            })}
          </div>
        )}
      </div>
    </Container>
  );
}
