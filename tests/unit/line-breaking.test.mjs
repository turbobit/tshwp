import { test } from "node:test";
import assert from "node:assert/strict";
import {
  automaticGap,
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
