import { test } from "node:test";
import assert from "node:assert/strict";
import { TableGrid } from "../../packages/core/dist/index.js";
test("merged owners, overwritten slots, gaps and linear addressing agree in both storage modes", () => {
  for (const rowCount of [4, 60000]) {
    const cells = [
      { row: 0, col: 1, rowSpan: 2, colSpan: 2 },
      { row: 1, col: 2, rowSpan: 1, colSpan: 1 },
    ];
    const grid = new TableGrid({ rowCount, colCount: 4, cells });
    assert.equal(grid.cellIndexAt(1, 1), 0);
    assert.equal(grid.cellAt(1, 2), cells[1]);
    assert.equal(grid.cellIndexAt(0, 6), 1);
    assert.equal(grid.cellAt(0, 3), undefined);
    assert.equal(grid.cellIndexAt(-1, 5), undefined);
    assert.equal(grid.cellIndexAt(1, 1.2), undefined);
  }
});
test("large sparse table with saturated spans needs no area allocation", () => {
  const grid = new TableGrid({
    rowCount: 65535,
    colCount: 65535,
    cells: [{ row: 1, col: 1, rowSpan: 65535, colSpan: 65535 }],
  });
  assert.equal(grid.cellIndexAt(65534, 65534), 0);
  assert.equal(grid.cellIndexAt(65535, 0), undefined);
  assert.equal(grid.cellIndexAt(65534, 0), undefined);
  assert.throws(
    () => new TableGrid({ rowCount: 1, colCount: Infinity, cells: [] }),
    RangeError,
  );
});
test("irregular spans match the reference flat write order for all coordinates", () => {
  let seed = 42;
  function next(n) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed % n;
  }
  for (let run = 0; run < 100; run++) {
    const colCount = 1 + next(16),
      rows = 1 + next(12);
    const cells = Array.from({ length: 1 + next(20) }, () => ({
      row: next(rows),
      col: next(20),
      rowSpan: next(8),
      colSpan: next(8),
    }));
    const expected = [];
    for (const [i, c] of cells.entries())
      for (let r = c.row; r < c.row + c.rowSpan; r++)
        for (let k = c.col; k < c.col + c.colSpan; k++)
          expected[r * colCount + k] = i;
    for (const rowCount of [rows, 65535]) {
      const grid = new TableGrid({ rowCount, colCount, cells });
      for (let r = 0; r < rows; r++)
        for (let k = 0; k < colCount; k++)
          assert.equal(grid.cellIndexAt(r, k), expected[r * colCount + k]);
    }
  }
});
