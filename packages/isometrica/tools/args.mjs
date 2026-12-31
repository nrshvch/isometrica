/**
 * What a test's tool was asked for on its command line, held to what it
 * knows: one that takes a word it does not know as nothing said tests
 * something else, or nothing, and passes.
 */

/** Says why, and ends the process with 1. */
export function refuse(why) {
  console.error("FAIL " + why);
  process.exit(1);
}

/**
 * Refuses any flag but these.
 *
 * @param flags {string[]} "--update", or "--scene=" for one with a value
 * @param [words] {boolean} words without dashes are let through
 */
export function takes(flags, words) {
  process.argv.slice(2).forEach(function (a) {
    var name = a.replace(/=.+$/s, "=");

    if (a[0] === "-" ? !flags.includes(name) : !words)
      refuse(
        "no such flag: " +
          a +
          " (there are: " +
          (flags.join(", ") || "none") +
          ")",
      );
  });
}

/** Refuses value, --name's, unless it is one of all. */
export function oneOf(name, value, all) {
  if (!all.includes(value))
    refuse("no such " + name + ": " + value + " (" + all.join(", ") + ")");
}

/** Refuses value, --name's, unless it is a whole number, least or more. */
export function whole(name, value, least) {
  if (!Number.isInteger(value) || value < least)
    refuse("--" + name + " is a whole number from " + least);
}

/** Refuses words, --name=x,y said as "x,y", unless it is a tile of the world. */
export function spot(name, words) {
  var at = words.split(",").map(Number);

  if (
    at.length !== 2 ||
    words.split(",").includes("") ||
    !at.every((v) => Number.isInteger(v) && v >= 0 && v < 65536)
  )
    refuse("--" + name + " is a tile: x,y, whole numbers from 0 to 65535");

  return at;
}
