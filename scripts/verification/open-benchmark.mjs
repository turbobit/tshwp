import { readFileSync } from "node:fs";
import { basename } from "node:path";
import { createHash } from "node:crypto";
import assert from "node:assert/strict";
import { HwpDocument } from "../../packages/core/dist/index.js";
import { emptyCellFixture } from "../../tests/fixtures/empty-cell.mjs";
const load = (name) =>
  JSON.parse(readFileSync("tests/golden/" + name + ".json", "utf8"));
const { summary, baselineCommit } = load("streams");
const extra = load("hwpx");
assert.equal(extra.baselineCommit, baselineCommit);
const inputs = [...summary, ...extra.manifest].map(({ path, sha256 }) => {
  const bytes =
    path === "tests/fixtures/empty-cell.mjs"
      ? emptyCellFixture()
      : readFileSync(
          path.startsWith("samples/")
            ? "artifacts/hwpx/" + basename(path)
            : path,
        );
  assert.equal(createHash("sha256").update(bytes).digest("hex"), sha256, path);
  return bytes;
});
function sweep() {
  let paragraphs = 0;
  for (const bytes of inputs) {
    const doc = new HwpDocument(bytes);
    try {
      for (let i = 0; i < doc.getSectionCount(); i++)
        paragraphs += doc.getParagraphCount(i);
    } finally {
      doc.free();
    }
  }
  return paragraphs;
}
const memory = () => {
  global.gc();
  const { heapUsed, arrayBuffers, rss } = process.memoryUsage();
  return { heapUsed, arrayBuffers, rss };
};
const paragraphs = sweep();
assert.ok(paragraphs);
sweep();
const before = memory();
const batches = [];
for (let i = 0; i < 5; i++) {
  const start = performance.now();
  for (let j = 0; j < 4; j++) assert.equal(sweep(), paragraphs);
  const elapsedMs = performance.now() - start;
  batches.push({ elapsedMs, ...memory() });
}
console.log(
  JSON.stringify(
    {
      node: process.version,
      platform: process.platform,
      baselineCommit,
      inputs: inputs.length,
      paragraphs,
      opens: inputs.length * 20,
      before,
      batches,
      peakKiB: process.resourceUsage().maxRSS,
    },
    null,
    2,
  ),
);
