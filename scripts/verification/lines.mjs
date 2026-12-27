import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { files, baselineCommit, verifyManifest } from "./inputs.mjs";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import {
  composeTextLines,
  lineTextStarts,
  readDocumentText,
} from "../../packages/core/dist/index.js";
const load = (name) =>
  JSON.parse(readFileSync("tests/golden/" + name + ".json", "utf8"));
const { baselineCommit: streamBaseline, summary } = load("streams");
assert.equal(streamBaseline, baselineCommit);
verifyManifest();
assert.deepEqual(
  files.slice(0, summary.length),
  summary.map((x) => x.path),
);
const inputs = files.map((path, i) => ({ path, sha256: summary[i]?.sha256 }));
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
    ...inputs.map((x) => x.path),
  ],
  { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 },
)
  .trimEnd()
  .split("\n");
assert.equal(rows.length, inputs.length);
let count = 0,
  paragraphs = 0,
  failed = 0;
for (const [i, file] of inputs.entries()) {
  const bytes = readFileSync(file.path);
  if (file.sha256)
    assert.equal(createHash("sha256").update(bytes).digest("hex"), file.sha256);
  const expected = JSON.parse(rows[i]);
  let index = 0;
  function check(p) {
    const lines = composeTextLines(p);
    const actual = lines.map((l) => [
      l.charStart,
      l.text,
      l.hasLineBreak,
      l.lineHeight,
      l.baselineDistance,
      l.lineSpacing,
      l.columnStart,
      l.segmentWidth,
    ]);
    const [shift, starts, target] = expected[index++];
    assert.equal(p.hwpxAxisShift ?? 0, shift, file.path);
    assert.deepEqual(lineTextStarts(p), starts, file.path);
    if (JSON.stringify(actual) !== JSON.stringify(target)) {
      if (failed < 8) {
        console.error(file.path, index - 1, lines.length, target.length);
        const k = actual.findIndex(
          (a, j) => JSON.stringify(a) !== JSON.stringify(target[j]),
        );
        console.error(JSON.stringify([actual[k], target[k]]).slice(0, 260));
      }
      failed++;
    }
    count += lines.length;
    paragraphs++;
    for (const t of p.tables ?? [])
      for (const c of t.cells) for (const child of c.paragraphs) check(child);
  }
  for (const s of readDocumentText(bytes).sections)
    for (const p of s.paragraphs) check(p);
  assert.equal(index, expected.length);
}
console.log({ paragraphs, lines: count, failed });
assert.equal(failed, 0);
