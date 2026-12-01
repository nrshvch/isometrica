/**
 * Measures every sound the game has (shared/gen/sounds list) in the table
 * STYLE.md is kept in. Usage: node sound-design/tools/measure.mjs [name...]
 */
import * as sounds from "../../src/shared/gen/sounds.js";
import { measure } from "./audition.mjs";

var only = process.argv.slice(2),
  rows = [];

for (var s of sounds.list()) {
  if (only.length && !only.includes(s.name) && !only.includes(s.sound))
    continue;

  var made = sounds.generate(s.name, 44100),
    ch =
      made.channels.length === 2
        ? made.channels
        : [made.channels[0], made.channels[0]];

  rows.push({
    sound: s.name,
    label: s.label,
    s: (ch[0].length / 44100).toFixed(1),
    ...measure(ch, s.loop),
  });
}

console.table(rows);
