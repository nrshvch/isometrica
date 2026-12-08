/**
 * npm run perf:check - the one check that the repository still works after an
 * engine change: lint, format, unit tests, both games' builds, the lab's,
 * traffic and cities headless, the engine bench's counts and frame hashes
 * against engine/perf/baseline.json (npm run perf; its U is not checked), and
 * the world's fingerprint compared with a baseline. Every step runs, whatever
 * the one before did; each one's output goes to a log under the OS temp dir,
 * and one table is printed.
 *
 *   node engine/perf/check.mjs [--baseline=<fingerprint.json>]
 *   node engine/perf/check.mjs --compare=<ref>..<ref>
 *
 * Without --baseline the fingerprint of the merge-base of HEAD and the GitHub
 * remote's main is taken in a temporary worktree (and kept in the temp dir,
 * by commit, for the next run). --compare runs only the world compare, both
 * sides taken in worktrees: whether a past change kept the picture. The
 * fingerprint needs Playwright and its Chromium, global by design
 * (isometrica/tools/world/page.mjs); without them the step FAILS with the
 * commands that install them - it is never skipped (CONSTRAINTS.md).
 * See .claude/skills/engine-perf/SKILL.md.
 */
import { spawn, execSync } from "node:child_process";
import { createRequire } from "node:module";
import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

var ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../.."),
  TMP = path.join(os.tmpdir(), "isometrica-perf-check"),
  WIN = process.platform === "win32";

var baselineArg = process.argv.slice(2).find(function (a) {
    return a.indexOf("--baseline=") === 0;
  }),
  compareArg = process.argv.slice(2).find(function (a) {
    return a.indexOf("--compare=") === 0;
  });

//main as the GitHub remote has it (a local main may be stale)
function remoteMain() {
  var remotes = execSync("git remote", { cwd: ROOT, encoding: "utf8" })
    .split(/\s+/)
    .filter(Boolean);

  for (var r of remotes)
    if (
      /github\.com/.test(
        execSync("git remote get-url " + r, { cwd: ROOT, encoding: "utf8" }),
      )
    )
      return r + "/main";
  return "main";
}

fs.mkdirSync(TMP, { recursive: true });

//a command run to its end, its output appended to log; resolves its exit code
function run(cmd, cwd, log) {
  return new Promise(function (resolve) {
    var out = fs.openSync(log, "a");

    fs.writeSync(out, "\n$ " + cmd + "   (in " + cwd + ")\n");
    var child = spawn(cmd, {
      cwd: cwd,
      shell: true,
      stdio: ["ignore", out, out],
      env: Object.assign({}, process.env, { FORCE_COLOR: "0" }),
    });

    child.on("error", function (e) {
      fs.writeSync(out, String(e) + "\n");
    });
    child.on("close", function (code) {
      fs.closeSync(out);
      resolve(code === null ? 1 : code);
    });
  });
}

function note(log, text) {
  fs.appendFileSync(log, text + "\n");
}

function freePort() {
  return new Promise(function (resolve, reject) {
    var server = net.createServer();

    server.on("error", reject);
    server.listen(0, "127.0.0.1", function () {
      var port = server.address().port;

      server.close(function () {
        resolve(port);
      });
    });
  });
}

//a game's build served (vite preview) while fn(url) runs
async function served(dir, log, fn) {
  var port = await freePort(),
    url = "http://127.0.0.1:" + port + "/",
    out = fs.openSync(log, "a"),
    server = spawn(
      "npx vite preview --host 127.0.0.1 --strictPort --port " + port,
      { cwd: dir, shell: true, stdio: ["ignore", out, out] },
    );

  try {
    for (var t = 0; ; t += 250) {
      if (t > 60000) throw new Error("vite preview did not come up at " + url);
      try {
        if ((await fetch(url)).ok) break;
      } catch {
        //not up yet
      }
      await new Promise(function (r) {
        setTimeout(r, 250);
      });
    }

    return await fn(url);
  } finally {
    if (WIN) {
      try {
        execSync("taskkill /pid " + server.pid + " /T /F", { stdio: "ignore" });
      } catch {
        //gone already
      }
    } else server.kill();
    fs.closeSync(out);
  }
}

//why the fingerprint can't be taken here, or null when it can
function cannotFingerprint() {
  var pw;

  try {
    pw = createRequire(path.join(ROOT, "isometrica/package.json"))(
      "playwright",
    );
  } catch {
    try {
      var globalRoot = execSync("npm root -g", { encoding: "utf8" }).trim();

      pw = createRequire(path.join(globalRoot, "noop.js"))(
        path.join(globalRoot, "playwright"),
      );
    } catch {
      return "Playwright is not installed - install it (ask the owner first): npm i -g playwright && node \"$(npm root -g)/playwright/cli.js\" install chromium";
    }
  }

  try {
    if (!fs.existsSync(pw.chromium.executablePath()))
      return "Playwright's Chromium is not installed - install it (ask the owner first): node \"$(npm root -g)/playwright/cli.js\" install chromium";
  } catch (e) {
    return "Playwright's Chromium: " + e.message;
  }

  return null;
}

//the fingerprint of the city-sim build in repo (built already), into out
function fingerprint(repo, out, log) {
  return served(path.join(repo, "city-sim"), log, function (url) {
    return run(
      'node tools/world/fingerprint.mjs "' + url + '" "' + out + '"',
      path.join(ROOT, "isometrica"),
      log,
    );
  });
}

//the baseline fingerprint: given, or merge-base's taken in a worktree (and
//kept for the next run)
async function baseline(log) {
  if (baselineArg) return path.resolve(baselineArg.slice(11));

  var sha = execSync("git merge-base HEAD " + remoteMain(), {
    cwd: ROOT,
    encoding: "utf8",
  }).trim();

  note(log, "baseline: merge-base " + sha);
  return fingerprintAt(sha, log);
}

//the fingerprint of a commit's city-sim, built in a temporary worktree; kept
//in the temp dir by commit
async function fingerprintAt(ref, log) {
  var sha = execSync("git rev-parse " + ref, {
      cwd: ROOT,
      encoding: "utf8",
    }).trim(),
    kept = path.join(TMP, "fingerprint-" + sha + ".json");

  note(log, "fingerprint of " + ref + " = " + sha);
  if (fs.existsSync(kept)) {
    note(log, "kept from an earlier run: " + kept);
    return kept;
  }

  var tree = path.join(TMP, "base-" + sha.slice(0, 12));

  if (fs.existsSync(tree)) {
    await run('git worktree remove --force "' + tree + '"', ROOT, log);
    fs.rmSync(tree, { recursive: true, force: true });
  }
  try {
    if (
      (await run(
        'git worktree add --detach "' + tree + '" ' + sha,
        ROOT,
        log,
      )) !== 0
    )
      throw new Error("git worktree add failed");
    if ((await run("npm ci --no-audit --no-fund", tree, log)) !== 0)
      throw new Error("npm ci failed in the worktree");
    if ((await run("npm run build:city-sim", tree, log)) !== 0)
      throw new Error("the baseline's city-sim build failed");
    if ((await fingerprint(tree, kept + ".part", log)) !== 0)
      throw new Error("the baseline's fingerprint failed");
    fs.renameSync(kept + ".part", kept);
  } finally {
    await run('git worktree remove --force "' + tree + '"', ROOT, log);
    //what git leaves behind (node_modules it did not track)
    fs.rmSync(tree, { recursive: true, force: true });
    await run("git worktree prune", ROOT, log);
  }

  return kept;
}

async function worldCompare(log) {
  var why = cannotFingerprint();

  if (why) throw new Error(why);

  if (
    rows.some(function (row) {
      return row[0] === "build" && row[1] !== "ok";
    })
  )
    throw new Error("no fresh city-sim build: the build step failed");

  var base = await baseline(log),
    now = path.join(TMP, "fingerprint-now.json");

  if (!fs.existsSync(base)) throw new Error("no baseline at " + base);
  if ((await fingerprint(ROOT, now, log)) !== 0)
    throw new Error("this tree's fingerprint failed");

  return run(
    'node tools/world/compare.mjs "' + base + '" "' + now + '"',
    path.join(ROOT, "isometrica"),
    log,
  );
}

var STEPS = [
  ["lint", "npm run lint"],
  ["format:check", "npm run format:check"],
  ["test", "npm test"],
  ["build", "npm run build"],
  ["build:lab", "npm run build:lab"],
  ["test:traffic", "npm run test:traffic"],
  ["test:cities", "npm run test:cities"],
  ["perf:counts", "node engine/perf/bench/run.mjs --check"],
  ["world:compare", worldCompare],
];

//--compare=<a>..<b>: only the world compare, both sides in worktrees
if (compareArg) {
  var [refA, refB] = compareArg.slice(10).split(".."),
    clog = path.join(TMP, "world-compare-refs.log"),
    why = cannotFingerprint(),
    code = 1;

  fs.writeFileSync(clog, "");
  if (why) console.log("FAIL " + why);
  else {
    try {
      var fa = await fingerprintAt(refA, clog),
        fb = await fingerprintAt(refB, clog);

      code = await run(
        'node tools/world/compare.mjs "' + fa + '" "' + fb + '"',
        path.join(ROOT, "isometrica"),
        clog,
      );
    } catch (e) {
      note(clog, String(e && e.stack ? e.stack : e));
    }
    console.log(
      "world:compare " +
        refA +
        ".." +
        refB +
        ": " +
        (code === 0 ? "ok" : "FAIL") +
        " (log " +
        clog +
        ")",
    );
  }
  process.exit(code === 0 ? 0 : 1);
}

var rows = [],
  skips = [];

for (var [name, what] of STEPS) {
  var log = path.join(TMP, name.replace(/[^a-z0-9]+/gi, "-") + ".log"),
    t0 = Date.now(),
    result;

  fs.writeFileSync(log, "");
  //where it is, on a terminal only, overwritten by the next
  if (process.stdout.isTTY) process.stdout.write("\x1b[2K" + name + " ...\r");
  try {
    var r =
      typeof what === "string" ? await run(what, ROOT, log) : await what(log);

    result = r && r.skipped ? "SKIPPED" : r === 0 ? "ok" : "FAIL";
    if (r && r.skipped) skips.push(name + ": " + r.skipped);
  } catch (e) {
    note(log, String(e && e.stack ? e.stack : e));
    result = "FAIL";
  }
  rows.push([name, result, ((Date.now() - t0) / 1000).toFixed(1), log]);
}

if (process.stdout.isTTY) process.stdout.write("\x1b[2K");

var head = ["step", "result", "seconds", "log"],
  widths = head.map(function (h, i) {
    return Math.max(
      h.length,
      ...rows.map(function (row) {
        return row[i].length;
      }),
    );
  });

function line(cells) {
  return (
    "| " +
    cells
      .map(function (c, i) {
        return c.padEnd(widths[i]);
      })
      .join(" | ") +
    " |"
  );
}

console.log(
  [
    line(head),
    line(
      widths.map(function (w) {
        return "-".repeat(w);
      }),
    ),
  ]
    .concat(rows.map(line))
    .join("\n"),
);
skips.forEach(function (w) {
  console.log("SKIPPED " + w);
});

var failed = rows.filter(function (row) {
  return row[1] === "FAIL";
});

failed.forEach(function (row) {
  var tail = fs.readFileSync(row[3], "utf8").replace(/\s+$/, "").split("\n");

  console.log(
    "\n--- " + row[0] + " (last 20 lines)\n" + tail.slice(-20).join("\n"),
  );
});

process.exit(failed.length ? 1 : 0);
