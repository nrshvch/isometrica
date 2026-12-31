//A new player's start - their town's seed and where it goes - from one
//random number drawn before anything else of the page runs, so that the
//randoms libraries draw as they load (three's ids: fewer in a build than
//in development) never move it: a seeded page starts in the same town
//either way (tools/play3d.mjs)
import Random from "shared/random";

export var start = Random(Math.floor(Math.random() * 4294967296));
// a trial of the deploy paths
