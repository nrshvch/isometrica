// A rule tried: a field of an object of a prototype-style class is set first
// in its constructor (one shape). How many fields are first set elsewhere?
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
var require = createRequire(
  new URL("../../../package.json", import.meta.url).pathname,
);
var espree = require("espree");
var roots = process.argv.slice(2),
  files = [];
(function walk(d) {
  for (var e of fs.readdirSync(d, { withFileTypes: true })) {
    var p = path.join(d, e.name);
    if (
      /node_modules|\.test\.|\.bench\.|\/tools\/|\/fixtures\/|\/icons\/|\/assets\/|initialcity|worktrees|\/dist\//.test(
        p,
      )
    )
      continue;
    if (e.isDirectory()) walk(p);
    else if (/\.js$/.test(e.name)) files.push(p);
  }
}).call(null, roots[0]);
roots.slice(1).forEach(function (r) {
  (function walk(d) {
    for (var e of fs.readdirSync(d, { withFileTypes: true })) {
      var p = path.join(d, e.name);
      if (
        /node_modules|\.test\.|\.bench\.|\/tools\/|\/fixtures\/|\/icons\/|\/assets\/|initialcity|worktrees|\/dist\//.test(
          p,
        )
      )
        continue;
      if (e.isDirectory()) walk(p);
      else if (/\.js$/.test(e.name)) files.push(p);
    }
  })(r);
});
var classes = 0,
  late = 0,
  lateClasses = 0,
  byDir = {},
  examples = [];
function thisSets(node, out) {
  (function visit(n, top) {
    if (!n || typeof n.type !== "string") return;
    if (
      !top &&
      (n.type === "FunctionDeclaration" || n.type === "FunctionExpression")
    )
      return; // another this
    if (
      n.type === "AssignmentExpression" &&
      n.left.type === "MemberExpression" &&
      n.left.object.type === "ThisExpression" &&
      !n.left.computed
    )
      out.add(n.left.property.name);
    for (var k in n) {
      var v = n[k];
      if (k === "parent") continue;
      if (Array.isArray(v)) v.forEach((c) => visit(c, false));
      else if (v && typeof v.type === "string") visit(v, false);
    }
  })(node.body, true);
  return out;
}
for (var f of files) {
  var ast;
  try {
    ast = espree.parse(fs.readFileSync(f, "utf8"), {
      ecmaVersion: "latest",
      sourceType: "module",
      ecmaFeatures: { jsx: true },
    });
  } catch {
    continue;
  }
  var ctor = new Map(),
    methods = new Map();
  for (var s of ast.body) {
    var d =
      s.type === "ExportDefaultDeclaration" ||
      s.type === "ExportNamedDeclaration"
        ? s.declaration
        : s;
    if (
      d &&
      d.type === "FunctionDeclaration" &&
      d.id &&
      /^[A-Z]/.test(d.id.name)
    )
      ctor.set(d.id.name, thisSets(d, new Set()));
    if (
      s.type === "ExpressionStatement" &&
      s.expression.type === "AssignmentExpression"
    ) {
      var l = s.expression.left,
        r = s.expression.right;
      if (
        l.type === "MemberExpression" &&
        l.object.type === "MemberExpression" &&
        l.object.property.name === "prototype" &&
        l.object.object.type === "Identifier" &&
        r.type === "FunctionExpression"
      ) {
        var c = l.object.object.name;
        if (!methods.has(c)) methods.set(c, new Set());
        thisSets(r, methods.get(c));
      }
    }
  }
  for (var [name, fields] of ctor) {
    if (!methods.has(name)) continue;
    classes++;
    var extra = [...methods.get(name)].filter((p) => !fields.has(p));
    if (extra.length) {
      lateClasses++;
      late += extra.length;
      var dir = f
        .replace(new URL("../../../", import.meta.url).pathname, "")
        .split("/")
        .slice(0, 4)
        .join("/");
      byDir[dir] = (byDir[dir] || 0) + extra.length;
      if (examples.length < 8)
        examples.push(
          name +
            " (" +
            f.replace(new URL("../../../", import.meta.url).pathname, "") +
            "): " +
            extra.slice(0, 6).join(", "),
        );
    }
  }
}
console.log(
  files.length +
    " files; prototype-style classes with methods: " +
    classes +
    "; with a field first set outside the constructor: " +
    lateClasses +
    " (" +
    late +
    " fields)",
);
Object.entries(byDir)
  .sort((a, b) => b[1] - a[1])
  .slice(0, 12)
  .forEach((e) => console.log("  " + String(e[1]).padStart(4) + "  " + e[0]));
examples.forEach((e) => console.log("  e.g. " + e));
