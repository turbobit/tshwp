import assert from "node:assert/strict";
import { layoutTableGrid } from "../../packages/core/dist/index.js";
import { referenceFlow } from "./flow-reference.mjs";
const zero = { left: 0, right: 0, top: 0, bottom: 0 };
const cases = [],
  grids = [];
for (const spacing of [0, 75, 150]) {
  for (const rowCount of [2, 3, 4, 7, 21]) {
    for (const colCount of [2, 3, 6]) {
      for (const floor of [0, 4]) {
        const cells = [];
        for (let col = 0; col < colCount; col++) {
          for (let row = 0; row < rowCount; ) {
            const span = Math.min(1 + ((row + col) % 3), rowCount - row);
            cells.push([
              row,
              col,
              span,
              1,
              1500 + col * 300,
              span * (12 + col),
            ]);
            row += span;
          }
        }
        const floors = Array(rowCount).fill(floor);
        cases.push([rowCount, colCount, spacing, cells, floors]);
      }
    }
  }
  for (const count of [2, 3, 5]) {
    const cells = [[0, 0, 1, count, 1500 * count + spacing * (count - 1), 16]];
    cases.push([1, count, spacing, cells, [0]]);
  }
}
for (const [rowCount, colCount, cellSpacing, raw, floors] of cases) {
  const cells = raw.map(([row, col, rowSpan, colSpan, width, h]) => ({
    row,
    col,
    rowSpan,
    colSpan,
    width,
    height: h * 75 + (rowSpan - 1) * cellSpacing,
    applyInnerMargin: false,
    padding: zero,
  }));
  grids.push(
    layoutTableGrid(
      { rowCount, colCount, cellSpacing, cells, padding: zero },
      floors,
    ),
  );
}
const results = referenceFlow(cases, { table: true });
for (const [i, [heights, ok, starts, ends, widths]] of results.entries()) {
  const { blocks, widths: actual, heights: rows } = grids[i];
  assert.equal(ok, true);
  assert.deepEqual(rows, heights);
  assert.deepEqual(actual, widths, "column widths " + i);
  for (const block of blocks)
    for (let j = block.start; j < block.end; j++) {
      assert.equal(block.start, starts[j]);
      assert.equal(block.end, ends[j]);
    }
}
console.log(
  "Rust table span constraints, row blocks and column widths matched:",
  results.length,
);

import { execFileSync } from "node:child_process";
const inputs = [],
  counts = [];
for (const [n, m, gap, raw] of cases) {
  for (const mode of [0, 1, 2, 3]) {
    const cells = raw.map(([row, col, rowSpan, colSpan, width, height], i) => ({
      row,
      col,
      rowSpan,
      colSpan,
      width,
      height,
      padding: zero,
      isHeader: mode === 1 ? row === 0 : mode === 2 ? i % 4 === 1 : mode === 3,
    }));
    inputs.push([n, cells.map((c) => [c.row, c.rowSpan, c.isHeader])]);
    counts.push(
      layoutTableGrid({
        rowCount: n,
        colCount: m,
        cellSpacing: gap,
        padding: zero,
        cells,
      }).headerRows,
    );
  }
}
const headers = execFileSync(
  "cargo",
  [
    "run",
    "--locked",
    "--quiet",
    "--manifest-path",
    "scripts/verification/native/Cargo.toml",
    "--",
    "--headers",
  ],
  { input: JSON.stringify(inputs), encoding: "utf8" },
)
  .trim()
  .split(/\r?\n/)
  .map((s) => JSON.parse(s));
assert.equal(headers.length, counts.length);
for (const [i, row] of headers.entries())
  assert.deepEqual(
    row,
    Array.from({ length: counts[i] }, (_, j) => j),
  );
console.log("Rust leading header ranges matched:", headers.length);
