import { test } from "node:test";
import assert from "node:assert/strict";
import { tokenizeParagraph } from "../../packages/core/dist/index.js";
function split(text, en, ko) {
  const chars = Array.from(text);
  return tokenizeParagraph(chars, en, ko).map(({ start, end }) =>
    chars.slice(start, end).join(""),
  );
}
test("Keep scalar clusters and non-Latin closers together", () => {
  assert.deepEqual(split("각漢\u{e0100}。140℃", 0, 1), [
    "각",
    "漢\u{e0100}。",
    "1",
    "4",
    "0℃",
  ]);
  assert.deepEqual(split("한글 ABC-def", 1, 0), ["한글", " ", "ABC-", "def"]);
  assert.deepEqual(split("한글 ABC-def", 0, 1), ["한", "글", " ", "ABC-def"]);
});
test("Whitespace and optional discretionary hyphens keep scalar indices", () => {
  assert.deepEqual(
    tokenizeParagraph(Array.from("😀 \t\n\u00ad"), 0, 1, true).map((t) => [
      t.kind,
      t.start,
      t.end,
    ]),
    [
      ["text", 0, 1],
      ["space", 1, 2],
      ["tab", 2, 3],
      ["break", 3, 4],
      ["hyphen", 4, 5],
    ],
  );
  assert.deepEqual(split("a\u00adb", 0, 1), ["a\u00adb"]);
});
