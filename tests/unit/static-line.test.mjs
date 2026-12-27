import { test } from "node:test";
import assert from "node:assert/strict";
import {
  readFontMetrics,
  CharShape,
  positionStaticLine,
  layoutOverflowWord,
  layoutStaticParagraph,
  replaceParagraphText,
  MissingGlyphError,
} from "../../packages/core/dist/index.js";
import { font } from "../fixtures/sfnt.mjs";
const latin = { family: "Latin", metrics: readFontMetrics(font(4)) };
const other = { family: "Other", metrics: readFontMetrics(font(12)) };
const shape = new CharShape();
shape.baseSize = 1200;
const line = {
  charStart: 2,
  segmentWidth: 18000,
  runs: [{ text: "A\t😀", language: 1, charShapeId: 0 }],
};
const options = { shapes: [shape], faces: () => [latin, other] };
test("fallback uses scalar slots and tabs consume a body grid", () => {
  const { positions, glyphs, width } = positionStaticLine(line, options);
  assert.deepEqual(positions, [0, 9.6, 64, 73.6]);
  assert.equal(width, 73.6);
  assert.deepEqual(
    glyphs.map((g) => [g.scalar, g.family, g.x]),
    [
      [0, "Latin", 0],
      [2, "Other", 64],
    ],
  );
});
test("line-start gaps are suppressed and script size does not shrink default tabs", () => {
  const c = new CharShape();
  c.baseSize = 1200;
  c.superscript = true;
  const { glyphs } = positionStaticLine(line, {
    ...options,
    shapes: [c],
    gaps: [0, 0, 300, 0, 300],
  });
  assert.equal(glyphs[0].x, 0);
  assert.equal(glyphs[1].x, 68);
  assert.equal(glyphs[1].fontSize, 10.24);
  assert.equal(glyphs[1].baseline, -7.04);
});
test("unavailable shapes and missing characters fail at the source scalar", () => {
  assert.throws(
    () => positionStaticLine(line, { ...options, shapes: [] }),
    RangeError,
  );
  assert.throws(
    () => positionStaticLine(line, { ...options, faces: () => [latin] }),
    (err) =>
      err instanceof MissingGlyphError &&
      err.scalar === 4 &&
      err.codePoint === 0x1f600,
  );
});

test("measured overflow after editing maps scalar breaks to HWP positions", () => {
  const p = {
    text: "AAA",
    charOffsets: [0, 1, 2],
    charCount: 4,
    children: [],
    lines: [],
    charShapes: [{ startPos: 0, charShapeId: 0 }],
  };
  const edited = replaceParagraphText(p, 1, 0, "😀").paragraph;
  const rows = layoutOverflowWord(
    edited,
    { ...options, gaps: [0, 75, 300, 0] },
    1515,
    1440,
  );
  assert.deepEqual(
    rows.map((r) => [r.start, r.end, r.textStart]),
    [
      [0, 2, 0],
      [2, 4, 3],
    ],
  );
  assert.equal(rows[1].line.glyphs[0].x, 0);
  assert.equal(rows[0].line.glyphs[1].x, 10.6);
  assert.equal(
    rows.flatMap((r) => r.line.glyphs.map((g) => g.text)).join(""),
    edited.text,
  );
  assert.equal(edited.needsReflow, true);
  assert.throws(
    () => layoutOverflowWord({ ...p, text: "A A" }, options, 100),
    /word/,
  );
  assert.throws(
    () => layoutOverflowWord({ ...p, hasControls: true }, options, 100),
    /plain/,
  );
});

test("Measured paragraph rows retain stream offsets and restart local positions", () => {
  const p = {
    text: "A😀AA",
    charOffsets: [0, 1, 3, 4],
    charCount: 6,
    children: [],
    lines: [],
    charShapes: [{ startPos: 0, charShapeId: 0 }],
    needsReflow: true,
  };
  const flow = { englishBreakUnit: 0, koreanBreakUnit: 1, widthPx: 20 };
  const rows = layoutStaticParagraph(p, options, flow);
  assert.deepEqual(
    rows.map((r) => [r.start, r.end, r.textStart, r.line.positions]),
    [
      [0, 2, 0, [0, 9.6, 19.2]],
      [2, 4, 3, [0, 9.6, 19.2]],
    ],
  );
  assert.equal(p.needsReflow, true);
  assert.throws(
    () => layoutStaticParagraph({ ...p, hasControls: true }, options, flow),
    /plain/,
  );
  assert.throws(
    () => layoutStaticParagraph(p, { ...options, gaps: [0, 2] }, flow),
    /gap/,
  );
});

test("Line breaks and tabs keep scalar, wire and caret coordinates distinct", () => {
  const flow = { englishBreakUnit: 0, koreanBreakUnit: 1, widthPx: 180 };
  const p = {
    text: "A\t😀\n\nA\n",
    charOffsets: [0, 1, 9, 11, 12, 13, 14],
    lines: [],
    children: [],
    charShapes: [{ startPos: 0, charShapeId: 0 }],
  };
  const rows = layoutStaticParagraph(p, options, flow);
  assert.deepEqual(
    rows.map((row) => [row.start, row.end, row.textStart, row.hasLineBreak]),
    [
      [0, 4, 0, true],
      [4, 5, 12, true],
      [5, 7, 13, true],
      [7, 7, 15, false],
    ],
  );
  const tab = 4000 / 75;
  assert.deepEqual(rows[0].line.positions, [0, 9.6, tab, tab + 9.6, tab + 9.6]);
  assert.deepEqual(
    rows[0].line.glyphs.map((g) => [g.scalar, g.x]),
    [
      [0, 0],
      [2, tab],
    ],
  );
  assert.deepEqual(rows[1].line.positions, [0, 0]);
  assert.deepEqual(rows[3].line.positions, [0]);
  assert.throws(
    () => layoutStaticParagraph({ ...p, text: "A\r" }, options, flow),
    /controls/,
  );
  assert.throws(
    () =>
      layoutStaticParagraph(
        { ...p, tabExtended: [[1000, 0, 0, 0, 0, 0, 9]] },
        options,
        flow,
      ),
    /Custom tab/,
  );
});
