// The multiplayer program's board (the root skill `multiplayer`, status):
// what isometrica/multiplayer/ says - who is on it, where it is, what is
// next, the milestones, the owner's open questions - and the program's work
// on branches main has not got, so that a fresh session started from main
// knows when it is behind. Read-only; fetches the branches by name first,
// unless given --no-fetch. `npm run multiplayer:status` at the root.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";

var PROGRAM = "isometrica/multiplayer",
  SKILL = ".claude/skills/multiplayer",
  online = process.argv.indexOf("--no-fetch") === -1,
  //the most of a paragraph printed, characters
  WIDE = 320;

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

function read(file) {
  try {
    return readFileSync(join(root, PROGRAM, file), "utf8");
  } catch {
    return "";
  }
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
  var out = git([
    "log",
    "--format=%h %cs %s",
    range,
    "--",
    PROGRAM,
    SKILL,
    "isometrica/tools/multiplayerstatus.mjs",
  ]);

  return out ? out.split("\n") : [];
}

for (var b of branches) {
  var commits = programCommits(main + "..origin/" + b);

  if (commits.length === 0) continue;

  var theirs = sections(
    git(["show", "origin/" + b + ":" + PROGRAM + "/STATE.md"]) || "",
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
