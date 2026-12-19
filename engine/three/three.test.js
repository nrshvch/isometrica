import { describe, expect, it } from "vitest";
import {
  BoxGeometry,
  Matrix4,
  MeshBasicMaterial,
  Quaternion,
  Vector3,
  PerspectiveCamera,
} from "three";
import ChunkBatch from "./chunkbatch.js";
import InstancePool from "./instancepool.js";
import Orbit from "./orbit.js";
import { bufferBytes } from "./stage.js";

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
  it("keeps the tilt in its caps and the distance in its bounds", function () {
    var o = new Orbit({ tilt: 90, distance: 1e6 });

    expect(o.tilt).toBe(70);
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

  it("pans along the ground as seen from the camera", function () {
    var o = new Orbit({ yaw: 0 });

    o.pan(0, 1);
    expect(o.z).toBeCloseTo(-1);
    o.pan(1, 0);
    expect(o.x).toBeCloseTo(1);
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
    var pool = new InstancePool(
      new BoxGeometry(),
      new MeshBasicMaterial(),
      8,
      { colours: true, still: true },
    );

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
});
