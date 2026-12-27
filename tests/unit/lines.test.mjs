import { test } from "node:test";
import assert from "node:assert/strict";
import { zipSync, strToU8, unzipSync } from "fflate";
import { inlineTableFixture } from "../fixtures/inline-table.mjs";
import { emptyCellFixture } from "../fixtures/empty-cell.mjs";
import {
  composeTextLines,
  lineTextStarts,
  readDocumentText,
} from "../../packages/core/dist/index.js";
const line = (textStart, verticalPos = 0) => ({
  textStart,
  verticalPos,
  lineHeight: 1000,
  textHeight: 900,
  baselineDistance: 800,
  lineSpacing: 200,
  columnStart: 0,
  segmentWidth: 3200,
  tag: 0,
});
test("stored HWP offsets separate hidden controls, supplementary characters and hard breaks", () => {
  const lines = composeTextLines({
    text: "A💡한\nB",
    charCount: 15,
    charOffsets: [8, 9, 11, 12, 13],
    lines: [line(0), line(11, 900)],
  });
  assert.deepEqual(
    lines.map((l) => [l.charStart, l.text, l.hasLineBreak, l.lineHeight]),
    [
      [0, "A💡", false, 700],
      [2, "한", true, 1000],
      [4, "B", false, 1000],
    ],
  );
});
test("decreasing segment start yields an empty range, keeping the next line intact", () => {
  const lines = composeTextLines({
    text: "ABCDE",
    charOffsets: [0, 1, 2, 3, 4],
    lines: [line(4), line(0)],
  });
  assert.deepEqual(
    lines.map((l) => l.text),
    ["", "ABCDE"],
  );
});
test("unmeasured fallback prefers word boundaries, keeps trailing spaces and respects newlines", () => {
  const text =
    "가".repeat(30) + " " + "💡".repeat(25) + "\n한" + " ".repeat(100);
  const lines = composeTextLines({ text, lines: [] });
  assert.deepEqual(
    lines.map((l) => l.charStart),
    [0, 31, 57],
  );
  assert.equal(lines.map((l) => l.text).join(""), text);
  assert.equal(lines.at(-1).hasLineBreak, false);
});
test("producer markers lift only template-relative starts, retaining stored positions", () => {
  const zip = unzipSync(emptyCellFixture());
  const read = (controls, markers) => {
    const data = zipSync({
      ...zip,
      ...markers,
      "Contents/section0.xml": strToU8(
        `<sec><p><run>${controls}<t>가나다라마</t></run><linesegarray><lineseg textpos="0" vertsize="1000"/><lineseg textpos="3" vertsize="1000"/></linesegarray></p></sec>`,
      ),
    });
    return readDocumentText(data).sections[0].paragraphs[0];
  };
  const h5 = "META-INF/rhwp-hwp5-origin",
    h3 = "META-INF/rhwp-hwp3-origin";
  const axis = strToU8("2:paragraph-utf16"),
    legacy = strToU8("1");
  const controls = "<secPr></secPr><ctrl><colPr/></ctrl>";
  for (const markers of [{ [h5]: legacy }, { [h3]: legacy }]) {
    const p = read(controls, markers);
    assert.deepEqual(lineTextStarts(p), [0, 19]);
    assert.deepEqual(
      composeTextLines(p).map((l) => l.text),
      ["가나다", "라마"],
    );
    assert.equal(p.lines[1].textStart, 3);
  }
  for (const markers of [
    {},
    { [h5]: axis },
    { [h3]: legacy, "META-INF/rhwp-hwp3-paragraph-axis": axis },
  ])
    assert.deepEqual(lineTextStarts(read(controls, markers)), [0, 3]);
  const nested = read("<secPr><colPr/></secPr>", {});
  assert.equal(nested.charOffsets[0], 16);
  assert.equal(nested.breakFlags, 3);
  assert.deepEqual(lineTextStarts(nested), [0, 11]);
});
test("a single invalid lifted boundary keeps the entire paragraph on its original axis", () => {
  const p = {
    hwpxAxisShift: 8,
    charCount: 23,
    text: "abcdefghijklm",
    charOffsets: [0, 1, 2, 3, 4, 5, 6, 7, 8, 17, 18, 19, 20],
    lines: [line(0), line(1), line(3)],
  };
  assert.deepEqual(lineTextStarts(p), [0, 1, 3]);
  assert.deepEqual(
    lineTextStarts({ ...p, lines: [line(0), line(1), line(17)] }),
    [0, 1, 17],
  );
  assert.deepEqual(lineTextStarts({ ...p, lines: [line(0), line(1)] }), [0, 9]);
});
test("inline tables retain their own row after a break and measure title text separately", () => {
  const paragraphs = readDocumentText(inlineTableFixture()).sections[0]
    .paragraphs;
  const rows = paragraphs.map((p) =>
    composeTextLines(p).map((l) => [
      l.charStart,
      l.text,
      l.lineHeight,
      l.hasLineBreak,
    ]),
  );
  assert.deepEqual(rows[0], [
    [0, "제목", 1000, true],
    [3, "", 6000, false],
  ]);
  assert.deepEqual(rows[1], [
    [0, "앞쪽제목", 1000, true],
    [5, "", 6000, false],
  ]);
  assert.deepEqual(rows[2], [
    [0, "첫째", 1000, true],
    [3, "  ", 1000, false],
  ]);
  assert.deepEqual(
    rows[3].map((l) => l[0]),
    [0, 2, 5],
  );
  assert.equal(rows[4].length, 2);
  assert.deepEqual(rows[5][1], [3, "본문", 6000, true]);
  const table = paragraphs[6].tables[0];
  assert.deepEqual(
    [table.treatAsChar, table.height, table.textPosition, table.anchorOffset],
    [true, 6000, 1, 1],
  );
});
test("stored language inheritance restarts at shape boundaries and leaves IVS with its base", () => {
  const p = {
    text: "가! A漢\u{e0100}X",
    charOffsets: [0, 1, 2, 3, 4, 5, 7],
    charShapes: [
      { startPos: 0, charShapeId: 7 },
      { startPos: 1, charShapeId: 7 },
      { startPos: 5, charShapeId: 9 },
    ],
    lines: [line(0)],
    charCount: 9,
  };
  const [row] = composeTextLines(p);
  assert.deepEqual(
    row.runs.map((r) => [r.text, r.charShapeId, r.language]),
    [
      ["가", 7, 0],
      ["! A", 7, 1],
      ["漢\u{e0100}", 7, 2],
      ["X", 9, 1],
    ],
  );
  assert.equal(row.runs.map((r) => r.text).join(""), p.text);
});
test("the last reference wins when multiple offsets project to a single visible character", () => {
  const p = {
    text: "📚나",
    charCount: 12,
    charOffsets: [0, 10],
    charShapes: [
      { startPos: 0, charShapeId: 1 },
      { startPos: 2, charShapeId: 5 },
      { startPos: 9, charShapeId: 6 },
    ],
    lines: [line(0), line(10)],
  };
  assert.deepEqual(
    composeTextLines(p).map((l) => l.runs[0].charShapeId),
    [1, 6],
  );
});
test("object-only line starts stay anchored to inline controls while floating pictures permit lifting", () => {
  const [table, picture, floating, mixed] = readDocumentText(
    inlineTableFixture(),
  ).sections[0].paragraphs.slice(-4);
  assert.deepEqual(lineTextStarts(table), [0, 8]);
  assert.deepEqual(lineTextStarts(picture), [0, 8]);
  assert.deepEqual(lineTextStarts(floating), [0, 16]);
  assert.deepEqual(mixed.pictures, [
    { anchorOffset: 11, textPosition: 3, treatAsChar: true },
  ]);
  assert.deepEqual(
    composeTextLines(mixed).map((l) => l.text),
    ["제목", ""],
  );
});
