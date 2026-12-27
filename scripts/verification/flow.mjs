import assert from "node:assert/strict";
import {
  tokenizeParagraph,
  fillTextLines,
} from "../../packages/core/dist/index.js";
import { referenceFlow } from "./flow-reference.mjs";
import { generatedFlowCases } from "../../tests/fixtures/flow.mjs";
const generated = process.argv.includes("--generated");
const cases = generated ? [...generatedFlowCases()] : [];
if (!generated)
  for (const text of [
    "",
    "  ",
    "\n",
    "a  b\nc\td",
    "가나다 ABC-def.",
    "140℃ 140% 10° 10원",
    "각가 옛ㆍ글",
    "漢\u{e0100}。漢字かな",
    "one\u00adtwo\u00a0three",
    "😀가🧾(A)”",
    "a\ufffcb한\ufffc글",
    "A·B C–D ①“테스트”",
    "-a--bc-123",
    "가,나?다.라!",
    "longword without whitespace",
    " a  bc    de ",
    "abc\n\n끝\n",
    "가나다라마바사",
    "ABC xyz",
    "\t",
    "\t\t",
    "ab\tcd",
    "가\t나\t다",
    "a b\tccc",
    "aa  \t b",
    "ab\t\n\t끝",
    "앞가.abcdefghijk",
    "한글,ABC-DEF-GHI",
    "ㄱㄴ ㄷ ㅂ   ",
    "abc, 가나다(AB) 140℃",
  ]) {
    for (const en of [0, 1, 2, 3])
      for (const ko of [0, 1])
        for (const width of [5, 12, 24, 40, 64, 75, 128, 180])
          for (const percent of [0, 30])
            cases.push([text, en, ko, width, percent]);
  }
const expected = referenceFlow(cases, { observe: generated });
for (const [idx, [text, en, ko]] of cases.entries()) {
  const parts = tokenizeParagraph(Array.from(text), en, ko);
  assert.deepEqual(
    parts.map((t) => [t.kind, t.start, t.end]),
    expected[idx][0].map((t) => t.slice(0, 3)),
    JSON.stringify(cases[idx]),
  );
}
console.log("Rust token boundaries matched:", cases.length);

let checked = 0;
const repeated = [],
  different = [];
for (const [
  idx,
  [text, englishBreakUnit, koreanBreakUnit, widthPx, condensePercent],
] of cases.entries()) {
  const [metrics, rows] = expected[idx];
  const lines = fillTextLines(
    text,
    {
      englishBreakUnit,
      koreanBreakUnit,
      widthPx,
      condensePercent,
      defaultTabWidthPx: 64,
    },
    ({ kind }, i) => {
      const [, , , widthPx, detail, maxFontSizePx] = metrics[i];
      return {
        widthPx: widthPx ?? 0,
        maxFontSizePx,
        ...(kind === "space"
          ? { condenseBasePx: detail }
          : { advancesPx: detail }),
      };
    },
  );
  const actual = lines.map((l) => [
    l.start,
    l.end,
    l.maxFontSizePx,
    l.hasLineBreak,
  ]);
  if (rows === null) {
    repeated.push(idx + 1);
    continue;
  }
  if (JSON.stringify(actual) !== JSON.stringify(rows)) {
    different.push(idx + 1);
    continue;
  }
  checked++;
}
console.log("Rust measured line cases matched:", checked);

if (repeated.length || different.length) {
  console.error({ repeated, different });
  process.exitCode = 1;
}
