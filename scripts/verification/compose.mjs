import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import assert from "node:assert/strict";
import { composeFixture } from "../../tests/fixtures/compose.mjs";
import { readDocumentText } from "../../packages/core/dist/index.js";
import { verifyManifest } from "./inputs.mjs";

verifyManifest();
mkdirSync("artifacts/compose", { recursive: true });
const cases = [];
for (const version of ["2011", "2024"])
  for (const form of ["child", "paired", "empty"]) {
    const bytes = composeFixture(version, form);
    const path = `artifacts/compose/${version}-${form}.hwpx`;
    writeFileSync(path, bytes);
    const p = readDocumentText(bytes).sections[0].paragraphs[0];
    const ts = (p.overlaps ?? []).map((o) => [
      o.textPosition,
      o.text,
      o.borderType,
      o.innerCharSize,
      o.expansion,
      o.charShapeIds,
      o.hwpWireChars,
    ]);
    cases.push({ path, ts });
  }
const rows = execFileSync(
  "cargo",
  [
    "run",
    "--quiet",
    "--locked",
    "--manifest-path",
    "scripts/verification/native/Cargo.toml",
    "--",
    "--lines",
    ...cases.map((c) => c.path),
  ],
  { encoding: "utf8" },
)
  .trim()
  .split(/\r?\n/);
assert.equal(rows.length, cases.length);
for (const [index, { path, ts }] of cases.entries()) {
  const [paragraphs] = JSON.parse(rows[index]);
  assert.equal(paragraphs.length, 1);
  const rust = paragraphs[0][2].map((o) => o.slice(0, 7));
  console.log(JSON.stringify({ path, rust, ts }));
  if (!ts.length || JSON.stringify(rust) !== JSON.stringify(ts))
    process.exitCode = 1;
}
