// the tests by name, whatever file they are in: node tests-print.mjs <vitest json>...  ( vitest run <filters> --reporter=json --outputFile=<json> )
import fs from "node:fs";
import { createHash } from "node:crypto";
for (const f of process.argv.slice(2)) {
  const j = JSON.parse(fs.readFileSync(f)),
    by = {},
    names = [];
  j.testResults.forEach((r) => {
    const d = r.name.replace(/^.*\/audit\/repo\//, "").replace(/\/[^/]*$/, "");
    r.assertionResults.forEach((a) => {
      by[d] = (by[d] || 0) + 1;
      names.push(
        r.name.split("/").pop() + " > " + a.fullName + " : " + a.status,
      );
    });
  });
  names.sort();
  fs.writeFileSync(f.replace(/\.json$/, ".txt"), names.join("\n") + "\n");
  console.log(
    f.split("/").pop(),
    names.length + " tests",
    names.filter((n) => n.endsWith(": passed")).length + " passed",
    "names " +
      createHash("sha256").update(names.join("\n")).digest("hex").slice(0, 16),
  );
  if (Object.keys(by).length < 20) console.log("  " + JSON.stringify(by));
}
