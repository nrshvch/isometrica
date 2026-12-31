import { describe, expect, it } from "vitest";
import {
  CustomBlending,
  OneFactor,
  BoxGeometry,
  Group,
  Matrix4,
  MeshBasicMaterial,
  Quaternion,
  Vector3,
  PerspectiveCamera,
  ShaderLib,
} from "three";
import ChunkBatch from "./chunkbatch.js";
import InstancePool from "./instancepool.js";
import Orbit from "./orbit.js";
import ChunkLod, { levelFor, WAIT } from "./chunklod.js";
import { bufferBytes } from "./stage.js";
import { Left, MIRROR, mirror } from "./left.js";
import Lines, { drawn } from "./lines.js";
import { strokes, stroke, reset } from "shared/strokes";

// a geometry as shared/mesh hands one: one upward triangle
function triangle() {
  return {
    positions: new Float32Array([0, 0, 0, 0, 0, 1, 1, 0, 0]),
    normals: new Float32Array([0, 1, 0, 0, 1, 0, 0, 1, 0]),
    colors: new Uint8Array(9),
    indices: new Uint16Array([0, 1, 2]),
    vertices: 3,
    triangles: 1,
  };
}

describe("Orbit", function () {
  it("looks straight down with the far side of the screen ahead", function () {
    var o = new Orbit({ x: 5, z: 7, yaw: 90, tilt: 90, distance: 10 }),
      camera = new PerspectiveCamera(40, 1, 0.1, 100),
      dir = new Vector3(),
      up = new Vector3(0, 1, 0);

    o.apply(camera);
    camera.updateMatrixWorld();
    camera.getWorldDirection(dir);
    up.applyQuaternion(camera.quaternion);
    expect(dir.x).toBeCloseTo(0);
    expect(dir.y).toBeCloseTo(-1);
    expect(dir.z).toBeCloseTo(0);
    // yaw 90: the eye would sit at +x, so ahead (screen up) is -x
    expect(up.x).toBeCloseTo(-1);
    expect(up.z).toBeCloseTo(0);
  });

  it("keeps the tilt in its caps and the distance in its bounds", function () {
    var o = new Orbit({ tilt: 90, distance: 1e6 });

    expect(o.tilt).toBe(90);
    expect(o.distance).toBe(2000);
    o.turn(-370, -100);
    expect(o.tilt).toBe(30);
    expect(o.yaw).toBe(350);
  });

  it("puts the camera at its distance and tilt, looking at the point", function () {
    var o = new Orbit({ x: 10, z: 5, yaw: 90, tilt: 30, distance: 20 }),
      camera = new PerspectiveCamera(),
      ahead = new Vector3();

    o.apply(camera);
    expect(camera.position.x).toBeCloseTo(10 + 20 * Math.cos(Math.PI / 6));
    expect(camera.position.y).toBeCloseTo(10);
    expect(camera.position.z).toBeCloseTo(5);
    camera.getWorldDirection(ahead);
    expect(ahead.y).toBeCloseTo(-0.5);
  });

  it("sees six times as far as it stands, and from a hundredth of it", function () {
    var o = new Orbit({ distance: 200 }),
      camera = new PerspectiveCamera();

    o.apply(camera);
    expect(camera.far).toBe(1200);
    expect(camera.near).toBe(2);
    o.zoom(5);
    o.apply(camera);
    expect(camera.far).toBe(30);
    expect(camera.near).toBe(0.1);
  });

  it("keeps the yaw below a whole turn, and never under none", function () {
    var o = new Orbit({ yaw: 350 });

    o.turn(20, 0);
    expect(o.yaw).toBe(10);
    o.turn(-30, 0);
    expect(o.yaw).toBe(340);
    o.turn(20, 0);
    expect(o.yaw).toBe(0);
  });

  it("looks at its point, off the middle of the scene, in either hand", function () {
    [false, true].forEach(function (left) {
      var o = new Orbit({ left: left, x: 30, y: 4, z: 50, yaw: 20 }),
        camera = new PerspectiveCamera(40, 1, 0.1, 100),
        at;

      o.apply(camera);
      at = seen(camera, 30, 4, left ? -50 : 50);
      expect(at.x).toBeCloseTo(0);
      expect(at.y).toBeCloseTo(0);
    });
  });

  it("pans along the ground as seen from the camera", function () {
    var o = new Orbit({ yaw: 0 });

    o.pan(0, 1);
    expect(o.z).toBeCloseTo(-1);
    o.pan(1, 0);
    expect(o.x).toBeCloseTo(1);
  });
});

// an element as far as attach() needs one, and an event sent to it
function element() {
  var on = {};

  return {
    on: on,
    captured: null,
    setPointerCapture: function (id) {
      this.captured = id;
    },
    addEventListener: function (name, f) {
      on[name] = f;
    },
    removeEventListener: function (name, f) {
      if (on[name] === f) delete on[name];
    },
    send: function (name, e) {
      var stopped = false;

      on[name](
        Object.assign(
          {
            button: 0,
            pointerId: 1,
            preventDefault: function () {
              stopped = true;
            },
          },
          e,
        ),
      );

      return stopped;
    },
  };
}

describe("Orbit attached", function () {
  function attached(o) {
    var t = { orbit: new Orbit(o), on: element(), moves: 0 };

    t.stop = t.orbit.attach(t.on, function () {
      t.moves++;
    });

    return t;
  }

  it("the wheel turned down goes further, up nearer, the page not scrolled", function () {
    var t = attached({ distance: 100 });

    expect(t.on.send("wheel", { deltaY: 100 })).toBe(true);
    expect(t.orbit.distance).toBeCloseTo(100 * Math.exp(0.1));
    t.on.send("wheel", { deltaY: -200 });
    expect(t.orbit.distance).toBeCloseTo(100 * Math.exp(-0.1));
    expect(t.moves).toBe(2);
  });

  it("a drag turns and tilts, by the way since the last move", function () {
    var t = attached({ yaw: 90, tilt: 50 });

    t.on.send("pointermove", { clientX: 5, clientY: 5 });
    expect(t.moves).toBe(0);
    t.on.send("pointerdown", { clientX: 0, clientY: 0, pointerId: 7 });
    expect(t.on.captured).toBe(7);
    t.on.send("pointermove", { clientX: 10, clientY: 0 });
    expect(t.orbit.yaw).toBeCloseTo(87);
    t.on.send("pointermove", { clientX: 10, clientY: 20 });
    expect(t.orbit.yaw).toBeCloseTo(87);
    expect(t.orbit.tilt).toBeCloseTo(54);
    t.on.send("pointerup", {});
    t.on.send("pointermove", { clientX: 90, clientY: 90 });
    expect(t.moves).toBe(2);
  });

  it("a drag with the right button or shift pans: the ground goes with it", function () {
    [{ button: 2 }, { shiftKey: true }].forEach(function (how) {
      var t = attached({ distance: 600 });

      t.on.send("pointerdown", Object.assign({ clientX: 0, clientY: 0 }, how));
      t.on.send("pointermove", { clientX: 10, clientY: 0 });
      expect(t.orbit.x).toBeCloseTo(-10);
      t.on.send("pointermove", { clientX: 10, clientY: 10 });
      expect(t.orbit.z).toBeCloseTo(-10);
      expect(t.orbit.yaw).toBe(0);
    });
  });

  it("let go of, it listens to nothing", function () {
    var t = attached();

    expect(Object.keys(t.on.on).length).toBe(5);
    t.stop();
    expect(Object.keys(t.on.on)).toEqual([]);
  });
});

// where a point of the scene lands on the screen through camera: x to the
// right, y up, both -1..1
function seen(camera, x, y, z) {
  camera.updateMatrixWorld();
  return new Vector3(x, y, z).project(camera);
}

describe("Left", function () {
  it("is its own inverse, a mirror in z", function () {
    var v = mirror(new Vector3(1, 2, 3)),
      a = mirror([1, 2, 3, 4, 5, 6], 3);

    expect([v.x, v.y, v.z]).toEqual([1, 2, -3]);
    expect(a).toEqual([1, 2, 3, 4, 5, -6]);
    expect(MIRROR.determinant()).toBe(-1);
    expect(new Vector3(1, 2, 3).applyMatrix4(MIRROR).z).toBe(-3);
  });

  it("has its world matrix before a frame, and its children's after it", function () {
    var root = Left(),
      child = new Group();

    child.position.set(1, 2, 3);
    root.add(child);
    child.updateMatrixWorld();
    expect(child.matrixWorld.elements[14]).toBe(-3);
    expect(child.matrixWorld.determinant()).toBeLessThan(0);
  });

  it("shows z a quarter turn anticlockwise of x from above", function () {
    // the eye over the corner where x and z are least (yaw 225), looking
    // down at 45: +x up and to the right, +z up and to the left
    var o = new Orbit({ left: true, yaw: 225, tilt: 45, distance: 20 }),
      camera = new PerspectiveCamera(40, 1, 0.1, 100),
      root = Left(),
      at = new Vector3();

    o.apply(camera);

    var x = seen(
        camera,
        at.set(1, 0, 0).applyMatrix4(root.matrixWorld).x,
        0,
        at.z,
      ),
      z = seen(
        camera,
        at.set(0, 0, 1).applyMatrix4(root.matrixWorld).x,
        0,
        at.z,
      );

    expect(x.x).toBeGreaterThan(0.01);
    expect(x.y).toBeGreaterThan(0.01);
    expect(z.x).toBeLessThan(-0.01);
    expect(z.y).toBeGreaterThan(0.01);

    // and three's own hand, the same orbit: the other way round
    var r = new Orbit({ yaw: 225, tilt: 45, distance: 20 });

    r.apply(camera);
    expect(seen(camera, 1, 0, 0).x).toBeLessThan(-0.01);
    expect(seen(camera, 0, 0, 1).x).toBeGreaterThan(0.01);
  });

  it("pans and swings the same way on the screen in either hand", function () {
    [false, true].forEach(function (left) {
      var o = new Orbit({ left: left, yaw: 40, tilt: 50, distance: 20 }),
        camera = new PerspectiveCamera(40, 1, 0.1, 100),
        k = left ? -1 : 1;

      // panned right, what was looked at is left of the middle
      o.pan(1, 0);
      o.apply(camera);
      expect(seen(camera, 0, 0, 0).x).toBeLessThan(-0.01);

      // swung, a point ahead of the point looked at goes the same way
      o = new Orbit({ left: left, yaw: 0, tilt: 50, distance: 20 });
      o.swing(10, 0);
      o.apply(camera);
      expect(seen(camera, 0, 0, -3 * k).x).toBeGreaterThan(0.01);
      expect(o.yaw).toBe(left ? 350 : 10);
    });
  });
});

describe("InstancePool", function () {
  it("writes the matrix three would compose", function () {
    var pool = new InstancePool(new BoxGeometry(), new MeshBasicMaterial(), 4),
      want = new Matrix4().compose(
        new Vector3(3, 1, -2),
        new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), 0.7),
        new Vector3(0.5, 2, 0.25),
      );

    pool.write(
      2,
      new Float32Array([0, 0, 0, 0, 3, 1, -2, 0.7]),
      new Float32Array([1, 1, 1, 0.5, 2, 0.25]),
    );
    expect(pool.mesh.count).toBe(2);
    for (var k = 0; k < 16; k++)
      expect(pool.matrices[16 + k]).toBeCloseTo(want.elements[k], 6);
    expect(pool.mesh.instanceMatrix.updateRanges).toEqual([
      { start: 0, count: 32 },
    ]);
  });

  it("uploads only the instance committed", function () {
    var pool = new InstancePool(new BoxGeometry(), new MeshBasicMaterial(), 8, {
      colours: true,
      still: true,
    });

    pool.commit(8, 5, 1);
    expect(pool.mesh.instanceMatrix.updateRanges).toEqual([
      { start: 80, count: 16 },
    ]);
    expect(pool.mesh.instanceColor.updateRanges).toEqual([
      { start: 15, count: 3 },
    ]);
    expect(pool.mesh.frustumCulled).toBe(true);
  });
});

describe("InstancePool still", function () {
  it("has bounds round where its instances are, for culling", function () {
    var pool = new InstancePool(new BoxGeometry(), new MeshBasicMaterial(), 2, {
      still: true,
    });

    pool.pose(0, 0, 0, 0, 0, 1, 1, 1);
    pool.commit(1);
    expect(pool.mesh.boundingSphere.center.x).toBeCloseTo(0);
    pool.pose(1, 100, 0, 0, 0, 1, 1, 1);
    pool.commit(2);
    expect(pool.mesh.boundingSphere.center.x).toBeCloseTo(50);
    expect(pool.mesh.boundingSphere.radius).toBeGreaterThan(50);
  });
});

describe("InstancePool grown", function () {
  it("is drawn as the old one was: its order, its shadows, seen or not", function () {
    var distance = new MeshBasicMaterial(),
      pool = new InstancePool(new BoxGeometry(), new MeshBasicMaterial(), 2, {
        still: true,
        receiveShadow: true,
      }),
      mesh;

    pool.mesh.renderOrder = 7;
    pool.mesh.visible = false;
    pool.mesh.customDistanceMaterial = distance;
    mesh = pool.grown(4).mesh;
    expect(mesh.renderOrder).toBe(7);
    expect(mesh.visible).toBe(false);
    expect(mesh.customDistanceMaterial).toBe(distance);
    expect(mesh.receiveShadow).toBe(true);
    expect(mesh.castShadow).toBe(false);
    expect(mesh.frustumCulled).toBe(true);
    expect(mesh.instanceColor).toBe(null);
  });

  it("takes the old pool's place with what it held, the old one gone", function () {
    var parent = new Group(),
      depth = new MeshBasicMaterial(),
      pool = new InstancePool(new BoxGeometry(), new MeshBasicMaterial(), 2, {
        colours: true,
        castShadow: true,
      }),
      old = pool.mesh,
      gone = 0;

    old.customDepthMaterial = depth;
    old.addEventListener("dispose", function () {
      gone++;
    });
    parent.add(old);
    pool.pose(1, 3, 1, -2, 0.7, 1, 2, 3);
    pool.colour(1, 0.25, 0.5, 0.75);
    pool.commit(2);

    var grown = pool.grown(8);

    expect(grown).not.toBe(pool);
    expect(grown.capacity).toBe(8);
    expect(grown.count).toBe(2);
    expect(grown.mesh.count).toBe(2);
    expect(Array.from(grown.matrices.subarray(16, 32))).toEqual(
      Array.from(pool.matrices.subarray(16, 32)),
    );
    expect(Array.from(grown.colours.subarray(3, 6))).toEqual([0.25, 0.5, 0.75]);
    expect(grown.mesh.geometry).toBe(old.geometry);
    expect(grown.mesh.material).toBe(old.material);
    expect(grown.mesh.castShadow).toBe(true);
    expect(grown.mesh.customDepthMaterial).toBe(depth);
    // one mesh in the scene, the new one; the old one's buffers let go
    expect(parent.children).toEqual([grown.mesh]);
    expect(old.parent).toBe(null);
    expect(gone).toBe(1);
  });
});

describe("ChunkBatch", function () {
  it("keeps a mesh a chunk, its geometry replaced on set", function () {
    var batch = new ChunkBatch(new MeshBasicMaterial(), { castShadow: true }),
      first = batch.set("0,0", triangle(), 24, 0, 0);

    batch.set("1,0", triangle(), 48, 0, 0);
    expect(batch.group.children.length).toBe(2);
    expect(batch.set("0,0", triangle(), 24, 0, 0)).toBe(first);
    expect(batch.group.children.length).toBe(2);
    expect(first.castShadow).toBe(true);
    expect(first.matrix.elements[12]).toBe(24);
    // two geometries of 36 + 36 + 9 + 6 bytes
    expect(bufferBytes(batch.group)).toBe(2 * 87);
    batch.touch("0,0", 1, 2, false);
    expect(first.geometry.attributes.position.updateRanges).toEqual([
      { start: 3, count: 6 },
    ]);
    batch.remove("1,0");
    expect(batch.group.children.length).toBe(1);
  });

  it("lets go of the geometry it replaces, and of all when disposed", function () {
    var batch = new ChunkBatch(new MeshBasicMaterial()),
      gone = [];

    function put(key, name) {
      batch
        .set(key, triangle(), 0, 0, 0)
        .geometry.addEventListener("dispose", function () {
          gone.push(name);
        });
    }

    put(1, "first");
    put(1, "second");
    expect(gone).toEqual(["first"]);
    put(2, "other");
    batch.dispose();
    expect(gone).toEqual(["first", "second", "other"]);
    expect(batch.group.children).toEqual([]);
    expect(batch.meshes.size).toBe(0);
  });

  it("reads whole-number normals as shares of one, real ones as they are", function () {
    var batch = new ChunkBatch(new MeshBasicMaterial()),
      g = triangle();

    expect(batch.set(1, g, 0, 0, 0).geometry.attributes.normal.normalized).toBe(
      false,
    );
    g.normals = new Int8Array([0, 127, 0, 0, 127, 0, 0, 127, 0]);

    var normal = batch.set(1, g, 0, 0, 0).geometry.attributes.normal;

    expect(normal.normalized).toBe(true);
    expect(normal.getY(0)).toBe(1);
  });

  it("works its bounds out again only when told it reaches further", function () {
    var batch = new ChunkBatch(new MeshBasicMaterial()),
      g = triangle(),
      geometry = batch.set(1, g, 0, 0, 0).geometry;

    g.positions[6] = 10;
    batch.touch(1, 2, 1, false);
    expect(geometry.boundingBox.max.x).toBe(1);
    batch.touch(1, 2, 1, true);
    expect(geometry.boundingBox.max.x).toBe(10);
    expect(geometry.boundingSphere.radius).toBeGreaterThan(5);
  });

  it("gives a chunk's marks to its shader, and no such to one without", function () {
    var batch = new ChunkBatch(new MeshBasicMaterial()),
      g = triangle();

    expect(batch.set(1, g, 0, 0, 0).geometry.attributes.mark).toBeUndefined();
    g.marks = new Uint8Array(12).fill(255);

    var mark = batch.set(1, g, 0, 0, 0).geometry.attributes.mark;

    expect([mark.count, mark.itemSize, mark.normalized]).toEqual([3, 4, true]);
    batch.dispose();
  });
});

// a stub geometry for a chunk's level: bytes known (12 + 3 + 3 + 2 a vertex)
function stub(vertices) {
  return {
    positions: new Float32Array(vertices * 3),
    normals: new Int8Array(vertices * 3),
    colors: new Uint8Array(vertices * 3),
    indices: new Uint16Array(vertices),
    vertices: vertices,
    triangles: vertices / 3,
  };
}

// chunks of 10 along x at z 0..10, levels ending at 20 and 60; build
// calls logged, level k of a chunk 300 / 3^k vertices
function lod(o) {
  var log = [],
    l = new ChunkLod(
      Object.assign(
        {
          material: new MeshBasicMaterial(),
          limits: [20, 60],
          hysteresis: 0.1,
          build: function (i, k) {
            log.push(i + ":" + k);
            return stub(300 / Math.pow(3, k));
          },
        },
        o,
      ),
    );

  for (var i = 0; i < 10; i++)
    l.add(i * 10, 0, 0, i * 10, 0, 0, i * 10 + 10, 1, 10);

  return { lod: l, log: log };
}

describe("levelFor", function () {
  it("picks the level by distance, and holds it within the hysteresis", function () {
    var limits = [20, 60];

    expect(levelFor(5, -1, limits, 0.1)).toBe(0);
    expect(levelFor(20, -1, limits, 0.1)).toBe(1);
    expect(levelFor(100, -1, limits, 0.1)).toBe(2);
    // past 20 but not by 10%: stays 0; then 1; back only under 18
    expect(levelFor(21, 0, limits, 0.1)).toBe(0);
    expect(levelFor(22.1, 0, limits, 0.1)).toBe(1);
    expect(levelFor(19, 1, limits, 0.1)).toBe(1);
    expect(levelFor(17.9, 1, limits, 0.1)).toBe(0);
    // a jump goes all the way
    expect(levelFor(500, 0, limits, 0.1)).toBe(2);
    expect(levelFor(1, 2, limits, 0.1)).toBe(0);
  });
});

describe("ChunkLod", function () {
  it("draws whole-number positions at their unit, where the chunk is", function () {
    var g = triangle(),
      l = new ChunkLod({
        material: new MeshBasicMaterial(),
        limits: [],
        unit: 1 / 256,
        build: () => g,
      }),
      at = new Vector3(256, 0, 512);

    g.positions = new Int16Array([0, 0, 0, 0, 0, 512, 256, 0, 0]);
    l.add(48, 0, 96, 48, 0, 96, 49, 0, 98);
    l.update(0, 0, 0);
    at.applyMatrix4(l.meshes[0].matrix);
    expect([at.x, at.y, at.z]).toEqual([49, 0, 98]);
    expect(l.meshes[0].geometry.boundingBox.max.z).toBe(512);
  });

  it("draws each chunk at its distance's level, building only what is shown", function () {
    var t = lod();

    expect(t.lod.update(0, 0, 5)).toBe(10);
    // chunk i is 10 i away: 0-1 within 20, 2-5 within 60, 6-9 past
    expect(Array.from(t.lod.shown.subarray(0, 10))).toEqual([
      0, 0, 1, 1, 1, 1, 2, 2, 2, 2,
    ]);
    expect(t.log.length).toBe(10);
    expect(t.lod.meshes[0].geometry.attributes.position.count).toBe(300);
    expect(t.lod.stats().at).toEqual([2, 4, 4]);
    // nothing moved: nothing changes, nothing built
    expect(t.lod.update(0, 0, 5)).toBe(0);
    expect(t.log.length).toBe(10);
  });

  it("does not flicker on a line: a switch waits for the hysteresis", function () {
    var t = lod();

    // chunk 2 spans x 20..30: 20 - p away from x = p
    t.lod.update(1, 0, 5);
    expect(t.lod.shown[2]).toBe(0);
    for (var p = 1; p >= -1.8; p -= 0.2) t.lod.update(p, 0, 5);
    expect(t.lod.shown[2]).toBe(0);
    t.lod.update(-2.1, 0, 5);
    expect(t.lod.shown[2]).toBe(1);
    t.lod.update(1, 0, 5);
    expect(t.lod.shown[2]).toBe(1);
    t.lod.update(2.1, 0, 5);
    expect(t.lod.shown[2]).toBe(0);
  });

  it("keeps levels to its byte budget, dropping the least recently shown", function () {
    // a level 0 is 300 * 20 = 6,000 bytes; 2 = 33 vertices, 660
    var t = lod({ limits: [20], budget: 7000 });

    t.lod.add(1000, 0, 0, 1000, 0, 0, 1010, 1, 10);
    t.lod.update(0, 0, 5);
    // what is shown is over the budget, but kept: chunks 0-1 at level 0
    expect(t.lod.bytes).toBe(2 * 6000 + 9 * 2000);
    t.lod.update(1000, 0, 5);
    // now only chunk 10 is near; what is not shown is dropped
    expect(t.lod.bytes).toBe(10 * 2000 + 6000);
    expect(t.lod.built[0]).toBe(0);
    expect(t.lod.geometry[0]).toBe(null);
    t.lod.update(0, 0, 5);
    expect(t.log.filter((s) => s === "0:0").length).toBe(2);
  });

  it("drops of those not shown the one shown longest ago, and no more than it must", function () {
    // one chunk, four levels of 1980 bytes: three fit
    var log = [],
      l = new ChunkLod({
        material: new MeshBasicMaterial(),
        limits: [10, 20, 30],
        hysteresis: 0,
        budget: 7000,
        build: function (i, k) {
          log.push(k);
          return stub(99);
        },
      });

    l.add(0, 0, 0, 0, 0, 0, 1, 1, 1);
    l.update(-15, 0, 0);
    l.update(-25, 0, 0);
    l.update(-5, 0, 0);
    // level 1 again, so that 2 is the one shown longest ago
    l.update(-15, 0, 0);
    expect(Array.from(l.built.subarray(0, 4))).toEqual([1, 1, 1, 0]);
    l.update(-35, 0, 0);
    expect(Array.from(l.built.subarray(0, 4))).toEqual([1, 1, 0, 1]);
    expect(l.bytes).toBe(3 * 1980);
    expect(log).toEqual([1, 2, 0, 3]);
  });

  it("lets go of the geometry of a level it drops", function () {
    var t = lod(),
      gone = 0;

    t.lod.update(0, 0, 5);
    t.lod.meshes.slice(0, 10).forEach(function (mesh) {
      mesh.geometry.addEventListener("dispose", function () {
        gone++;
      });
    });
    t.lod.remove(3);
    expect(gone).toBe(1);
    t.lod.invalidate(4);
    expect(gone).toBe(2);
    t.lod.dispose();
    expect(gone).toBe(10);
    // (chunk 4's level built again went too)
    expect(t.lod.bytes).toBe(0);
  });

  it("a chunk gone, or with nothing at its level, holds no geometry", function () {
    var empty = false,
      t = lod({
        build: function () {
          return empty ? null : stub(300);
        },
      });

    t.lod.update(0, 0, 5);
    expect(bufferBytes(t.lod.group)).toBe(10 * 6000);
    t.lod.remove(3);
    expect(bufferBytes(t.lod.group)).toBe(9 * 6000);
    empty = true;
    t.lod.invalidate(4);
    expect(bufferBytes(t.lod.group)).toBe(8 * 6000);
    expect(t.lod.meshes[3].visible || t.lod.meshes[4].visible).toBe(false);
  });

  it("builds at most maxBuilds a update, the rest keeping their level", function () {
    var t = lod({ maxBuilds: 4 });

    // the first time every chunk needs something to show: all built
    t.lod.update(0, 0, 5);
    expect(t.log.length).toBe(10);
    t.lod.update(1000, 0, 5);
    // chunks 0-5 want level 2: four built, 4 and 5 wait at level 1
    expect(t.lod.pending).toBe(2);
    expect(t.lod.stats().at).toEqual([0, 2, 8]);
    t.lod.update(1000, 0, 5);
    expect(t.lod.stats().at).toEqual([0, 0, 10]);
  });

  it("forces a level, and rebuilds a chunk whose contents changed", function () {
    var t = lod(),
      seen = [];

    t.lod.onShow = function (i, k, was) {
      seen.push([i, k, was]);
    };
    t.lod.force(2);
    t.lod.update(0, 0, 5);
    expect(t.lod.stats().at).toEqual([0, 0, 10]);
    expect(seen[0]).toEqual([0, 2, -1]);
    t.lod.force(-1);
    t.lod.update(0, 0, 5);
    expect(t.lod.shown[0]).toBe(0);
    var before = t.log.length;

    expect(t.lod.invalidate(0)).toBe(6000);
    expect(t.log.length).toBe(before + 1);
    // level 2 of chunk 0 was dropped too
    expect(t.lod.built[2]).toBe(0);
  });

  it("casts shadows from the finer levels only", function () {
    var t = lod({ castShadow: true, shadowLevels: 2 });

    t.lod.update(0, 0, 5);
    expect(t.lod.meshes[0].castShadow).toBe(true);
    expect(t.lod.meshes[9].castShadow).toBe(false);
  });

  it("hides a chunk whose level is empty", function () {
    var l = new ChunkLod({
      material: new MeshBasicMaterial(),
      limits: [10],
      build: function () {
        return null;
      },
    });

    l.add(0, 0, 0, 0, 0, 0, 1, 1, 1);
    l.update(0, 0, 0);
    expect(l.meshes[0].visible).toBe(false);
    expect(l.bytes).toBe(0);
  });

  it("keeps what it shows while a level is not made yet (WAIT)", function () {
    var ready = false,
      asked = 0,
      l = new ChunkLod({
        material: new MeshBasicMaterial(),
        limits: [10],
        build: function (i, k) {
          asked++;
          if (k === 0 && !ready) return WAIT;
          return stub(3);
        },
      });

    l.add(100, 0, 0, 100, 0, 0, 101, 1, 1);
    // far: level 1 is made and shown
    l.update(0, 0, 0);
    expect(l.meshes[0].visible).toBe(true);

    var far = l.meshes[0].geometry;

    // near, its level not there yet: the far one stays, asked again each time
    l.update(100, 0, 0);
    l.update(100, 0, 0);
    expect(l.meshes[0].visible).toBe(true);
    expect(l.meshes[0].geometry).toBe(far);
    expect(asked).toBe(3);
    ready = true;
    l.update(100, 0, 0);
    expect(l.meshes[0].geometry).not.toBe(far);
  });

  it("removes a chunk, its levels let go, its slot taken by the next", function () {
    var t = lod();

    t.lod.update(0, 0, 5);
    var bytes = t.lod.bytes;

    t.lod.remove(0);
    expect(t.lod.meshes[0].visible).toBe(false);
    expect(t.lod.bytes).toBeLessThan(bytes);
    expect(t.lod.stats().at.reduce((a, b) => a + b)).toBe(9);
    // a removed chunk is passed over by update
    t.log.length = 0;
    t.lod.update(0, 0, 5);
    expect(t.log).toEqual([]);
    // the next add takes its slot, drawn again at its own level
    expect(t.lod.add(500, 0, 0, 500, 0, 0, 510, 1, 10)).toBe(0);
    expect(t.lod.count).toBe(10);
    t.lod.update(0, 0, 5);
    expect(t.log).toEqual(["0:2"]);
    expect(t.lod.meshes[0].visible).toBe(true);
  });
});

describe("Lines", function () {
  var STYLE = { width: 0.5, r: 255, g: 0, b: 0, a: 128, on: 1, period: 2 };

  function batch(n) {
    var w = strokes(8);

    for (var k = 0; k < n; k++)
      stroke(w, [0, 0, k, 4, 0, k, 4, 0, k + 0.5], 3, false, null, STYLE);

    return w;
  }

  it("draws nothing until it holds a line, then what a batch holds", function () {
    var l = new Lines(),
      w = batch(2);

    expect(l.mesh.visible).toBe(false);
    l.set(w);
    expect(l.mesh.visible).toBe(true);
    expect(l.count).toBe(w.v);
    expect(l.mesh.geometry.drawRange.count).toBe(w.i);
    expect(l.mesh.geometry.attributes.position.count).toBe(w.cap);
    expect(l.mesh.geometry.attributes.tint.normalized).toBe(true);
    // the width and the dash go with every vertex
    expect(
      Array.from(l.mesh.geometry.attributes.params.array.slice(1, 4)),
    ).toEqual([0.5, 1, 2]);
  });

  it("copies the batch: emptied and filled again, the mesh is as it was", function () {
    var l = new Lines(),
      w = batch(1);

    l.set(w);

    var held = Array.from(
      l.mesh.geometry.attributes.position.array.slice(0, 9),
    );

    reset(w);
    stroke(w, [9, 9, 9, 8, 8, 8], 2, false, null, STYLE);
    expect(
      Array.from(l.mesh.geometry.attributes.position.array.slice(0, 9)),
    ).toEqual(held);
  });

  it("keeps its buffers while the batch has the same room, new ones when it grew", function () {
    var l = new Lines(),
      w = batch(1);

    l.set(w);

    var g = l.mesh.geometry;

    reset(w);
    stroke(w, [0, 0, 0, 1, 0, 0], 2, false, null, STYLE);
    l.set(w);
    expect(l.mesh.geometry).toBe(g);
    // (two vertices a point: the second point's first)
    expect(g.attributes.position.array[6]).toBe(1);
    w = batch(40);
    l.set(w);
    expect(l.mesh.geometry).not.toBe(g);
    expect(l.mesh.geometry.attributes.position.count).toBe(w.cap);
    // and empty again: nothing drawn
    l.set(reset(w));
    expect(l.mesh.visible).toBe(false);
  });

  it("an empty batch touches nothing it held", function () {
    var l = new Lines(),
      g;

    l.set(batch(1));
    g = l.mesh.geometry;
    // (of another size, too)
    l.set(strokes(512));
    expect(l.mesh.visible).toBe(false);
    expect(l.count).toBe(0);
    expect(l.mesh.geometry).toBe(g);
  });

  it("is drawn over what stands in front of it only when asked to be", function () {
    expect(new Lines().material.depthTest).toBe(true);
    expect(
      new Lines({ depthTest: false, renderOrder: 7 }).material.depthTest,
    ).toBe(false);
    expect(new Lines({ renderOrder: 7 }).mesh.renderOrder).toBe(7);
    expect(new Lines().material.depthWrite).toBe(false);
  });

  it("lit: a Lambert taking shadows, the batch's normals with it; else as given", function () {
    var plain = new Lines(),
      l = new Lines({ lit: true, ground: true }),
      w = batch(1),
      shader = {
        uniforms: {},
        vertexShader: ShaderLib.lambert.vertexShader,
        fragmentShader: ShaderLib.lambert.fragmentShader,
      };

    plain.set(w);
    l.set(w);
    expect(plain.material.isMeshLambertMaterial).toBeUndefined();
    expect(plain.mesh.receiveShadow).toBe(false);
    expect(plain.mesh.geometry.attributes.normal).toBeUndefined();
    expect(l.material.isMeshLambertMaterial).toBe(true);
    expect(l.mesh.receiveShadow).toBe(true);
    expect(
      Array.from(l.mesh.geometry.attributes.normal.array.slice(0, 3)),
    ).toEqual([0, 1, 0]);
    // the ribbon and the dash are in three's own shader, and the chunks a
    // patch chained after this one looks for still are
    l.material.onBeforeCompile(shader);
    expect(shader.uniforms.viewport.value).toBe(l.viewport);
    expect(shader.vertexShader).toContain("vec3 transformed = spot;");
    expect(shader.vertexShader).toContain(
      "gl_Position = projectionMatrix * at;",
    );
    expect(shader.fragmentShader).toContain("vDash.z > 0.0");
    expect(shader.fragmentShader).toContain("normal = normalize( vNormal );");
    ["#include <common>", "#include <fog_vertex>"].forEach(function (chunk) {
      expect(shader.vertexShader).toContain(chunk);
    });
    [
      "#include <common>",
      "#include <lights_fragment_end>",
      "#include <fog_fragment>",
    ].forEach(function (chunk) {
      expect(shader.fragmentShader).toContain(chunk);
    });
  });

  it("a width in scene units is that many pixels at the depth it lies at; under one it stays one, fainter", function () {
    var out = [0, 0];

    // 3/45.25 of a tile where a tile is 64 px: 4.24 px, whole
    expect(drawn(3 / 45.2548, 64, out)[0]).toBeCloseTo(4.243, 3);
    expect(out[1]).toBe(1);
    // where a tile is 8 px: half a pixel's worth, drawn a pixel at 0.53
    drawn(3 / 45.2548, 8, out);
    expect(out[0]).toBe(1);
    expect(out[1]).toBeCloseTo(0.53, 2);
  });

  it("with a least width it is never thinner than that, nor fainter", function () {
    var out = [0, 0];

    drawn(3 / 45.2548, 8, out, 1.5);
    expect(out).toEqual([1.5, 1]);
    expect(drawn(3 / 45.2548, 64, out, 1.5)[0]).toBeCloseTo(4.243, 3);
    expect(new Lines({ least: 1.5 }).material.uniforms.least.value).toBe(1.5);
    expect(new Lines().material.uniforms.least.value).toBe(1);
  });

  it("on the ground: among the opaque, blended, tested from nearer the eye", function () {
    var l = new Lines({ ground: true, pull: 0.15 }),
      m = l.material;

    expect(m.transparent).toBe(false);
    expect(m.depthTest).toBe(true);
    expect(m.depthWrite).toBe(false);
    expect(m.blending).toBe(CustomBlending);
    // the canvas's alpha stays whole under a see-through line
    expect(m.blendSrcAlpha).toBe(OneFactor);
    expect(m.uniforms.pull.value).toBe(0.15);
    // any other line is see-through, in its order, pulled only if asked
    expect(new Lines().material.transparent).toBe(true);
    expect(new Lines().material.uniforms.pull.value).toBe(0);
    expect(new Lines({ pull: 0.1 }).material.uniforms.pull.value).toBe(0.1);
  });
});
