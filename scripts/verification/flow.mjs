import assert from "node:assert/strict";
import { tokenizeParagraph } from "../../packages/core/dist/index.js";
import { referenceFlow } from "./flow-reference.mjs";
const cases = [];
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
]) {
  for (const en of [0, 1, 2, 3])
    for (const ko of [0, 1]) cases.push([text, en, ko, 40, 0]);
}
const expected = referenceFlow(cases);
for (const [idx, [text, en, ko]] of cases.entries()) {
  const parts = tokenizeParagraph(Array.from(text), en, ko);
  assert.deepEqual(
    parts.map((t) => [t.kind, t.start, t.end]),
    expected[idx][0].map((t) => t.slice(0, 3)),
    JSON.stringify(cases[idx]),
  );
}
console.log("Rust token boundaries matched:", cases.length);
