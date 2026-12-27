import { test } from "node:test";
import assert from "node:assert/strict";
import {
  canBreakBeforeToken,
  canBreakAfterToken,
  fitTextToken,
  wrapOverflowToken,
  LineSpaceBudget,
  lineBreakToleranceHu,
  automaticGap,
  fontRuns,
  layoutBaseSize,
  paragraphGaps,
  isLineStartForbidden,
  isLineEndForbidden,
  readDocumentText,
  parseParaShape,
} from "../../packages/core/dist/index.js";
import { emptyCellFixture } from "../fixtures/empty-cell.mjs";
import { unzipSync, zipSync, strToU8 } from "fflate";
const style = { autoSpaceKrEn: true, autoSpaceKrNum: true };
test("leading and trailing punctuation use independent prohibitions", () => {
  for (const ch of "〕℃‧․’'") assert.ok(isLineStartForbidden(ch));
  for (const ch of "‘₩《") assert.ok(isLineEndForbidden(ch));
  assert.equal(isLineEndForbidden("'"), false);
  assert.equal(isLineStartForbidden("한"), false);
});
test("spacing uses Hangul size on either side and never spans a hidden control", () => {
  const p = {
    text: "제1호A가",
    charOffsets: [0, 1, 2, 3, 12],
    charShapes: [
      { startPos: 0, charShapeId: 0 },
      { startPos: 2, charShapeId: 1 },
    ],
  };
  assert.deepEqual(
    paragraphGaps(p, style, (id) => (id ? 16 : 13.33)),
    [0, 249, 300, 300, 0],
  );
  assert.deepEqual(
    paragraphGaps(p, { ...style, autoSpaceKrEn: false }, () => undefined),
    [0, 225, 225, 0, 0],
  );
  assert.equal(
    automaticGap(style, "ㆍ", "A", [], 1, () => 16),
    0,
  );
  assert.equal(
    automaticGap(style, "나", "A", [], 0, () => 16),
    0,
  );
  assert.deepEqual(
    paragraphGaps({ ...p, text: "한 글" }, style, () => 16),
    [],
  );
});
test("HWP and HWPX decode break units and automatic spacing independently", () => {
  const data = new Uint8Array(46);
  data[0] = 0xc0;
  data[42] = 0x10;
  const zip = unzipSync(emptyCellFixture());
  zip["Contents/header.xml"] = strToU8(
    '<head secCnt="1"><paraPr id="0"><breakSetting breakLatinWord="BREAK_WORD" breakNonLatinWord="KEEP_WORD"/><autoSpacing eAsianEng="true" eAsianNum="0"/></paraPr></head>',
  );
  for (const p of [
    parseParaShape(data),
    readDocumentText(zipSync(zip)).metadata.paraShapes[0],
  ]) {
    assert.deepEqual(
      [
        p.englishBreakUnit,
        p.koreanBreakUnit,
        p.autoSpaceKrEn,
        p.autoSpaceKrNum,
      ],
      [2, 1, true, false],
    );
  }
});
test("missing HWPX paragraph reference keeps the synthesized non-Latin break unit", () => {
  const { paraShapes } = readDocumentText(emptyCellFixture()).metadata;
  assert.deepEqual(
    paraShapes.map((p) => p.koreanBreakUnit),
    [0, 1],
  );
});
test("gap indices are scalar based but the browser slices UTF-16 strings", () => {
  const p = {
    text: "💡가AB1나",
    charOffsets: [0, 2, 3, 4, 5, 6],
    charShapes: [],
  };
  const gaps = paragraphGaps(p, style, () => 16);
  assert.deepEqual(
    fontRuns(p, undefined, gaps).map((r) => [
      p.text.slice(r.start, r.end),
      r.leadingGap ?? 0,
    ]),
    [
      ["💡가", 0],
      ["AB1", 300],
      ["나", 300],
    ],
  );
  assert.deepEqual(
    [-1, 0, 1200, 409600, 409601].map(layoutBaseSize),
    [0, 0, 1200, 409600, 0],
  );
});

test("condense uses bits 9..15, clamps to 75 and preserves fractional savings", () => {
  for (const value of [0, 1, 30, 74, 75, 76, 127]) {
    const data = new Uint8Array([0, value << 1, 0, 0]);
    const zip = unzipSync(emptyCellFixture());
    zip["Contents/header.xml"] = strToU8(
      `<head secCnt="1"><paraPr id="0" condense="${value}"><align horizontal="LEFT"/></paraPr></head>`,
    );
    assert.equal(parseParaShape(data).condenseMinSpace, Math.min(value, 75));
    assert.equal(
      readDocumentText(zipSync(zip)).metadata.paraShapes[0].condenseMinSpace,
      Math.min(value, 75),
    );
  }
  const line = new LineSpaceBudget(50);
  for (const c of "  가  ") line.push(c, 1 / 75);
  assert.equal(line.savingsHu, 1);
  assert.equal(line.overflowingSpaceCut(3, 4, 11, 10), undefined);
  assert.equal(
    line.overflowingSpaceCut(3, 4, 12, 10, { endHu: 11, savingsHu: 1 }),
    5,
  );
  assert.equal(
    line.overflowingSpaceCut(3, 4, 12, 10, { endHu: 11, savingsHu: 0 }),
    4,
  );
  assert.equal(
    line.overflowingSpaceCut(4, 4, 12, 10, { endHu: 11, savingsHu: 0 }),
    undefined,
  );
  assert.deepEqual(
    [2720, 15200, 38640].map(lineBreakToleranceHu),
    [15, 20, 50],
  );
});

test("overflow wraps by scalar, retaining oversized first glyph and exact fits", () => {
  const context = {
    tokenStart: 0,
    lineStart: 0,
    occupiedHu: 0,
    baseWidthPx: 12,
    maxFontSizePx: 10,
    firstWidthHu: 450,
    normalWidthHu: 900,
    firstLine: true,
  };
  const result = wrapOverflowToken("한😀A가", [], context);
  assert.deepEqual(
    result.lines.map((l) => [l.start, l.end]),
    [
      [0, 1],
      [1, 3],
    ],
  );
  assert.equal(result.occupiedHu, 900);
  assert.equal(result.lineStart, 3);
  const partial = wrapOverflowToken("42", [6, 6], {
    ...context,
    tokenStart: 3,
    occupiedHu: 1,
  });
  assert.deepEqual(
    partial.lines.map((l) => l.end),
    [3],
  );
  assert.equal(partial.occupiedHu, 900);
  const supplementary = wrapOverflowToken("😀", [], {
    ...context,
    tokenStart: 1,
    gapsHu: [0, 100],
  });
  assert.equal(supplementary.lineStart, 1);
  assert.equal(supplementary.occupiedHu, 900);
  assert.throws(() => wrapOverflowToken("X", [NaN], context), RangeError);
  assert.throws(
    () => wrapOverflowToken("X", [], { ...context, lineStart: 1 }),
    RangeError,
  );
});

test("fitting trims tracking without stacking tolerance onto compression", () => {
  const input = {
    occupiedHu: 900,
    advanceHu: 120,
    availableHu: 1000,
    savingsHu: 15,
    trailingSpacingPx: 0,
    pairAdjustmentHu: 0,
    atWrittenLineEnd: false,
    fitTerminalInk: false,
    allowMetricTolerance: true,
  };
  assert.equal(fitTextToken(input).fits, false);
  assert.equal(fitTextToken({ ...input, savingsHu: 20 }).fits, true);
  assert.equal(
    fitTextToken({ ...input, savingsHu: 20, beforeSeparatorHu: 1000 }).fits,
    false,
  );
  assert.deepEqual(fitTextToken({ ...input, trailingSpacingPx: 1 }), {
    fitWidthHu: 45,
    fits: true,
  });
  const terminal = {
    ...input,
    advanceHu: 100,
    trailingSpacingPx: -1,
    atWrittenLineEnd: true,
  };
  assert.deepEqual(fitTextToken(terminal), { fitWidthHu: 100, fits: true });
  assert.deepEqual(fitTextToken({ ...terminal, fitTerminalInk: true }), {
    fitWidthHu: 175,
    fits: false,
  });
});

test("paired angles, symbols, Hangul and punctuation follow token break rules", () => {
  const before = (text, unit = 1) =>
    canBreakBeforeToken(Array.from(text), 1, 0, unit);
  assert.equal(before("<한글>"), false);
  assert.equal(before("<한글\n>"), true);
  assert.equal(before("ㆍ한", 0), false);
  assert.equal(before("Aㆍ"), true);
  assert.equal(before("--", 0), true);
  assert.equal(before("\ufffcA", 0), true);
  assert.equal(before("\ufeff\ufffc"), false);
  assert.equal(canBreakAfterToken(["漢", "。"], 0), true);
  assert.equal(canBreakAfterToken(["한", "글"], 1), false);
});
