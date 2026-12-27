import { test } from "node:test";
import assert from "node:assert/strict";
import { deflateSync, deflateRawSync } from "node:zlib";
import {
  decodeHwpStream,
  OutputLimitError,
} from "../../packages/core/dist/index.js";
test("raw and zlib streams enforce exact output budget", () => {
  for (const src of [
    Buffer.alloc(0),
    Buffer.alloc(1000000, 42),
    Buffer.from("한글💡"),
    Buffer.from(Array.from({ length: 100000 }, (_, i) => ((i * i) >> 8) & 255)),
  ]) {
    for (const encode of [deflateRawSync, deflateSync]) {
      const bytes = encode(src);
      const output = decodeHwpStream(bytes, true, src.length);
      assert.equal(output.length, src.length);
      assert.ok(src.equals(output));
      if (src.length)
        assert.throws(
          () => decodeHwpStream(bytes, true, src.length - 1),
          OutputLimitError,
        );
    }
  }
});
test("empty and plain input, corrupt bytes and checksum", () => {
  const raw = Uint8Array.of(1, 2, 3);
  assert.equal(decodeHwpStream(raw, false), raw);
  assert.throws(() => decodeHwpStream(raw, false, 2), OutputLimitError);
  assert.equal(decodeHwpStream(new Uint8Array(), true).length, 0);
  assert.throws(() => decodeHwpStream(Uint8Array.of(255, 255, 255), true));
  const z = deflateSync(raw);
  z[z.length - 1] ^= 1;
  assert.throws(() => decodeHwpStream(z, true), /checksum/);
});
