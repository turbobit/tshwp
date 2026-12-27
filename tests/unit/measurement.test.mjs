import { test } from "node:test";
import assert from "node:assert/strict";
import {
  hancomDeviceAdvancePx,
  glyphLetterSpacing,
  findNextTabStop,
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
