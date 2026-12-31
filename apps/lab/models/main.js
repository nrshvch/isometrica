/**
 * The models page: every model the go3d program has made as one, alone on
 * a turntable - by level of detail, in its colours and looks, on a tile's
 * grid for scale, with its counts. The game's own geometry and materials
 * (src/view3d); the light is the page's own. ?model=car/sedan&level=0
 * &colour=red&yaw=35&tilt=30&d=2.2, &all=1 the whole set side by side,
 * &shade=1 the sun behind it, &still=1 draws once (&w=&h=) and waits for
 * window.__show({...}) - apps/lab/tools/turntable.mjs. See the lab skill.
 */
import {
  BufferAttribute,
  Color,
  DirectionalLight,
  DoubleSide,
  DataTexture,
  HemisphereLight,
  InstancedBufferAttribute,
  LinearFilter,
  LinearMipmapLinearFilter,
  Mesh,
  MeshLambertMaterial,
  PlaneGeometry,
  RepeatWrapping,
  RGBAFormat,
  SRGBColorSpace,
} from "three";
import { Stage, Orbit, InstancePool, geometryOf } from "engine/three";
import { carMaterial } from "isometrica-view/view3d/cars";
import { snowy } from "isometrica-view/view3d/trees";
import { withDetail } from "isometrica-view/view3d/detail";
import { catalogue } from "./catalogue.js";

var params = new URLSearchParams(location.search),
  still = params.get("still") === "1",
  canvas = document.getElementById("stage"),
  panel = document.getElementById("panel"),
  fill = !still && !params.get("w"),
  width = fill ? window.innerWidth : +(params.get("w") || 640),
  height = fill ? window.innerHeight : +(params.get("h") || 400),
  stage = new Stage({
    canvas: canvas,
    width: width,
    height: height,
    pixelRatio: +(params.get("dpr") || window.devicePixelRatio || 1),
    shadows: true,
    left: true,
  }),
  // the models stand in the world's own axes, under the stage's mirror
  // (packages/isometrica-view/src/view3d/space.js): the same way round as in the game
  scene = stage.scene,
  world = stage.world,
  list = catalogue(),
  cars = carMaterial(),
  houses = withDetail(new MeshLambertMaterial({ vertexColors: true })),
  plants = plantMaterial(),
  state = {
    model: params.get("model") || list[0].id,
    level: +(params.get("level") || 0),
    colour: params.get("colour") || "",
    all: params.get("all") === "1",
    shade: params.get("shade") === "1",
    spin: !still && params.get("spin") !== "0",
  },
  orbit = new Orbit({
    left: true,
    y: 0.12,
    yaw: +(params.get("yaw") || 35),
    tilt: +(params.get("tilt") || 30),
    distance: +(params.get("d") || 0),
    minDistance: 0.4,
    maxDistance: 200,
    minTilt: 0,
  }),
  sun = new DirectionalLight(0xffffff, 1.7),
  sky = new HemisphereLight(0xdce8f4, 0x5a5040, 1.3),
  ground = new Mesh(
    new PlaneGeometry(40, 40),
    new MeshLambertMaterial({ map: tiles() }),
  ),
  shown = [],
  facts = null,
  zoomed = +(params.get("d") || 0) > 0;

canvas.style.width = width + "px";
canvas.style.height = height + "px";
scene.background = new Color(0xaec8dc);
ground.rotation.x = -Math.PI / 2;
ground.position.y = -0.002;
ground.receiveShadow = true;
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.bias = -0.0004;
sun.shadow.normalBias = 0.004;
scene.add(sky);
world.add(ground, sun, sun.target);

// the ground: a tile a repeat, a dark line along its edges - the grid a
// model is measured against (a lane is half a tile)
function tiles() {
  var n = 64,
    data = new Uint8Array(n * n * 4),
    t;

  for (var i = 0; i < n * n; i++) {
    var edge = i % n === 0 || i % n === n - 1 || i < n || i >= n * (n - 1);

    data.set(edge ? [70, 74, 78, 255] : [124, 128, 132, 255], i * 4);
  }
  t = new DataTexture(data, n, n, RGBAFormat);
  t.wrapS = t.wrapT = RepeatWrapping;
  t.repeat.set(40, 40);
  t.colorSpace = SRGBColorSpace;
  t.generateMipmaps = true;
  t.minFilter = LinearMipmapLinearFilter;
  t.magFilter = LinearFilter;
  t.anisotropy = 8;
  t.needsUpdate = true;
  return t;
}

function plantMaterial() {
  var m = new MeshLambertMaterial({ vertexColors: true });

  m.shadowSide = DoubleSide;
  snowy(m, { value: 1 });
  // (a far spruce's tiers are cut by it)
  m.alphaToCoverage = true;

  return m;
}

function byId(id) {
  return (
    list.find(function (m) {
      return m.id === id;
    }) || list[0]
  );
}

// a model as a mesh at x (tiles), its level and colour
function meshOf(m, level, colour, x, z) {
  var g = m.levels[level],
    mesh;

  if (m.kind === "car") {
    var geometry = geometryOf(g),
      pool = new InstancePool(geometry, cars, 1, { colours: true }),
      key = m.colours.indexOf(colour) >= 0 ? colour : m.colours[0],
      c = m.paint(key);

    geometry.setAttribute("shift", new BufferAttribute(g.shifts, 1));
    geometry.setAttribute(
      "look",
      new InstancedBufferAttribute(new Float32Array([m.look(key)]), 1),
    );
    pool.pose(0, x, 0, z, 0, 1, 1, 1);
    pool.colour(0, c[0], c[1], c[2]);
    pool.commit(1);
    mesh = pool.mesh;
  } else if (m.kind === "nature") {
    // on its foot, where it stands on its tile
    mesh = new Mesh(
      geometryOf((colour === "snow" ? m.snowed : m.levels)[level]),
      plants,
    );
    mesh.position.set(x, 0, z);
    mesh.updateMatrix();
  } else {
    mesh = new Mesh(geometryOf(g), houses);
    mesh.position.set(
      x - (g.bounds[0] + g.bounds[3]) / 2,
      0,
      z - (g.bounds[2] + g.bounds[5]) / 2,
    );
    mesh.updateMatrix();
  }
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  return mesh;
}

function show() {
  var m = byId(state.model),
    level = Math.max(0, Math.min(m.levels.length - 1, state.level)),
    span = 1;

  shown.forEach(function (mesh) {
    mesh.removeFromParent();
    mesh.geometry.dispose();
  });
  shown = [];
  if (state.all) {
    // the whole set of its kind in a row, a tile apart, each in a colour
    var kin = list.filter(function (x) {
      return x.kind === m.kind;
    });

    kin.forEach(function (x, i) {
      var b = x.levels[0].bounds,
        gap = m.kind === "car" ? 0.5 : m.kind === "nature" ? 1.2 : 2;

      shown.push(
        meshOf(
          x,
          level,
          x.colours[i % Math.max(1, x.colours.length)],
          0,
          (i - (kin.length - 1) / 2) * gap,
        ),
      );
      span = Math.max(span, kin.length * gap, b[3] - b[0]);
    });
  } else {
    var b = m.levels[0].bounds;

    shown.push(meshOf(m, level, state.colour, 0, 0));
    span = Math.max(b[3] - b[0], b[4] - b[1], b[5] - b[2]);
  }
  shown.forEach(function (mesh) {
    world.add(mesh);
  });
  if (!zoomed) orbit.zoom(span * (state.all ? 1.5 : 2.1));
  orbit.y = state.all ? 0.1 : m.levels[0].bounds[4] * 0.4;

  var g = m.levels[level];

  facts = {
    id: m.id,
    level: level,
    triangles: g.triangles,
    vertices: g.vertices,
    bytes: m.bytes(level),
    texture: m.texture,
    levels: m.levels.map(function (x) {
      return x.triangles;
    }),
    bounds: Array.from(g.bounds),
  };
  place();
}

function place() {
  var a = ((state.shade ? 215 : 35) * Math.PI) / 180;

  sun.position.set(Math.sin(a) * 6, 8, Math.cos(a) * 6);
  sun.target.position.set(0, 0, 0);

  var c = sun.shadow.camera,
    r = Math.max(2, orbit.distance * 0.6);

  c.left = c.bottom = -r;
  c.right = c.top = r;
  c.near = 1;
  c.far = 30;
  c.updateProjectionMatrix();
  orbit.apply(stage.camera);
}

function draw() {
  stage.render();

  var info = stage.info();

  facts.calls = info.calls;
  facts.drawn = info.triangles;
  window.__facts = facts;
  if (!still)
    document.getElementById("facts").textContent =
      facts.id +
      ", level " +
      facts.level +
      "\n" +
      facts.triangles +
      " triangles (levels " +
      facts.levels.join(" / ") +
      ")\n" +
      facts.vertices +
      " vertices, " +
      facts.bytes +
      " bytes of geometry\n" +
      (facts.texture
        ? facts.texture + " bytes of texture, every car's\n"
        : "") +
      "one draw call a model (the frame: " +
      info.calls +
      ")\ndrag: turn, wheel: zoom";
}

// for tools: a model set and drawn at once, its facts back
window.__show = function (o) {
  ["model", "level", "colour", "all", "shade"].forEach(function (k) {
    if (o[k] !== undefined) state[k] = o[k];
  });
  if (o.d !== undefined) {
    zoomed = o.d > 0;
    if (zoomed) orbit.zoom(o.d);
  }
  // the point looked at, tiles from the model's middle
  if (o.x !== undefined) orbit.x = o.x;
  if (o.z !== undefined) orbit.z = o.z;
  if (o.yaw !== undefined) orbit.yaw = o.yaw;
  if (o.tilt !== undefined) {
    orbit.tilt = 0;
    orbit.turn(0, o.tilt);
  }
  show();
  draw();
  return facts;
};
window.__models = list.map(function (m) {
  return { id: m.id, kind: m.kind, colours: m.colours };
});
window.__stage = stage;

function controls() {
  function select(name, options, value, change) {
    var label = document.createElement("label"),
      el = document.createElement("select");

    label.textContent = name + " ";
    options.forEach(function (o) {
      var op = document.createElement("option");

      op.value = op.textContent = o;
      el.appendChild(op);
    });
    el.value = value;
    el.onchange = function () {
      change(el.value);
      rebuild();
    };
    label.appendChild(el);
    return label;
  }

  function check(name, key) {
    var label = document.createElement("label"),
      el = document.createElement("input");

    el.type = "checkbox";
    el.checked = state[key];
    el.onchange = function () {
      state[key] = el.checked;
      rebuild();
    };
    label.append(el, " " + name);
    return label;
  }

  function rebuild() {
    var m = byId(state.model);

    panel.textContent = "";
    panel.append(
      select(
        "model",
        list.map(function (x) {
          return x.id;
        }),
        m.id,
        function (v) {
          state.model = v;
          zoomed = false;
        },
      ),
      select("level", ["0", "1", "2", "3"], String(state.level), function (v) {
        state.level = +v;
      }),
    );
    if (m.colours.length)
      panel.append(
        select(
          "colour",
          m.colours,
          m.colours.indexOf(state.colour) >= 0 ? state.colour : m.colours[0],
          function (v) {
            state.colour = v;
          },
        ),
      );
    panel.append(
      check("turn", "spin"),
      check("the set", "all"),
      check("sun behind", "shade"),
    );

    var f = document.createElement("div");

    f.id = "facts";
    panel.append(f);
    show();
    draw();
  }
  rebuild();
}

if (still) {
  panel.remove();
  show();
  draw();
  window.__ready = true;
} else {
  controls();
  orbit.attach(canvas, function () {
    zoomed = true;
    place();
  });
  window.addEventListener("resize", function () {
    if (!fill) return;
    stage.resize(window.innerWidth, window.innerHeight);
    canvas.style.width = window.innerWidth + "px";
    canvas.style.height = window.innerHeight + "px";
  });

  var last = performance.now(),
    tick = function (now) {
      if (state.spin) orbit.turn(((now - last) / 1000) * 20, 0);
      last = now;
      place();
      draw();
      requestAnimationFrame(tick);
    };

  requestAnimationFrame(tick);
  window.__ready = true;
}
