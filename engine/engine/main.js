// engine - entry point: every part of the engine loaded, and the namespace
// they hang on (Isometrica.Engine) handed out as the default export.
import namespace from "namespace";
import "./config.js";
import "./counters.js";
import "./flags.js";
import "./resolution.js";
import "./gl/glcore.js";
import "./render/deferred.js";
import "./render/turn.js";
import "./stats.js";
import "./game.js";
import "./gameobject.js";
import "./component.js";
import "./gameObjects/camera.js";
import "./components/cameracomponent.js";
import "./components/transformcomponent.js";
import "./components/spriterenderer.js";
import "./lib/assetmanager/assetmanager.js";
import "./spritemanager.js";
import "./components/textrenderer.js";
import "./components/animatedspriterenderer.js";
import "./components/renderer.js";
import "./coroutine.js";

export default namespace("Isometrica.Engine");
