/**
 * The repository's own lint rule, `hot/no-alloc`: a function marked `@hot` in
 * the comment above it (it runs every frame, tick, car, chunk) allocates
 * nothing, and calls none of its own module's functions that are not so
 * marked. How the code is to be written and why: the root skill `allocation`.
 *
 *   // @hot every frame, a car
 *   function pose(pool, i, x, y, z) { ... }
 *
 * What has to allocate all the same - a buffer growing, a branch taken once
 * in a while - says so in a comment above its statement, or on its line, and
 * is let be, all of that statement:
 *
 *   // alloc: grows, doubled
 *   if (n > drawn.length) drawn = grown(drawn, n);
 *
 * `cold:` reads better before a rare branch and means the same.
 */

// what hands back a fresh array, string, object or iterator each call
var MAKERS = new Set(
  (
    "map filter flatMap flat slice concat splice toSorted toReversed toSpliced " +
    "split join keys values entries fromEntries assign from of stringify parse " +
    "bind toString toFixed toPrecision toLocaleString replace replaceAll match " +
    "matchAll substring substr trim trimStart trimEnd padStart padEnd repeat " +
    "toLowerCase toUpperCase subarray getOwnPropertyNames create"
  ).split(" "),
);

// a call of these by name makes one as well
var BUILDERS = new Set(["Array", "String", "Object", "Symbol"]);

// the mark begins a line of its comment: `@hot` in the middle of a sentence
// is talk of it
var MARK = /(^|\n)[\s*]*@hot\b/,
  WAIVER = /^[\s*]*(alloc|cold):\s*\S/;

var FUNCTIONS = new Set([
  "FunctionDeclaration",
  "FunctionExpression",
  "ArrowFunctionExpression",
]);

// the statement, declarator or property a function is the value of: where its
// comment stands
function anchorOf(node) {
  var at = node,
    p = node.parent;

  while (p) {
    if (
      p.type === "AssignmentExpression" ||
      p.type === "ExportNamedDeclaration" ||
      p.type === "ExportDefaultDeclaration" ||
      p.type === "ExpressionStatement" ||
      p.type === "Property" ||
      p.type === "MethodDefinition" ||
      p.type === "PropertyDefinition"
    ) {
      at = p;
      p = p.parent;
    } else if (p.type === "VariableDeclarator" && p.init === at) {
      // the first of `var a = ..., b = ...` has the declaration's comment,
      // the others each their own
      if (p.parent.declarations[0] !== p) return p;
      at = p.parent;
      p = at.parent;
    } else break;
  }

  return at;
}

// the name a function goes by in its module: `f`, or `.m` for X.prototype.m
// and an object's or a class's m
function nameOf(node) {
  var p = node.parent;

  if (node.type === "FunctionDeclaration") return node.id ? node.id.name : null;
  if (p.type === "VariableDeclarator" && p.id.type === "Identifier")
    return p.id.name;
  if (p.type === "AssignmentExpression" && p.right === node) {
    if (p.left.type === "Identifier") return p.left.name;
    if (
      p.left.type === "MemberExpression" &&
      !p.left.computed &&
      p.left.property.type === "Identifier"
    )
      return "." + p.left.property.name;
  }
  if (
    (p.type === "Property" || p.type === "MethodDefinition") &&
    !p.computed &&
    p.key.type === "Identifier"
  )
    return "." + p.key.name;

  return null;
}

var noAlloc = {
  meta: {
    type: "problem",
    docs: {
      description:
        "a function marked @hot allocates nothing and calls nothing of its module that is not @hot",
    },
    schema: [],
    messages: {
      alloc:
        "{{what}} in a function marked @hot: it allocates every time it runs. Keep the memory outside and reuse it, or say `// alloc: <why>` above (skill allocation).",
      call: "`{{name}}` is called from a function marked @hot and is not marked so itself. Mark it once it allocates nothing, or say `// cold: <why>` above the call (skill allocation).",
      stray:
        "@hot marks the function right under its comment; there is none here.",
    },
  },

  create: function (context) {
    var source = context.sourceCode,
      // every function of the module by its name, and those marked
      named = new Map(),
      hot = new Set(),
      marks = new Set(),
      // the calls out of hot functions, looked at when all are known
      calls = [];

    function comments(node) {
      return source.getCommentsBefore(node);
    }

    function marked(node) {
      var found = false;

      comments(anchorOf(node)).forEach(function (c) {
        if (MARK.test(c.value)) {
          marks.add(c);
          found = true;
        }
      });

      return found;
    }

    // whether node, or a statement it is in up to the hot function, is let be
    function waived(node, fn) {
      for (var at = node; at && at !== fn; at = at.parent) {
        if (
          !/Statement$|Declaration$|^VariableDeclarator$|^Property$|^SwitchCase$/.test(
            at.type,
          )
        )
          continue;
        if (
          comments(at).some(function (c) {
            return WAIVER.test(c.value);
          })
        )
          return true;

        var after = source.getTokenAfter(at, { includeComments: true });

        if (
          after &&
          (after.type === "Line" || after.type === "Block") &&
          after.loc.start.line === at.loc.end.line &&
          WAIVER.test(after.value)
        )
          return true;
      }

      return false;
    }

    // the hot function a node is in, not one nested in it: null in none
    function hotOf(node) {
      for (var at = node.parent; at; at = at.parent)
        if (FUNCTIONS.has(at.type)) return hot.has(at) ? at : null;

      return null;
    }

    function report(node, what) {
      var fn = hotOf(node);

      if (fn === null || waived(node, fn)) return;
      context.report({ node: node, messageId: "alloc", data: { what: what } });
    }

    function enter(node) {
      var name = nameOf(node);

      if (name !== null && !named.has(name)) named.set(name, node);
      if (marked(node)) hot.add(node);
      // made anew each time the hot function round it runs
      else report(node, "A function made here");
    }

    return {
      FunctionDeclaration: enter,
      FunctionExpression: enter,
      ArrowFunctionExpression: enter,

      ObjectExpression: function (node) {
        report(node, "An object literal");
      },
      ArrayExpression: function (node) {
        report(node, "An array literal");
      },
      NewExpression: function (node) {
        report(node, "`new`");
      },
      ClassExpression: function (node) {
        report(node, "A class made here");
      },
      TemplateLiteral: function (node) {
        if (node.expressions.length > 0) report(node, "A string put together");
      },
      BinaryExpression: function (node) {
        if (node.operator !== "+") return;
        if (
          [node.left, node.right].some(function (side) {
            return (
              (side.type === "Literal" && typeof side.value === "string") ||
              side.type === "TemplateLiteral"
            );
          })
        )
          report(node, "A string put together");
      },
      AssignmentExpression: function (node) {
        if (
          node.operator === "+=" &&
          node.right.type === "Literal" &&
          typeof node.right.value === "string"
        )
          report(node, "A string put together");
      },
      SpreadElement: function (node) {
        report(node, "A spread");
      },
      RestElement: function (node) {
        // the hot function's own rest parameter too
        var fn =
          FUNCTIONS.has(node.parent.type) && hot.has(node.parent)
            ? node.parent
            : hotOf(node);

        if (fn !== null && !waived(node, fn))
          context.report({
            node: node,
            messageId: "alloc",
            data: { what: "A rest" },
          });
      },
      ArrayPattern: function (node) {
        report(node, "An array taken apart (an iterator)");
      },
      ForOfStatement: function (node) {
        report(node, "`for...of` (an iterator)");
      },
      ForInStatement: function (node) {
        report(node, "`for...in` (its keys listed)");
      },
      Literal: function (node) {
        if (node.regex) report(node, "A regular expression");
      },
      Identifier: function (node) {
        if (
          node.name === "arguments" &&
          !(
            node.parent.type === "MemberExpression" &&
            node.parent.property === node
          )
        )
          report(node, "`arguments`");
      },
      CallExpression: function (node) {
        var callee = node.callee;

        if (callee.type === "Identifier") {
          if (BUILDERS.has(callee.name))
            report(node, "`" + callee.name + "()`");
          else if (hotOf(node) !== null)
            calls.push({ node: node, name: callee.name });
        } else if (
          callee.type === "MemberExpression" &&
          !callee.computed &&
          callee.property.type === "Identifier"
        ) {
          if (MAKERS.has(callee.property.name))
            report(node, "`." + callee.property.name + "()`");
          // a method of this module's own, called on this or self
          else if (
            hotOf(node) !== null &&
            (callee.object.type === "ThisExpression" ||
              (callee.object.type === "Identifier" &&
                callee.object.name === "self"))
          )
            calls.push({ node: node, name: "." + callee.property.name });
        }
      },

      "Program:exit": function () {
        calls.forEach(function (call) {
          var to = named.get(call.name);

          if (to === undefined || hot.has(to)) return;
          if (waived(call.node, hotOf(call.node))) return;
          context.report({
            node: call.node,
            messageId: "call",
            data: { name: call.name.replace(/^\./, "") },
          });
        });
        source.getAllComments().forEach(function (c) {
          if (MARK.test(c.value) && !marks.has(c))
            context.report({ loc: c.loc, messageId: "stray" });
        });
      },
    };
  },
};

export default { rules: { "no-alloc": noAlloc } };
