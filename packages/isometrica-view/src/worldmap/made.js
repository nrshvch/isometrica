/**
 * The worlds whose map was made ahead (tools/worldmap.mjs), by what they
 * are of (sample.js printOf): a file's address by its name, or null for a
 * world with none - another seed, or a generator changed since.
 */
var abouts = import.meta.glob("./worlds/*/world.json", { eager: true }),
  files = import.meta.glob("./worlds/*/*.worldmap", {
    eager: true,
    query: "?url",
    import: "default",
  });

export function madeOf(print) {
  for (var at in abouts)
    if (abouts[at].default.print === print) return within(at);

  return null;
}

function within(at) {
  var dir = at.slice(0, at.lastIndexOf("/") + 1);

  return function (name) {
    return new URL(files[dir + name + ".worldmap"], location.href).href;
  };
}
