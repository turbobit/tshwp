import { test } from "node:test";
import assert from "node:assert/strict";
import { readFontMetrics } from "../../packages/core/dist/index.js";

import { font } from "../fixtures/sfnt.mjs";
test("Unicode lookup uses face offsets and the final shared width", () => {
  const expected = { glyphId: 2, advanceEm: 0.6, leftBearingEm: -0.05 };
  assert.deepEqual(readFontMetrics(font(4)).glyph(65), expected);
  for (const format of [12, 13]) {
    const face = readFontMetrics(font(format, true));
    assert.equal(face.glyph(0x1f600).glyphId, format === 12 ? 1 : 2);
    assert.deepEqual(face.glyph(0x1f601), expected);
    for (const cp of [-1, NaN, 65, 0xd800, 0x1f602, 0x110000])
      assert.equal(face.glyph(cp), undefined);
  }
});
test("truncated and corrupt tables cannot read beyond the supplied view", () => {
  for (const end of [0, 11, 98, 177, 241])
    assert.throws(() => readFontMetrics(font().subarray(0, end)), RangeError);
  assert.throws(() => readFontMetrics(font(), 1), RangeError);
  for (const pos of [128, 170, 198, 206]) {
    const data = font();
    data.writeUInt16BE(65535, pos);
    assert.throws(() => readFontMetrics(data), RangeError);
  }
  const bad = font(4);
  bad.writeUInt16BE(65534, 216);
  assert.throws(() => readFontMetrics(bad).glyph(65), RangeError);
});
