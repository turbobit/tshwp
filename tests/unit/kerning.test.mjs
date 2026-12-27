import { test } from "node:test";
import assert from "node:assert/strict";
import {
  boundaryPairHu,
  fillTextLines,
  wrapOverflowToken,
} from "../../packages/core/dist/index.js";
test("Pair deltas stay within both candidate boundaries", () => {
  const prefix = [0, 0, -1.28, -1.28, -1.92];
  assert.equal(boundaryPairHu(prefix, 0, 2), -96);
  assert.equal(boundaryPairHu(prefix, 1, 3), 0);
  assert.equal(boundaryPairHu(prefix, 1, 4), -48);
  assert.throws(() => boundaryPairHu(prefix, 0, 5), /width/);
});
test("Pair-aware word and scalar fitting discard cross-line adjustments", () => {
  const opts = {
    widthPx: 19,
    koreanBreakUnit: 1,
    englishBreakUnit: 0,
    pairPrefixPx: [0, 0, -1.28, -1.28],
  };
  const lines = fillTextLines("AVA", opts, () => ({
    widthPx: 30,
    advancesPx: [10, 10, 10],
    maxFontSizePx: 16,
  }));
  assert.deepEqual(
    lines.map((l) => [l.start, l.end]),
    [
      [0, 2],
      [2, 3],
    ],
  );
  const wrapped = wrapOverflowToken("AVA", [10, 10, 10], {
    ...opts,
    firstLine: true,
    lineStart: 0,
    tokenStart: 0,
    occupiedHu: 0,
    maxFontSizePx: 16,
    firstWidthHu: 750,
    normalWidthHu: 1400,
    baseWidthPx: 30,
  });
  assert.deepEqual(
    wrapped.lines.map((l) => l.end),
    [1, 2],
  );
});
