// The multiplayer program's board (the root skill `multiplayer`, status):
// what packages/isometrica/multiplayer/ says - who is on it, where it is, what is
// next, the milestones, the owner's open questions - how much the code has
// moved since the program last looked (Freshness), and the program's work on
// branches main has not got, so that a fresh session started from main knows
// when it is behind. Read-only, but for fetching: the branches by name, and
// a shallow history deepened once; --no-fetch for neither.
// `npm run multiplayer:status` at the root.
import { execFileSync } from "node:child_process";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

var PROGRAM = "packages/isometrica/multiplayer",
  SKILL = ".claude/skills/multiplayer",
  online = process.argv.indexOf("--no-fetch") === -1,
  //the most of a paragraph printed, characters
  WIDE = 320;

//a path as it is and as it was, whichever is given: before 2026-12-30 the
//packages lay at the top of the repository, and history and branches not
//merged since have them there; then some went from one package to another
var MOVED = [
  ["packages/shared/events", "packages/engine/events"],
  [
    "packages/isometrica/src/core/namespace.js",
    "packages/engine/namespace/main.js",
  ],
  ["packages/isometrica/src/traffic", "packages/isometrica/src/view/traffic"],
  [
    "packages/isometrica/src/core/worth.js",
    "packages/isometrica/src/view/worth.js",
  ],
  [
    "packages/city-sim-rules/src/card.js",
    "packages/isometrica/src/core/worth.js",
  ],
  [
    "packages/city-sim-rules/src/books.js",
    "packages/isometrica/src/core/rules.js",
  ],
  [
    "packages/city-sim-rules/src/citypopulation.js",
    "packages/isometrica/src/core/city/citypopulation.js",
  ],
  [
    "packages/city-sim-rules/src/cityjobs.js",
    "packages/isometrica/src/core/city/cityjobs.js",
  ],
  [
    "packages/city-sim-rules/src/cityresources.js",
    "packages/isometrica/src/core/city/cityresources.js",
  ],
  [
    "packages/city-sim-rules/src/citystats.js",
    "packages/isometrica/src/core/city/citystats.js",
  ],
  [
    "packages/city-sim-rules/src/laboratory.js",
    "packages/isometrica/src/core/city/laboratory.js",
  ],
  [
    "packages/city-sim-rules/src/city/city.js",
    "packages/isometrica/src/core/city.js",
  ],
  [
    "packages/city-sim-rules/src/city/citysrv.js",
    "packages/isometrica/src/core/citysrv.js",
  ],
  ["packages/city-sim-rules/src/city", "packages/isometrica/src/core/city"],
  ["packages/isometrica-view/src/view", "packages/isometrica/src/view"],
  ["packages/isometrica-view/src/view3d", "packages/isometrica/src/view3d"],
  ["packages/isometrica-view/src/worldmap", "packages/isometrica/src/worldmap"],
  ["packages/isometrica-view/src/audio", "packages/isometrica/src/audio"],
  ["packages/isometrica-view/docs/view.md", "packages/isometrica/docs/view.md"],
  ["packages/isometrica-view/go3d", "packages/isometrica/go3d"],
  ["packages/isometrica-view/sound-design", "packages/isometrica/sound-design"],
  ["packages/world-sync/replica", "packages/shared/replica"],
  ["packages/world-sync/shares", "packages/shared/shares"],
  ["packages/world-sync/interest", "packages/shared/interest"],
  ["packages/world-sync/schedule", "packages/shared/schedule"],
  ["packages/isometrica/fixtures/cities", "isometrica/lab/cities"],
  ["packages/isometrica/fixtures/trafficbed", "isometrica/lab/trafficbed"],
  [
    "packages/city-sim-rules/src/cityarea.js",
    "apps/city-sim/src/client/cityarea.js",
  ],
  ["packages/city-sim-rules/src/index.js", "apps/city-sim/src/game.js"],
  ["apps/server/src", "apps/city-sim/worker"],
  ["apps/lab", "isometrica/lab"],
  ["apps/city-sim", "city-sim"],
  ["packages/isometrica", "isometrica"],
  ["packages/engine", "engine"],
  ["packages/shared", "shared"],
];

function everywhere(paths) {
  var out = new Set(paths);

  //(what is added on the way is gone over too: a path may have moved twice)
  for (var path of out) {
    for (var side of [0, 1]) {
      var pair = MOVED.find(
        (m) => path === m[side] || path.startsWith(m[side] + "/"),
      );

      if (pair) out.add(pair[1 - side] + path.slice(pair[side].length));
    }
  }

  return Array.from(out);
}

function git(args) {
  try {
    return execFileSync("git", args, {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    }).trim();
  } catch {
    return null;
  }
}

var root = git(["rev-parse", "--show-toplevel"]);

if (root === null) {
  console.error("Not in a git checkout.");
  process.exit(1);
}

//a file of the repository, "" if there is none
function readAt(path) {
  try {
    return readFileSync(join(root, path), "utf8");
  } catch {
    return "";
  }
}

function read(file) {
  return readAt(PROGRAM + "/" + file);
}

//a markdown text's "## " sections: heading -> what is under it
function sections(text) {
  var out = new Map(),
    name = null,
    lines = [];

  for (var line of text.split("\n")) {
    if (line.startsWith("## ")) {
      if (name !== null) out.set(name, lines.join("\n").trim());
      name = line.slice(3).trim();
      lines = [];
    } else if (name !== null) lines.push(line);
  }
  if (name !== null) out.set(name, lines.join("\n").trim());

  return out;
}

function clip(text) {
  return text.length > WIDE ? text.slice(0, WIDE - 1) + "…" : text;
}

//the first paragraph, on one line
function first(text) {
  return clip(
    (text || "-")
      .split(/\n\s*\n/)[0]
      .replace(/\s+/g, " ")
      .trim(),
  );
}

//a list's items, each on one line
function items(text) {
  var out = [];

  for (var line of (text || "").split("\n")) {
    if (/^- /.test(line)) out.push(line.slice(2).trim());
    else if (out.length > 0 && line.trim() !== "")
      out[out.length - 1] += " " + line.trim();
  }

  return out.map(clip);
}

function heading(text) {
  console.log("\n" + text);
}

// --- the state

var state = sections(read("STATE.md")),
  log = items(state.get("Run log"));

console.log("Multiplayer - " + PROGRAM + " (the root skill `multiplayer`)\n");
console.log("In progress  " + first(state.get("In progress")));
console.log("Now          " + first(state.get("Now")));
console.log("Next         " + first(state.get("Next step")));
console.log("Last run     " + (log.length > 0 ? log[log.length - 1] : "-"));

// --- freshness: what moved in the code since the program looked

//where a text last looked at the code - "Read at:" or "Seen at:" a commit
//and its date - and the paths it rests on ("Watches:", to the end of the
//paragraph); null for a text tied to no code
function mark(text) {
  var at =
      /(?:Read|Seen) at:\s*`?([0-9a-f]{7,40})`?\s*\((\d{4}-\d{2}-\d{2})\)/.exec(
        text,
      ),
    watches = /Watches:\s*([\s\S]*?)(?:\n\s*\n|$)/.exec(text);

  if (at === null || watches === null) return null;

  return {
    commit: at[1],
    date: at[2],
    paths: watches[1]
      .replace(/\s+/g, " ")
      .replace(/\.\s*$/, "")
      .split(",")
      .map((p) => p.replace(/[`\s]/g, ""))
      .filter(Boolean),
  };
}

var deepened = false;

//whether the commit is in HEAD's history - a shallow clone deepened once to
//find it
function inHistory(commit) {
  var here = () =>
    git(["merge-base", "--is-ancestor", commit, "HEAD"]) !== null;

  if (here()) return true;
  if (
    !online ||
    deepened ||
    git(["rev-parse", "--is-shallow-repository"]) !== "true"
  )
    return false;

  deepened = true;

  var branch = git(["rev-parse", "--abbrev-ref", "HEAD"]);

  if (branch === null || branch === "HEAD") return false;
  git(["fetch", "--quiet", "--deepen=500", "origin", branch]);

  return here();
}

//the commits on a mark's paths since it, and the files they touched - from
//its commit, or from its date when the history has not got the commit
function moved(m) {
  var exact = inHistory(m.commit),
    range = exact ? [m.commit + "..HEAD"] : ["--since=" + m.date, "HEAD"],
    paths = everywhere(m.paths),
    log = git(["log", "--format=%h %cs %s"].concat(range, ["--"], paths)),
    files = git(
      ["log", "--format=", "--name-only"].concat(range, ["--"], paths),
    );

  return {
    exact: exact,
    commits: log ? log.split("\n") : [],
    files: files ? Array.from(new Set(files.split("\n").filter(Boolean))) : [],
  };
}

var looked = [["STATE.md", read("STATE.md")]];

try {
  for (var note of readdirSync(join(root, PROGRAM, "knowledge"))
    .filter((n) => n.endsWith(".md"))
    .sort())
    looked.push(["knowledge/" + note, read("knowledge/" + note)]);
} catch {
  //no notes yet
}
for (var design of [
  "packages/world-sync/docs/multiplayer.md",
  "packages/engine/docs/multiplayer.md",
  "packages/isometrica/docs/multiplayer.md",
]) {
  var text = readAt(design);

  if (text !== "") looked.push([design, text]);
}

//past these since STATE.md's Seen, a run is a review, not a step (the
//skill's Catch up): commits on the watched paths, and days
var REVIEW_COMMITS = 30,
  REVIEW_DAYS = 30,
  stateMark = null,
  stateMoved = null;

heading("Freshness - what moved in the code since the program looked");
for (var [what, body0] of looked) {
  var mk = mark(body0),
    label = "  " + what.padEnd(30);

  if (mk === null) {
    console.log(label + "tied to no code");
    continue;
  }

  var d = moved(mk);

  if (what === "STATE.md") {
    stateMark = mk;
    stateMoved = d;
  }

  var since =
    (what === "STATE.md" ? "seen at " : "read at ") +
    mk.commit +
    " (" +
    mk.date +
    ")" +
    (d.exact ? "" : ", by date - the commit is not in this history");

  if (d.commits.length === 0) {
    console.log(
      label + since + ": nothing since on its " + mk.paths.length + " paths",
    );
    continue;
  }

  console.log(
    label +
      since +
      ": " +
      d.commits.length +
      " commit" +
      (d.commits.length === 1 ? "" : "s") +
      " since on its paths",
  );
  for (var c of d.commits.slice(0, 5)) console.log("      " + clip(c));
  if (d.commits.length > 5)
    console.log("      … and " + (d.commits.length - 5) + " more");
  console.log(
    "      files: " +
      d.files.slice(0, 8).join(", ") +
      (d.files.length > 8 ? " (+" + (d.files.length - 8) + ")" : ""),
  );
}

//the workspaces a commit's package.json lists, as one string
function workspaces(rev) {
  try {
    return JSON.stringify(
      JSON.parse(git(["show", rev + ":package.json"]) || "{}").workspaces || [],
    );
  } catch {
    return "[]";
  }
}

//what the next run should be: a review when much has moved, or what moved
//is beyond what the program watches; a catch-up; or nothing to catch up on
function advice() {
  if (stateMark === null) return "review - STATE.md has no Seen to go by";

  var why = [],
    days = Math.floor((Date.now() - Date.parse(stateMark.date)) / 86400000),
    all = git(
      stateMoved.exact
        ? ["rev-list", "--count", stateMark.commit + "..HEAD"]
        : ["rev-list", "--count", "--since=" + stateMark.date, "HEAD"],
    );

  if (stateMoved.commits.length > REVIEW_COMMITS)
    why.push(stateMoved.commits.length + " commits on the watched paths");
  if (days > REVIEW_DAYS) why.push(days + " days since the last catch-up");
  if (stateMoved.exact) {
    var was = new Set(
        (git(["ls-tree", "--name-only", stateMark.commit]) || "").split("\n"),
      ),
      fresh = (git(["ls-tree", "--name-only", "HEAD"]) || "")
        .split("\n")
        .filter((n) => n && !was.has(n));

    if (fresh.length > 0) why.push("new at the top: " + fresh.join(", "));
    if (workspaces(stateMark.commit) !== workspaces("HEAD"))
      why.push("the workspaces changed");
  }

  var tail =
    " (" + (all || "0") + " commits in all since " + stateMark.commit + ")";

  if (why.length > 0) return "review - " + why.join("; ") + tail;
  if (stateMoved.commits.length > 0)
    return (
      "catch up - " +
      stateMoved.commits.length +
      " commit" +
      (stateMoved.commits.length === 1 ? "" : "s") +
      " on the watched paths" +
      tail
    );

  return "up to date - nothing moved on the watched paths" + tail;
}

console.log("\nAdvice       " + advice());

// --- the milestones

heading("Milestones");
for (var [name, body] of sections(read("ROADMAP.md"))) {
  var m = /^(M\d+) - (.*)$/.exec(name);

  if (m === null) continue;

  var status = /^Status: (.*?)\.\s+Evidence:\s*(.*)$/m.exec(body),
    evidence = status && status[2] !== "-" ? "  [" + status[2] + "]" : "";

  console.log(
    "  " +
      m[1].padEnd(4) +
      (status ? status[1] : "?").padEnd(22) +
      m[2] +
      evidence,
  );
}

// --- what waits on the owner

var asked = [];

for (var line of (
  sections(read("QUESTIONS.md")).get("For the owner") || ""
).split("\n"))
  if (line.startsWith("### ")) asked.push(line.slice(4).trim());

heading(
  "Owner questions open: " +
    asked.length +
    " (" +
    asked.filter((q) => /_blocks/.test(q)).length +
    " block a milestone)",
);
for (var q of asked)
  console.log("  " + q.replace(/\s*_blocks ([^_]*)_/, "  [blocks $1]"));

var waiting = items(state.get("Waiting on the owner"));

if (waiting.length > 0) {
  heading("Waiting on the owner (STATE.md)");
  for (var w of waiting) console.log("  - " + w);
}

// --- program work not on main

if (online) {
  var heads = git(["ls-remote", "--heads", "origin"]);

  if (heads === null)
    console.log("\n(could not reach origin: the branches as last fetched)");
  else {
    var names = heads
      .split("\n")
      .filter(Boolean)
      .map((l) => l.split("\t")[1].replace(/^refs\/heads\//, ""));

    if (
      git(
        ["fetch", "--quiet", "origin"].concat(
          names.map((n) => "+refs/heads/" + n + ":refs/remotes/origin/" + n),
        ),
      ) === null
    )
      console.log("\n(fetching the branches failed: as last fetched)");
  }
}

var main =
    git(["rev-parse", "--verify", "--quiet", "refs/remotes/origin/main"]) !==
    null
      ? "origin/main"
      : "main",
  branches = (
    git([
      "for-each-ref",
      "--format=%(refname:strip=3)",
      "refs/remotes/origin",
    ]) || ""
  )
    .split("\n")
    .filter((b) => b && b !== "HEAD" && b !== "main"),
  behind = [];

function programCommits(range) {
  var out = git(
    ["log", "--format=%h %cs %s", range, "--"].concat(
      everywhere([
        PROGRAM,
        SKILL,
        "packages/isometrica/tools/multiplayerstatus.mjs",
      ]),
    ),
  );

  return out ? out.split("\n") : [];
}

for (var b of branches) {
  var commits = programCommits(main + "..origin/" + b);

  if (commits.length === 0) continue;

  var theirs = sections(
    everywhere([PROGRAM + "/STATE.md"])
      .map((p) => git(["show", "origin/" + b + ":" + p]))
      .find(Boolean) || "",
  );

  behind.push(
    "  " +
      b +
      " - " +
      commits.length +
      " commit" +
      (commits.length === 1 ? "" : "s") +
      ", newest " +
      commits[0] +
      "\n      in progress: " +
      first(theirs.get("In progress")) +
      "\n      next: " +
      first(theirs.get("Next step")),
  );
}

var here = programCommits(main + "..HEAD");

heading("Program work not on " + main);
if (behind.length === 0 && here.length === 0) console.log("  none");
for (var line2 of behind) console.log(line2);
if (here.length > 0)
  console.log(
    "  this checkout (HEAD) - " +
      here.length +
      " commit" +
      (here.length === 1 ? "" : "s") +
      ", newest " +
      here[0],
  );
