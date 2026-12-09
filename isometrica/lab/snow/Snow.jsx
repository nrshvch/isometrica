/**
 * The snow bench's page (scene.js): buildings, roads and trees out in the
 * cold, with as much snow on them as the climate has there - or as much as
 * the slider asks for - turned round, from above, nearer or further.
 */
import { useEffect, useRef, useState } from "react";
import { open } from "../bench/world.js";
import { Scene, GROUNDS } from "./scene.js";
import { Button, Header, Select } from "../ui/kit.jsx";

//how near the camera is (engine CameraComponent zoom)
var ZOOMS = [0.5, 0.667, 1, 1.5, 2];

//an hour of the day as 13:45
function hm(h) {
  var m = Math.round(h * 60);

  return Math.floor(m / 60) + ":" + String(m % 60).padStart(2, "0");
}

//a slider 0..1 for what is otherwise the game's own (null: shown at 0)
function Slider({ name, title, value, disabled, onChange }) {
  return (
    <label className="flex items-center gap-1" title={title}>
      {name}
      <input
        type="range"
        min="0"
        max="1"
        step="0.05"
        value={value === null ? 0 : value}
        disabled={disabled}
        onChange={function (e) {
          onChange(+e.target.value);
        }}
      />
      <span className="w-8 tabular-nums">
        {value === null ? "-" : value.toFixed(2)}
      </span>
    </label>
  );
}

function Note({ children }) {
  return <p className="mt-0.5 mb-1.5 leading-[1.45] text-muted">{children}</p>;
}

export default function Snow() {
  var el = useRef(null),
    bench = useRef(null),
    [ready, setReady] = useState(false),
    [failed, setFailed] = useState(""),
    [heat, setHeat] = useState(GROUNDS[3].value),
    //the hour of the day, or null: ten in the morning still
    [hour, setHour] = useState(null),
    //how hard it snows, and the blizzard: as the clock and the climate have
    //them (null), or as the sliders say
    [falling, setFalling] = useState(null),
    [blizzard, setBlizzard] = useState(null),
    //as much snow as the climate has (null), or as much as the slider says
    [amount, setAmount] = useState(null),
    [climate, setClimate] = useState(0),
    [zoom, setZoom] = useState(1),
    [top, setTop] = useState(false);

  useEffect(function () {
    //undone once straight away by StrictMode in development; the world
    //(bench/world open, the same one) left to the effect that follows
    var gone = false;

    open(el.current).then(
      function (world) {
        if (gone) return;

        bench.current = new Scene(world);
        window.bench.scene = bench.current;
        world.client.camera.cameraScript.zoom(1);
        bench.current.snow(null);
        setClimate(bench.current.climateSnow());
        setReady(true);
      },
      function (e) {
        if (gone) return;

        console.error(e);
        setFailed(String(e && e.message ? e.message : e));
      },
    );

    return function () {
      gone = true;
    };
  }, []);

  function scene() {
    return bench.current;
  }

  function zoomTo(z) {
    scene().world.client.camera.cameraScript.zoom(z);
    setZoom(z);
  }

  function fallTo(k, bliz) {
    setFalling(k);
    setBlizzard(bliz);
    if (scene()) scene().fall(k, bliz);
  }

  function snowTo(k) {
    setAmount(k);
    if (scene()) scene().snow(k);
  }

  var at = ZOOMS.indexOf(zoom),
    shown = amount === null ? climate : amount;

  return (
    <div className="flex h-screen flex-col text-xs">
      <Header page="snow" className="gap-1.5 py-1.5">
        <Select
          title="how cold it is there"
          options={GROUNDS}
          value={heat}
          disabled={!ready}
          onChange={function (e) {
            var t = +e.target.value;

            setHeat(t);
            scene().warm(t);
            setClimate(scene().climateSnow());
          }}
        />
        <label className="flex items-center gap-1" title="how much snow lies">
          snow
          <input
            type="range"
            min="0"
            max="1"
            step="0.01"
            value={shown}
            disabled={!ready}
            onChange={function (e) {
              snowTo(+e.target.value);
            }}
          />
          <span className="w-8 tabular-nums">{shown.toFixed(2)}</span>
        </label>
        <label
          className="flex items-center gap-1"
          title="the hour of the day: the further north, the shorter the day"
        >
          hour
          <input
            type="range"
            min="0"
            max="24"
            step="0.25"
            value={hour === null ? 10 : hour}
            disabled={!ready}
            onChange={function (e) {
              setHour(+e.target.value);
              scene().hourTo(+e.target.value);
            }}
          />
          <span className="w-10 tabular-nums">
            {hour === null ? "still" : hm(hour)}
          </span>
        </label>
        <Button
          className="px-1.5 py-0.5"
          on={hour === null}
          disabled={!ready}
          title="no day and night going by: as the game draws it then"
          onClick={function () {
            setHour(null);
            scene().hourTo(null);
          }}
        >
          still
        </Button>
        <Button
          className="px-1.5 py-0.5"
          on={amount === null}
          disabled={!ready}
          title="as much snow as the climate has there"
          onClick={function () {
            snowTo(null);
          }}
        >
          by climate
        </Button>
        <Slider
          name="snowing"
          title="how hard it snows, of where it lies"
          value={falling}
          disabled={!ready}
          onChange={function (k) {
            fallTo(k, blizzard);
          }}
        />
        <Slider
          name="blizzard"
          title="how hard the blizzard blows"
          value={blizzard}
          disabled={!ready}
          onChange={function (k) {
            fallTo(falling, k);
          }}
        />
        <Button
          className="px-1.5 py-0.5"
          on={falling === null && blizzard === null}
          disabled={!ready}
          title="snowing as the clock has it, the blizzard as the climate"
          onClick={function () {
            fallTo(null, null);
          }}
        >
          by clock
        </Button>
        <Button
          className="px-1.5 py-0.5"
          title="further"
          disabled={!ready || at <= 0}
          onClick={function () {
            zoomTo(ZOOMS[at - 1]);
          }}
        >
          −
        </Button>
        <Button
          className="px-1.5 py-0.5"
          title="nearer"
          disabled={!ready || at >= ZOOMS.length - 1}
          onClick={function () {
            zoomTo(ZOOMS[at + 1]);
          }}
        >
          +
        </Button>
        <Button
          className="px-1.5 py-0.5"
          title="turn the camera a quarter turn left"
          disabled={!ready || top}
          onClick={function () {
            scene().world.turn(-1);
          }}
        >
          ⟲
        </Button>
        <Button
          className="px-1.5 py-0.5"
          title="turn the camera a quarter turn right"
          disabled={!ready || top}
          onClick={function () {
            scene().world.turn(1);
          }}
        >
          ⟳
        </Button>
        <Button
          className="px-1.5 py-0.5"
          on={top}
          disabled={!ready}
          onClick={function () {
            scene().world.top(!top);
            setTop(!top);
          }}
        >
          from above
        </Button>
      </Header>

      <div className="flex min-h-0 flex-1 max-[700px]:flex-col">
        <div className="relative min-h-0 min-w-0 flex-1 bg-black">
          <div ref={el} className="absolute inset-0" />
          {!ready && (
            <div className="absolute inset-0 flex items-center justify-center text-muted">
              {failed ? "could not start: " + failed : "starting…"}
            </div>
          )}
        </div>

        <aside className="w-72 flex-none overflow-y-auto border-l border-line px-2.5 py-2 max-[700px]:h-[45%] max-[700px]:w-auto max-[700px]:border-t max-[700px]:border-l-0">
          <Note>
            Snow on what is built, laid as the frame is lit - no picture painted
            again: on every pixel that looks up enough, in patches that stay on
            the ground as the camera moves and turns. Roofs go white, walls stay
            bare but for ledges, roads get packed grey snow.
          </Note>
          <Note>
            By climate, as much as the game has where the camera is: none in the
            green, some from a couple of degrees short of where the ground turns
            to snow, all of it six degrees past. The slider sets it by hand - on
            the green ground too, for a snowy winter there.
          </Note>
          <Note>
            The further north, the shorter the day and the greyer the sky: from
            where the arctic starts the sky clouds over, all overcast by about
            −26°, no sun and no shadows under it; the sun lower at noon and down
            sooner, under the sky's edge all day from −38.6° - a polar night, a
            blue twilight round noon, the lamps and windows on. The hour slider
            sets the day going by; still is ten in the morning, as the game
            draws it with no day and night - nearer noon the further north.
          </Note>
          <Note>
            Snow falling where it lies: flakes in the air at their own heights,
            coming down and drifting with the wind, behind what stands taller
            than they are, onto the roofs - spells of harder and lighter snow by
            the clock. In the far north, from −27°, a blizzard: the wind up, the
            flakes streaks, a whiteout, snow blown along the ground. The sliders
            set them by hand; by clock as the game has them.
          </Note>
        </aside>
      </div>
    </div>
  );
}
