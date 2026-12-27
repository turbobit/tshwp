import { test } from "node:test";
import assert from "node:assert/strict";
import {
  paragraphMarginHu,
  textRowMetrics,
} from "../../packages/core/dist/index.js";
test("Physical margins and signed character margins use different scales", () => {
  assert.equal(paragraphMarginHu(160, 1000), 80);
  assert.equal(paragraphMarginHu(161, 1000), 400);
  assert.equal(paragraphMarginHu(-159, 1200), -480);
});
test("Percent line spacing rounds magnitude to multiples of four", () => {
  const metrics = (lineSpacing) =>
    textRowMetrics(16, { lineSpacingType: "Percent", lineSpacing });
  assert.deepEqual(metrics(160), {
    height: 1200,
    baseline: 1020,
    spacing: 720,
  });
  assert.equal(metrics(99).spacing, -12);
  assert.throws(() => metrics(Infinity), /metrics/);
});
