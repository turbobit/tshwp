import { test } from "node:test";
import assert from "node:assert/strict";
import {
  CharShape,
  resolveFontMetrics,
} from "../../packages/core/dist/index.js";
test("relative size precedes spacing; width ratio and baseline remain independent", () => {
  const c = new CharShape();
  c.baseSize = 1000;
  c.relativeSizes[1] = 75;
  c.spacings[1] = -12;
  c.ratios[1] = 90;
  c.charOffsets[1] = -3;
  const metrics = resolveFontMetrics(c, 1);
  assert.deepEqual(metrics, {
    fontSize: 10,
    letterSpacing: -1.2,
    ratio: 0.9,
    fontPosition: -3,
  });
  assert.equal(resolveFontMetrics(c, 0, 144).fontSize, 20);
  c.relativeSizes[1] = 0;
  assert.equal(resolveFontMetrics(c, 1).fontSize, 0);
  c.baseSize = 409601;
  assert.equal(resolveFontMetrics(c, 0).fontSize, 0);
  assert.equal(c.baseSize, 409601);
  for (const i of [-1, 0.5, 7])
    assert.throws(() => resolveFontMetrics(c, i), RangeError);
  assert.throws(() => resolveFontMetrics(c, 0, 0), RangeError);
});
