import { test } from "node:test";
import assert from "node:assert/strict";
import {
  measureClusterAdvances,
  computeCharPositions,
} from "../../packages/core/dist/index.js";
test("archaic and modern initial-medial-final groups share one advance without losing scalar boundaries", () => {
  const measured = [];
  const text = "각\ua960\ud7b0\ud7cbᅡᆨㆍ💡\t나";
  const widths = measureClusterAdvances(text, (cluster, index, isolated) => {
    measured.push([cluster, index, isolated]);
    return isolated ? 0 : 16;
  });
  assert.deepEqual(measured, [
    ["각", 0, false],
    ["\ua960\ud7b0\ud7cb", 3, false],
    ["ᅡ", 6, true],
    ["ᆨ", 7, true],
    ["ㆍ", 8, false],
    ["💡", 9, false],
    ["나", 11, false],
  ]);
  assert.deepEqual(widths, [16, 0, 0, 16, 0, 0, 0, 0, 16, 16, 0, 16]);
  assert.throws(() => measureClusterAdvances("가", () => NaN), RangeError);
});
test("conjoining groups preserve caret positions before a centered tab", () => {
  const style = {
    fontSize: 16,
    lineXOffset: 0,
    textStartOffset: 0,
    availableWidth: 100,
    defaultTabWidth: 48,
    autoTabRight: false,
    tabStops: [{ position: 60, tabType: 2, fillType: 0 }],
    inlineTabs: [],
  };
  assert.deepEqual(
    computeCharPositions("각\t가", style, () => 16),
    [0, 16, 16, 16, 52, 68, 68],
  );
});
