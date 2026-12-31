/**
 * Created by denis on 8/30/14.
 */
import Events from "shared/events";
import Namespace from "./namespace.js";
import Terrain from "./terrain";

var Core = Namespace("Isometrica.Core");

Core.MessagingService = MessagingService;

var MessageType = (Core.MessageType = {
  regular: 0,
  warning: 1,
  error: 2,
  tileRegular: 3,
  tileWarning: 4,
  tileError: 5,
});

var events = {
  message: 0,
  tileMessage: 1,
};

// a type's name, for the console; null for none
function nameOf(type) {
  for (var name in MessageType) if (MessageType[name] === type) return name;

  return null;
}

function MessagingService() {}

MessagingService.events = events;

MessagingService.prototype.sendMessage = function (type, text) {
  console.log(nameOf(type), text);

  Events.fire(this, events.message, {
    type: type,
    text: text,
  });
};

MessagingService.prototype.sendTileMessage = function (tile, type, text) {
  console.log(
    "x: " + Terrain.extractX(tile) + "; y: " + Terrain.extractY(tile),
    nameOf(type),
    text,
  );

  Events.fire(this, events.tileMessage, {
    tile: tile,
    type: type,
    text: text,
  });
};

export default MessagingService;
