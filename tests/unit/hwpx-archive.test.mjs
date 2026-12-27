import { test } from "node:test";
import assert from "node:assert/strict";
import { zipSync, unzipSync, strToU8, Zip, ZipPassThrough } from "fflate";
import { replaceMembers } from "../../packages/core/dist/serializer/hwpx/archive.js";
const section = "Contents/section0.xml";
const binary = "BinData/image.png";
const files = {
  mimetype: [strToU8("application/hwp+zip"), { level: 0 }],
  "Contents/content.hpf": strToU8("<package/>"),
  [section]: strToU8("<sec/>"),
  [binary]: Uint8Array.of(0, 255, 17, 8),
  "Contents/header.xml": strToU8("<head/>"),
};
test("HWPX stream replacement preserves assets and source buffer views", () => {
  const bytes = zipSync(files);
  const buffer = Buffer.concat([Buffer.of(9), bytes, Buffer.of(8)]).subarray(
    1,
    -1,
  );
  const replacement = strToU8("<sec>" + "한".repeat(128) + "</sec>");
  const changes = new Map([
    [section, replacement],
    ["mimetype", strToU8("application/hwp+zip")],
  ]);
  const result = replaceMembers(buffer, changes);
  assert.deepEqual(new Uint8Array(buffer), bytes);
  assert.deepEqual(
    { ...unzipSync(result) },
    {
      ...unzipSync(bytes),
      [section]: replacement,
    },
  );
  assert.equal(new DataView(result.buffer).getUint16(8, true), 0);
  assert.deepEqual(
    replaceMembers(result, new Map([[section, files[section]]])),
    bytes,
  );
});
test("HWPX updates reject signed or ambiguous packages and missing paths", () => {
  const change = new Map([[section, strToU8("abc")]]);
  assert.throws(
    () =>
      replaceMembers(
        zipSync({ ...files, "META-INF/signatures.xml": new Uint8Array() }),
        change,
      ),
    /signed/,
  );
  assert.throws(
    () =>
      replaceMembers(
        zipSync({ ...files, "../image": new Uint8Array() }),
        change,
      ),
    /ambiguous/,
  );
  assert.throws(
    () =>
      replaceMembers(zipSync(files), new Map([["missing", new Uint8Array()]])),
    /missing/,
  );
  const raw = zipSync(files);
  raw[30] ^= 1;
  assert.throws(() => replaceMembers(raw, change), /local content/);
});

test("Update streaming ZIP entries without retaining stale descriptors", () => {
  const chunks = [];
  const stream = new Zip((error, data) => {
    if (error) throw error;
    chunks.push(data);
  });
  for (const [name, data] of Object.entries(files)) {
    const entry = new ZipPassThrough(name);
    stream.add(entry);
    entry.push(Array.isArray(data) ? data[0] : data, true);
  }
  stream.end();
  const input = Buffer.concat(chunks);
  const next = strToU8("<sec><p/></sec>");
  const output = replaceMembers(input, new Map([[section, next]]));
  assert.deepEqual(unzipSync(output)[section], next);
  assert.deepEqual(unzipSync(output)[binary], files[binary]);
});
