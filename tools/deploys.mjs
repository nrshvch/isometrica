/**
 * npm run test:deploys - whether a push deploys an app whenever something it
 * is built of changed. Each app is built as its workflow builds it, from a
 * copy of the repository, then once more with every file its workflow's
 * `paths` leaves out gone from the copy: what is built, and the Workers
 * bundled (wrangler, dry runs), are to be the same to the byte, and the test
 * the workflow runs before it is to pass. One that fails or differs reads a file whose change would deploy nothing: put it in
 * the workflow's `paths`. Exits 1 if any does. See README.md, Deploying.
 *
 *   node tools/deploys.mjs [workflow ...] [--keep]
 *
 * --keep: the copies are left, to look into. Needs `npm ci`. A new app that is
 * deployed gets a row in DEPLOYED.
 */
import { execFileSync, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

var ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), ".."),
  WORKFLOWS = ".github/workflows/",
  DEPLOYED = ["city-sim", "isometrica"],
  // what a deploy is made with but no build reads
  ALWAYS = [
    WORKFLOWS + "_deploy.yml",
    "package.json",
    "package-lock.json",
    ".nvmrc",
  ],
  args = process.argv.slice(2),
  keep = args.includes("--keep"),
  asked = args.filter((a) => a !== "--keep"),
  unknown = asked.filter((a) => !DEPLOYED.includes(a)),
  failed = 0;

if (unknown.length) {
  console.error("FAIL no such workflow: " + unknown.join(", "));
  process.exit(1);
}

function say(ok, text) {
  if (!ok) failed++;
  console.log((ok ? "ok   " : "FAIL ") + text);
}

// a workflow's `paths`, and what it gives _deploy.yml. It is read by its lines:
// one written in another way is refused, not passed over
function workflow(name) {
  var lines = fs
      .readFileSync(path.join(ROOT, WORKFLOWS, name + ".yml"), "utf8")
      .split(/\r?\n/),
    given = function (key) {
      var line = lines.find((l) => l.startsWith("      " + key + ": "));

      return line && line.slice(8 + key.length).trim();
    },
    on = lines.indexOf("on:"),
    head = [
      "  push:",
      '    branches: ["**"]',
      '    tags: ["' + given("app") + '/v*"]',
      "    paths:",
    ],
    paths = [];

  head.forEach(function (line, i) {
    if (on < 0 || lines[on + 1 + i] !== line)
      throw new Error("not `" + line.trim() + "` but " + lines[on + 1 + i]);
  });
  for (var i = on + 1 + head.length; !/^ {0,5}\S/.test(lines[i]); i++) {
    if (/^\s*(#.*)?$/.test(lines[i])) continue;

    var one = /^ {6}- "([^"]+)"$/.exec(lines[i]);

    if (one === null)
      throw new Error('a path is `- "..."` alone, not ' + lines[i].trim());
    paths.push(one[1]);
  }

  return {
    paths: paths,
    directory: given("directory"),
    // what is run before the build, if anything
    test: given("test"),
    build: given("build"),
  };
}

// one of GitHub's patterns: ** is anything, * anything but a slash
function pattern(text) {
  var not = text.startsWith("!"),
    glob = not ? text.slice(1) : text;

  if (/[?+[\]\\!]/.test(glob))
    throw new Error("tools/deploys.mjs knows * and ** alone: " + text);

  return {
    not: not,
    regex: new RegExp(
      "^" +
        glob
          .split(/(\*\*\/|\*\*|\*)/)
          .map((part) =>
            part === "**/"
              ? "(?:.*/)?"
              : part === "**"
                ? ".*"
                : part === "*"
                  ? "[^/]*"
                  : part.replace(/[.$^{}()|]/g, "\\$&"),
          )
          .join("") +
        "$",
    ),
  };
}

// whether a change of a file starts the workflow: the last that matches says
function starts(patterns, file) {
  return patterns.reduce((is, p) => (p.regex.test(file) ? !p.not : is), false);
}

// the packages installed, the repository's own ones taken from the copy
function link(dir) {
  var from = path.join(ROOT, "node_modules"),
    to = path.join(dir, "node_modules"),
    root = fs.realpathSync(ROOT);

  fs.mkdirSync(to);
  for (var name of fs.readdirSync(from)) {
    var real = path.relative(root, fs.realpathSync(path.join(from, name)));

    fs.symlinkSync(
      path.join(/^(apps|packages)[\\/]/.test(real) ? dir : ROOT, real),
      path.join(to, name),
      "junction",
    );
  }
}

// every file under dir by its path, with its hash
function hashes(dir) {
  return new Map(
    fs
      .readdirSync(dir, { recursive: true, withFileTypes: true })
      .filter((e) => e.isFile())
      .map((e) => path.join(e.parentPath, e.name))
      .map((file) => [
        path.relative(dir, file),
        createHash("sha256").update(fs.readFileSync(file)).digest("hex"),
      ]),
  );
}

// the app tested and built in dir, and its Workers bundled as they are for dev
// and for production: the files, or what was said instead
function made(flow, dir) {
  var app = path.join(dir, flow.directory),
    workers = path.join(dir, "workers-built"),
    bundle = (name, env) =>
      "npx --no-install wrangler deploy --dry-run " +
      env +
      " --outdir " +
      JSON.stringify(path.join(workers, name)),
    env = Object.assign({}, process.env, {
      GITHUB_SHA: "0000000",
      WRANGLER_SEND_METRICS: "false",
    }),
    out;

  delete env.GITHUB_REF;
  for (var [command, cwd] of [
    [flow.test, dir],
    [flow.build, dir],
    [bundle("dev", "--env="), app],
    [bundle("production", "--env production"), app],
  ]) {
    if (!command) continue;

    var r = spawnSync(command, { cwd, env, shell: true, encoding: "utf8" });

    if (r.status !== 0)
      return { said: command + "\n" + (r.stdout + r.stderr).slice(-4000) };
  }
  out = new Map([
    ...hashes(path.join(app, "dist")),
    // (wrangler writes when it was made beside it)
    ...Array.from(hashes(workers))
      .filter(([file]) => path.basename(file) !== "README.md")
      .map(([file, hash]) => ["worker: " + file, hash]),
  ]);
  // Tailwind would read them for its classes the second time
  fs.rmSync(path.join(app, "dist"), { recursive: true });
  fs.rmSync(workers, { recursive: true });

  return { files: out };
}

function check(name) {
  var flow, patterns;

  try {
    flow = workflow(name);
    patterns = flow.paths.map(pattern);
  } catch (e) {
    return say(false, name + ".yml: " + e.message);
  }

  var // (what git has, and what is not added to it yet)
    files = execFileSync(
      "git",
      ["ls-files", "-z", "--cached", "--others", "--exclude-standard"],
      { cwd: ROOT, encoding: "utf8", maxBuffer: 1 << 26 },
    )
      .split("\0")
      .filter((f) => f && fs.existsSync(path.join(ROOT, f))),
    not = files.filter((f) => !starts(patterns, f)),
    always = ALWAYS.concat(
      WORKFLOWS + name + ".yml",
      flow.directory + "/wrangler.jsonc",
    ),
    missed = always.filter((f) => !starts(patterns, f)),
    dir = fs.realpathSync(
      fs.mkdtempSync(path.join(os.tmpdir(), "deploys-" + name + "-")),
    );

  say(
    missed.length === 0,
    name +
      ": deployed when what it is deployed with changes" +
      (missed.length ? ", but " + missed.join(", ") : ""),
  );

  try {
    for (var file of files) {
      fs.mkdirSync(path.dirname(path.join(dir, file)), { recursive: true });
      fs.copyFileSync(path.join(ROOT, file), path.join(dir, file));
    }
    link(dir);

    var whole = made(flow, dir);

    if (whole.said) return say(false, name + ": does not build\n" + whole.said);
    not.forEach((f) => fs.rmSync(path.join(dir, f)));

    var part = made(flow, dir),
      differ = part.said
        ? []
        : Array.from(new Set([...whole.files.keys(), ...part.files.keys()]))
            .filter((f) => whole.files.get(f) !== part.files.get(f))
            .sort();

    say(
      !part.said && differ.length === 0,
      name +
        ": built the same without the " +
        not.length +
        " files of " +
        files.length +
        " that do not deploy it" +
        (part.said
          ? " - no, not at all\n" + part.said
          : differ.length
            ? " - no: " + differ.join(", ")
            : ", " + whole.files.size + " files"),
    );
  } finally {
    if (keep) console.log("     " + dir);
    else fs.rmSync(dir, { recursive: true, force: true });
  }
}

(asked.length ? asked : DEPLOYED).forEach(check);
process.exit(failed ? 1 : 0);
