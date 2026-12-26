import assert from "node:assert/strict";
import { test } from "node:test";
import {
  parseFileHeader,
  isSupportedVersion,
} from "../../packages/core/dist/index.js";
test("length takes precedence and signature is a prefix", () => {
  const bytes = new Uint8Array(256);
  assert.throws(() => parseFileHeader(bytes.subarray(1)), RangeError);
  assert.throws(() => parseFileHeader(bytes), /signature/);
  bytes.set(Buffer.from("HWP Document File!"));
  bytes.set([1, 2, 1, 5, 255, 7, 0, 128, 99, 99, 99, 99, 1, 2, 3, 4], 32);
  const header = parseFileHeader(bytes);
  assert.deepEqual(header.version, {
    major: 5,
    minor: 1,
    build: 2,
    revision: 1,
  });
  assert.ok(isSupportedVersion(header.version));
  assert.equal(header.flags.raw, 0x800007ff);
  assert.ok(Object.values(header.flags).every(Boolean));
  assert.equal(header.encryptVersion, 0x04030201);
  bytes[34] = 2;
  assert.equal(isSupportedVersion(parseFileHeader(bytes).version), false);
});
