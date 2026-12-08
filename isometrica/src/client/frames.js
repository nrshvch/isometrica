//What changes the picture by itself, rather than through the engine's world
//(a move, a sprite set), asks the game for its frames through here - the
//engine's Game#requestFrame and requestFrames, by name. With the engine's
//idleSkip on (as by default) nothing else is drawn; off, these only count.
//What moves asks at the rate that moves it a pixel of the frame a frame
//(moves). Skill rendering, camera.md (Frames).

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

  /**
   * Frames for source at the rate what it moves goes a pixel of the screen
   * a frame - pixels the city's a second, fewer of the page's zoomed out
   * (the zoom, the engine's Viewport pixelSize where it is fixed: by
   * octaves the frame's pixels are not the page's) - or changes steps a
   * second whatever the zoom (a colour a level), whichever wants more; the
   * game's fps at most, as fps / k for the frames to fall on the loop's
   * own; 0 for none. Till asked again.
   *
   * @param source {string}
   * @param pixels {number} the city's pixels a second
   * @param [steps] {number} changes a second
   */
  moves: function (source, pixels, steps) {
    var game = Frames.game;

    if (game === null) return;

    var viewport = game.graphics.viewports[0],
      per = viewport && viewport.fixed ? Math.min(1, viewport.pixelSize) : 1,
      rate = Math.max(pixels * per, steps || 0),
      k = Math.floor(game.fps / rate);

    game.requestFrames(
      source,
      !(rate > 0) ? 0 : k <= 1 ? Infinity : game.fps / k,
    );
  },

  /**
   * Source paces its own frames (engine Game#pace): what it changes of the
   * engine's world asks for none, it asks for those it wants.
   *
   * @param source {string}
   */
  pace: function (source) {
    if (Frames.game !== null) Frames.game.pace(source);
  },
};

export default Frames;
