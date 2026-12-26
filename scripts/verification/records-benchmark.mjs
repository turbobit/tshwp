import { readRecords, iterateRecords } from "../../packages/core/dist/index.js";
import assert from "node:assert/strict";
const bytes = new Uint8Array(4000004);
for (let i = 0; i < bytes.length; i += 4) bytes[i] = 16;
const start = performance.now();
const mode = process.argv[2];
let count = 0;
if (mode === "array") count = readRecords(bytes).length;
else if (mode === "iterator") {
  for (const record of iterateRecords(bytes))
    count += Number(record.tagId === 16);
} else throw new Error("Specify array or iterator");
assert.equal(count, bytes.length / 4);
console.log({
  mode,
  count,
  ms: performance.now() - start,
  peakKiB: process.resourceUsage().maxRSS,
});
