import { test } from "node:test";
import assert from "node:assert/strict";
import {
  CharShape,
  resolveFontMetrics,
  scriptDrawMetrics,
  measurementParams,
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
test("script shift uses the base size once, with superscript priority", () => {
  assert.deepEqual(scriptDrawMetrics("hangul2024", 100, 50, true, true, 10), {
    fontSize: 64,
    baseline: 16,
  });
  assert.deepEqual(scriptDrawMetrics("legacy", 100, 50, false, true, -5), {
    fontSize: 70,
    baseline: 60,
  });
  assert.deepEqual(scriptDrawMetrics("noteReference", 100, 50, false, true), {
    fontSize: 75,
    baseline: 50,
  });
  assert.deepEqual(scriptDrawMetrics("legacy", 100, 50, false, false, 4), {
    fontSize: 100,
    baseline: 54,
  });
});
test("desktop superscripts retain the body tab grid and inherited space", () => {
  const style = {
    contract: "hangul2024",
    fontSize: 20,
    superscript: true,
    subscript: false,
    ratio: 0,
    defaultTabWidth: 0,
  };
  assert.deepEqual(measurementParams(style, false), {
    fontSize: 12.8,
    spaceFontSize: 20,
    ratio: 1,
    tabWidth: 80,
  });
  assert.equal(
    measurementParams({ ...style, fontSpaceEm: 0.32 }, true).spaceFontSize,
    12.8,
  );
  assert.equal(
    measurementParams(
      { ...style, fontSpaceEm: 0.32, inheritedHalfSpaceEm: true },
      true,
    ).spaceFontSize,
    20,
  );
  assert.equal(
    measurementParams({ ...style, layoutHalfSpaceEm: 0.4 }, true).spaceFontSize,
    16,
  );
});
