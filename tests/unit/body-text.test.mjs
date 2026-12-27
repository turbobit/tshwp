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
