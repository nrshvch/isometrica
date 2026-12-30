import { makeEarth } from "../src/earth.js";
import { pinned } from "./seed.js";

pinned(9, makeEarth({ seed: 9 }));
