import { test } from "node:test";
import assert from "node:assert/strict";
import { moduleImports } from "../../scripts/project/module-imports.mjs";
test("core dependency walk distinguishes comments and literals from executable code", () => {
  assert.deepEqual(
    moduleImports(
      "x.js",
      `// require window from 'node:fs'
 import "./document-core/a.js";export * from "./a.js";const label="document";`,
    ),
    ["./document-core/a.js", "./a.js"],
  );
  for (const code of [
    "require('fs')",
    "import /* delayed */ ('x')",
    "WebAssembly.instantiate(x)",
    "document.body",
    "const a='runtime.wasm'",
    "globalThis.Buffer",
    "const x=\\u0077indow",
    "\u0060x\u0024{process.env}\u0060",
  ])
    assert.throws(
      () => moduleImports("x.js", code),
      /runtime identifier|Dynamic import|WASM resource/,
    );
});
