import { test } from "node:test";
import assert from "node:assert/strict";
import {
  hancomDeviceAdvancePx,
  glyphLetterSpacing,
  findNextTabStop,
  extractTabLeaders,
  positionMeasuredText,
} from "../../packages/core/dist/index.js";
test("device units round half spaces down and negative spacing away from zero", () => {
  const size = 700 / 75;
  assert.equal(hancomDeviceAdvancePx(0.5, size, 1, 0, false), (88 * 4) / 75);
  assert.equal(hancomDeviceAdvancePx(0.5, size, 1, 0, true), (87 * 4) / 75);
  assert.equal(
    hancomDeviceAdvancePx(0.5, 1000 / 75, 0.98, 0, true),
    (123 * 4) / 75,
  );
  assert.equal(
    hancomDeviceAdvancePx(0.5, 1000 / 75, 0.98, 0, false),
    (122 * 4) / 75,
  );
  assert.equal(
    hancomDeviceAdvancePx(0.5, 1000 / 75, 1, -0.1, false),
    (112 * 4) / 75,
  );
  assert.equal(glyphLetterSpacing(-2, 8, 16), -1);
});
test("right stops clip at the indented edge and skip positions within half a pixel", () => {
  const stops = [
    { position: 20.5, tabType: 0, fillType: 0 },
    { position: 500, tabType: 1, fillType: 3 },
  ];
  assert.deepEqual(findNextTabStop(20, stops, 48, true, 90, 10), {
    position: 100,
    tabType: 1,
    fillType: 3,
  });
  assert.deepEqual(findNextTabStop(99.5, stops, 0, true, 90, 10), {
    position: 144,
    tabType: 0,
    fillType: 0,
  });
  assert.equal(findNextTabStop(10, [], 0, true, 90, 10).position, 100);
  assert.equal(stops[1].position, 500);
});
test("last page number uses the right leader unless an inline extension supplies ink", () => {
  const style = {
    fontSize: 16,
    lineXOffset: 0,
    textStartOffset: 0,
    availableWidth: 120,
    defaultTabWidth: 48,
    autoTabRight: false,
    tabStops: [
      { position: 50, tabType: 0, fillType: 1 },
      { position: 120, tabType: 1, fillType: 2 },
    ],
    inlineTabs: [],
  };
  const text = "📚\t 12",
    pos = [0, 12, 90, 94, 103, 112];
  assert.deepEqual(extractTabLeaders(text, pos, style), [
    { startX: 16, endX: 86, fillType: 2 },
  ]);
  assert.deepEqual(
    extractTabLeaders(text, pos, style, [[55, 0, 515, 0, 0, 0, 9]]),
    [{ startX: 16, endX: 86, fillType: 3 }],
  );
  assert.deepEqual(
    extractTabLeaders(text, pos, {
      ...style,
      inlineTabs: [[10, 0, 256, 0, 0, 0, 9]],
    }),
    [],
  );
  assert.deepEqual(
    extractTabLeaders("가\t\t 나", [0, 10, 75, 90, 44, 55], style),
    [
      { startX: 14, endX: 40, fillType: 1 },
      { startX: 79, endX: 79, fillType: 2 },
    ],
  );
});
test("measured positions align tab blocks in scalar order and honor saved widths", () => {
  const style = {
    fontSize: 16,
    lineXOffset: 5,
    textStartOffset: 5,
    availableWidth: 110,
    defaultTabWidth: 48,
    autoTabRight: false,
    tabStops: [{ position: 100, tabType: 1, fillType: 0 }],
    inlineTabs: [],
  };
  assert.deepEqual(
    positionMeasuredText("📚\t A", [16, 0, 4, 8], style),
    [0, 16, 87, 91, 99],
  );
  assert.deepEqual(
    positionMeasuredText("가\tB", [16, 0, 8], {
      ...style,
      inlineTabs: [[1500, 0, 515, 0, 0, 0, 9]],
    }),
    [0, 16, 36, 44],
  );
  assert.deepEqual(
    positionMeasuredText("\t\tB", [0, 0, 8], {
      ...style,
      tabStops: [],
      inlineTabs: [
        [0, 0, 0, 0, 0, 0, 9],
        [750, 0, 256, 0, 0, 0, 9],
      ],
    }),
    [0, 43, 53, 61],
  );
  assert.throws(() => positionMeasuredText("💡", [1, 1], style), RangeError);
});
