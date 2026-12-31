/**
 * What goes over the top of the world: money, name, time, the map and
 * the menu (with the grid's and the day's switches and the hours).
 * See apps/city-sim/.claude/skills/ui/screens.md (Top).
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { useMatch } from "react-router";
import Events from "shared/events";
import Numeral from "numeral";
import { camera as cameraRecord } from "isometrica-view/view/contract";
import ResourceCode from "isometrica/core/resourcecode";
import Game from "../../game";
import { Container, HudButton, Icon, cx } from "../kit";
import {
  HOURS,
  setDayNight,
  setDebug,
  setGrid,
  setHeights,
  setHour,
  setWorldMap,
  useGame,
} from "../store";
import { install } from "../install";
import {
  getClient,
  getHold,
  getView,
  goCity,
  goWorld,
  reopen,
  startFresh,
  startGenerated,
  worldScreen,
} from "../session";

function money(amount) {
  return "$" + Numeral(amount).format("0,0");
}

//what the HUD shows, as it reads now
function read(client) {
  var city = client.player.city(),
    funds = city ? city.resources.getResources()[ResourceCode.money] || 0 : 0,
    net = city ? Math.round(city.getBudget().net) : 0;

  return {
    time: client.core.time.toHM(),
    money: city ? money(funds) : null,
    //and as short as a phone has room for: $134.1M
    shortMoney: city
      ? "$" + Numeral(funds).format("0.[0]a").toUpperCase()
      : null,
    //what comes in a tick, less what goes out
    net: (net < 0 ? "-" : "+") + money(Math.abs(net)),
    losing: net < 0,
    name: city ? city.name() : "",
    population: city
      ? Numeral(city.population.getPopulation()).format("0,0")
      : "",
  };
}

function same(a, b) {
  for (var k in a) if (a[k] !== b[k]) return false;

  return true;
}

/**
 * What the HUD shows, read again whenever any of it may have changed: the
 * clock going on, the city changing. Read at most once a frame, however
 * often it is asked - a day made up for at once is a read, not 576.
 */
function useWorld(client, hasCity) {
  var [now, setNow] = useState(function () {
    return read(client);
  });

  useEffect(
    function () {
      var live = true,
        time = client.core.time,
        city = client.player.city(),
        tokens = [],
        //the frame it is read again in, if it is to be
        asked = 0;

      function update() {
        if (!live || asked !== 0) return;

        asked = requestAnimationFrame(function () {
          asked = 0;
          if (!live) return;

          var fresh = read(client);

          setNow(function (was) {
            return same(was, fresh) ? was : fresh;
          });
        });
      }

      var ticked = Events.on(time, time.constructor.events.advance, update);

      if (city) tokens = [city.rename().on(update), city.update().on(update)];

      update();

      return function () {
        live = false;
        if (asked !== 0) cancelAnimationFrame(asked);
        Events.off(time, time.constructor.events.advance, ticked);
        if (city) {
          city.rename().off(tokens[0]);
          city.update().off(tokens[1]);
        }
      };
    },
    [client, hasCity],
  );

  return now;
}

/**
 * The city's money - a click on it opens the city screen - and, given the
 * room, what comes in a tick.
 */
function Funds({ world, onClick }) {
  return (
    <button
      type="button"
      title="The city"
      onClick={onClick}
      className="card pointer-events-auto flex min-w-0 cursor-pointer items-center gap-2.5 p-2 pr-3 text-left"
    >
      <span className="tile tile-green">
        <Icon name="dollar" size={24} strokeWidth={2} />
      </span>
      <span className="flex min-w-0 flex-col gap-1">
        <span className="label">Funds</span>
        <span className="figure truncate">
          <span className="sm:hidden">{world.shortMoney}</span>
          <span className="max-sm:hidden">{world.money}</span>
        </span>
      </span>
      <span
        title="A tick"
        className={cx(
          "pill ml-1 max-sm:hidden",
          world.losing ? "text-bad" : "text-good",
        )}
      >
        <Icon
          name={world.losing ? "trend-down" : "trend-up"}
          size={16}
          strokeWidth={2}
        />
        {world.net}
      </span>
    </button>
  );
}

//the time of day, and whether the world is lit by day or by night
function Time({ world, night }) {
  return (
    <div className="card flex items-center gap-2 py-2 pr-3 pl-3.5">
      <div className="flex flex-col gap-1">
        <span className="label">Time</span>
        <span className="figure">{world.time}</span>
      </div>
      <Icon
        name={night ? "moon" : "sun"}
        size={24}
        strokeWidth={1.75}
        className="text-gold"
      />
    </div>
  );
}

//the city's name and how many live there - a click on them back to the
//city, wherever the camera has got to
function City({ world, onClick, className }) {
  return (
    <button
      type="button"
      title={"Back to " + world.name}
      onClick={onClick}
      className={cx(
        "card pointer-events-auto flex max-w-full min-w-0 cursor-pointer items-center gap-2 px-3 py-2 text-left",
        className,
      )}
    >
      <span className="truncate font-extrabold">{world.name}</span>
      <span className="flex shrink-0 items-center gap-1 text-[13px] font-bold text-muted tabular-nums">
        <Icon name="people" size={14} strokeWidth={2} />
        {world.population}
      </span>
    </button>
  );
}

//the hours the light is held at by hand, a button each: the one held is
//on, pressed again it lets go (store.js setHour)
function Hours({ held }) {
  return (
    <div
      role="group"
      aria-label="Hour"
      className="grid grid-cols-4 gap-1 border-b-[1.5px] border-inset px-3 pt-1 pb-2.5"
    >
      {HOURS.map(function (h) {
        return (
          <button
            key={h.name}
            type="button"
            aria-label={h.name}
            aria-pressed={held === h.hour}
            onClick={function () {
              setHour(h.hour);
            }}
            className={cx(
              "cursor-pointer rounded-md px-1 py-1.5 text-[11px] font-extrabold",
              held === h.hour ? "bg-pick text-on-pick" : "bg-inset text-ink",
            )}
          >
            {h.name}
          </button>
        );
      })}
    </div>
  );
}

//a line of the menu: what it does - and what to, under it - and whether it
//is on
function Row({ icon, label, sub, on, disabled, className, onClick }) {
  return (
    <button
      type="button"
      role={on === undefined ? "menuitem" : "menuitemcheckbox"}
      aria-checked={on}
      disabled={disabled}
      onClick={onClick}
      className={cx(
        "row disabled:cursor-default disabled:opacity-45",
        className,
      )}
    >
      <Icon name={icon} size={20} />
      <span className="flex min-w-0 flex-col">
        <span className="whitespace-nowrap">{label}</span>
        {sub && (
          <span className="truncate text-xs font-semibold text-muted">
            {sub}
          </span>
        )}
      </span>
      {on === undefined ? (
        <Icon name="chevron-right" size={16} className="ml-auto text-muted" />
      ) : (
        <span className={cx("switch", on && "on")} />
      )}
    </button>
  );
}

//how long the menu says the city's address was copied
var COPIED_MS = 1500;
//how often the menu reads again where the camera is, while it is open, ms
var WHERE_MS = 250;

var CAM = cameraRecord();

/**
 * The tile the camera is over - under the middle of the screen - x and y,
 * or null without a view (the view contract's camera: tile i spans i..i+1).
 */
function cameraTile() {
  var view = getView();

  if (view === null) return null;

  view.getCamera(CAM);

  return [Math.round(CAM.x - 0.5), Math.round(CAM.y - 0.5)];
}
//how many of the cities saved here the menu lists at most
var CITIES = 5;

//how long ago something was, as it is said: just now, 5 min ago, 3 h ago,
//2 days ago - and from a month on, the day
function ago(at) {
  var s = (Date.now() - at) / 1000;

  if (s < 60) return "just now";
  if (s < 3600) return Math.floor(s / 60) + " min ago";
  if (s < 86400) return Math.floor(s / 3600) + " h ago";
  if (s < 30 * 86400) {
    var days = Math.floor(s / 86400);

    return days + (days === 1 ? " day ago" : " days ago");
  }

  return new Date(at).toLocaleDateString();
}

/**
 * The cities saved here other than the one being played, the one played
 * most lately first - a city is written every few ticks while it is played,
 * so its last save is when it was last played (core/persistence/citystore).
 */
function savedCities(client, cityId) {
  return client.core.persistence
    .list()
    .filter(function (c) {
      return c.id !== cityId;
    })
    .sort(function (a, b) {
      return b.updatedAt - a.updatedAt;
    })
    .slice(0, CITIES);
}

/**
 * How the game is put on the home screen, where it is done by hand
 * (install.js): from an iPhone's Share, or Safari's File menu on a Mac.
 */
function InstallHowTo({ how }) {
  return (
    <div className="border-y-[1.5px] border-inset bg-inset px-3 py-2.5 text-xs leading-relaxed font-semibold text-muted">
      {how === "mac" ? (
        <>
          In Safari's menu bar, choose <b className="text-ink">File</b>, then{" "}
          <b className="text-ink">Add to Dock</b>.
        </>
      ) : (
        <>
          Tap <b className="text-ink">Share</b>{" "}
          <Icon name="share" size={14} className="inline align-[-2px]" /> - in
          Safari, under <b className="text-ink">···</b> if it is not in sight -
          then <b className="text-ink">Add to Home Screen</b>.
        </>
      )}
    </div>
  );
}

/**
 * The menu behind the button in the top right corner: the tile the camera
 * is over, on top, then what is switched on and off for the whole game, the city's address shared - as the phone
 * shares things, or else copied - the game put on the home screen, where
 * it can be - a new city: blank, the one a new
 * player starts on, the big one, or one generated afresh somewhere new -
 * a tiny town, a small town, a city of Peepstown's size, or Peepsopolis,
 * a megacity -
 * and, under them, the other cities saved here, to go back to. Put away by
 * a click anywhere else, or Escape.
 */
function Menu({ client, world, cityId, address, busy }) {
  var [open, setOpen] = useState(false),
    //read afresh whenever it opens - not again every time the HUD is
    //drawn while it is open
    cities = useMemo(
      function () {
        return open ? savedCities(client, cityId) : [];
      },
      [open, client, cityId],
    ),
    [copied, setCopied] = useState(false),
    //where the camera is, read as the menu opens and then again and again
    //while it is open - it can be panned with the keys meanwhile
    [where, setWhere] = useState(null),
    debug = useGame(function (s) {
      return s.debug;
    }),
    grid = useGame(function (s) {
      return s.grid;
    }),
    heights = useGame(function (s) {
      return s.heights;
    }),
    dayNight = useGame(function (s) {
      return s.dayNight;
    }),
    hour = useGame(function (s) {
      return s.hour;
    }),
    night = useGame(function (s) {
      return s.night;
    }),
    //how the game is put on the home screen here, if it is (install.js) -
    //and, done by hand, whether the menu says how
    installHow = useGame(function (s) {
      return s.install;
    }),
    [howTo, setHowTo] = useState(false),
    box = useRef(null);

  useEffect(
    function () {
      if (!open) setHowTo(false);
    },
    [open],
  );

  useEffect(
    function () {
      if (!copied) return;

      var done = setTimeout(function () {
        setCopied(false);
      }, COPIED_MS);

      return function () {
        clearTimeout(done);
      };
    },
    [copied],
  );

  useEffect(
    function () {
      if (!open) return;

      function read() {
        var now = cameraTile();

        setWhere(function (was) {
          return was && now && was[0] === now[0] && was[1] === now[1]
            ? was
            : now;
        });
      }

      read();

      var every = setInterval(read, WHERE_MS);

      return function () {
        clearInterval(every);
      };
    },
    [open, client],
  );

  function share() {
    if (navigator.share) {
      setOpen(false);
      navigator.share({ title: world.name, url: address }).catch(function () {
        //put away without sharing
      });
    } else if (navigator.clipboard)
      navigator.clipboard.writeText(address).then(function () {
        setCopied(true);
      });
  }

  useEffect(
    function () {
      if (!open) return;

      function away(e) {
        if (!box.current.contains(e.target)) setOpen(false);
      }

      function key(e) {
        if (e.key === "Escape") setOpen(false);
      }

      document.addEventListener("pointerdown", away, true);
      document.addEventListener("keydown", key);

      return function () {
        document.removeEventListener("pointerdown", away, true);
        document.removeEventListener("keydown", key);
      };
    },
    [open],
  );

  return (
    <div ref={box} className="pointer-events-auto relative">
      <HudButton
        icon={open ? "close" : "menu"}
        label="Menu"
        on={open}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={function () {
          setOpen(!open);
        }}
      />
      {open && (
        <div
          role="menu"
          className="card absolute top-full right-0 z-30 mt-2 max-h-[calc(100svh-9rem-env(safe-area-inset-bottom))] w-64 overflow-y-auto overscroll-contain"
        >
          {where && (
            //the tile the camera is over, to be copied off - and a line
            //under it, the switches after it
            <div className="flex items-center gap-3 border-b-[1.5px] border-inset px-3 py-2.5">
              <Icon name="map" size={20} className="text-muted" />
              <span className="label">Location</span>
              <span className="ml-auto font-mono text-sm font-bold select-text">
                {where[0] + ", " + where[1]}
              </span>
            </div>
          )}
          <Row
            icon={night ? "moon" : "sun"}
            label="Day and night"
            sub={
              dayNight
                ? "Going by with the clock"
                : hour !== null
                  ? "Held at an hour"
                  : "Held at ten in the morning"
            }
            on={dayNight}
            onClick={function () {
              setDayNight();
            }}
          />
          <Hours held={hour} />
          <Row
            icon="grid"
            label="Grid"
            on={grid}
            onClick={function () {
              setGrid();
            }}
          />
          <Row
            icon="slope"
            label="Ground heights"
            sub="Numbers, while shaping the ground"
            on={heights}
            onClick={function () {
              setHeights();
            }}
          />
          <Row
            icon="info"
            label="Debug panel"
            sub="Frame times, draw calls"
            on={debug}
            onClick={function () {
              setDebug();
            }}
          />
          {address && (
            <Row
              icon={copied ? "check" : "share"}
              label={copied ? "Address copied" : "Share the city"}
              sub={address.replace(/^https?:\/\//, "")}
              className={copied && "text-good"}
              onClick={share}
            />
          )}
          {installHow && (
            <Row
              icon="install"
              label={
                installHow === "mac"
                  ? "Add to Dock"
                  : installHow === "ios" ||
                      window.matchMedia("(pointer: coarse)").matches
                    ? "Add to Home Screen"
                    : "Install as an app"
              }
              sub="Opens on its own, plays offline"
              onClick={function () {
                if (installHow === "prompt") {
                  setOpen(false);
                  install();
                } else setHowTo(!howTo);
              }}
            />
          )}
          {howTo && installHow && <InstallHowTo how={installHow} />}
          <Row
            icon="found"
            label="Start a new city"
            sub="On empty land, from scratch"
            //an action owns the world while it runs
            disabled={busy}
            onClick={function () {
              setOpen(false);
              startFresh();
            }}
          />
          <Row
            icon="dice"
            label="New tiny town"
            sub="A few houses, a church, a shop"
            disabled={busy}
            onClick={function () {
              setOpen(false);
              startGenerated("tiny");
            }}
          />
          <Row
            icon="dice"
            label="New random town"
            sub="Small, along a road or two"
            disabled={busy}
            onClick={function () {
              setOpen(false);
              startGenerated("town");
            }}
          />
          <Row
            icon="dice"
            label="New random city"
            sub="Peepstown's size, built up"
            disabled={busy}
            onClick={function () {
              setOpen(false);
              startGenerated("city");
            }}
          />
          <Row
            icon="dice"
            label="New Peepsopolis"
            sub="A megacity, all built up"
            disabled={busy}
            onClick={function () {
              setOpen(false);
              startGenerated("metropolis");
            }}
          />
          {cities.length > 0 && (
            <div className="label border-t-4 border-inset px-3 pt-3 pb-1">
              Your other cities
            </div>
          )}
          {cities.map(function (c) {
            return (
              <Row
                key={c.id}
                icon="home"
                label={c.name || "Unnamed"}
                sub={c.id + " · " + ago(c.updatedAt)}
                //the city left is written out on the way, as when the tab
                //is closed - but an action going on is left alone
                disabled={busy}
                onClick={function () {
                  reopen(c.id);
                }}
              />
            );
          })}
        </div>
      )}
    </div>
  );
}

export default function Hud() {
  var client = getClient(),
    hasCity = useGame(function (s) {
      return s.hasCity;
    }),
    busy = useGame(function (s) {
      return s.busy;
    }),
    worldMap = useGame(function (s) {
      return s.worldMap;
    }),
    night = useGame(function (s) {
      return s.night;
    }),
    cityId = useGame(function (s) {
      return s.cityId;
    }),
    world = useWorld(client, hasCity),
    onCity = useMatch("/:city/city/*") !== null,
    funds = hasCity && world.money !== null,
    //where the city is played for good, to be shared
    address = Game.url + "/" + cityId;

  function openCity() {
    //the money is what the city screen is mostly about - clicked again, it
    //puts it away
    if (onCity) goWorld();
    //an action owns the world while it runs - opening the city screen from
    //under it would leave the action with no buttons and no way to finish
    else if (!worldScreen().busy()) goCity();
  }

  function home() {
    //gliding there, rather than jumping
    getHold().home(client);
  }

  return (
    <Container className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-2 pt-[max(0.625rem,env(safe-area-inset-top))] [grid-template-areas:'funds_time'_'city_tools'] sm:grid-cols-[auto_1fr_auto_auto] sm:gap-3 sm:pt-[max(1rem,env(safe-area-inset-top))] sm:[grid-template-areas:'funds_._time_tools'_'city_._._.']">
      {funds && (
        <div className="flex min-w-0 self-stretch [grid-area:funds] *:flex-1">
          <Funds world={world} onClick={openCity} />
        </div>
      )}
      <div className="flex self-stretch justify-self-end [grid-area:time] *:flex-1">
        <Time world={world} night={night} />
      </div>
      {funds && (
        <City
          world={world}
          onClick={home}
          className="justify-self-start [grid-area:city]"
        />
      )}
      <div className="flex gap-2 justify-self-end [grid-area:tools]">
        {/* the whole world, to look about and jump (WorldMap) */}
        <HudButton
          icon="map"
          label="World map"
          on={worldMap}
          onClick={function () {
            setWorldMap();
          }}
        />
        <Menu
          client={client}
          world={world}
          cityId={cityId}
          address={funds ? address : null}
          busy={busy}
        />
      </div>
    </Container>
  );
}
