/**
 * The map of the world: a sheet of it over the game, all map but its frame
 * and a few buttons on it; dragged, pinched, wheeled; a tap puts the camera
 * there. Its ground is isometrica-view's (worldmap/), drawn on the GPU.
 * See apps/city-sim/.claude/skills/ui/screens.md (Other screens).
 */
import { useEffect, useRef, useState } from "react";
import { camera as cameraRecord } from "isometrica-view/view/contract";
import Climate from "isometrica/core/climate";
import { Changes } from "isometrica-view/worldmap/changes";
import MapView from "isometrica-view/worldmap/gl";
import { WORLD } from "isometrica-view/worldmap/sample";
import { tiles } from "isometrica-view/worldmap/tiles";
import { Icon, cx } from "../kit";
import { setWorldMap } from "../store";
import { getClient, getView } from "../session";
import { FRAME, drawOverlay } from "./mapoverlay";

//how near the world's edges the camera is put at the most, tiles: the
//chunks round it are loaded only where x and y are in the world
var EDGE = 128,
  //tiles a CSS pixel: how it opens, and the nearest it zooms to
  OPEN = 10,
  NEAREST = 1 / 12,
  //how far a pointer goes, pressed, before it drags the map, not taps it
  DRAG = 6,
  //how often the camera's spot is read again, and what is built, ms
  EVERY = 250,
  BUILT = 1000,
  //how much a press of a button zooms, how long that and the change from
  //one look to the other take, ms
  ZOOM = 2.2,
  GLIDE = 220,
  //how fast a map let go of slows down, a ms
  SLOWS = 0.995,
  MODE = "isometrica.worldmap",
  MODES = [
    ["real", "Satellite"],
    ["topo", "Heights"],
  ];

var CAM = cameraRecord();

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

//the tile under the middle of the screen and the yaw it is looked at with,
//or null without a view
function cameraTile() {
  var view = getView();

  if (view === null) return null;
  view.getCamera(CAM);

  return [CAM.x, CAM.y, CAM.yaw];
}

function keptMode() {
  try {
    return window.localStorage.getItem(MODE) === "topo" ? "topo" : "real";
  } catch {
    return "real";
  }
}

//the map x, y, s kept within the world: no zooming out past its edges
function within(m, width, height) {
  var s = clamp(m.s, NEAREST, WORLD / Math.max(width, height)),
    w = (width / 2) * s,
    h = (height / 2) * s;

  return {
    x: clamp(m.x, w, WORLD - w),
    y: clamp(m.y, h, WORLD - h),
    s: s,
  };
}

//each city by its middle (City#center): a walk over its buildings
function centres(core) {
  return core && core.cities
    ? core.cities.getCities().map(function (city) {
        var mid = city.center();

        return { x: mid.x, y: mid.y, name: city.name() };
      })
    : [];
}

export default function WorldMap() {
  var ground = useRef(null),
    over = useRef(null),
    map = useRef(null),
    [mode, setMode] = useState(keptMode),
    [spot, setSpot] = useState(null),
    [broken, setBroken] = useState(false);

  //the map runs apart from React: a frame when something changed
  useEffect(function () {
    var client = getClient(),
      core = client ? client.core : null,
      source = tiles(),
      at = cameraTile() || [WORLD / 2, WORLD / 2],
      m = { x: at[0], y: at[1], s: OPEN },
      size = { width: 1, height: 1 },
      topo = keptMode() === "topo" ? 1 : 0,
      topoTo = topo,
      camera = cameraTile(),
      cities = centres(core),
      pointers = new Map(),
      //what is under way: a drag or a pinch, a glide, the way it was let go
      held = null,
      glide = null,
      throwing = null,
      frame = 0,
      before = 0,
      view = null,
      //a canvas a mount: its context goes with it (gl.js dispose)
      canvas = document.createElement("canvas"),
      el = over.current;

    if (source === null || core === null) {
      setBroken(true);
      return;
    }

    try {
      view = new MapView(canvas, source, new Changes(core), again);
    } catch (e) {
      console.error(e);
    }
    if (view === null || view.gl === null) {
      setBroken(true);
      return;
    }

    canvas.className = "block size-full";
    ground.current.append(canvas);
    source.show(true);
    view.refresh();

    function again() {
      if (frame === 0) frame = requestAnimationFrame(draw);
    }

    function put(to) {
      m = within(to, size.width, size.height);
      again();
    }

    function draw(now) {
      var gone = Math.min(50, now - before),
        more = false;

      frame = 0;
      before = now;
      if (glide !== null) {
        var t = clamp((now - glide.since) / GLIDE, 0, 1),
          e = 1 - Math.pow(1 - t, 3),
          s = glide.from.s * Math.pow(glide.to.s / glide.from.s, e),
          //the middle goes as the zoom does, for the still point to stay
          part =
            glide.to.s === glide.from.s
              ? e
              : (s - glide.from.s) / (glide.to.s - glide.from.s);

        m = within(
          {
            x: glide.from.x + (glide.to.x - glide.from.x) * part,
            y: glide.from.y + (glide.to.y - glide.from.y) * part,
            s: s,
          },
          size.width,
          size.height,
        );
        if (t === 1) glide = null;
        more = true;
      } else if (throwing !== null) {
        m = within(
          {
            x: m.x - throwing.x * gone * m.s,
            y: m.y + throwing.y * gone * m.s,
            s: m.s,
          },
          size.width,
          size.height,
        );
        throwing.x *= Math.pow(SLOWS, gone);
        throwing.y *= Math.pow(SLOWS, gone);
        if (Math.hypot(throwing.x, throwing.y) < 0.02) throwing = null;
        more = true;
      }
      if (topo !== topoTo) {
        topo = clamp(
          topo + (Math.sign(topoTo - topo) * Math.max(1, gone)) / GLIDE,
          0,
          1,
        );
        more = true;
      }

      if (view.draw(m.x, m.y, m.s, size.width, size.height, topo)) more = true;
      drawOverlay(
        el,
        { x: m.x, y: m.y, s: m.s, width: size.width, height: size.height },
        { cities: cities, camera: camera, clear: FRAME + 62 },
      );
      if (more) again();
    }

    //the tile at a pointer, and where from the map's middle it is
    function tileAt(e) {
      var r = el.getBoundingClientRect(),
        dx = e.clientX - r.left - size.width / 2,
        dy = e.clientY - r.top - size.height / 2;

      return { x: m.x + dx * m.s, y: m.y - dy * m.s, dx: dx, dy: dy };
    }

    //zoomed to s, tile t staying under the pointer - or the middle
    function zoomed(t, s) {
      s = clamp(s, NEAREST, WORLD / Math.max(size.width, size.height));

      return t
        ? { x: t.x - t.dx * s, y: t.y + t.dy * s, s: s }
        : { x: m.x, y: m.y, s: s };
    }

    function glideTo(to) {
      throwing = null;
      glide = {
        from: m,
        to: within(to, size.width, size.height),
        since: performance.now(),
      };
      again();
    }

    //the pointers' middle and how far apart they are, as pressed now
    function grip() {
      var list = Array.from(pointers.values()),
        a = list[0],
        b = list[1] || a,
        t = tileAt({
          clientX: (a.clientX + b.clientX) / 2,
          clientY: (a.clientY + b.clientY) / 2,
        });

      t.apart = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);

      return t;
    }

    function point(e) {
      return { clientX: e.clientX, clientY: e.clientY };
    }

    function down(e) {
      if (e.button > 0 || pointers.size >= 2) return;
      el.setPointerCapture(e.pointerId);
      pointers.set(e.pointerId, point(e));
      glide = throwing = null;
      held = {
        from: grip(),
        s: m.s,
        start: point(e),
        //a second finger, and it is no tap any more
        moved: pointers.size > 1,
        last: { x: e.clientX, y: e.clientY, at: e.timeStamp },
        speed: { x: 0, y: 0 },
      };
    }

    function move(e) {
      if (!pointers.has(e.pointerId)) {
        if (e.pointerType === "mouse") tell(tileAt(e));
        return;
      }
      pointers.set(e.pointerId, point(e));
      if (
        !held.moved &&
        Math.hypot(
          e.clientX - held.start.clientX,
          e.clientY - held.start.clientY,
        ) < DRAG
      )
        return;
      held.moved = true;

      var now = grip(),
        s =
          pointers.size > 1 && held.from.apart > 0
            ? (held.s * held.from.apart) / Math.max(10, now.apart)
            : held.s;

      //the tile first gripped goes where the fingers' middle is now
      put(
        zoomed({ x: held.from.x, y: held.from.y, dx: now.dx, dy: now.dy }, s),
      );

      var took = Math.max(1, e.timeStamp - held.last.at);

      held.speed.x += ((e.clientX - held.last.x) / took - held.speed.x) * 0.5;
      held.speed.y += ((e.clientY - held.last.y) / took - held.speed.y) * 0.5;
      held.last = { x: e.clientX, y: e.clientY, at: e.timeStamp };
    }

    function up(e) {
      if (!pointers.delete(e.pointerId)) return;
      if (pointers.size > 0) {
        //the finger left goes on dragging, from here
        held.from = grip();
        held.s = m.s;
        held.speed = { x: 0, y: 0 };
        held.pinched = true;
        held.last.at = e.timeStamp;
        var left = pointers.values().next().value;

        held.last.x = left.clientX;
        held.last.y = left.clientY;
        return;
      }

      var was = held;

      held = null;
      if (e.type === "pointercancel") return;
      if (!was.moved) jump(tileAt(e));
      else if (
        !was.pinched &&
        e.timeStamp - was.last.at < 60 &&
        Math.hypot(was.speed.x, was.speed.y) > 0.15
      ) {
        throwing = was.speed;
        before = performance.now();
        again();
      }
    }

    function wheel(e) {
      e.preventDefault();
      glide = throwing = null;

      //a line, a page or a pixel of it at a time; a trackpad's pinch is a
      //wheel with ctrl, in smaller steps
      var by =
        e.deltaY * (e.deltaMode === 1 ? 30 : e.deltaMode === 2 ? 300 : 1);

      put(
        zoomed(
          tileAt(e),
          m.s * Math.exp(clamp(by, -240, 240) * (e.ctrlKey ? 0.01 : 0.002)),
        ),
      );
    }

    //the camera put over a tile, as near the world's edge as it goes
    function jump(t) {
      var to = getView();

      if (to === null) return;
      camera = [
        clamp(t.x, EDGE, WORLD - EDGE),
        clamp(t.y, EDGE, WORLD - EDGE),
        to.getCamera(CAM).yaw,
      ];
      to.setCamera({ x: camera[0], y: camera[1] });
      again();
    }

    function tell(t) {
      var x = clamp(Math.floor(t.x), 0, WORLD - 1),
        y = clamp(Math.floor(t.y), 0, WORLD - 1),
        h = core.terrain.getRoughHeight(x, y);

      setSpot(
        "x " +
          x +
          "  y " +
          y +
          "  " +
          (h > 0
            ? Math.round(Climate.metres(h)).toLocaleString() + " m"
            : "sea") +
          "  " +
          Math.round(Climate.heat(x, y)) +
          "°",
      );
    }

    function leave() {
      setSpot(null);
    }

    function key(e) {
      if (e.key === "Escape") setWorldMap(false);
      else if (e.key === "+" || e.key === "=") map.current.zoom(1);
      else if (e.key === "-") map.current.zoom(-1);
    }

    map.current = {
      zoom: function (by) {
        glideTo(zoomed(null, (glide ? glide.to.s : m.s) * Math.pow(ZOOM, -by)));
      },
      camera: function () {
        if (camera)
          glideTo({ x: camera[0], y: camera[1], s: Math.min(m.s, OPEN) });
      },
      mode: function (to) {
        topoTo = to === "topo" ? 1 : 0;
        before = performance.now();
        again();
      },
    };

    var sized = new ResizeObserver(function () {
        size = {
          width: el.clientWidth || 1,
          height: el.clientHeight || 1,
        };
        glide = null;
        put(m);
      }),
      looks = setInterval(function () {
        var now = cameraTile();

        if (
          now &&
          (!camera ||
            now[2] !== camera[2] ||
            Math.hypot(now[0] - camera[0], now[1] - camera[1]) >= 0.5)
        ) {
          camera = now;
          again();
        }
      }, EVERY),
      builds = setInterval(function () {
        cities = centres(core);
        view.refresh();
        again();
      }, BUILT);

    sized.observe(el);
    el.addEventListener("pointerdown", down);
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerup", up);
    el.addEventListener("pointercancel", up);
    el.addEventListener("pointerleave", leave);
    el.addEventListener("wheel", wheel, { passive: false });
    window.addEventListener("keydown", key);

    return function () {
      cancelAnimationFrame(frame);
      //nothing asks for a frame any more
      frame = -1;
      sized.disconnect();
      clearInterval(looks);
      clearInterval(builds);
      el.removeEventListener("pointerdown", down);
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerup", up);
      el.removeEventListener("pointercancel", up);
      el.removeEventListener("pointerleave", leave);
      el.removeEventListener("wheel", wheel);
      window.removeEventListener("keydown", key);
      source.show(false);
      view.dispose();
      canvas.remove();
      map.current = null;
    };
  }, []);

  function pick(to) {
    setMode(to);
    try {
      window.localStorage.setItem(MODE, to);
    } catch {
      //no storage: it opens as it looks next time
    }
    if (map.current) map.current.mode(to);
  }

  return (
    <div
      className="pointer-events-auto fixed inset-0 z-40 grid place-items-center bg-navy/45 pt-[max(0.75rem,env(safe-area-inset-top))] pr-[max(0.625rem,env(safe-area-inset-right))] pb-[max(0.75rem,env(safe-area-inset-bottom))] pl-[max(0.625rem,env(safe-area-inset-left))] sm:p-8"
      onClick={function (e) {
        //off the map: put away
        if (e.target === e.currentTarget) setWorldMap(false);
      }}
    >
      <section
        role="dialog"
        aria-label="World map"
        className="relative size-full max-w-[1400px] overflow-hidden rounded-[4px] bg-paper shadow-2xl select-none"
      >
        <div ref={ground} className="absolute inset-0" />
        <canvas
          ref={over}
          className="absolute inset-0 size-full cursor-crosshair touch-none"
        />
        {broken && (
          <div className="absolute inset-0 grid place-items-center p-8 text-center font-extrabold text-navy">
            The map cannot be drawn here: it needs WebGL 2.
          </div>
        )}
        <div className="pointer-events-none absolute top-[22px] right-[22px] left-[22px] flex items-start gap-2">
          <div className="card pointer-events-auto flex h-11 p-1 pb-[6px]">
            {MODES.map(function (m) {
              return (
                <button
                  key={m[0]}
                  type="button"
                  aria-pressed={mode === m[0]}
                  onClick={function () {
                    pick(m[0]);
                  }}
                  className={cx(
                    "cursor-pointer rounded-[3px] px-3 text-[13px] font-extrabold",
                    mode === m[0] ? "bg-pick text-on-pick" : "hover:bg-inset",
                  )}
                >
                  {m[1]}
                </button>
              );
            })}
          </div>
          {spot && (
            <div className="card hidden h-9 items-center px-3 font-mono text-[12px] whitespace-pre sm:flex">
              {spot}
            </div>
          )}
          <MapButton
            icon="close"
            label="Close"
            className="ml-auto"
            onClick={function () {
              setWorldMap(false);
            }}
          />
        </div>
        <div className="pointer-events-none absolute right-[22px] bottom-[38px] flex flex-col gap-2">
          {/* fingers pinch */}
          <MapButton
            icon="plus"
            label="Zoom in"
            className="pointer-coarse:hidden"
            onClick={function () {
              if (map.current) map.current.zoom(1);
            }}
          />
          <MapButton
            icon="minus"
            label="Zoom out"
            className="pointer-coarse:hidden"
            onClick={function () {
              if (map.current) map.current.zoom(-1);
            }}
          />
          <MapButton
            icon="locate"
            label="Where I am"
            onClick={function () {
              if (map.current) map.current.camera();
            }}
          />
        </div>
      </section>
    </div>
  );
}

function MapButton({ icon, label, className, onClick }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      className={cx(
        "card pointer-events-auto grid size-11 cursor-pointer place-items-center hover:-translate-y-px active:translate-y-px",
        className,
      )}
    >
      <Icon name={icon} size={20} />
    </button>
  );
}
