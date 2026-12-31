/**
 * npm run test:deploys - whether a push deploys an app whenever something it
 * is built of changed. Each app is built as its workflow builds it, from a
 * copy of the repository, then once more with every file its workflow's
 * `paths` leaves out gone from the copy: what is built, and the Worker
 * bundled (wrangler, a dry run), are to be the same to the byte. A build that
 * fails or differs reads a file whose change would deploy nothing: put it in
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

// a workflow's `paths`, and what it gives _deploy.yml
function workflow(name) {
  var text = fs.readFileSync(path.join(ROOT, WORKFLOWS, name + ".yml"), "utf8"),
    block = /^ {4}paths:\n((?: {6}(?:-|#).*\n)+)/m.exec(text),
    given = (key) => new RegExp("^ {6}" + key + ": (.+)$", "m").exec(text)[1];

  return {
    paths: Array.from(block[1].matchAll(/^ {6}- "(.+)"$/gm), (m) => m[1]),
    directory: given("directory"),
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

// the app built in dir, and its Worker: the files, or what was said instead
function made(flow, dir) {
  var app = path.join(dir, flow.directory),
    worker = path.join(dir, "worker-built"),
    env = Object.assign({}, process.env, {
      GITHUB_SHA: "0000000",
      WRANGLER_SEND_METRICS: "false",
    }),
    out;

  delete env.GITHUB_REF;
  for (var [command, cwd] of [
    [flow.build, dir],
    [
      "npx --no-install wrangler deploy --dry-run --env= --outdir " +
        JSON.stringify(worker),
      app,
    ],
  ]) {
    var r = spawnSync(command, { cwd, env, shell: true, encoding: "utf8" });

    if (r.status !== 0)
      return { said: command + "\n" + (r.stdout + r.stderr).slice(-4000) };
  }
  out = new Map([
    ...hashes(path.join(app, "dist")),
    // (wrangler writes when it was made beside it)
    ...Array.from(hashes(worker))
      .filter(([file]) => file !== "README.md")
      .map(([file, hash]) => ["worker: " + file, hash]),
  ]);
  // Tailwind would read them for its classes the second time
  fs.rmSync(path.join(app, "dist"), { recursive: true });
  fs.rmSync(worker, { recursive: true });

  return { files: out };
}

function check(name) {
  var flow = workflow(name),
    patterns = flow.paths.map(pattern),
    // (what git has, and what is not added to it yet)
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
