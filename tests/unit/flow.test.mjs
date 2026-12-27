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
  let seed = 2781;
  const pick = (values) => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return values[Math.floor((seed / 4294967296) * values.length)];
  };
  const alphabet = Array.from("가나다abCD01한, .! -℃漢。() \n\t");

  for (let i = 0; i < 1000; i++) {
    const chars = Array.from({ length: 16 }, () => pick(alphabet));
    const text = chars.join("");
    const englishBreakUnit = pick([0, 1, 2]),
      koreanBreakUnit = pick([0, 1]),
      width = pick([12, 25, 40, 65, 95]),
      condensePercent = pick([0, 30]);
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
