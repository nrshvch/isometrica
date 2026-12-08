//TODO when viewport canvas is scaled the image becomes blurry. CSS3 imageRendering works, but not for Webkit.
// http://jsfiddle.net/VAXrL/21/ this fiddle show if browser supports it somehow.
// http://phrogz.net/tmp/canvas_image_zoom.html
import Events from "../events/main.js";
import config from "./config.js";
import Flags from "./flags.js";
import Counters from "./counters.js";

Flags.define("screenPixels", "B3: zoomed out, the backing store at the page's own pixels and the zoom in the projection (Viewport#setSize)");
Flags.define("pinchZoom", "B16: with screenPixels, any zoom on a canvas the page's size, never re-made but by a resize - zoomed in, the frame drawn in its corner and enlarged (Viewport#setSize, anyZoom)");
Flags.define("devicePixels", "B17: with screenPixels, the canvas at the device's pixels (devicePixelRatio), the frame never finer than a texel - enlarged by the renderer where a texel covers several (Viewport#setSize, enlarge); with pixelLight, the frame the device's own pixels at every zoom");
Flags.define("pixelLight", "B18: with screenPixels, the frame at the page's CSS pixels at every zoom - lit, shadowed and dithered a pixel of it at a time, sprites NEAREST - on a canvas at the device's pixels, enlarged onto it by the renderer (NEAREST by a whole number, sharp bilinear a fraction); targets made on a resize only (Viewport#setSize, frameWidth)");

/**
 * @param {Graphics} graphics
 * @param {HTMLCanvasElement} canvas @optional
 * @constructor
 */
function Viewport(graphics, canvas) {
    //everything drawn in WebGL (config.gl): what it draws on is what is
    //shown, in the place of the canvas given - nothing copied over to
    //it, and no 2D context on it
    var shown = config.gl !== null && config.gl !== undefined ? config.gl.canvas : null;

    if (shown && canvas && shown !== canvas) {
        shown.id = canvas.id;
        shown.className = canvas.className;
        if (canvas.parentNode)
            canvas.parentNode.replaceChild(shown, canvas);
    }

    this.camera = null;
    this.canvas = shown || canvas || document.createElement('canvas');
    this.context = shown ? null : this.canvas.getContext("2d");
    if (this.context !== null) {
        this.context.imageSmoothingEnabled = false;
        this.context.webkitImageSmoothingEnabled = false;
    }
    this.graphics = graphics;
    this.width = 0;
    this.height = 0;

    this.viewportMatrix = new Float32Array(16);

    //generate layers - canvases of their own to draw on, unless it is all
    //drawn in WebGL
    this.layers = [];
    for (var i = 0; i < (shown ? 0 : config.layersCount); i++) {
        var cnv = document.createElement("canvas");
        this.layers[i] = cnv.getContext("2d");
        this.layers[i].imageSmoothingEnabled = false;
        //this.layers[i].webkitImageSmoothingEnabled = false;
    }

    var viewport = this;
    window.addEventListener('resize', function(){
        viewport.setSize(viewport.canvas.offsetWidth, viewport.canvas.offsetHeight);
    });

    //the device's pixels (devicePixels, pixelLight): its ratio watched, and
    //the canvas' size in them as the browser lays it out, where it says
    this.deviceBox = null;
    if (Flags.on.devicePixels || Flags.on.pixelLight)
        watchDevice(this);

    function mouse(event) {
        return function (e) {
            locate(viewport, e, e);
            Events.fire(viewport, event, e);
            e.preventDefault();
        };
    }

    this.canvas.addEventListener("mousedown", mouse(this.events.pointerdown));
    this.canvas.addEventListener("mouseup", mouse(this.events.pointerup));
    this.canvas.addEventListener("mousemove", mouse(this.events.pointermove));
    this.canvas.addEventListener("mousein", mouse(this.events.pointerin));
    this.canvas.addEventListener("mouseout", mouse(this.events.pointerout));

    /* touches */

    //One finger is a pointer, the same as the mouse. The moment a second
    //one comes down, whatever the first had started is called off rather
    //than finished - it is not a tap - and the two of them pinch instead.
    //Once they let go, nothing more happens until every finger is up.
    var touch = null,   //identifier of the finger that is the pointer
        pinch = null,   //the two fingers pinching, and how far apart they started
        spent = false,  //a pinch is over, but fingers from it are still down
        gesture = false;//Safari is pinching, see gesturestart

    this.canvas.addEventListener("touchstart", function (e) {
        e.preventDefault();

        if (pinch !== null || spent)
            return;

        if (e.touches.length === 1) {
            var t = e.changedTouches[0];
            touch = t.identifier;
            Events.fire(viewport, viewport.events.pointerdown, touched(viewport, t));
            return;
        }

        var first = touch === null ? null : find(e.touches, touch);
        touch = null;
        if (first !== null)
            Events.fire(viewport, viewport.events.pointerout, touched(viewport, first));

        var a = e.touches[0],
            b = e.touches[1],
            args = between(viewport, a, b);

        pinch = {a: a.identifier, b: b.identifier, distance: args.distance, angle: args.angle};
        args.scale = 1;
        args.rotation = 0;
        Events.fire(viewport, viewport.events.pinchstart, args);
    });

    this.canvas.addEventListener("touchmove", function (e) {
        e.preventDefault();

        if (pinch !== null) {
            var a = find(e.touches, pinch.a),
                b = find(e.touches, pinch.b);

            if (a === null || b === null)
                return;

            var args = between(viewport, a, b);
            args.scale = pinch.distance > 0 ? args.distance / pinch.distance : 1;
            //how far the fingers have turned since they came down, in
            //degrees, clockwise as the screen has it - the short way round
            args.rotation = ((args.angle - pinch.angle + 540) % 360) - 180;
            Events.fire(viewport, viewport.events.pinch, args);
            return;
        }

        var t = touch === null ? null : find(e.changedTouches, touch);
        if (t !== null)
            Events.fire(viewport, viewport.events.pointermove, touched(viewport, t));
    });

    function lift(event) {
        return function (e) {
            e.preventDefault();

            if (pinch !== null) {
                if (find(e.touches, pinch.a) === null || find(e.touches, pinch.b) === null) {
                    pinch = null;
                    spent = true;
                    Events.fire(viewport, viewport.events.pinchend);
                }
            } else {
                var t = touch === null ? null : find(e.changedTouches, touch);
                if (t !== null) {
                    touch = null;
                    Events.fire(viewport, event, touched(viewport, t));
                }
            }

            if (e.touches.length === 0)
                spent = false;
        };
    }

    this.canvas.addEventListener("touchend", lift(this.events.pointerup));
    //the finger did not let go of anything, so it is not a tap either
    this.canvas.addEventListener("touchcancel", lift(this.events.pointerout));
    this.canvas.addEventListener("touchleave", lift(this.events.pointerout));

    /* trackpad pinch */

    //Chrome, Firefox and Edge turn a trackpad pinch into wheel events with
    //ctrl held, which is also what ctrl and a mouse wheel make. They come
    //with no start or end, so a pinch is taken to start with the first one
    //and to be over once they stop coming.
    var wheel = null;

    this.canvas.addEventListener("wheel", function (e) {
        if (!e.ctrlKey)
            return;

        //or the browser zooms the whole page
        e.preventDefault();

        if (pinch !== null || gesture)
            return;

        //spreading the fingers scrolls up, by as much as Chrome makes of
        //the scale; a mouse wheel's lines and pages are taken for about
        //as many pixels
        var delta = e.deltaY * (e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? 800 : 1);

        if (wheel === null) {
            wheel = {scale: 1, timer: 0};
            Events.fire(viewport, viewport.events.pinchstart, locate(viewport, e, {scale: 1}));
        }

        wheel.scale *= Math.exp(-delta / 100);
        Events.fire(viewport, viewport.events.pinch, locate(viewport, e, {scale: wheel.scale}));

        clearTimeout(wheel.timer);
        wheel.timer = setTimeout(function () {
            wheel = null;
            Events.fire(viewport, viewport.events.pinchend);
        }, WHEEL_PINCH_END);
    }, {passive: false});

    //Safari has events of its own for a trackpad pinch, scale worked out
    //and all. On a touch screen it sends them next to the touches, which
    //are already being followed above, so those are left alone.
    this.canvas.addEventListener("gesturestart", function (e) {
        e.preventDefault();

        if (touch !== null || pinch !== null || spent || wheel !== null)
            return;

        gesture = true;
        Events.fire(viewport, viewport.events.pinchstart, locate(viewport, e, {scale: 1}));
    });

    this.canvas.addEventListener("gesturechange", function (e) {
        e.preventDefault();

        if (!gesture)
            return;

        Events.fire(viewport, viewport.events.pinch, locate(viewport, e, {scale: e.scale, rotation: e.rotation}));
    });

    this.canvas.addEventListener("gestureend", function (e) {
        e.preventDefault();

        if (!gesture)
            return;

        gesture = false;
        Events.fire(viewport, viewport.events.pinchend);
    });
}

//how long after the last ctrl + wheel a pinch made of them is over, in ms
var WHEEL_PINCH_END = 200;

/**
 * The device's pixels a page pixel (window.devicePixelRatio; a bench sets
 * it per scene), 1 where there is none.
 */
function deviceRatio() {
    var r = typeof window !== "undefined" ? window.devicePixelRatio : 1;

    return r > 0 ? r : 1;
}

/**
 * With devicePixels or pixelLight: setSize again when the device's ratio changes (the
 * window moved to another screen, the browser's own zoom), and when the
 * canvas' size in device pixels (ResizeObserver's device-pixel-content-box,
 * exact where the browser has it) is not what the backing store was made.
 */
function watchDevice(viewport) {
    function again() {
        if (viewport.displayWidth !== null)
            viewport.setSize(viewport.displayWidth, viewport.displayHeight);
    }

    if (typeof window.matchMedia === "function") {
        var watch = function () {
            var mq = window.matchMedia("(resolution: " + deviceRatio() + "dppx)"),
                done = false,
                changed = function () {
                    if (done)
                        return;
                    done = true;
                    watch();
                    again();
                };

            if (mq.addEventListener)
                mq.addEventListener("change", changed, {once: true});
            else if (mq.addListener)
                mq.addListener(changed);
        };

        watch();
    }

    if (typeof ResizeObserver === "function") {
        try {
            new ResizeObserver(function (entries) {
                var e = entries[entries.length - 1],
                    box = e.devicePixelContentBoxSize && e.devicePixelContentBoxSize[0];

                if (!box)
                    return;

                viewport.deviceBox = [box.inlineSize, box.blockSize, e.contentRect.width, e.contentRect.height, deviceRatio()];
                if (viewport.canvas.width !== box.inlineSize || viewport.canvas.height !== box.blockSize)
                    again();
            }).observe(viewport.canvas, {box: "device-pixel-content-box"});
        } catch {
            //no device-pixel-content-box: width × ratio, rounded
        }
    }
}

//the canvas' size in device pixels for its size on the page, width by
//height, and the device's pixels a page pixel: as the browser said it lays
//it out, if that is for this size and ratio (its pixels are what is shown,
//devicePixelRatio or not - an emulated screen scaled to fit), else
//devicePixelRatio and the size rounded
function deviceSize(viewport, width, height, out) {
    var b = viewport.deviceBox,
        ratio = deviceRatio();

    if (b !== null && b[4] === ratio && b[2] > 0 && Math.abs(b[2] - width) < 1 && Math.abs(b[3] - height) < 1) {
        out[0] = b[0];
        out[1] = b[1];
        out[2] = b[0] / b[2];
    } else {
        out[0] = Math.round(width * ratio);
        out[1] = Math.round(height * ratio);
        out[2] = ratio;
    }

    return out;
}

//(setSize's: width, height, ratio)
var device = [0, 0, 1];

/**
 * Puts where on the canvas a mouse, touch or gesture event happened on
 * target, as gameViewportX and gameViewportY: in the viewport's own
 * pixels, which are only the page's while the camera is not zoomed.
 */
function locate(viewport, e, target) {
    //where the canvas is with nothing laid over how it is shown - while
    //a pinch scales and turns it on the page (restRect), not where that
    //puts it, or the fingers would be taken for elsewhere as it turns
    var rect = viewport.restRect || viewport.canvas.getBoundingClientRect();

    target.gameViewportX = (e.clientX - rect.left) / viewport.pixelSize;
    target.gameViewportY = (e.clientY - rect.top) / viewport.pixelSize;

    return target;
}

/**
 * A finger's touch, located (locate) and marked as a finger's - touch
 * true - for whatever goes by how far a finger goes or how quickly it
 * comes down again, which a mouse does differently.
 */
function touched(viewport, t) {
    t.touch = true;

    return locate(viewport, t, t);
}

/**
 * The spot halfway between two fingers, and how far apart they are in
 * page pixels.
 */
function between(viewport, a, b) {
    var dx = b.clientX - a.clientX,
        dy = b.clientY - a.clientY,
        args = locate(viewport, {clientX: a.clientX + dx / 2, clientY: a.clientY + dy / 2}, {});

    args.distance = Math.sqrt(dx * dx + dy * dy);
    //which way one finger is from the other, in degrees
    args.angle = Math.atan2(dy, dx) * 180 / Math.PI;

    return args;
}

function find(touches, identifier) {
    for (var i = 0; i < touches.length; i++) {
        if (touches[i].identifier === identifier)
            return touches[i];
    }

    return null;
}

var p = Viewport.prototype;

p.events = {
    update: 0,
    resize: 1,
    pointerdown: 2,
    pointerup: 3,
    pointermove: 4,
    pointerin: 5,
    pointerout: 6,
    //two fingers, a trackpad or ctrl + wheel. Each comes with the spot it
    //is about, as gameViewportX and gameViewportY, and scale: how much
    //closer it would have things than when it started
    pinchstart: 7,
    pinch: 8,
    pinchend: 9
};

p._active = true;

/**
 * @type {int[]}
 */
p.size = null;

/**
 * Size of the picture, in its own pixels - what is drawn into and what
 * the camera sees
 */
p.width = null;
p.height = null;

/**
 * Size it takes on the page, in page pixels
 */
p.displayWidth = null;
p.displayHeight = null;

/**
 * How many page pixels across each of its own pixels takes: the camera's
 * zoom, see CameraComponent#zoom
 * @type {number}
 */
p.pixelSize = 1;

/**
 * What the picture is drawn into, in pixels of its backing store: its own
 * size, or with screenPixels and zoomed out the page's (setSize).
 */
p.backingWidth = 0;
p.backingHeight = 0;

/**
 * Pixels of the backing store across one of its own: 1, or zoomed out with
 * screenPixels the zoom as a fraction p / snap - 0.667 as 2 / 3 - for the
 * renderer to put in its projection.
 * @type {number}
 */
p.scale = 1;

/**
 * Its own pixels the camera moves by on the backing store's whole ones
 * (CameraComponent#getWorldToScreen): 1, or zoomed out with screenPixels
 * the q of scale, so the picture scrolls a whole pixel at a time and what is
 * picked out of a picture for a pixel stays put - with anyZoom, at a zoom no
 * such fraction, 1 / scale (a whole pixel of the frame, not a steady pick).
 * @type {number}
 */
p.snap = 1;

/**
 * With pinchZoom (and screenPixels, in WebGL): any zoom is drawn as it is,
 * the backing store always the page's pixels (setSize) - for a pinch to
 * zoom the camera itself, not the page's scale of the frame.
 * @type {boolean}
 */
p.anyZoom = false;

/**
 * The backing store the same size at every zoom - the page's pixels
 * (anyZoom) or the device's (devicePixels) - and zoomed in the frame drawn
 * in its corner, enlarged by the renderer (enlarge).
 * @type {boolean}
 */
p.fixed = false;

/**
 * Device pixels a page pixel: devicePixelRatio with devicePixels or
 * pixelLight, else 1.
 * @type {number}
 */
p.ratio = 1;

/**
 * With pixelLight, the frame the renderer draws into the corner of the
 * backing store, in its own pixels: the page's CSS pixels - or with
 * devicePixels the device's - at every zoom; scale of them across one of
 * the camera's. 0 without: the frame is the backing store, or zoomed in the
 * camera's width by height.
 * @type {number}
 */
p.frameWidth = 0;
p.frameHeight = 0;

/**
 * With devicePixels, a texel at least a device pixel (zoom × ratio ≥ 1) -
 * or with pixelLight, the page's pixels on the device's: the device's
 * pixels across one of the frame's, for the renderer to enlarge it by onto
 * the canvas from its top left - NEAREST by a whole number, sharp bilinear
 * by a fraction. 0: stretched over the canvas (anyZoom alone), or nothing
 * to enlarge; 1 (pixelLight): the frame is the canvas'.
 * @type {number}
 */
p.enlarge = 0;

/**
 * Where the canvas is on the page with no transform on it, for touches
 * and the pointer to be located by while one is (a pinch scaling and
 * turning what is shown) - or null, to go by where it is.
 * @type {DOMRect|null}
 */
p.restRect = null;

/**
 * 4x4 viewport matrix
 * @type {Array}
 */
p.viewportMatrix = null;

/**
 * @type {CameraObject}
 */
p.camera = null;

/**
 * @type {HTMLCanvasElement}
 */
p.canvas = null;

/**
 * null while everything is drawn in WebGL (config.gl)
 * @type {CanvasRenderingContext2D}
 */
p.context = null;

p.start = function(){
    this.setSize(this.canvas.offsetWidth, this.canvas.offsetHeight);
}

/**
 * The picture is drawn at the camera's own resolution, and stretched over
 * as much of the page as the canvas takes. Like a retina screen, the other
 * way round: zoomed in, fewer pixels are drawn and each takes more of the
 * page; zoomed out, more of them are, each taking less.
 *
 * With screenPixels, zoomed out the backing store is the page's own pixels
 * and the renderer draws its pixels scale of one across (backingWidth,
 * scale, snap): what it sees, width and height, and everything given in its
 * pixels stay as they were. With pinchZoom too (anyZoom), any zoom, and
 * the backing store the page's at every zoom: zoomed in, the renderer draws
 * width by height into its corner and enlarges it. With devicePixels, the
 * same with the device's pixels for the page's and zoom × ratio for the
 * zoom: never finer than a texel (enlarge). With pixelLight, the backing
 * store the device's pixels, and the frame (frameWidth) the page's CSS
 * pixels at every zoom - in and out, scale of them a camera's pixel -
 * enlarged onto it by ratio; with devicePixels too, the device's pixels,
 * not enlarged. Skill rendering, camera.md, Zoomed out and Fingers.
 *
 * @param {number} width on the page, in page pixels
 * @param {number} height
 */
p.setSize = function (width, height) {
    var zoom = this.camera !== null ? this.camera.camera.zoom : 1,
        //drawn in WebGL only: the 2D path draws in its own pixels
        gl = Flags.on.screenPixels && this.context === null,
        lit = gl && Flags.on.pixelLight,
        onDevice = gl && (Flags.on.devicePixels || lit),
        ratio = this.ratio = onDevice ? deviceSize(this, width, height, device)[2] : 1,
        //with pixelLight, the frame's pixels a page pixel: the page's, or
        //with devicePixels (or fewer device pixels than the page's) the
        //device's
        per = lit && (Flags.on.devicePixels || ratio < 1) ? ratio : 1,
        //the device's pixels a texel - with pixelLight the frame's: whole or
        //a fraction p / q if near one
        k = lit ? near(zoom * per) : onDevice ? near(zoom * ratio) : zoom,
        scaled = gl && k < 1,
        any = this.anyZoom = gl && Flags.on.pinchZoom,
        fixed = this.fixed = any || onDevice;

    this.displayWidth = width;
    this.displayHeight = height;
    this.pixelSize = zoom;
    this.scale = 1;
    this.snap = 1;
    this.enlarge = 0;
    this.frameWidth = 0;
    this.frameHeight = 0;

    //what the backing store is at every zoom (fixed): the page's pixels or
    //the device's (deviceSize, above)
    if (!onDevice) {
        device[0] = Math.round(width);
        device[1] = Math.round(height);
    }

    if (lit) {
        //the frame at the page's pixels (or the device's), in the corner of
        //the device's, enlarged onto them by the rest of the ratio
        fraction(this, k, fixed);
        this.pixelSize = this.scale / per;
        this.backingWidth = device[0];
        this.backingHeight = device[1];
        this.frameWidth = per === 1 ? Math.min(Math.round(width), device[0]) : device[0];
        this.frameHeight = per === 1 ? Math.min(Math.round(height), device[1]) : device[1];
        this.enlarge = per === 1 ? ratio : 1;
        width = this.width = Math.ceil(this.frameWidth / this.scale);
        height = this.height = Math.ceil(this.frameHeight / this.scale);
    } else if (scaled) {
        fraction(this, k, fixed);
        this.pixelSize = this.scale / ratio;
        this.backingWidth = device[0];
        this.backingHeight = device[1];
        //as much of the world as covers the page, to the last pixel
        width = this.width = Math.ceil(this.backingWidth / this.scale);
        height = this.height = Math.ceil(this.backingHeight / this.scale);
    } else {
        width = this.width = Math.round(width / zoom);
        height = this.height = Math.round(height / zoom);
        //any zoom: zoomed in, the frame is drawn into a corner of the page's
        //pixels and enlarged (the renderer's; skill rendering, camera.md) -
        //with devicePixels the device's, by k
        this.backingWidth = fixed ? device[0] : width;
        this.backingHeight = fixed ? device[1] : height;
        if (onDevice)
            this.enlarge = k;
    }

    //stretched, pixels stay square instead of blurring into each other;
    //shrunk, it is left to the browser to smooth them together
    this.canvas.style.imageRendering = zoom > 1 && !fixed ? "pixelated" : "";

    //setting a canvas' size re-makes it, even to the size it is: a fixed
    //one only on a resize (or the device's ratio changing)
    if (!fixed || this.canvas.width !== this.backingWidth || this.canvas.height !== this.backingHeight) {
        this.canvas.width = this.backingWidth;
        this.canvas.height = this.backingHeight;
        Counters.counts[Counters.CANVAS_SIZES]++;
    }

    //update viewport matrix: a pixel of the world to a pixel of the
    //screen, exactly - not a hair less across an odd number of them,
    //which far from the world's origin puts it hundreds of pixels off
    //where it is drawn (the lighting's dither and clouds go by it); the
    //middle on a whole pixel all the same
    this.viewportMatrix[0] = width / 2;
    this.viewportMatrix[5] = -height / 2;
    this.viewportMatrix[12] = (width/2)|0;
    this.viewportMatrix[13] = (height/2)|0;

    //update layer sizes
    for (var i = 0; i < this.layers.length; i++) {
        var ctx = this.layers[i];
        ctx.canvas.width = width;
        ctx.canvas.height = height;
    }

    Events.fire(this, this.events.resize, this);

    //a frame for the new size (the new loop; the old one draws anyway)
    var game = this.graphics !== null && this.graphics !== undefined ? this.graphics.game : null;

    if (game && typeof game.changed === "function" && game.scene.quiet)
        game.changed("viewport");

    return this;
};

//x as p / q, q up to MAX_SNAP, if it is within a hair of one - zoom × the
//device's ratio, 0.667 × 1.5 as 1 - else as it is
function near(x) {
    for (var q = 1; q <= MAX_SNAP; q++) {
        var p = Math.round(x * q);

        if (p > 0 && Math.abs(x - p / q) < 0.002)
            return p / q;
    }

    return x;
}

//zoom as p / q, q up to MAX_SNAP, into viewport's scale and snap - or as
//it is, snap 1, if it is no such fraction; with any zoom (a pinch on its
//way), as 1 / (1 / zoom): the camera on whole pixels of the frame
var MAX_SNAP = 9;

function fraction(viewport, zoom, any) {
    for (var q = 1; q <= MAX_SNAP; q++) {
        var p = Math.round(zoom * q);

        if (p > 0 && Math.abs(zoom - p / q) < 0.002) {
            viewport.scale = p / q;
            viewport.snap = q;
            return;
        }
    }

    viewport.scale = zoom;
    viewport.snap = any ? 1 / zoom : 1;
}

p.setCamera = function(camera){
    //this.setSize(this.canvas.offsetWidth, this.canvas.offsetHeight);//kostql
    this.camera = camera;

    //at the new camera's zoom
    if (this.displayWidth !== null)
        this.setSize(this.displayWidth, this.displayHeight);

    this.camera.camera.setViewport(this);

    return this;
};

/**
 *
 * @param val
 * @returns {boolean|*}
 */
p.active = function(val){
  if(val === undefined)
    return this._active;

    this._active = !!val;
};

export default Viewport;
