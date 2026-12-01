/**
 * Where the engine performance program stands - read-only (it fetches, it
 * changes nothing). Run first by every `/engine-perf`, and all of
 * `/engine-perf status`.
 *
 * The program's truth is the branch `engine-perf` on GitHub; a session may
 * have started from main or from an older branch, so this finds the newest
 * STATE.md among that branch, main and HEAD, and says if HEAD is behind it.
 * Then: the step in flight (its claim), the next step, the queued GPU
 * questions, the last runs, the priorities, and the unmerged branches that
 * touch what the program works on (parallel work - never fight it).
 *
 * Usage: node engine/perf/status.mjs [--no-fetch]
 */
import { execFileSync } from "node:child_process";

var PROGRAM = "engine-perf";
var STATE = "engine/perf/STATE.md";
var PRIORITIES = "engine/perf/PRIORITIES.md";
// what the program works on: a branch touching these is parallel work
var WATCHED = [
  "engine/",
  "shared/draw/",
  "shared/spatial/",
  "shared/schedule/",
  "shared/typed/",
  "isometrica/src/client/glview.js",
  "isometrica/src/client/lighting.js",
  "isometrica/src/client/glcanvas.js",
  "isometrica/src/client/groundchunk.js",
  "isometrica/src/client/tilesman.js",
  "isometrica/src/client/renderlayer.js",
  "isometrica/src/client/vkaria.js",
];
var RECENT_DAYS = 30;

function git(args, quiet) {
  try {
    return execFileSync("git", args, {
      encoding: "utf8",
      stdio: ["ignore", "pipe", quiet ? "ignore" : "pipe"],
    }).trim();
  } catch (e) {
    if (quiet) return null;
    throw e;
  }
}

// the GitHub remote, whatever it is called here
function remote() {
  var names = git(["remote"]).split(/\s+/).filter(Boolean);
  for (var name of names)
    if (/github\.com/.test(git(["remote", "get-url", name]))) return name;
  return names.includes("origin") ? "origin" : names[0];
}

function section(text, title) {
  var m = text.match(new RegExp("^## " + title + "\\s*\\n([\\s\\S]*?)(?=^## |$(?![\\s\\S]))", "m"));
  return m ? m[1].trim() : "(none)";
}

var R = remote();
if (!process.argv.includes("--no-fetch") && git(["fetch", "--quiet", R], true) === null)
  console.log("(fetch from " + R + " failed - showing what is known locally)");

var candidates = [R + "/" + PROGRAM, R + "/main", "HEAD"];
var best = null;
for (var ref of candidates) {
  if (git(["rev-parse", "--verify", "--quiet", ref], true) === null) continue;
  var when = Number(git(["log", "-1", "--format=%ct", ref, "--", "engine/perf/"], true) || 0);
  if (best === null || when > best.when) best = { ref: ref, when: when };
}

if (best === null || best.when === 0) {
  console.log("No engine/perf/STATE.md on " + candidates.join(", ") + ".");
  process.exit(0);
}

var state = git(["show", best.ref + ":" + STATE]);
var behind = git(["rev-list", "--count", "HEAD.." + best.ref, "--", "engine/perf/", ".claude/skills/engine-perf/"], true);
var branch = git(["rev-parse", "--abbrev-ref", "HEAD"]);

console.log("Program state from " + best.ref + " (" + new Date(best.when * 1000).toISOString().slice(0, 10) + ")");
console.log(
  "This checkout: " +
    branch +
    (best.ref !== "HEAD" && Number(behind) > 0
      ? " - BEHIND by " + behind + " program commits: work from " + best.ref + ", not from here"
      : " - up to date with it"),
);

console.log("\n## In flight\n" + section(state, "In flight"));
console.log("\n## Next step\n" + section(state, "Next step"));
console.log("\n## GPU questions queued\n" + section(state, "GPU questions queued"));

var log = section(state, "Run log").split(/\n(?=- )/);
console.log("\n## Last runs\n" + log.slice(-3).join("\n"));

var priorities = git(["show", best.ref + ":" + PRIORITIES], true);
if (priorities) {
  console.log("\n## Priorities");
  var heads = priorities.match(/^## P\d.*$/gm) || [];
  var statuses = priorities.match(/^- Status:.*$/gm) || [];
  heads.forEach(function (h, i) {
    console.log(h.slice(3) + "  [" + (statuses[i] || "- Status: ?").slice(10) + "]");
  });
}

// unmerged branches touching what the program works on
var since = Date.now() / 1000 - RECENT_DAYS * 86400;
var rows = [];
var refs = git(["for-each-ref", "--format=%(refname:short) %(committerdate:unix)", "refs/remotes/" + R]);
for (var line of refs.split("\n")) {
  var [name, date] = line.split(" ");
  if (!name || Number(date) < since) continue;
  if (name === R + "/main" || name === R + "/HEAD" || name === R + "/" + PROGRAM || name === R) continue;
  var ahead = Number(git(["rev-list", "--count", R + "/main.." + name], true) || 0);
  if (ahead === 0) continue;
  var files = git(["diff", "--name-only", R + "/main..." + name, "--"].concat(WATCHED), true) || "";
  var touched = files.split("\n").filter(Boolean);
  if (touched.length === 0) continue;
  rows.push(
    name.slice(R.length + 1) +
      " - " +
      ahead +
      " commits, " +
      new Date(Number(date) * 1000).toISOString().slice(0, 10) +
      ", touches " +
      touched.length +
      ": " +
      touched.slice(0, 6).join(", ") +
      (touched.length > 6 ? ", ..." : ""),
  );
}
console.log("\n## Parallel work (unmerged, last " + RECENT_DAYS + " days)\n" + (rows.join("\n") || "(none)"));
