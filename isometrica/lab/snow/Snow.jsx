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

function Note({ children }) {
  return <p className="mt-0.5 mb-1.5 leading-[1.45] text-muted">{children}</p>;
}

export default function Snow() {
  var el = useRef(null),
    bench = useRef(null),
    [ready, setReady] = useState(false),
    [failed, setFailed] = useState(""),
    [heat, setHeat] = useState(GROUNDS[0].value),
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
        </aside>
      </div>
    </div>
  );
}
