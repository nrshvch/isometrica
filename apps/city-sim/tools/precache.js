/**
 * Writes what the Service Worker keeps into it as the build ends: the page
 * as /, every file of the build, the start script and the version. sw.js must have `var BUILT = null;`.
 * See apps/city-sim/.claude/skills/ui/offline-and-saves.md.
 */
import fs from "node:fs";
import path from "node:path";

var SW = "sw.js",
  MARK = "var BUILT = null;",
  //the world map's finest files, megabytes: fetched as looked at, and
  //offline the coarser ones show (isometrica-view worldmap/levels.js)
  FINE_MAP = /(^|\/)16-[^/]*\.worldmap$/;

//every file under dir, by its path from there, with / between
function files(dir, under) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap(function (e) {
    var name = (under ? under + "/" : "") + e.name;

    return e.isDirectory()
      ? files(path.join(dir, e.name), name)
      : e.isFile()
        ? [name]
        : [];
  });
}

//the script index.html starts the game with
function entry(outDir) {
  var html = fs.readFileSync(path.join(outDir, "index.html"), "utf8"),
    found = /<script[^>]*\bsrc="([^"]+)"/.exec(html);

  if (!found) throw new Error("precache: no script in index.html");

  return found[1];
}

/**
 * @param options {{version: string}} the version of the game built
 */
export default function precache(options) {
  var outDir = null,
    base = "/";

  return {
    name: "precache",
    apply: "build",

    configResolved: function (config) {
      outDir = path.resolve(config.root, config.build.outDir);
      base = config.base;
    },

    //after every other plugin's
    closeBundle: {
      order: "post",
      sequential: true,
      handler: function () {
        var sw = path.join(outDir, SW),
          source = fs.readFileSync(sw, "utf8"),
          list = [base].concat(
            files(outDir)
              .filter(function (file) {
                return (
                  file !== SW && file !== "index.html" && !FINE_MAP.test(file)
                );
              })
              .sort()
              .map(function (file) {
                return base + file;
              }),
          ),
          built = {
            version: options.version,
            entry: entry(outDir),
            files: list,
          };

        if (source.indexOf(MARK) === -1)
          throw new Error("precache: no `" + MARK + "` in " + SW);

        fs.writeFileSync(
          sw,
          source.replace(
            MARK,
            "var BUILT = " + JSON.stringify(built, null, 2) + ";",
          ),
        );
        console.log("precache: " + list.length + " files written into " + SW);
      },
    },
  };
}
