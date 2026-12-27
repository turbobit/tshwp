import { readFileSync, readdirSync } from "node:fs";
import { resolve, relative, sep } from "node:path";
import assert from "node:assert/strict";
import { pathToFileURL } from "node:url";
const pkg = JSON.parse(readFileSync("packages/core/package.json", "utf8"));
assert.deepEqual(Object.keys(pkg.dependencies ?? {}), [
  "@noble/hashes",
  "fflate",
  "saxes",
]);
const dist = resolve("packages/core/dist");
const root = resolve("packages/core", pkg.exports["."].import);
const done = new Set(),
  active = new Set();
function walk(file) {
  assert.ok(file.startsWith(dist + sep) && file.endsWith(".js"), file);
  assert.ok(!active.has(file), `Circular import at ${relative(dist, file)}`);
  if (done.has(file)) return;
  active.add(file);
  const src = readFileSync(file, "utf8");
  // Relative JS paths (e.g. document-core) are checked by the graph walk below.
  const code = src.replace(
    /\b(?:from|import)\s*["'](?:\.{1,2}\/)+[\w/-]+\.js["']/g,
    "",
  );
  assert.doesNotMatch(
    code,
    /\b(?:WebAssembly|require|process|Buffer|window|document|globalThis)\b|\.wasm\b|\bimport\s*\(/,
  );
  for (const [, name] of src.matchAll(
    /(?:\bfrom|\bimport)\s*["']([^"']+)["']/g,
  )) {
    if (
      name === "fflate/browser" ||
      name === "saxes" ||
      name === "@noble/hashes/sha2.js"
    )
      continue;
    assert.match(name, /^\.{1,2}\//);
    walk(resolve(file, "..", name));
  }
  active.delete(file);
  done.add(file);
}
walk(root);
for (const f of readdirSync(dist, { recursive: true })) {
  assert.doesNotMatch(f, /\.(wasm|node)$/);
  if (f.endsWith(".js"))
    assert.ok(done.has(resolve(dist, f)), `Unreachable output ${f}`);
}
const api = await import(pathToFileURL(root).href);
for (const key of [
  "HwpDocument",
  "ByteReader",
  "parseFileHeader",
  "readRecords",
  "iterateRecords",
  "CfbReader",
])
  assert.equal(typeof api[key], "function", key);
console.log(done.size, "core ESM modules checked");
