//TODO when viewport canvas is scaled the image becomes blurry. CSS3 imageRendering works, but not for Webkit.
// http://jsfiddle.net/VAXrL/21/ this fiddle show if browser supports it somehow.
// http://phrogz.net/tmp/canvas_image_zoom.html
import Events from "../events/main.js";
import config from "./config.js";
import Flags from "./flags.js";
import Counters from "./counters.js";
import Resolution from "./resolution.js";

//on by default: P2 closed, the owner's preview of 05f (2026-12-08)
Flags.define("screenPixels", "B3, B18: in WebGL the canvas at the device's pixels (devicePixelRatio), made on a resize only; zoomed out the frame at the page's CSS pixels, sprites NEAREST, lit a pixel of it at a time - zoom 1 and in a texel's, the camera's pixels - enlarged onto the canvas by the renderer (NEAREST by a whole number, sharp bilinear a fraction) (Viewport#setSize, frameWidth, enlarge)", true);
Flags.define("pinchZoom", "B16: with screenPixels, any zoom - a pinch zooms the camera itself, nothing re-made (Viewport#setSize, anyZoom)", true);
Flags.define("octaveFrames", "B19: with screenPixels, zoomed out the frame drawn bigger and squashed: u of the city's pixels a pixel, as Config.resolution says (isometrica's: every texel down to zoom 0.5; the engine's own: never more than the screen), a power of two (from u 2 a pixel's colour the mean of the texels it covers) - the camera on whole ones of it, resampled onto the canvas by zoom x u x ratio - enlarged (NEAREST whole, sharp bilinear a fraction) or shrunk by an area filter, so a pinch moves only the resample; the targets made for its lowest (Viewport#setSize, room; engine/resolution.js)", false);
//the owner, 2026-12-09: zoomed out no more pixels than the page's CSS ones, smoothed by the GPU's bilinear
Flags.define("smoothOut", "B23: with screenPixels and without octaveFrames, zoomed out (under 1 only) the frame at the page's CSS pixels - never the device's density - each pixel's colour the GPU's bilinear of the sprite's texels (the picked texel at its edges), and the frame stretched onto the canvas plain bilinear; zoom 1 and in as without it (Viewport#smooth; GLFrame present; MEAN)", true);
Flags.define("fxaaOut", "B24: with smoothOut, zoomed out the frame antialiased by FXAA as it is stretched onto the canvas - edges found by luma, blended along them (Viewport#fxaa; GLFrame present, FXAA_FS)", true);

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

    //the device's pixels (screenPixels, in WebGL): its ratio watched, and
    //the canvas' size in them as the browser lays it out, where it says
    this.deviceBox = null;
    if (Flags.on.screenPixels && shown)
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
 * With screenPixels: setSize again when the device's ratio changes (the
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
 * not only whole numbers and fractions p / q (setSize) - for a pinch to
 * zoom the camera itself, nothing re-made.
 * @type {boolean}
 */
p.anyZoom = false;

/**
 * With screenPixels, in WebGL: the backing store the device's pixels at
 * every zoom, made on a resize only, and the frame drawn in its corner,
 * enlarged by the renderer (enlarge).
 * @type {boolean}
 */
p.fixed = false;

/**
 * Device pixels a page pixel: devicePixelRatio when fixed, else 1.
 * @type {number}
 */
p.ratio = 1;

/**
 * Zoomed out when fixed, the frame the renderer draws into the corner of
 * the backing store, in its own pixels: the page's CSS pixels (or the
 * device's, where it has fewer), scale of them across one of the camera's.
 * 0 otherwise: the frame is the backing store, or zoom 1 and in the
 * camera's width by height, a texel a pixel.
 * @type {number}
 */
p.frameWidth = 0;
p.frameHeight = 0;

/**
 * When fixed, the device's pixels across one of the frame's, for the
 * renderer to enlarge it by onto the canvas from its top left - NEAREST by
 * a whole number, sharp bilinear by a fraction: zoomed out the ratio, zoom
 * 1 and in zoom × ratio. 1: the frame is the canvas'. 0: nothing to
 * enlarge (not fixed).
 * @type {number}
 */
p.enlarge = 0;

/**
 * Zoomed out with smoothOut (not by octaves): the frame at the page's CSS
 * pixels, its sprites' colours and its stretch onto the canvas bilinear.
 * @type {boolean}
 */
p.smooth = false;

/**
 * Smooth and with fxaaOut: the frame antialiased (FXAA) as it is stretched.
 * @type {boolean}
 */
p.fxaa = false;

/**
 * When fixed, the size the renderer makes its targets, once on a resize:
 * the backing store's, or with octaveFrames the most a frame zoomed out
 * takes, as the resolution policy has it (resolution room) - never made
 * again in a pinch.
 * @type {number}
 */
p.roomWidth = 0;
p.roomHeight = 0;

/**
 * With octaveFrames, how big the frame is drawn zoomed out - a policy
 * (engine/resolution.js): Config.resolution when the viewport is made,
 * else Resolution.screen. The game's, set before its viewports are made.
 * @type {{room: function, unit: function}}
 */
p.resolution = null;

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
 * With screenPixels (in WebGL, fixed) the backing store is the device's
 * pixels at every zoom. Zoom 1 and in, the frame is the camera's pixels, a
 * texel each, enlarged onto it by zoom × ratio; zoomed out, the frame
 * (frameWidth) is the page's CSS pixels, the camera's pixels scale of one
 * across (scale, snap), enlarged onto it by ratio: what the camera sees,
 * width and height, and everything given in its pixels stay as they were.
 * With pinchZoom too (anyZoom), any zoom, not only p / q. With octaveFrames,
 * zoomed out the frame is at a power of two u of the camera's pixels (1
 * above 0.5; scale 1 / u, snap u) and enlarge is zoom × u × ratio, under 1
 * a shrink. Skill
 * rendering, camera.md, Zoomed out and Fingers.
 *
 * @param {number} width on the page, in page pixels
 * @param {number} height
 */
p.setSize = function (width, height) {
    var zoom = this.camera !== null ? this.camera.camera.zoom : 1,
        //drawn in WebGL only: the 2D path draws in its own pixels - on a
        //canvas of the device's pixels, made on a resize only (fixed)
        gl = Flags.on.screenPixels && this.context === null,
        ratio = this.ratio = gl ? deviceSize(this, width, height, device)[2] : 1,
        //zoomed out, the frame's pixels a page pixel: the page's, or where
        //the device has fewer pixels than the page the device's
        per = gl && ratio < 1 ? ratio : 1,
        //the frame's pixels a texel, whole or a fraction p / q if near one:
        //under 1, the frame at the page's pixels
        k = gl ? near(zoom * per) : zoom,
        scaled = gl && k < 1,
        any = this.anyZoom = gl && Flags.on.pinchZoom,
        octave = gl && Flags.on.octaveFrames,
        fixed = this.fixed = gl;

    this.displayWidth = width;
    this.displayHeight = height;
    this.pixelSize = zoom;
    this.scale = 1;
    this.snap = 1;
    this.enlarge = 0;
    this.smooth = false;
    this.fxaa = false;
    this.frameWidth = 0;
    this.frameHeight = 0;

    //what the backing store is (deviceSize, above, for a fixed one)
    if (!fixed) {
        device[0] = Math.round(width);
        device[1] = Math.round(height);
    }

    //the targets (fixed): the device's, or the most a frame by octaves
    //takes, as the resolution policy has it
    var policy = this.resolution || config.resolution || Resolution.screen;
    this.roomWidth = fixed && octave ? policy.room(device[0], ratio) : device[0];
    this.roomHeight = fixed && octave ? policy.room(device[1], ratio) : device[1];

    if (scaled && octave) {
        //zoomed out by octaves: the frame u of the camera's pixels a pixel,
        //as the resolution policy has it, resampled onto the device's by
        //zoom × u × ratio (camera.md)
        var u = policy.unit(k * (ratio / per), device, this.roomWidth, this.roomHeight);
        this.scale = 1 / u;
        this.snap = u;
        this.pixelSize = k / per;
        this.enlarge = k * u * (ratio / per);
        this.backingWidth = device[0];
        this.backingHeight = device[1];
        this.frameWidth = Math.min(Math.ceil(device[0] / this.enlarge), this.roomWidth);
        this.frameHeight = Math.min(Math.ceil(device[1] / this.enlarge), this.roomHeight);
        width = this.width = this.frameWidth * u;
        height = this.height = this.frameHeight * u;
    } else if (scaled) {
        //zoomed out: the frame at the page's pixels (or the device's, where
        //fewer), in the corner of the device's, enlarged onto them by the
        //ratio
        fraction(this, k, any);
        this.pixelSize = this.scale / per;
        this.backingWidth = device[0];
        this.backingHeight = device[1];
        this.frameWidth = per === 1 ? Math.min(Math.round(width), device[0]) : device[0];
        this.frameHeight = per === 1 ? Math.min(Math.round(height), device[1]) : device[1];
        this.enlarge = per === 1 ? ratio : 1;
        this.smooth = Flags.on.smoothOut;
        this.fxaa = this.smooth && Flags.on.fxaaOut;
        width = this.width = Math.ceil(this.frameWidth / this.scale);
        height = this.height = Math.ceil(this.frameHeight / this.scale);
    } else {
        width = this.width = Math.round(width / zoom);
        height = this.height = Math.round(height / zoom);
        //zoom 1 and in (fixed): the frame the camera's pixels, a texel
        //each, drawn into a corner of the device's and enlarged by zoom ×
        //ratio (the renderer's; skill rendering, camera.md)
        this.backingWidth = fixed ? device[0] : width;
        this.backingHeight = fixed ? device[1] : height;
        if (fixed)
            this.enlarge = near(zoom * ratio);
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

//x as p / q, q up to MAX_SNAP, if it is within a hair of one - 0.667 as
//2 / 3, zoom 1 × ratio 1.25 as 5 / 4 - else as it is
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
