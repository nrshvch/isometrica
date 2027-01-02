/**
 * npm run code-perf:scan - what the code is made of, counted (skill
 * `code-perf`, docs/code-perf/AUDIT.md): in each area, the constructs that
 * allocate inside a function - functions made in functions, loops by a
 * callback, arrays handed back by a method, literals, `new`, strings put
 * together - beside the typed arrays, the bit operations and the functions
 * marked @hot. A count says where to look, never what is slow: that is
 * measured (npm run test:alloc3d).
 *
 *   node tools/code-perf/scan.mjs [--files=<n>] [--area=<name>] [--json=<file>]
 *
 * --files: the n files with most of them too; --area: one area's files alone.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as espree from "espree";

var root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", ".."),
  FILES = Number(flag("files", "0")),
  AREA = flag("area", ""),
  JSON_TO = flag("json", "");

function flag(name, otherwise) {
  var found = process.argv.find(function (a) {
    return a.indexOf("--" + name + "=") === 0;
  });

  return found ? found.slice(name.length + 3) : otherwise;
}

// not the game's code: tests, tools, what is generated, the programs' notes
var SKIP =
    /node_modules|\/dist\/|\.test\.|\.bench\.|\/tools\/|\/fixtures\/|\/goldens\/|\/icons\/|\/assets\/|initialcity|\/perf\/|\/go3d\/|\/sound-design\/|\/terrain\/|\/multiplayer\/|\/docs\/|\/\.|\/worlds\/|\/round\d/,
  ITERATE = new Set(
    "forEach map filter reduce some every find findIndex flatMap sort".split(
      " ",
    ),
  ),
  MAKERS = new Set(
    "map filter flatMap flat slice concat splice split join keys values entries fromEntries assign from of stringify parse bind".split(
      " ",
    ),
  ),
  TYPED =
    /^(Float32|Float64|Int8|Int16|Int32|Uint8|Uint8Clamped|Uint16|Uint32)Array$/,
  MARK = /(^|\n)[\s*]*@hot\b/,
  COUNTS =
    "functions inner callbacks makers objects arrays news strings typed bits hot".split(
      " ",
    );

// the area a file is of: a package, or a folder of the two big ones
function areaOf(file) {
  var p = file.split("/");

  if (p[0] !== "packages" && p[0] !== "apps") return "(root)";
  if (p[0] === "apps") return "apps/" + p[1];
  if (
    (p[1] === "isometrica" || p[1] === "isometrica-view") &&
    p[2] === "src" &&
    p.length > 4
  )
    return p[1] + "/" + p[3];

  return p[1];
}

function filesUnder(dir, out) {
  fs.readdirSync(dir, { withFileTypes: true }).forEach(function (e) {
    var at = path.join(dir, e.name);

    // (by its place in the repository: wherever that is checked out)
    if (SKIP.test("/" + path.relative(root, at) + (e.isDirectory() ? "/" : "")))
      return;
    if (e.isDirectory()) filesUnder(at, out);
    else if (/\.(js|jsx|mjs)$/.test(e.name)) out.push(at);
  });

  return out;
}

function isFunction(n) {
  return (
    n.type === "FunctionDeclaration" ||
    n.type === "FunctionExpression" ||
    n.type === "ArrowFunctionExpression"
  );
}

function isText(n) {
  return n.type === "Literal" && typeof n.value === "string";
}

// the counts of one file's tree
function count(ast, c) {
  (function visit(n, depth) {
    var fn = isFunction(n);

    if (fn) {
      c.functions++;
      if (depth > 0) c.inner++;
    }
    if (
      n.type === "BinaryExpression" &&
      /^(<<|>>|>>>|&|\||\^)$/.test(n.operator)
    )
      c.bits++;
    if (
      n.type === "NewExpression" &&
      n.callee.type === "Identifier" &&
      TYPED.test(n.callee.name)
    )
      c.typed++;
    else if (depth > 0) {
      if (n.type === "ObjectExpression") c.objects++;
      if (n.type === "ArrayExpression") c.arrays++;
      if (n.type === "NewExpression") c.news++;
      if (n.type === "TemplateLiteral" && n.expressions.length) c.strings++;
      if (
        n.type === "BinaryExpression" &&
        n.operator === "+" &&
        (isText(n.left) || isText(n.right))
      )
        c.strings++;
      if (
        n.type === "CallExpression" &&
        n.callee.type === "MemberExpression" &&
        n.callee.property.type === "Identifier"
      ) {
        if (ITERATE.has(n.callee.property.name) && n.arguments.some(isFunction))
          c.callbacks++;
        if (MAKERS.has(n.callee.property.name)) c.makers++;
      }
    }
    for (var k in n) {
      var v = n[k];

      if (Array.isArray(v)) {
        for (var i = 0; i < v.length; i++)
          if (v[i] && typeof v[i].type === "string")
            visit(v[i], depth + (fn ? 1 : 0));
      } else if (v && typeof v.type === "string")
        visit(v, depth + (fn ? 1 : 0));
    }
  })(ast, 0);
}

var rows = [],
  // files that did not parse: told, never left out in silence
  unread = [];

filesUnder(root, []).forEach(function (file) {
  var source = fs.readFileSync(file, "utf8"),
    row = { file: path.relative(root, file), kb: source.length / 1024 },
    ast;

  COUNTS.forEach(function (k) {
    row[k] = 0;
  });
  row.area = areaOf(row.file);
  try {
    ast = espree.parse(source, {
      ecmaVersion: "latest",
      sourceType: "module",
      ecmaFeatures: { jsx: true },
      comment: true,
    });
  } catch {
    unread.push(row.file);
    return;
  }
  row.hot = ast.comments.filter(function (c) {
    return MARK.test(c.value);
  }).length;
  count(ast, row);
  row.all =
    row.inner +
    row.callbacks +
    row.makers +
    row.objects +
    row.arrays +
    row.news +
    row.strings;
  if (!AREA || row.area === AREA) rows.push(row);
});

function line(name, r) {
  return (
    name.padEnd(28) +
    [r.files, Math.round(r.kb)]
      .concat(
        COUNTS.map(function (k) {
          return r[k];
        }),
      )
      .map(function (v) {
        return String(v).padStart(10);
      })
      .join("")
  );
}

var areas = new Map(),
  total = { files: 0, kb: 0 };

COUNTS.forEach(function (k) {
  total[k] = 0;
});
rows.forEach(function (r) {
  var a = areas.get(r.area);

  if (!a) {
    a = { files: 0, kb: 0 };
    COUNTS.forEach(function (k) {
      a[k] = 0;
    });
    areas.set(r.area, a);
  }
  [a, total].forEach(function (to) {
    to.files++;
    to.kb += r.kb;
    COUNTS.forEach(function (k) {
      to[k] += r[k];
    });
  });
});

console.log(
  "area".padEnd(28) +
    ["files", "KB"]
      .concat(COUNTS)
      .map(function (v) {
        return v.padStart(10);
      })
      .join(""),
);
Array.from(areas)
  .sort(function (a, b) {
    return b[1].kb - a[1].kb;
  })
  .forEach(function (a) {
    console.log(line(a[0], a[1]));
  });
console.log(line("all", total));

if (FILES > 0) {
  console.log("\nthe files with most that allocates");
  rows
    .slice()
    .sort(function (a, b) {
      return b.all - a.all;
    })
    .slice(0, FILES)
    .forEach(function (r) {
      console.log(
        String(r.all).padStart(6) +
          String(Math.round(r.kb)).padStart(5) +
          " KB  " +
          r.file,
      );
    });
}
if (unread.length) {
  console.log("\nnot read (did not parse): " + unread.join(", "));
  process.exitCode = 1;
}
if (JSON_TO) fs.writeFileSync(JSON_TO, JSON.stringify(rows));
