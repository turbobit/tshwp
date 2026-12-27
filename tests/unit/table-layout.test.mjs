import { test } from "node:test";
import assert from "node:assert/strict";
import {
  layoutTableGrid,
  paginateTableRows,
  placeTableCells,
  readDocumentText,
} from "../../packages/core/dist/index.js";
const padding = { left: 75, top: 75, right: 75, bottom: 75 };
function cell(row, col, rowSpan, colSpan, width, height) {
  return {
    row,
    col,
    rowSpan,
    colSpan,
    width,
    height,
    padding,
    applyInnerMargin: true,
  };
}
test("Transitive row spans preserve content floors and internal spacing", () => {
  const table = {
    rowCount: 3,
    colCount: 2,
    cellSpacing: 75,
    padding,
    cells: [
      cell(0, 0, 2, 1, 1500, 1575),
      cell(0, 1, 1, 1, 750, 750),
      cell(1, 1, 2, 1, 750, 1950),
      cell(2, 0, 1, 1, 1500, 750),
    ],
  };
  const grid = layoutTableGrid(table, [], (i, width) =>
    i === 0 ? width + 6 : 0,
  );
  assert.deepEqual(grid.heights, [10, 15, 10]);
  assert.deepEqual(grid.blocks, [{ start: 0, end: 3, height: 37 }]);
  assert.deepEqual(grid.frames[0].body, { x: 1, y: 1, width: 18, height: 24 });
  assert.equal(grid.frames[2].x, 21);
  assert.equal(grid.frames[2].y, 11);
  assert.equal(grid.width, 31);
});
test("Resolve the missing column before distributing ambiguous widths", () => {
  const table = {
    rowCount: 2,
    colCount: 3,
    cellSpacing: 75,
    padding,
    cells: [
      cell(0, 0, 1, 3, 4650, 750),
      cell(1, 0, 1, 1, 750, 750),
      cell(1, 1, 1, 1, 1500, 750),
    ],
  };
  assert.deepEqual(layoutTableGrid(table).widths, [10, 20, 30]);
  assert.throws(() => layoutTableGrid({ ...table, colCount: 2 }), /outside/);
  assert.throws(() => layoutTableGrid(table, [], () => NaN), /content/);
});

test("Page cuts keep the leading header with the first body and repeat only the leading rows", () => {
  const table = {
    rowCount: 5,
    colCount: 1,
    cellSpacing: 75,
    padding,
    repeatHeader: true,
    pageBreak: "RowBreak",
    cells: Array.from({ length: 5 }, (_, i) => ({
      ...cell(i, 0, 1, 1, 750, 750),
      isHeader: i === 0 || i === 3,
    })),
  };
  const grid = layoutTableGrid(table);
  assert.equal(grid.headerRows, 1);
  assert.deepEqual(paginateTableRows(table, grid, 32, 20), [
    { page: 1, top: 0, start: 0, end: 3, repeatedRows: 0, height: 32 },
    { page: 2, top: 0, start: 3, end: 5, repeatedRows: 1, height: 32 },
  ]);
  assert.throws(() => paginateTableRows(table, grid, 19), /fragmentation/);
});

import { emptyCellFixture } from "../fixtures/empty-cell.mjs";
import { zipSync, unzipSync, strToU8 } from "fflate";
test("Parsed HWPX cell frames follow page anchors and repeated header offsets", () => {
  const archive = unzipSync(emptyCellFixture());
  const rows = Array.from(
    { length: 4 },
    (_, r) =>
      '<tr><tc header="' +
      Number(!r) +
      '"><subList/><cellAddr colAddr="0" rowAddr="' +
      r +
      '"/><cellSpan colSpan="1" rowSpan="1"/><cellSz width="1500" height="750"/></tc></tr>',
  );
  archive["Contents/section0.xml"] = strToU8(
    '<sec><p><run><tbl rowCnt="4" colCnt="1" pageBreak="TABLE" repeatHeader="1" cellSpacing="75">' +
      rows.join("") +
      "</tbl></run></p></sec>",
  );
  const table = readDocumentText(zipSync(archive)).sections[0].paragraphs[0]
    .tables[0];
  const grid = layoutTableGrid(table);
  const pages = placeTableCells(
    table,
    grid,
    paginateTableRows(table, grid, 32),
    (page) => ({ x: 20 + page * 5, y: 30 }),
  );
  assert.deepEqual(
    pages.map((p) => p.cells.map((c) => [c.index, c.repeated, c.x, c.y])),
    [
      [
        [0, false, 20, 30],
        [1, false, 20, 41],
        [2, false, 20, 52],
      ],
      [
        [0, true, 25, 30],
        [3, false, 25, 41],
      ],
    ],
  );
});
