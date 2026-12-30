import { makeEarth } from "../src/earth.js";
import { pinned } from "./seed.js";

pinned(7, makeEarth({ seed: 7 }));
