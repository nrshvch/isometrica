/**
 * What the city builder is, for the world it is played in: the same for the
 * game's page and for its server, which would run two different worlds
 * otherwise. Imports nothing, so that whoever needs only this loads no more.
 */

//a tick of the clock is five minutes of game time: a day goes by in under
//five minutes of the real thing
export var TICK = 300000;

/**
 * The world's options (isometrica core/logic) that are the game's to say, a
 * new object each time. What is a page's own - its server's address - is
 * added there.
 *
 * @returns {{tick: number, saves: string, catchUp: boolean}}
 */
export function worldOptions() {
  return {
    tick: TICK,
    //what its cities are saved under - a new generation drops the saves of
    //before
    saves: "city-sim.v2",
    //and the city goes on while the game is closed, or out of sight - up to
    //a game day of it, made up for when it is back (isometrica core/logic
    //catchUp)
    catchUp: true,
  };
}
