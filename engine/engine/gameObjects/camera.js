import namespace from "namespace";
import GameObject from "../gameobject.js";
import CameraComponent from "../components/cameracomponent.js";

namespace("Isometrica.Engine").Camera = CameraObject;

function CameraObject(name) {
    GameObject.call(this, name || "camera");
    this.addComponent(new CameraComponent());
}

CameraObject.prototype = Object.create(GameObject.prototype);

export default CameraObject;
