import { readFileSync } from "node:fs";
import { files, verifyManifest } from "./inputs.mjs";
import {
  readDocumentText,
  paragraphsInOrder,
  composeTextLines,
} from "../../packages/core/dist/index.js";
verifyManifest();
const paragraphs = [];
for (const file of files) {
  for (const section of readDocumentText(readFileSync(file)).sections)
    for (const p of paragraphsInOrder(section)) paragraphs.push(p);
}
function sweep() {
  let lines = 0,
    runs = 0;
  for (const p of paragraphs) {
    const rows = composeTextLines(p);
    lines += rows.length;
    for (const row of rows) runs += row.runs.length;
  }
  return { lines, runs };
}
for (let i = 0; i < 10; i++) sweep();
global.gc();
const before = process.memoryUsage().heapUsed;
const start = performance.now();
let lines = 0,
  runs = 0;
for (let i = 0; i < 100; i++) {
  const result = sweep();
  lines += result.lines;
  runs += result.runs;
}
const elapsedMs = performance.now() - start;
global.gc();
console.log({
  platform: process.platform,
  node: process.version,
  inputs: files.length,
  paragraphs: paragraphs.length,
  lines,
  runs,
  elapsedMs,
  before,
  after: process.memoryUsage().heapUsed,
  peakKiB: process.resourceUsage().maxRSS,
});
