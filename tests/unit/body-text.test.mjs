import assert from "node:assert/strict";
import { test } from "node:test";
import {
  parseParagraphText,
  parseLineSegments,
  parseBodyTextSection,
  paragraphsInOrder,
} from "../../packages/core/dist/index.js";
test("UTF16 positions survive controls, supplementary characters and malformed units", () => {
  const text =
    "가😀\t" +
    "x".repeat(7) +
    "\u0012" +
    "y".repeat(7) +
    "\u0018\u0019\u001e\u001f\ud800\n\r끝";
  const result = parseParagraphText(Buffer.from(text, "utf16le"));
  assert.equal(result.text, "가😀\t \u00ad \u00a0\u2007□\n");
  assert.deepEqual(result.charOffsets, [0, 1, 3, 11, 19, 20, 21, 22, 23, 24]);
  assert.deepEqual(result.unpairedSurrogates, [[8, 0xd800]]);
});
test("#2070 zero lines, #8939 high tag and signed column start", () => {
  const data = Buffer.alloc(38);
  assert.deepEqual(parseLineSegments(data), []);
  data.writeInt32LE(1, 8);
  data.writeInt32LE(-11, 24);
  data.writeUInt32LE(0x80000001, 32);
  const [line] = parseLineSegments(data);
  assert.equal(line.columnStart, -11);
  assert.equal(line.tag, 1);
});
test("nested paragraphs remain distinct from parent runs", () => {
  const rec = (tag, level, data = Buffer.alloc(0)) => {
    const head = Buffer.alloc(4);
    head.writeUInt32LE(tag + (level << 10) + (data.length << 20));
    return Buffer.concat([head, data]);
  };
  const text = (level, s) => rec(67, level, Buffer.from(s, "utf16le"));
  const section = parseBodyTextSection(
    Buffer.concat([
      rec(66, 0),
      text(1, "첫"),
      rec(71, 1),
      rec(66, 2),
      text(3, "표"),
      rec(66, 0),
      text(1, "끝"),
    ]),
  );
  assert.deepEqual(
    [...paragraphsInOrder(section)].map((p) => p.text),
    ["첫", "표", "끝"],
  );
  assert.equal(section.paragraphs.length, 2);
});
test("table captions precede the table record and are not cell content", () => {
  const rec = (tag, level, data = Buffer.alloc(0)) => {
    const head = Buffer.alloc(4);
    head.writeUInt32LE(tag + (level << 10) + (data.length << 20));
    return Buffer.concat([head, data]);
  };
  const cell = Buffer.alloc(34);
  cell.writeUInt32LE(2 << 21, 2);
  cell.writeUInt16LE(2, 12);
  cell.writeUInt16LE(7, 32);
  const p = parseBodyTextSection(
    Buffer.concat([
      rec(66, 0),
      rec(71, 1, Buffer.from(" lbt")),
      rec(72, 2),
      rec(66, 3),
      rec(77, 2, Buffer.from([4, 0, 0, 0, 1, 0, 2, 0])),
      rec(72, 2, cell),
      rec(66, 3),
      rec(67, 4, Buffer.from("A", "utf16le")),
    ]),
  ).paragraphs[0];
  const t = p.tables[0],
    c = t.cells[0];
  assert.deepEqual(
    [
      t.rowCount,
      t.colCount,
      t.repeatHeader,
      c.colSpan,
      c.rowSpan,
      c.borderFillId,
    ],
    [1, 2, true, 2, 1, 7],
  );
  assert.equal(c.paragraphs.length, 1);
  assert.equal(c.verticalAlign, "Bottom");
  assert.equal(c.paragraphs[0], p.children[1]);
  assert.equal(c.paragraphs[0].text, "A");
});
test("HWP zones use row-first coordinates after the row size array and ignore incomplete entries", () => {
  const rec = (tag, level, data = Buffer.alloc(0)) => {
    const head = Buffer.alloc(4);
    head.writeUInt32LE(tag + (level << 10) + (data.length << 20));
    return Buffer.concat([head, data]);
  };
  const data = Buffer.alloc(37);
  data.writeUInt32LE(3);
  data.writeUInt16LE(2, 4);
  data.writeUInt16LE(5, 6);
  data.writeInt16LE(-2, 10);
  data.writeUInt16LE(9, 22);
  data.writeUInt16LE(2, 24);
  for (const [i, v] of [0, 2, 1, 4, 7].entries())
    data.writeUInt16LE(v, 26 + i * 2);
  const t = parseBodyTextSection(
    Buffer.concat([
      rec(66, 0),
      rec(71, 1, Buffer.from(" lbt")),
      rec(77, 2, data),
    ]),
  ).paragraphs[0].tables[0];
  assert.deepEqual(
    [t.padding.left, t.borderFillId, t.pageBreak],
    [-2, 9, "CellBreak"],
  );
  assert.deepEqual(t.zones, [
    { startRow: 0, startCol: 2, endRow: 1, endCol: 4, borderFillId: 7 },
  ]);
});
