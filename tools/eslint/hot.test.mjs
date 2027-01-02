/**
 * The lint rule hot/no-alloc on what it is to refuse and to let be:
 * `node --test tools/eslint` (npm run test:lint-rules).
 */
import { RuleTester } from "eslint";
import { describe, it } from "node:test";
import hot from "./hot.mjs";

RuleTester.describe = describe;
RuleTester.it = it;

var tester = new RuleTester({
    languageOptions: { ecmaVersion: "latest", sourceType: "module" },
  }),
  alloc = { messageId: "alloc" },
  call = { messageId: "call" };

tester.run("hot/no-alloc", hot.rules["no-alloc"], {
  valid: [
    // not marked: anything goes
    "function f(a) { return a.map(function (x) { return [x]; }); }",
    // marked, and nothing made: scratch of the module's, an out-parameter
    `var OUT = new Float32Array(3);
     // @hot every frame
     function f(a, out) {
       for (var i = 0; i < a.length; i++) out[i] = a[i] * 2 + OUT[0];
       return out;
     }`,
    // every way a function is named
    `/**
      * Its pose.
      * @hot a car
      */
     Pool.prototype.pose = function (i, x) { this.m[i] = x; };`,
    `// @hot a tile
     export function at(x, y) { return (x | 0) + ((y | 0) << 16); }`,
    `var a = 1,
       // @hot a vertex
       lerp = function (p, q, t) { return p + (q - p) * t; };`,
    `var api = {
       // @hot a sample
       height: function (x) { return x * 2; },
     };`,
    // what has to allocate says so: above its statement, or on its line
    `// @hot every frame
     function f(self, n) {
       // alloc: grows, doubled
       if (n > self.drawn.length) {
         self.drawn = new Float32Array(n * 2);
       }
       self.seen = new Set(); // alloc: once a move
     }`,
    // one hot function calls another, and a cold one with a word why
    `// @hot a car
     function near(a, b) { return a - b < 1; }
     function rebuild(self) { self.list = []; }
     // @hot every tick
     function step(self, a, b) {
       if (near(a, b)) return;
       // cold: the roads changed
       if (self.stale) rebuild(self);
     }`,
    // functions of other modules and of the platform are not followed
    `import { far } from "./far";
     // @hot every frame
     function f(a) { return Math.max(far(a), a.indexOf(1)); }`,
    // this.add() in Index's method is Index's add, whatever Traffic's is
    `// @hot a tile
     Index.prototype.add = function (t) { this.n += t; };
     Traffic.prototype.add = function (car) { this.cars = [car]; };
     // @hot a tile
     Index.prototype.put = function (t) { this.add(t); };`,
    // talk of the mark is no mark
    "// what is marked @hot allocates nothing\nvar n = 0;",
    // a string as it stands, a plain template, numbers added
    `// @hot every frame
     function f(a, b) { return a + b > 1 ? "near" : \`far\`; }`,
  ],

  invalid: [
    ["return { x: a };", "An object literal"],
    ["return [a, a];", "An array literal"],
    ["return new Float32Array(a);", "`new`"],
    ["a.forEach(function (x) { x.n = 0; });", "A function made here"],
    ["a.some((x) => x > 1);", "A function made here"],
    ["return a.slice(1);", "`.slice()`"],
    ["return Object.keys(a);", "`.keys()`"],
    ["return a.subarray(1, 2);", "`.subarray()`"],
    ["return SIDE[a.x + ',' + a.y];", "A string put together"],
    ["return `${a}px`;", "A string put together"],
    ["return Math.max(...a);", "A spread"],
    ["var [x, y] = a; return x + y;", "An array taken apart (an iterator)"],
    ["for (var x of a) x.n = 0;", "`for...of` (an iterator)"],
    ["for (var k in a) a[k] = 0;", "`for...in` (its keys listed)"],
    ["return arguments.length;", "`arguments`"],
    ["return /x/.test(a);", "A regular expression"],
    ["return String(a);", "`String()`"],
  ]
    .map(function (row) {
      return {
        code: "// @hot every frame\nfunction f(a) { " + row[0] + " }",
        errors: [{ messageId: "alloc", data: { what: row[1] } }],
      };
    })
    .concat([
      {
        code: "// @hot a call\nfunction f(...rest) { return rest.length; }",
        errors: [alloc],
      },
      // a waiver lets its own statement be, not the next
      {
        code: `// @hot every frame
               function f(self) {
                 // alloc: grows
                 self.a = new Float32Array(8);
                 self.b = new Float32Array(8);
               }`,
        errors: [alloc],
      },
      // a word is needed, not the tag alone
      {
        code: `// @hot every frame
               function f(self) {
                 // alloc:
                 self.a = [];
               }`,
        errors: [alloc],
      },
      // hot calls cold: a function of the module, a method of its own
      {
        code: `function rebuild(self) { self.list = []; }
               // @hot every tick
               function step(self) { rebuild(self); }`,
        errors: [call],
      },
      {
        code: `View.prototype.sync = function () { this.list = []; };
               // @hot every frame
               View.prototype.frame = function () { this.sync(); };`,
        errors: [call],
      },
      {
        code: `// @hot every frame
               function frame(self) { late(self); }
               function late(self) { self.n++; }`,
        errors: [call],
      },
      // a waiver at a line's end is that line's, not the next one's too
      {
        code: `// @hot every frame
               function f(self) {
                 self.n++; // alloc: grows
                 self.list = [1, 2, 3];
               }`,
        errors: [alloc],
      },
      // a function made in a hot one is made every time, marked or not
      {
        code: `// @hot every frame
               function f(self) {
                 self.list.forEach(
                   // @hot an item
                   function (x) { x.n = 0; },
                 );
               }`,
        errors: [alloc],
      },
      // two go by the name and one is cold: which is called cannot be told
      {
        code: `// @hot a tile
               Index.prototype.add = function (t) { this.n += t; };
               Traffic.prototype.add = function (car) { this.cars = [car]; };
               // @hot every frame
               function step(self, index) { self.add(1); }`,
        errors: [call],
      },
      // a mark with no function under it marks nothing
      {
        code: "// @hot every frame\nvar n = 0;\nfunction f() { return n; }",
        errors: [{ messageId: "stray" }],
      },
    ]),
});
