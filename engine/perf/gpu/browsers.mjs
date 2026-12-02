/**
 * The installed browsers for npm run perf:gpu (measuring.md, "A real GPU in
 * each browser"): found by per-OS paths and CHROME_EXE / EDGE_EXE /
 * FIREFOX_EXE; launched headed, each in a temp profile whose directory
 * name carries MARKER, so their processes - and only theirs - are found
 * (by command line, then their process tree), sampled for CPU and killed.
 * Safari (macOS) is opened in a tab of the user's own and that tab closed.
 */
import { execFileSync, spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

export var MARKER = "isometrica-perf-gpu-profile";

var WIN = process.platform === "win32",
  MAC = process.platform === "darwin",
  env = process.env;

function winPaths(rel) {
  return [env.PROGRAMFILES, env["PROGRAMFILES(X86)"], env.LOCALAPPDATA]
    .filter(Boolean)
    .map(function (base) {
      return path.join(base, rel);
    });
}

var CANDIDATES = {
  chrome: {
    env: "CHROME_EXE",
    image: WIN ? "chrome.exe" : MAC ? "Google Chrome" : "chrome",
    win: winPaths("Google/Chrome/Application/chrome.exe"),
    mac: ["/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"],
    linux: [
      "/usr/bin/google-chrome",
      "/usr/bin/google-chrome-stable",
      "/opt/google/chrome/chrome",
    ],
  },
  edge: {
    env: "EDGE_EXE",
    image: WIN ? "msedge.exe" : MAC ? "Microsoft Edge" : "msedge",
    win: winPaths("Microsoft/Edge/Application/msedge.exe"),
    mac: ["/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge"],
    linux: ["/usr/bin/microsoft-edge", "/opt/microsoft/msedge/msedge"],
  },
  firefox: {
    env: "FIREFOX_EXE",
    image: WIN ? "firefox.exe" : "firefox",
    win: winPaths("Mozilla Firefox/firefox.exe"),
    mac: ["/Applications/Firefox.app/Contents/MacOS/firefox"],
    linux: ["/usr/bin/firefox", "/usr/lib/firefox/firefox", "/snap/bin/firefox"],
  },
  safari: {
    env: null,
    image: "Safari",
    win: [],
    mac: ["/Applications/Safari.app/Contents/MacOS/Safari"],
    linux: [],
  },
};

export var NAMES = Object.keys(CANDIDATES);

/** {name: exe path or null} for every browser the script knows. */
export function find() {
  var out = {};

  NAMES.forEach(function (name) {
    var c = CANDIDATES[name],
      list = (c.env && env[c.env] ? [env[c.env]] : []).concat(
        WIN ? c.win : MAC ? c.mac : c.linux,
      );

    out[name] =
      list.find(function (p) {
        return fs.existsSync(p);
      }) || null;
  });

  return out;
}

/** The browser's version, from its file (Windows) or --version. */
export function version(name, exe) {
  try {
    if (WIN)
      return powershell(
        "(Get-Item -LiteralPath '" +
          exe.replace(/'/g, "''") +
          "').VersionInfo.ProductVersion",
      ).trim();
    if (name === "safari")
      return execFileSync("defaults", [
        "read",
        "/Applications/Safari.app/Contents/Info",
        "CFBundleShortVersionString",
      ])
        .toString()
        .trim();

    return execFileSync(exe, ["--version"], { timeout: 20000 })
      .toString()
      .trim();
  } catch (e) {
    return "unknown (" + e.message.split("\n")[0] + ")";
  }
}

export function powershell(command) {
  return execFileSync(
    "powershell.exe",
    ["-NoProfile", "-NonInteractive", "-Command", command],
    {
      encoding: "utf8",
      maxBuffer: 64 * 1024 * 1024,
      windowsHide: true,
      stdio: ["ignore", "pipe", "pipe"],
    },
  );
}

/* processes */

/**
 * Every process of the image: [{pid, ppid, command, cpu (s)}] - the CPU
 * time user + kernel.
 */
function processes(image) {
  if (WIN) {
    var json = powershell(
      "Get-CimInstance Win32_Process -Filter \"Name='" +
        image +
        "'\" | Select-Object ProcessId,ParentProcessId,CommandLine,KernelModeTime,UserModeTime | ConvertTo-Json -Compress",
    ).trim();

    if (!json) return [];
    var list = JSON.parse(json);

    if (!Array.isArray(list)) list = [list];
    return list.map(function (p) {
      return {
        pid: p.ProcessId,
        ppid: p.ParentProcessId,
        command: p.CommandLine || "",
        cpu: (Number(p.KernelModeTime) + Number(p.UserModeTime)) / 1e7,
      };
    });
  }

  if (!MAC) {
    //Linux: /proc, the CPU time in clock ticks (USER_HZ, 100 nearly always)
    var hz = 100;

    try {
      hz = Number(execFileSync("getconf", ["CLK_TCK"]).toString()) || 100;
    } catch {
      //100
    }
    return fs
      .readdirSync("/proc")
      .filter(function (d) {
        return /^\d+$/.test(d);
      })
      .map(function (d) {
        try {
          var stat = fs.readFileSync("/proc/" + d + "/stat", "utf8"),
            rest = stat.slice(stat.lastIndexOf(")") + 2).split(" ");

          return {
            pid: Number(d),
            ppid: Number(rest[1]),
            command: fs
              .readFileSync("/proc/" + d + "/cmdline", "utf8")
              .replace(/\0/g, " "),
            cpu: (Number(rest[11]) + Number(rest[12])) / hz,
          };
        } catch {
          return null;
        }
      })
      .filter(Boolean);
  }

  //macOS: ps, cputime as [dd-][hh:]mm:ss.cc
  return execFileSync("ps", ["-A", "-o", "pid=,ppid=,cputime=,command="], {
    maxBuffer: 64 * 1024 * 1024,
  })
    .toString()
    .split("\n")
    .map(function (line) {
      var m = /^\s*(\d+)\s+(\d+)\s+(\S+)\s+(.*)$/.exec(line);

      if (!m) return null;
      var parts = m[3].split(/[-:]/).map(Number),
        s = 0,
        units = [1, 60, 3600, 86400];

      parts.reverse().forEach(function (x, i) {
        s += x * units[i];
      });
      return { pid: Number(m[1]), ppid: Number(m[2]), command: m[4], cpu: s };
    })
    .filter(Boolean);
}

//the processes whose command line has marker, and everything under them
function tree(list, marker) {
  var ids = new Set(),
    grew = true;

  list.forEach(function (p) {
    if (p.command.indexOf(marker) >= 0) ids.add(p.pid);
  });
  while (grew) {
    grew = false;
    list.forEach(function (p) {
      if (!ids.has(p.pid) && ids.has(p.ppid)) {
        ids.add(p.pid);
        grew = true;
      }
    });
  }

  return list.filter(function (p) {
    return ids.has(p.pid);
  });
}

/** What a process is to its browser: browser, gpu, renderer or other. */
export function kind(command) {
  var t = /--type=([\w-]+)/.exec(command);

  if (t)
    return t[1] === "gpu-process"
      ? "gpu"
      : t[1] === "renderer"
        ? "renderer"
        : "other";
  if (/-contentproc/.test(command)) {
    var f = /\s(tab|gpu|rdd|socket|utility|gmplugin|forkserver)\s*$/.exec(
      command.trim() + " ",
    );

    return f && f[1] === "tab" ? "renderer" : f && f[1] === "gpu" ? "gpu" : "other";
  }
  //Safari's are WebKit's own
  if (/com\.apple\.WebKit\.WebContent/.test(command)) return "renderer";
  if (/com\.apple\.WebKit\.GPU/.test(command)) return "gpu";

  return "browser";
}

/**
 * A sample of a launched browser's processes: {at (ms, the middle of the
 * query), procs: [{pid, kind, cpu}]}.
 */
export function sample(launched) {
  var t0 = Date.now(),
    list = launched.processes();

  return {
    at: (t0 + Date.now()) / 2,
    procs: list.map(function (p) {
      return { pid: p.pid, kind: kind(p.command), cpu: p.cpu };
    }),
  };
}

/**
 * CPU seconds a second by kind between two samples - a process in both by
 * its difference, one started in between by all of its own; one gone by
 * the end is not seen (its last part lost, said in "gone").
 */
export function cpuBetween(a, b) {
  var seconds = (b.at - a.at) / 1000,
    before = new Map(
      a.procs.map(function (p) {
        return [p.pid, p];
      }),
    ),
    byKind = { browser: 0, gpu: 0, renderer: 0, other: 0 },
    total = 0;

  b.procs.forEach(function (p) {
    var q = before.get(p.pid),
      d = p.cpu - (q ? q.cpu : 0);

    byKind[p.kind] += d;
    total += d;
  });
  Object.keys(byKind).forEach(function (k) {
    byKind[k] = Math.round((byKind[k] / seconds) * 1e4) / 1e4;
  });

  return {
    seconds: Math.round(seconds * 1000) / 1000,
    perSecond: byKind,
    total: Math.round((total / seconds) * 1e4) / 1e4,
    processes: b.procs.length,
    gone: a.procs.filter(function (p) {
      return !b.procs.some(function (q) {
        return q.pid === p.pid;
      });
    }).length,
  };
}

/* launching */

var FIREFOX_PREFS = {
  "browser.shell.checkDefaultBrowser": false,
  "browser.startup.homepage_override.mstone": "ignore",
  "browser.aboutwelcome.enabled": false,
  "browser.tabs.warnOnClose": false,
  "browser.sessionstore.resume_from_crash": false,
  "datareporting.policy.dataSubmissionEnabled": false,
  "toolkit.telemetry.reportingpolicy.firstRun": false,
  "toolkit.startup.max_resumed_crashes": -1,
  "app.update.auto": false,
  "app.update.checkInstallTime": false,
  "webgl.disable-fail-if-major-performance-caveat": true,
};

function chromiumArgs(profile, url, extra) {
  return [
    "--user-data-dir=" + profile,
    "--no-first-run",
    "--no-default-browser-check",
    "--ignore-gpu-blocklist",
    "--disable-background-timer-throttling",
    "--disable-renderer-backgrounding",
    "--disable-backgrounding-occluded-windows",
    //a covered window on Windows gets no frames
    "--disable-features=CalculateNativeWinOcclusion,Translate",
    "--disable-extensions",
    "--disable-sync",
    "--window-position=0,0",
    "--window-size=1320,900",
  ]
    .concat(extra)
    .concat(["--app=" + url]);
}

/**
 * Opens url in the browser, headed, in a temp profile of its own:
 * {name, profile, args, processes(), close()}. extra: more arguments for
 * the Chromium ones (development: --use-angle=swiftshader...); gone(why) is
 * called if it can't start or exits by itself (not for Safari's open).
 */
export function launch(name, exe, url, extra, gone) {
  var image = CANDIDATES[name].image,
    profile = fs.mkdtempSync(path.join(os.tmpdir(), MARKER + "-" + name + "-")),
    args,
    child = null,
    launched;

  if (name === "safari") {
    args = ["-a", "Safari", url];
    child = spawn("open", args, { stdio: "ignore" });
  } else {
    if (name === "firefox") {
      fs.writeFileSync(
        path.join(profile, "user.js"),
        Object.keys(FIREFOX_PREFS)
          .map(function (k) {
            return (
              "user_pref(" +
              JSON.stringify(k) +
              ", " +
              JSON.stringify(FIREFOX_PREFS[k]) +
              ");"
            );
          })
          .join("\n") + "\n",
      );
      args = [
        "-profile",
        profile,
        "-no-remote",
        "-new-instance",
        "-wait-for-browser",
        "-width",
        "1320",
        "-height",
        "900",
        url,
      ];
    } else args = chromiumArgs(profile, url, extra || []);
    try {
      child = spawn(exe, args, { stdio: "ignore", detached: !WIN });
    } catch (e) {
      removeProfile(profile);
      throw new Error("can't start " + exe + ": " + e.message, { cause: e });
    }
    child.on("exit", function (code) {
      //Edge's launcher hands off to a new browser process and exits at once
      //(measured 2026-12-02, Edge 158): gone only if none runs on the profile
      setTimeout(function () {
        if (gone && tree(processes(image), profile).length === 0)
          gone("the browser exited (" + code + ") before a result");
      }, 3000);
    });
  }
  child.on("error", function (e) {
    if (gone && name !== "safari") gone("can't start " + exe + ": " + e.message);
  });

  launched = {
    name: name,
    exe: exe,
    profile: profile,
    args: args,
    url: url,
    processes: function () {
      //Safari's: none to tell from the user's own - its tab's are by kind
      return name === "safari" ? [] : tree(processes(image), profile);
    },
    close: function () {
      if (name === "safari") closeSafariTab(url);
      else kill(image, profile);
      removeProfile(profile);
    },
  };

  return launched;
}

/** Kills what is left of earlier runs: processes with MARKER. */
export function killOrphans() {
  var killed = 0;

  NAMES.forEach(function (name) {
    if (name !== "safari") killed += kill(CANDIDATES[name].image, MARKER);
  });
  fs.readdirSync(os.tmpdir())
    .filter(function (d) {
      return d.indexOf(MARKER) === 0;
    })
    .forEach(function (d) {
      removeProfile(path.join(os.tmpdir(), d));
    });

  return killed;
}

//every process of image whose command line has marker, with its tree
function kill(image, marker) {
  var list = tree(processes(image), marker);

  list.forEach(function (p) {
    try {
      if (WIN)
        execFileSync("taskkill", ["/PID", String(p.pid), "/T", "/F"], {
          stdio: "ignore",
          windowsHide: true,
        });
      else process.kill(p.pid, "SIGKILL");
    } catch {
      //gone already, with its parent
    }
  });

  return list.length;
}

function removeProfile(dir) {
  for (var i = 0; i < 10; i++) {
    try {
      fs.rmSync(dir, { recursive: true, force: true });
      return;
    } catch {
      //files still held by a process going away
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 300);
    }
  }
}

function closeSafariTab(url) {
  try {
    execFileSync("osascript", [
      "-e",
      'tell application "Safari" to close (every tab of every window whose URL starts with "' +
        url.split("?")[0] +
        '")',
    ]);
  } catch {
    //closed by hand
  }
}
