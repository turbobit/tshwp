import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, mkdirSync, writeFileSync } from "node:fs";
import { parse } from "yaml";
import assert from "node:assert/strict";
const { baselineCommit } = JSON.parse(
  readFileSync("docs/upstream.json", "utf8"),
);
const root = "reference/rhwp/";
const git = (...args) =>
  execFileSync("git", ["-C", root, ...args], {
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
  }).trimEnd();
assert.equal(git("rev-parse", "HEAD"), baselineCommit);
assert.equal(git("status", "--porcelain", "--untracked-files=no"), "");
const files = git("ls-tree", "-r", "--name-only", "-z", "HEAD")
  .split("\0")
  .filter(Boolean);
const read = (file) =>
  (existsSync(root + file)
    ? readFileSync(root + file, "utf8")
    : git("show", `HEAD:${file}`)
  ).replaceAll("\r\n", "\n");
const modules = [],
  api = [],
  workflows = [];
for (const file of files) {
  if (file.startsWith("mydocs/")) continue;
  if (file.startsWith(".github/workflows/") && /\.ya?ml$/.test(file)) {
    const src = read(file);
    const doc = parse(src, { uniqueKeys: false });
    workflows.push({
      file,
      on: doc.on,
      permissions: doc.permissions,
      concurrency: doc.concurrency,
      jobs: Object.entries(doc.jobs).map(([id, j]) => ({
        id,
        needs: j.needs,
        if: j.if,
        uses: j.uses,
        steps: j.steps?.map((s) => ({
          name: s.name,
          if: s.if,
          uses: s.uses,
          with: s.uses?.match(/artifact|cache/) ? s.with : undefined,
        })),
      })),
    });
  }
  if (!/\.(rs|tsx?)$/.test(file)) continue;
  const src = read(file);
  const rust = file.endsWith(".rs");
  const symbols = rust
    ? /^\s*(?:pub(?:\([^)]*\))?\s+)?(?:async\s+)?(?:unsafe\s+)?(?:fn|struct|enum|trait|type|mod)\s+(\w+)/gm
    : /^\s*(?:export\s+)?(?:declare\s+)?(?:async\s+)?(?:class|interface|type|function|enum)\s+(\w+)/gm;
  modules.push({
    file,
    symbols: [...src.matchAll(symbols)].map((m) => m[1]),
    imports: [
      ...src.matchAll(
        rust
          ? /^\s*(?:pub )?use\s+([^;]+);/gm
          : /^\s*import[^;]*?from\s+["']([^"']+)["']/gm,
      ),
    ].map((m) => m[1].replace(/\s+/g, " ")),
    tests: rust ? [...src.matchAll(/#\[test\]/g)].length : undefined,
  });
  if (file.startsWith("src/wasm_api") && rust) {
    for (const m of src.matchAll(
      /#\[wasm_bindgen(?:\(([^\]]*)\))?\]\s*(?:#\[[^\]]+\]\s*)*pub\s+((?:async\s+)?fn\s+(\w+)\s*\([^{};]*?\)[^{};]*)\{/g,
    )) {
      const attrs = m[1] ?? "";
      api.push({
        file,
        name:
          attrs.match(/js_name\s*=\s*"?([\w$]+)/)?.[1] ??
          (attrs.includes("constructor") ? "constructor" : m[3]),
        signature: m[2].trim().replace(/\s+/g, " "),
        status: "pending",
      });
    }
  }
}
const declarations = read("typescript/rhwp.d.ts")
  .match(
    /^\s*(?:export (?:declare )?function )?(?:static )?\w+\([^;{}]*?\)[^;{}]*;/gm,
  )
  ?.map((s) => s.trim().replace(/\s+/g, " "));
mkdirSync("artifacts", { recursive: true });
function report(path, data) {
  const text = `${JSON.stringify(data, null, 2)}\n`;
  if (path.startsWith("artifacts/") || process.argv.includes("--write"))
    writeFileSync(path, text);
  else
    assert.equal(
      readFileSync(path, "utf8").replaceAll("\r\n", "\n"),
      text,
      path,
    );
}
report("artifacts/inventory.json", { baselineCommit, modules, workflows });
report("docs/porting/api.json", { baselineCommit, api, declarations });
const summary = {
  baselineCommit,
  files: files.length,
  rust: modules.filter((m) => m.file.endsWith(".rs")).length,
  ts: modules.filter((m) => /\.tsx?$/.test(m.file)).length,
  tests: modules.reduce((n, m) => n + (m.tests ?? 0), 0),
  hwp: files.filter((f) => /\.hwp$/i.test(f)).length,
  hwpx: files.filter((f) => /\.hwpx$/i.test(f)).length,
  apiCandidates: api.length,
  declarations: declarations?.length,
  workflows: workflows.map((w) => ({
    file: w.file,
    triggers: Object.keys(w.on ?? {}),
    jobs: w.jobs.map((j) => j.id),
  })),
};
report("docs/porting/inventory.json", summary);
console.log({ ...summary, workflows: workflows.length });
