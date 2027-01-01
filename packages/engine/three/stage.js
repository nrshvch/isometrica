/**
 * The generic three.js layer's start: a renderer on a canvas, a scene and a
 * perspective camera, drawn on demand. info() hands tests what was drawn.
 * See .claude/skills/go3d/SKILL.md, section 7.
 */
import {
  WebGLRenderer,
  Scene,
  PerspectiveCamera,
  PCFShadowMap,
  SRGBColorSpace,
} from "three";
import { Left } from "./left.js";

function attributeBytes(a) {
  return a ? a.array.byteLength : 0;
}

export function bufferBytes(root) {
  var seen = new Set(),
    total = 0;

  root.traverse(function (o) {
    if (!o.isMesh) return;
    if (o.isInstancedMesh)
      total +=
        attributeBytes(o.instanceMatrix) + attributeBytes(o.instanceColor);
    if (seen.has(o.geometry)) return;
    seen.add(o.geometry);
    for (var name in o.geometry.attributes)
      total += attributeBytes(o.geometry.attributes[name]);
    total += attributeBytes(o.geometry.index);
  });

  return total;
}

/**
 * @param {{canvas: HTMLCanvasElement, width: number, height: number,
 *   pixelRatio?: number, shadows?: boolean, left?: boolean}} options
 *   left: the scene is left-handed (left.js) - `world`, the root to add
 *   it under, is its mirror; else `world` is the scene itself
 */
export default function Stage(options) {
  var width = options.width,
    height = options.height,
    renderer = new WebGLRenderer({
      canvas: options.canvas,
      antialias: true,
      powerPreference: "high-performance",
    }),
    scene = new Scene(),
    camera = new PerspectiveCamera(40, width / height, 0.1, 1000),
    world = options.left ? Left() : scene;

  if (world !== scene) scene.add(world);

  renderer.outputColorSpace = SRGBColorSpace;
  renderer.setPixelRatio(options.pixelRatio || 1);
  renderer.setSize(width, height, false);
  // the counts of one frame, its passes with it: reset by render() here,
  // not by three at every render of its own
  renderer.info.autoReset = false;

  if (options.shadows) {
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = PCFShadowMap;
  }

  var stage = {
    renderer: renderer,
    scene: scene,
    world: world,
    camera: camera,
    frames: 0,
    // passes drawn before the scene each frame: functions of (renderer,
    // scene), e.g. a depth map of the scene's own to read in its shaders
    passes: [],

    resize: function (w, h) {
      width = w;
      height = h;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    },

    // draws the scene now; call it when something changed
    // @hot every frame
    render: function () {
      renderer.info.reset();
      for (var i = 0; i < stage.passes.length; i++)
        stage.passes[i](renderer, scene);
      renderer.render(scene, camera);
      stage.frames++;
    },

    // what the last render() drew
    info: function () {
      var r = renderer.info.render;

      return {
        calls: r.calls,
        triangles: r.triangles,
        lines: r.lines,
        points: r.points,
        geometries: renderer.info.memory.geometries,
        textures: renderer.info.memory.textures,
      };
    },

    // bytes of every buffer the scene's meshes hold (geometry attributes,
    // indices, instance matrices and colours), each geometry counted once
    bytes: function () {
      return bufferBytes(scene);
    },

    dispose: function () {
      renderer.dispose();
    },
  };

  return stage;
}
