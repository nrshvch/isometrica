import { describe, it, expect } from "vitest";
import { DirectionalLight, Vector3 } from "three";
import CastMap from "./castmap";
import Sky from "./sky";

describe("castmap", function () {
  it("puts the scene's places into the map from the light's target, far out too", function () {
    var sky = new Sky(),
      map = new CastMap(sky, 2048),
      sun = new DirectionalLight(),
      u = sky.uniforms,
      at = new Vector3(37000.25, 12, -29000.5),
      dir = new Vector3(0.46, 0.25, 0.85).normalize();

    sun.target.position.copy(at);
    sun.position.copy(at).addScaledVector(dir, 400);
    sun.updateMatrixWorld();
    sun.target.updateMatrixWorld();
    map.fit(sun, 50, 300, 500, 1);

    function cast(x, y, z) {
      // as the shader: the place less the target, then the matrix
      return new Vector3(x, y, z)
        .sub(u.skyGroundAt.value)
        .applyMatrix4(u.skyGroundMatrix.value);
    }

    expect(u.skyGroundMap.value).toBe(map.target.depthTexture);
    expect(u.skyGroundAt.value.equals(at)).toBe(true);

    var mid = cast(at.x, at.y, at.z);

    expect(mid.x).toBeCloseTo(0.5, 6);
    expect(mid.y).toBeCloseTo(0.5, 6);
    expect(mid.z).toBeCloseTo(0.5, 6);

    // towards the light: the same texel, nearer
    var near = cast(at.x + dir.x * 40, at.y + dir.y * 40, at.z + dir.z * 40);

    expect(near.x).toBeCloseTo(0.5, 6);
    expect(near.y).toBeCloseTo(0.5, 6);
    expect(near.z).toBeCloseTo(0.5 - 40 / 200, 6);
    // the matrix holds no place of the world: a float keeps it
    u.skyGroundMatrix.value.elements.forEach(function (e) {
      expect(Math.abs(e)).toBeLessThan(2);
    });
    // stood off a texel and a half; before its depth a quarter texel
    // with no chunk to draw the map is not read: the shaders' switch off
    expect(u.skyGround.value[0]).toBe(0);
    expect(map.off).toBeCloseTo((1.5 * 100) / 2048, 6);
    map.made = true;
    map.render(null, null, false);
    expect(u.skyGround.value[0]).toBe(0);
    expect(map.drawn).toBe(0);
    map.any = true;
    map.fit(sun, 50, 300, 500, 1);
    expect(u.skyGround.value[0]).toBeCloseTo((1.5 * 100) / 2048, 6);
    expect(u.skyGround.value[1]).toBeCloseTo((0.25 * 100) / 2048 / 200, 8);
    expect(u.skyGround.value[2]).toBe(1);
    // and never further before it than 0.02 tile, the box wide
    map.fit(sun, 400, 0, 1000, 0.5);
    expect(u.skyGround.value[1]).toBeCloseTo(0.02 / 1000, 8);
    expect(u.skyGround.value[2]).toBe(0.5);
    map.dispose();
    expect(u.skyGroundMap.value).toBe(null);
  });
});
