import { test } from "node:test";
import assert from "node:assert/strict";
import { readFontMetrics } from "../../packages/core/dist/index.js";

// A minimal font directory with shared final advance and negative bearings.
function font(format = 12, collection = false) {
  const data = Buffer.alloc(360, 0).subarray(9);
  const start = collection ? 16 : 0;
  if (collection) {
    data.write("ttcf");
    data.writeUInt32BE(1, 8);
    data.writeUInt32BE(start, 12);
  }
  data.writeUInt32BE(65536, start);
  data.writeUInt16BE(5, start + 4);
  for (const [i, [name, offset, length]] of [
    ["head", 110, 20],
    ["maxp", 130, 6],
    ["hhea", 136, 36],
    ["hmtx", 172, 10],
    ["cmap", 182, 60],
  ].entries()) {
    const pos = start + 12 + i * 16;
    data.write(name, pos);
    data.writeUInt32BE(offset, pos + 8);
    data.writeUInt32BE(length, pos + 12);
  }
  data.writeUInt16BE(1000, 128);
  data.writeUInt16BE(3, 134);
  data.writeUInt16BE(2, 170);
  data.writeUInt16BE(600, 176);
  data.writeInt16BE(-50, 180);
  data.writeUInt16BE(1, 184);
  data.writeUInt32BE(12, 190);
  const sub = data.subarray(194);
  sub.writeUInt16BE(format);
  if (format === 4) {
    sub.writeUInt16BE(26, 2);
    sub.writeUInt16BE(2, 6);
    sub.writeUInt16BE(65, 14);
    sub.writeUInt16BE(65, 18);
    sub.writeUInt16BE(1, 20);
    sub.writeUInt16BE(2, 22);
    sub.writeUInt16BE(1, 24);
  } else {
    sub.writeUInt32BE(28, 4);
    sub.writeUInt32BE(1, 12);
    sub.writeUInt32BE(0x1f600, 16);
    sub.writeUInt32BE(0x1f601, 20);
    sub.writeUInt32BE(format === 12 ? 1 : 2, 24);
  }
  return data;
}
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
