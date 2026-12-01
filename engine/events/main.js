// events - entry point
// Exposes the raw API from ./events wrapped in an EventEmmiter-compatible
// facade, because different eras of the code built on this package used
// different styles of managing events. Consumers import this facade as
// "events"; the engine imports it by path, for Node's own "events" takes the
// bare name there.
import RawEvents from "./events.js";

function EventEmmiter() {
}

EventEmmiter.event = RawEvents.event;
EventEmmiter.EventEmmiter = EventEmmiter;
EventEmmiter.addListener = EventEmmiter.on = RawEvents.on;
EventEmmiter.once = RawEvents.once;
EventEmmiter.removeListener = EventEmmiter.off = RawEvents.off;
EventEmmiter.emit = EventEmmiter.fire = RawEvents.fire;
/** @deprecated */
EventEmmiter.subscribe = RawEvents.on;
/** @deprecated */
EventEmmiter.unsubscribe = RawEvents.off;

EventEmmiter.prototype.addEventListener = EventEmmiter.prototype.addListener = function (event, listener, meta) {
    return RawEvents.on(this, event, listener, meta);
};

EventEmmiter.prototype.removeEventListener = EventEmmiter.prototype.removeListener = function (event, listenerOrId) {
    return RawEvents.off(this, event, listenerOrId);
};

EventEmmiter.prototype.dispatchEvent = EventEmmiter.prototype.emit = function (event, args) {
    return RawEvents.fire(this, event, args);
};

EventEmmiter.prototype.once = function (event, listener, meta) {
    return RawEvents.on(this, event, listener, meta, true);
};

export default EventEmmiter;
