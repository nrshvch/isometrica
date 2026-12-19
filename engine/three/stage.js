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

/**
 * @param {{canvas: HTMLCanvasElement, width: number, height: number,
 *   pixelRatio?: number, shadows?: boolean}} options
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
    camera = new PerspectiveCamera(40, width / height, 0.1, 1000);

  renderer.outputColorSpace = SRGBColorSpace;
  renderer.setPixelRatio(options.pixelRatio || 1);
  renderer.setSize(width, height, false);
  // three resets renderer.info every render() unless told not to; tests
  // want the counts of the one frame
  renderer.info.autoReset = true;

  if (options.shadows) {
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = PCFShadowMap;
  }

  var stage = {
    renderer: renderer,
    scene: scene,
    camera: camera,
    frames: 0,

    resize: function (w, h) {
      width = w;
      height = h;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    },

    // draws the scene now; call it when something changed
    render: function () {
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

    dispose: function () {
      renderer.dispose();
    },
  };

  return stage;
}
