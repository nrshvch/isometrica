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
 * Usage: node packages/engine/perf/status.mjs [--no-fetch]
 */
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync } from "node:fs";

var PROGRAM = "engine-perf";
var PERF = "packages/engine/perf/";
var STATE = PERF + "STATE.md";
var PRIORITIES = PERF + "PRIORITIES.md";
// what the program works on: a branch touching these is parallel work
var WATCHED = [
  "packages/engine/",
  "packages/shared/events/",
  "packages/isometrica/src/core/namespace.js",
  "packages/shared/draw/",
  "packages/shared/spatial/",
  "packages/world-sync/schedule/",
  "packages/shared/typed/",
  "isometrica/src/client/glview.js",
  "isometrica/src/client/lighting.js",
  "isometrica/src/client/groundchunk.js",
  "isometrica/src/client/tilesman.js",
  "isometrica/src/client/renderlayer.js",
  "isometrica/src/client/vkaria.js",
];
var RECENT_DAYS = 30;

// what moved from one package to another since then: now, and before it
var MOVED = [
  ["packages/shared/events", "packages/engine/events"],
  ["packages/isometrica/src/core/namespace.js", "packages/engine/namespace/main.js"],
  ["packages/world-sync/replica", "packages/shared/replica"],
  ["packages/world-sync/shares", "packages/shared/shares"],
  ["packages/world-sync/interest", "packages/shared/interest"],
  ["packages/world-sync/schedule", "packages/shared/schedule"],
];

// a path as it is and as it was, whichever is given: before 2026-12-30 the
// packages lay at the top of the repository, and history, the notes and
// branches not merged since have them there
function both(path) {
  var out = eras(path);

  for (var [now, was] of MOVED)
    for (var [here, there] of [
      [now, was],
      [was, now],
    ])
      for (var p of out.slice())
        if (p === here || p.startsWith(here + "/")) out.push(...eras(there + p.slice(here.length)));
  return [...new Set(out)];
}

function eras(path) {
  var now = /^(packages|apps)\/(?=(engine|shared|isometrica|city-sim)(\/|$))/;

  if (now.test(path)) return [path, path.replace(now, "")];
  if (/^(engine|shared|isometrica)(\/|$)/.test(path)) return ["packages/" + path, path];
  if (/^city-sim(\/|$)/.test(path)) return ["apps/" + path, path];
  return [path];
}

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

// a file as of a ref; for HEAD, as it is on disk - a run's own edits count
function show(ref, file) {
  if (ref === "HEAD") return existsSync(file) ? readFileSync(file, "utf8") : null;
  for (var path of both(file)) {
    var text = git(["show", ref + ":" + path], true);
    if (text !== null) return text;
  }
  return null;
}

function list(ref, dir) {
  if (ref === "HEAD")
    return existsSync(dir)
      ? readdirSync(dir)
          .filter((f) => f.endsWith(".md"))
          .map((f) => dir + f)
      : [];
  return (git(["ls-tree", "--name-only", ref].concat(both(dir)), true) || "").split("\n").filter(Boolean);
}

function section(text, title) {
  var m = text.match(new RegExp("^## " + title + "\\s*\\n([\\s\\S]*?)(?=^## |$(?![\\s\\S]))", "m"));
  return m ? m[1].trim() : "(none)";
}

var R = remote();
if (!process.argv.includes("--no-fetch") && git(["fetch", "--quiet", R], true) === null)
  console.log("(fetch from " + R + " failed - showing what is known locally)");

function exists(ref) {
  return git(["rev-parse", "--verify", "--quiet", ref], true) !== null;
}

function contains(ref, other) {
  return git(["merge-base", "--is-ancestor", other, ref], true) !== null;
}

// the program's truth is its branch; HEAD stands for it only when HEAD has
// all of it (then HEAD's own edits on disk count too). Commit times don't
// decide: a cherry-pick is newer and still lacks the steps.
var truth = exists(R + "/" + PROGRAM) ? R + "/" + PROGRAM : R + "/main";
if (!exists(truth)) truth = "HEAD";
var best = { ref: contains("HEAD", truth) ? "HEAD" : truth };
best.when = Number(git(["log", "-1", "--format=%ct", best.ref, "--"].concat(both(PERF)), true) || 0);

if (best.when === 0 || show(best.ref, STATE) === null) {
  console.log("No " + STATE + " on " + best.ref + ".");
  process.exit(0);
}

var state = show(best.ref, STATE);
var behind = git(
  ["rev-list", "--count", "HEAD.." + truth, "--", ".claude/skills/engine-perf/"].concat(both(PERF)),
  true,
);
var branch = git(["rev-parse", "--abbrev-ref", "HEAD"]);

console.log("Program state from " + best.ref + " (" + new Date(best.when * 1000).toISOString().slice(0, 10) + ")");
console.log(
  "This checkout: " +
    branch +
    (best.ref === "HEAD"
      ? " - has all of " + truth
      : " - BEHIND " +
        truth +
        " by " +
        behind +
        " program commits: the skill and state loaded here may be old - work from " +
        truth),
);

console.log("\n## In flight\n" + section(state, "In flight"));
console.log("\n## Next step\n" + section(state, "Next step"));
console.log("\n## GPU questions queued\n" + section(state, "GPU questions queued"));

var log = section(state, "Run log").split(/\n(?=- )/);
console.log("\n## Last runs\n" + log.slice(-3).join("\n"));

var priorities = show(best.ref, PRIORITIES);
if (priorities) {
  console.log("\n## Priorities");
  var heads = priorities.match(/^## P\d.*$/gm) || [];
  var statuses = priorities.match(/^- Status:.*$/gm) || [];
  heads.forEach(function (h, i) {
    console.log(h.slice(3) + "  [" + (statuses[i] || "- Status: ?").slice(10) + "]");
  });
}

// knowledge is a memory, not the truth: how far the code each note covers
// has moved since the note was written (`<!-- as-of: <sha|date> | covers:
// <paths> -->`, or `| external` for facts from outside the repo)
console.log("\n## Knowledge - moved since written");
var against = [best.ref];
if (best.ref !== R + "/main") against.push(R + "/main");
var notes = list(best.ref, PERF + "knowledge/");
for (var note of notes.filter(Boolean)) {
  var text = show(best.ref, note) || "";
  var m = text.match(/<!--\s*as-of:\s*(\S+)\s*\|\s*(external|covers:([^>]*?))\s*-->/);
  var label = note.slice(note.lastIndexOf("/") + 1).padEnd(22);
  if (!m) {
    console.log(label + "no as-of line - re-check it all before use");
  } else if (m[2] === "external") {
    var days = Math.round((Date.now() - Date.parse(m[1])) / 86400000);
    console.log(label + "external, " + days + " days old" + (days > 180 ? " - re-check before acting on it" : ""));
  } else if (git(["rev-parse", "--verify", "--quiet", m[1] + "^{commit}"], true) === null) {
    console.log(label + "as-of " + m[1] + " is not a known commit - re-check it all");
  } else {
    var paths = m[3].trim().split(/\s+/).flatMap(both);
    var moved = against.map(function (h) {
      var n = Number(git(["rev-list", "--count", m[1] + ".." + h, "--"].concat(paths), true) || 0);
      if (n === 0) return h.replace(R + "/", "") + ": 0";
      var files = (git(["diff", "--name-only", m[1], h, "--"].concat(paths), true) || "").split("\n").filter(Boolean);
      return h.replace(R + "/", "") + ": " + n + " commits, " + files.length + " files";
    });
    console.log(label + "as-of " + m[1] + " - " + moved.join("; "));
  }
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
  // the program's own files are not parallel work
  var files = git(["diff", "--name-only", R + "/main..." + name, "--"].concat(
      WATCHED.flatMap(both),
      both("packages/engine/perf").map((p) => ":(exclude)" + p),
    ), true) || "";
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
