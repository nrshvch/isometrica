import { makeEarth } from "../earth.js";
import { pinned } from "./seed.js";

pinned(3, makeEarth({ seed: 3 }));
