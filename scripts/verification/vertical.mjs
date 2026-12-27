import assert from "node:assert/strict";
import { textRowMetrics } from "../../packages/core/dist/index.js";
import { referenceFlow } from "./flow-reference.mjs";
const cases = [],
  outputs = [];
for (const [kind, lineSpacingType] of [
  "Percent",
  "Fixed",
  "SpaceOnly",
  "Minimum",
].entries()) {
  for (const size of [1, 8, 9.6, 10, 12, 13.3333333333, 16, 17.25, 32, 55.6])
    for (const lineSpacing of [
      -201, -1, 0, 1, 75, 99, 100, 101, 120, 150, 160, 200, 2400, 3001, 4200,
    ]) {
      const r = textRowMetrics(size, { lineSpacingType, lineSpacing });
      cases.push([
        size,
        kind,
        kind === 0 ? lineSpacing : (lineSpacing * 96) / 7200 / 2,
      ]);
      outputs.push([r.height, r.baseline, r.spacing]);
    }
}
const rows = referenceFlow(cases, { vertical: true });
for (const [i, row] of rows.entries())
  assert.deepEqual(outputs[i], row, JSON.stringify(cases[i]));
console.log("Rust vertical row metrics matched:", rows.length);
