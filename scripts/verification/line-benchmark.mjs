import { readFileSync } from "node:fs";
import {
  composeTextLines,
  paragraphsInOrder,
  readDocumentText,
  readingProjection,
} from "../../packages/core/dist/index.js";
import { files, verifyManifest } from "./inputs.mjs";

verifyManifest();
const paragraphs = [];
for (const file of files) {
  for (const section of readDocumentText(readFileSync(file)).sections)
    for (const p of paragraphsInOrder(section)) paragraphs.push(p);
}
const reading = process.argv.includes("--reading");
function sweep() {
  let units = 0,
    runs = 0;
  for (const p of paragraphs) {
    if (reading) {
      const result = readingProjection(p);
      units += result.text.length;
      runs += result.runs.length;
      continue;
    }
    const rows = composeTextLines(p);
    units += rows.length;
    for (const row of rows) runs += row.runs.length;
  }
  return { units, runs };
}
for (let i = 0; i < 10; i++) sweep();
global.gc();
const before = process.memoryUsage().heapUsed;
const start = performance.now();
let units = 0,
  runs = 0;
for (let i = 0; i < 100; i++) {
  const result = sweep();
  units += result.units;
  runs += result.runs;
}
const elapsedMs = performance.now() - start;
global.gc();
console.log({
  platform: process.platform,
  node: process.version,
  inputs: files.length,
  paragraphs: paragraphs.length,
  ...(reading ? { utf16Units: units } : { lines: units }),
  runs,
  elapsedMs,
  before,
  after: process.memoryUsage().heapUsed,
  peakKiB: process.resourceUsage().maxRSS,
});
