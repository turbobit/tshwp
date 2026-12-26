import { test } from "node:test";
import assert from "node:assert/strict";
import { ByteReader } from "../../packages/core/dist/index.js";
test("LE signed and unsigned numbers on offset views", () => {
  const r = new ByteReader(
    Uint8Array.of(
      9,
      255,
      128,
      52,
      18,
      156,
      255,
      255,
      255,
      255,
      255,
      224,
      227,
      255,
      255,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      128,
      1,
      2,
      3,
      0,
      8,
    ).subarray(1, 27),
  );
  assert.deepEqual(
    [
      r.readU8(),
      r.readI8(),
      r.readU16(),
      r.readI16(),
      r.readU32(),
      r.readI32(),
      r.readI64(),
      r.readColorRef(),
    ],
    [255, -128, 4660, -100, 4294967295, -7200, -(1n << 63n), 0x030201],
  );
  assert.ok(r.isEmpty());
});
test("rhwp #1932, BOM, surrogate pairs, NUL and empty strings", () => {
  const r = new ByteReader(
    Uint8Array.of(
      7,
      0,
      255,
      254,
      0,
      216,
      0,
      172,
      61,
      216,
      0,
      222,
      0,
      220,
      0,
      0,
      0,
      0,
    ),
  );
  assert.equal(r.readHwpString(), "\ufeff�가😀�\0");
  assert.equal(r.readHwpString(), "");
});
test("skip is atomic, short read consumes suffix, seek saturates remaining", () => {
  const r = new ByteReader(Uint8Array.of(1, 2, 3));
  for (const n of [-1, NaN, Infinity, 0.5, 2 ** 53]) {
    assert.throws(() => r.skip(n), RangeError);
    assert.throws(() => r.setPosition(n), RangeError);
    assert.throws(() => r.readBytes(n), RangeError);
  }
  assert.throws(() => r.skip(4), RangeError);
  assert.equal(r.position(), 0);
  assert.throws(() => r.readBytes(0xffffffff), RangeError);
  assert.equal(r.position(), 3);
  r.setPosition(10);
  assert.equal(r.remaining(), 0);
  assert.throws(() => r.skip(0));
  assert.equal(r.readRemaining().length, 0);
  r.setPosition(10);
  assert.throws(() => r.readU16());
  assert.equal(r.position(), 3);
});
test("returned bytes never alias Node Buffer", () => {
  const input = Buffer.from([8, 9, 10]);
  const r = new ByteReader(input);
  r.skip(1);
  const bytes = r.readRemaining();
  input.fill(0);
  assert.deepEqual([...bytes], [9, 10]);
});
