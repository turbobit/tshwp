import { generatedFlowCases } from "../fixtures/flow.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { fillTextLines } from "../../packages/core/dist/index.js";

function layout(text, widthPx, extra = {}) {
  const calls = new Set();
  return fillTextLines(
    text,
    { widthPx, koreanBreakUnit: 1, englishBreakUnit: 0, ...extra },
    ({ start, end }, i) => {
      assert.equal(calls.has(i), false);
      calls.add(i);
      return {
        widthPx: (end - start) * 10,
        maxFontSizePx: 12,
        advancesPx: Array(end - start).fill(10),
      };
    },
  ).map((l) => [l.start, l.end, l.hasLineBreak]);
}
test("Word wrapping ignores the separator when moving the next word", () => {
  assert.deepEqual(layout("abc def", 40), [
    [0, 3, false],
    [4, 7, false],
  ]);
  assert.deepEqual(layout("a b", 28, { condensePercent: 30 }), [[0, 3, false]]);
});
test("Hard breaks preserve empty final lines and large words wrap by scalar", () => {
  assert.deepEqual(layout("abcde\n\n", 20), [
    [0, 2, false],
    [2, 4, false],
    [4, 6, true],
    [6, 7, true],
    [7, 7, false],
  ]);
  assert.deepEqual(layout("", 1), [[0, 0, false]]);
  assert.deepEqual(layout("가나다라", 30, { indentPx: 10 }), [
    [0, 2, false],
    [2, 4, false],
  ]);
  assert.throws(() => layout("a\tb", 40), /Tab stops/);
});

test("Detached punctuation must not inherit the full cluster width", () => {
  const rows = fillTextLines(
    "앞가.abcdefghijk",
    { widthPx: 40, koreanBreakUnit: 1, englishBreakUnit: 0 },
    ({ start, end }) => ({
      widthPx: start === 0 ? 12 : start === 1 ? 16 : (end - start) * 6,
      maxFontSizePx: 12,
      advancesPx: start === 3 ? Array(end - start).fill(6) : [],
    }),
  );
  assert.deepEqual(
    rows.map(({ start, end }) => [start, end]),
    [
      [0, 1],
      [1, 2],
      [2, 8],
      [8, 14],
    ],
  );
});

test("Default tabs align at the next grid stop and wrap from the prior boundary", () => {
  assert.deepEqual(layout("a\tb", 40, { defaultTabWidthPx: 30 }), [
    [0, 3, false],
  ]);
  assert.deepEqual(layout("a\tb", 35, { defaultTabWidthPx: 30 }), [
    [0, 1, false],
    [1, 3, false],
  ]);
  assert.deepEqual(layout("a\tb", 20, { defaultTabWidthPx: 30 }), [
    [0, 1, false],
    [1, 2, false],
    [2, 3, false],
  ]);
  assert.deepEqual(layout("\t\t", 64, { defaultTabWidthPx: 64 }), [
    [0, 0, false],
    [0, 2, false],
  ]);
});

// Keep scalar ranges forward-only, including retries around punctuation and tabs.
test("Mixed paragraph flow consumes every non-space scalar exactly once", () => {
  for (const [
    text,
    englishBreakUnit,
    koreanBreakUnit,
    width,
    condensePercent,
  ] of generatedFlowCases()) {
    const chars = Array.from(text);
    const rows = layout(text, width, {
      englishBreakUnit,
      koreanBreakUnit,
      condensePercent,
      defaultTabWidthPx: 64,
    });
    let cursor = 0;
    for (const [start, end, hard] of rows) {
      assert.ok(start >= cursor && end >= start && end <= chars.length, text);
      assert.ok(
        chars.slice(cursor, start).every((c) => c === " "),
        text,
      );
      assert.equal(hard, end > start && chars[end - 1] === "\n", text);
      cursor = end;
    }
    assert.equal(cursor, chars.length, text);
  }
});

test("A Hangul/Latin gap contributes to a fit but not to a new line's first scalar", () => {
  assert.deepEqual(layout("가A나", 22, { gapsHu: [0, 300, 300] }), [
    [0, 1, false],
    [1, 2, false],
    [2, 3, false],
  ]);
  assert.deepEqual(layout("가A나", 24, { gapsHu: [0, 300, 300] }), [
    [0, 2, false],
    [2, 3, false],
  ]);
  assert.deepEqual(layout("가A나", 20), [
    [0, 2, false],
    [2, 3, false],
  ]);
});
