/**
 * Art round 01's lab scene (go3d/rounds/01-block/OPTIONS.md): the block of
 * data.js drawn by option a, b, c or d, day or night, level 0 (full) or 1
 * (simplified). ?opt=a|b|c|d&time=day|night&level=0|1&cam=wide|close (&tx=&tz=&yaw=&tilt=&cd=
 * to move it); keys
 * a-d the option, n day or night, 0 and 1 the level, without reloading.
 * Each option, level and time is built once, then only shown or hidden.
 */
import { Group, Mesh, PCFShadowMap, VSMShadowMap } from "three";
import { InstancePool, Orbit } from "engine-three";
import { TREES, LAMP, heightAt } from "./data.js";
import { Rig, geometry, bytes, pool } from "./kit.js";
import A from "./a.js";
import B from "./b.js";
import C from "./c.js";
import Dd from "./d.js";

var OPTIONS = { a: A, b: B, c: C, d: Dd };

// the cameras the sheets use: the whole block, and close on the houses
var CAMS = {
  wide: { x: 8, y: 0.4, z: 4.9, yaw: 18, tilt: 40, distance: 15 },
  close: { x: 3.6, y: 0.6, z: 4.6, yaw: 32, tilt: 30, distance: 7.2 },
};

export function round1(stage, params) {
  var scene = stage.scene,
    rig = new Rig(scene),
    cam = CAMS[params.get("cam") || "wide"] || CAMS.wide,
    orbit = new Orbit({
      x: +(params.get("tx") || cam.x),
      y: cam.y,
      z: +(params.get("tz") || cam.z),
      yaw: +(params.get("yaw") || cam.yaw),
      tilt: +(params.get("tilt") || cam.tilt),
      distance: +(params.get("cd") || cam.distance),
      minDistance: 2,
      maxDistance: 80,
    }),
    state = {
      opt: OPTIONS[params.get("opt")] ? params.get("opt") : "a",
      night: params.get("time") === "night",
      level: params.get("level") === "1" ? 1 : 0,
    },
    built = {},
    pools = {},
    uniforms = {},
    shown = null;

  // an option's uniforms and materials, once
  function looks(key) {
    if (!uniforms[key]) {
      var o = OPTIONS[key],
        u = { night: { value: 0 }, glow: { value: o.glow } };

      uniforms[key] = { u: u, m: o.materials(u, params) };
      if (uniforms[key].m.line) inkFor(uniforms[key].m.line);
    }
    return uniforms[key];
  }

  // option key's level as a group: the merged block, trees instanced, water,
  // its lines (d); counted
  function make(key, level) {
    var o = OPTIONS[key],
      L = looks(key),
      parts = o.build(level, params),
      group = new Group(),
      solid = new Mesh(geometry(parts.solid, o.texel), L.m.solid),
      facts = {
        triangles: parts.solid.triangles,
        bytes: bytes(parts.solid, o.texel),
        meshes: 1,
        trees: 0,
      };

    solid.castShadow = solid.receiveShadow = true;
    solid.matrixAutoUpdate = false;
    group.add(solid);

    // trees: an InstancedMesh a kind, poses from data.js
    for (var k = 0; k < 2; k++) {
      var g = parts.trees[k],
        n = 0,
        p = new InstancePool(
          geometry(g, o.texel),
          L.m.tree || L.m.solid,
          TREES.length / 4,
          {
            still: true,
            castShadow: true,
            receiveShadow: !o.soft,
          },
        );

      for (var t = 0; t < TREES.length; t += 4) {
        if (TREES[t + 2] !== k) continue;
        var x = TREES[t],
          z = TREES[t + 1],
          s = TREES[t + 3];

        p.pose(n++, x, heightAt(x, z) - 0.02, z, t * 1.7, s, s, s);
      }
      p.commit(n);
      group.add(p.mesh);
      facts.triangles += g.triangles * n;
      facts.trees += g.triangles * n;
      facts.bytes += bytes(g, o.texel) + n * 64;
      facts.meshes++;
    }

    if (parts.water) {
      var water = new Mesh(geometry(parts.water, o.texel), L.m.water);

      water.receiveShadow = true;
      water.renderOrder = 1;
      water.matrixAutoUpdate = false;
      group.add(water);
      facts.triangles += parts.water.triangles;
      facts.bytes += bytes(parts.water, o.texel);
      facts.meshes++;
    }
    if (parts.lines) {
      group.add(parts.lines);
      var seg = parts.lines.geometry.attributes.instanceStart.data.array;

      // a segment is drawn as a screen-wide quad: two triangles
      facts.lines = seg.length / 6;
      facts.bytes += seg.byteLength;
      facts.meshes++;
    }
    facts.texture = o.textureBytes ? o.textureBytes(params) : 0;
    group.userData.facts = facts;
    return group;
  }

  function show() {
    var key = state.opt,
      id = key + state.level,
      o = OPTIONS[key],
      L = looks(key);

    if (!built[id]) {
      built[id] = make(key, state.level);
      scene.add(built[id]);
    }
    if (!pools[key]) {
      pools[key] = pool(LAMP[0], LAMP[1] - 0.19, 1.7, o.pool.rgb, o.pool.steps);
      scene.add(pools[key]);
    }
    for (var b in built) built[b].visible = b === id;
    for (var p in pools) pools[p].visible = p === key && state.night;
    L.u.night.value = state.night ? 1 : 0;
    if (L.m.line) L.m.line.color.set(state.night ? o.ink.night : o.ink.day);
    rig.apply(state.night ? o.night : o.day);
    var type = o.soft ? VSMShadowMap : PCFShadowMap;

    if (stage.renderer.shadowMap.type !== type)
      stage.renderer.shadowMap.type = type;
    shown = built[id];
    update.facts.option = key;
    update.facts.name = o.name;
    update.facts.time = state.night ? "night" : "day";
    update.facts.level = state.level;
    Object.assign(update.facts, shown.userData.facts);
  }

  // screen-wide lines are as wide as the canvas says
  function inkFor(line) {
    var c = stage.renderer.domElement;

    line.resolution.set(
      c.width / stage.renderer.getPixelRatio(),
      c.height / stage.renderer.getPixelRatio(),
    );
  }

  function place() {
    orbit.apply(stage.camera);
    for (var k in uniforms) if (uniforms[k].m.line) inkFor(uniforms[k].m.line);
  }

  function update() {}

  update.facts = {};
  update.orbit = orbit;
  update.place = place;
  update.key = function (k) {
    if (OPTIONS[k]) state.opt = k;
    else if (k === "n") state.night = !state.night;
    else if (k === "0" || k === "1") state.level = +k;
    else return;
    show();
  };
  update.readout = function () {
    var f = update.facts;

    return (
      "round 01, option " +
      f.option +
      " (" +
      f.name +
      "), " +
      f.time +
      ", level " +
      f.level +
      "\n" +
      f.triangles +
      " triangles in the block, " +
      (f.bytes / 1024).toFixed(0) +
      " KB of buffers" +
      (f.texture
        ? ", " + (f.texture / 1024).toFixed(0) + " KB of texture"
        : "") +
      "\nkeys: a b c d option, n day/night, 0 1 level"
    );
  };

  show();
  place();
  // for the sheets: every option, level and time a still
  window.__round1 = function (opt, night, level) {
    state.opt = opt;
    state.night = night;
    state.level = level;
    show();
    return update.facts;
  };
  return update;
}
