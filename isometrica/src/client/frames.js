//What changes the picture by itself, rather than through the engine's world
//(a move, a sprite set), asks the game for its frames through here - the
//engine's Game#requestFrame and requestFrames, by name. With the engine's
//idleSkip on nothing else is drawn; off, these only count. Skill rendering,
//camera.md (Frames).

var Frames = {
  //the game whose frames are asked for (client/vkaria), or none yet
  game: null,

  /**
   * A frame for source: the next one, or ms from now.
   *
   * @param source {string}
   * @param [ms] {number}
   */
  ask: function (source, ms) {
    if (Frames.game !== null) Frames.game.requestFrame(source, ms);
  },

  /**
   * A frame for source drawn at the page's clock at (performance.now) or
   * after.
   *
   * @param source {string}
   * @param at {number}
   */
  askAt: function (source, at) {
    if (Frames.game !== null) Frames.game.requestFrameAt(source, at);
  },

  /**
   * Frames for source fps times a second from now on (Infinity: every one
   * there is), till asked for with 0.
   *
   * @param source {string}
   * @param fps {number}
   */
  every: function (source, fps) {
    if (Frames.game !== null) Frames.game.requestFrames(source, fps);
  },
};

export default Frames;
