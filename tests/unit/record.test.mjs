import { test } from "node:test";
import assert from "node:assert/strict";
import { readRecords, RecordEofError } from "../../packages/core/dist/index.js";
test("short tail, maximum level, extended size and payload copy", () => {
  const input = Buffer.from([255, 255, 255, 255, 2, 0, 0, 0, 5, 6, 1, 2, 3]);
  const records = readRecords(input);
  input.fill(0);
  assert.deepEqual(records, [
    { tagId: 1023, level: 1023, size: 2, data: Uint8Array.of(5, 6) },
  ]);
});
test("#9030 drops trailing reserved records only on an overrun after a valid tag", () => {
  const valid = [16, 0, 0, 0],
    pad = [0, 0, 0, 0],
    bad = [15, 0, 16, 0];
  assert.equal(
    readRecords(Uint8Array.from([...valid, ...pad, ...bad])).length,
    1,
  );
  assert.equal(readRecords(Uint8Array.from([...valid, ...pad])).length, 2);
  assert.throws(
    () => readRecords(Uint8Array.from([...pad, ...bad])),
    RecordEofError,
  );
  assert.throws(
    () => readRecords(Uint8Array.from([...valid, 16, 0, 16, 0])),
    RecordEofError,
  );
});
test("untrusted extended sizes and record limits", () => {
  assert.throws(
    () => readRecords(Uint8Array.of(16, 0, 240, 255, 255, 255, 255, 255)),
    { tagId: 16, expected: 4294967295, available: 0 },
  );
  assert.throws(
    () => readRecords(Uint8Array.of(16, 0, 240, 255, 1, 2)),
    RangeError,
  );
  assert.throws(() => readRecords(new Uint8Array(8), 1), /limit/);
  assert.throws(() => readRecords(new Uint8Array(), NaN), /limit/);
});
