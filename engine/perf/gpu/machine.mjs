/**
 * The machine a GPU run was on, for env.json (measuring.md): OS, CPU, the
 * GPU adapters and their drivers, the displays, the power source and the
 * thermal state where the OS says them without a prompt. What can't be
 * read is said, not guessed.
 */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import { powershell } from "./browsers.mjs";

var WIN = process.platform === "win32",
  MAC = process.platform === "darwin";

function tryIt(what, fn) {
  try {
    return fn();
  } catch (e) {
    var why = String(e.stderr || e.message)
      .trim()
      .split("\n")[0];

    return { unavailable: what + ": " + why.trim() };
  }
}

function psJson(command) {
  var text = powershell(command + " | ConvertTo-Json -Compress -Depth 3").trim();

  if (!text) return [];
  var v = JSON.parse(text);

  return Array.isArray(v) ? v : [v];
}

function sh(cmd, args) {
  return execFileSync(cmd, args, { encoding: "utf8", timeout: 30000 });
}

function gpus() {
  if (WIN)
    return psJson(
      "Get-CimInstance Win32_VideoController | Select-Object Name,DriverVersion,DriverDate,AdapterRAM,VideoProcessor,CurrentHorizontalResolution,CurrentVerticalResolution,CurrentRefreshRate",
    ).map(function (g) {
      return {
        name: g.Name,
        driver: g.DriverVersion,
        driverDate: g.DriverDate,
        memoryBytes: g.AdapterRAM,
        display:
          g.CurrentHorizontalResolution &&
          g.CurrentHorizontalResolution + "x" + g.CurrentVerticalResolution,
        refreshHz: g.CurrentRefreshRate,
      };
    });
  if (MAC) {
    var sp = JSON.parse(sh("system_profiler", ["SPDisplaysDataType", "-json"]));

    return (sp.SPDisplaysDataType || []).map(function (g) {
      return {
        name: g.sppci_model || g._name,
        cores: g.sppci_cores,
        metal: g.spdisplays_mtlgpufamilysupport,
        displays: (g.spdisplays_ndrvs || []).map(function (d) {
          return {
            name: d._name,
            resolution: d._spdisplays_resolution,
            pixels: d._spdisplays_pixels,
          };
        }),
      };
    });
  }

  return sh("sh", ["-c", "lspci | grep -iE 'vga|3d|display'"])
    .trim()
    .split("\n")
    .map(function (line) {
      return { name: line };
    });
}

function power() {
  if (WIN) {
    var b = psJson(
      "Get-CimInstance Win32_Battery | Select-Object BatteryStatus,EstimatedChargeRemaining",
    );

    if (b.length === 0) return { source: "mains", battery: "none" };
    //BatteryStatus 1: discharging; 2: on AC; others charging/full on AC
    return {
      source: b[0].BatteryStatus === 1 ? "battery" : "mains",
      batteryStatus: b[0].BatteryStatus,
      chargePercent: b[0].EstimatedChargeRemaining,
    };
  }
  if (MAC) {
    var text = sh("pmset", ["-g", "batt"]);

    return {
      source: /AC Power/.test(text) ? "mains" : "battery",
      pmset: text.trim(),
    };
  }

  var dir = "/sys/class/power_supply",
    supplies = fs.existsSync(dir) ? fs.readdirSync(dir) : [],
    mains = supplies.filter(function (s) {
      return /^(AC|ADP|ACAD)/i.test(s);
    }),
    online = mains.some(function (s) {
      try {
        return fs.readFileSync(dir + "/" + s + "/online", "utf8").trim() === "1";
      } catch {
        return false;
      }
    });

  return {
    source: mains.length === 0 || online ? "mains" : "battery",
    supplies: supplies,
  };
}

function thermal() {
  if (MAC) return { pmset: sh("pmset", ["-g", "therm"]).trim() };
  if (WIN)
    return tryIt("MSAcpi_ThermalZoneTemperature (needs admin)", function () {
      return psJson(
        "Get-CimInstance -Namespace root/wmi MSAcpi_ThermalZoneTemperature -ErrorAction Stop | Select-Object InstanceName,CurrentTemperature",
      ).map(function (z) {
        return {
          zone: z.InstanceName,
          celsius: Math.round((z.CurrentTemperature / 10 - 273.15) * 10) / 10,
        };
      });
    });

  var base = "/sys/class/thermal";

  return fs
    .readdirSync(base)
    .filter(function (z) {
      return z.indexOf("thermal_zone") === 0;
    })
    .map(function (z) {
      return {
        zone: fs.readFileSync(base + "/" + z + "/type", "utf8").trim(),
        celsius:
          Number(fs.readFileSync(base + "/" + z + "/temp", "utf8")) / 1000,
      };
    });
}

/** A name for the machine fit for a directory: its host name, lower case. */
export function machineName() {
  return (
    os
      .hostname()
      .toLowerCase()
      .replace(/[^a-z0-9-]+/g, "-")
      .replace(/^-|-$/g, "") || "machine"
  );
}

export function machine() {
  var cpus = os.cpus();

  return {
    machine: machineName(),
    os: {
      platform: process.platform,
      type: os.type(),
      release: os.release(),
      version: os.version(),
      arch: os.arch(),
    },
    cpu: {
      model: cpus.length ? cpus[0].model.trim() : null,
      logical: cpus.length,
      speedMHz: cpus.length ? cpus[0].speed : null,
    },
    memoryGB: Math.round(os.totalmem() / 1e8) / 10,
    gpus: tryIt("GPU adapters", gpus),
    power: tryIt("power source", power),
    thermal: tryIt("thermal state", thermal),
    node: process.version,
  };
}
