import { test } from "node:test";
import assert from "node:assert/strict";
import { CfbReader, parseFileHeader } from "../../packages/core/dist/index.js";

function container(shift = 9) {
  const sector = 2 ** shift;
  const bytes = Buffer.alloc(5 * sector + 4096);
  const u32 = (p, v) => bytes.writeUInt32LE(v, p);
  bytes.set([208, 207, 17, 224, 161, 177, 26, 225]);
  bytes.writeUInt16LE(shift === 9 ? 3 : 4, 26);
  bytes.writeUInt16LE(0xfffe, 28);
  bytes.writeUInt16LE(shift, 30);
  bytes.writeUInt16LE(6, 32);
  if (shift === 12) u32(40, 1);
  u32(44, 1);
  u32(48, 1);
  u32(56, 4096);
  u32(60, 2);
  u32(64, 1);
  u32(68, 0xfffffffe);
  u32(76, 0);
  bytes.fill(255, 80, 512);
  bytes.fill(255, sector, 2 * sector);
  u32(sector, 0xfffffffd);
  for (let i = 1; i <= 3; i++) u32(sector + i * 4, 0xfffffffe);
  const count = 4096 / sector;
  for (let i = 0; i < count; i++)
    u32(sector + (4 + i) * 4, i === count - 1 ? 0xfffffffe : 5 + i);
  function entry(
    i,
    name,
    type,
    start,
    size,
    child = 0xffffffff,
    right = 0xffffffff,
  ) {
    const base = 2 * sector + 128 * i;
    bytes.write(name, base, "utf16le");
    bytes.writeUInt16LE((name.length + 1) * 2, base + 64);
    bytes[base + 66] = type;
    bytes[base + 67] = 1;
    u32(base + 68, 0xffffffff);
    u32(base + 72, right);
    u32(base + 76, child);
    u32(base + 116, start);
    u32(base + 120, size);
  }
  entry(0, "Root Entry", 5, 3, 256, 1);
  entry(1, "FileHeader", 2, 0, 256, undefined, 2);
  entry(2, "BodyText", 1, 0, 0, 3);
  entry(3, "Section0", 2, 4, 4096);
  bytes.fill(255, 3 * sector, 4 * sector);
  for (let i = 0; i < 4; i++)
    u32(3 * sector + 4 * i, i === 3 ? 0xfffffffe : i + 1);
  bytes.write("HWP Document File", 4 * sector);
  bytes[4 * sector + 35] = 5;
  bytes.fill(9, 5 * sector);
  return bytes;
}
for (const shift of [9, 12])
  test(`sector shift ${shift}, mini stream and scoped FAT lookup`, () => {
    const bytes = container(shift);
    const cfb = new CfbReader(
      Buffer.concat([Buffer.alloc(3), bytes]).subarray(3),
    );
    assert.equal(parseFileHeader(cfb.readFileHeader()).version.major, 5);
    assert.deepEqual(
      cfb.readStream("bodytext/Section0"),
      new Uint8Array(4096).fill(9),
    );
    assert.throws(() => cfb.readStream("Section0"), /not found/);
  });
test("cycles and invalid exponents cannot escape input bounds", () => {
  for (const [offset, value] of [
    [30, 65535],
    [32, 65535],
    [516, 1],
    [68, 0],
    [44, 0xffffffff],
  ]) {
    const b = container();
    b.writeUInt32LE(value, offset);
    if (offset === 68) b.writeUInt32LE(1, 72);
    assert.throws(() => new CfbReader(b), RangeError);
  }
  for (const [offset, value] of [
    [1536, 0],
    [512 + 4 * 4, 4],
    [1024 + 128 + 72, 1],
  ]) {
    const b = container();
    b.writeUInt32LE(value, offset);
    const c = new CfbReader(b);
    assert.throws(
      () => c.readStream(offset === 1536 ? "FileHeader" : "BodyText/Section0"),
      RangeError,
    );
  }
});
