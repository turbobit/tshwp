import { execFileSync } from "node:child_process";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  ByteReader,
  readRecords,
  iterateRecords,
  RecordEofError,
  parseFileHeader,
  isSupportedVersion,
} from "../../packages/core/dist/index.js";
const { baselineCommit } = JSON.parse(
  readFileSync("docs/upstream.json", "utf8"),
);
const git = (...args) =>
  execFileSync("git", ["-C", "reference/rhwp", ...args], {
    encoding: "utf8",
  }).trim();
assert.equal(git("rev-parse", "HEAD"), baselineCommit);
assert.equal(git("status", "--porcelain", "--untracked-files=no"), "");
const cases = [];
function add(op, data) {
  cases.push([op, Array.from(data)]);
}
for (let n = 0; n <= 32; n++) {
  const data = Uint8Array.from(
    { length: n },
    (_, i) => (i * 193 + n * 71) & 255,
  );
  add("numbers", data);
  add("seek", data);
  if (n >= 2) {
    data[0] = Math.floor(n / 2);
    data[1] = 0;
  }
  add("string", data);
}
for (const bytes of [
  [],
  [0, 216],
  [0, 220],
  [61, 216, 0, 222],
  [255, 254, 0, 0],
  [0, 216, 0, 216, 0, 220],
  [0, 172, 156, 179],
])
  add("string", [bytes.length / 2, 0, ...bytes]);
add("header", new Uint8Array(255));
add("header", new Uint8Array(256));
for (let bit = 0; bit < 32; bit++) {
  const bytes = new Uint8Array(256);
  bytes.set(Buffer.from("HWP Document File!"));
  bytes.set([bit, 7, bit % 3, 5], 32);
  const view = new DataView(bytes.buffer);
  view.setUint32(36, 2 ** bit, true);
  view.setUint32(44, 0xfedcba98, true);
  add("header", bytes);
}
for (const tag of [0, 15, 16, 66, 255]) {
  for (const prefix of [[], [16, 0, 0, 0, 0, 0, 0, 0]]) {
    for (const tail of [[], [1], [2, 0, 0, 0, 7, 8], [255, 255, 255, 255]]) {
      add("records", [...prefix, tag, 252, 255, 255, ...tail]);
      add("records", [...prefix, tag, 252, 47, 0, ...tail]);
    }
  }
}
for (let n = 0; n < 32; n++) add("records", new Uint8Array(n));
add("repeat", [16, 0, 0, 0]);
add("records", [16, 0, 0, 0, 1, 0, 16, 0, 7, 17, 0, 16, 0, 8, 2, 0, 0, 0, 0]);
function attempt(fn) {
  try {
    return fn();
  } catch (err) {
    if (err instanceof RangeError) return null;
    throw err;
  }
}
function measure(op, bytes) {
  const r = new ByteReader(Uint8Array.from(bytes));
  switch (op) {
    case "repeat": {
      const input = new Uint8Array(bytes.length * 1000001);
      for (let i = 0; i < input.length; i += bytes.length) input.set(bytes, i);
      let count = 0,
        last;
      for (const r of iterateRecords(input)) {
        count++;
        last = r.tagId;
      }
      return [count, last];
    }
    case "records":
      try {
        return readRecords(Uint8Array.from(bytes)).map((r) => [
          r.tagId,
          r.level,
          r.size,
          [...r.data],
        ]);
      } catch (err) {
        if (err instanceof RecordEofError)
          return [err.tagId, err.expected, err.available];
        if (err instanceof RangeError) return "extended";
        throw err;
      }
    case "header": {
      try {
        const {
          version: v,
          flags: f,
          encryptVersion,
        } = parseFileHeader(Uint8Array.from(bytes));
        return [
          [v.major, v.minor, v.build, v.revision].join("."),
          isSupportedVersion(v),
          f.raw,
          f.compressed,
          f.encrypted,
          f.distribution,
          f.script,
          f.drm,
          f.xmlTemplate,
          f.documentHistory,
          f.digitalSignature,
          f.publicKeyEncrypted,
          f.modifiedCertificate,
          f.prepareDistribution,
          encryptVersion,
        ];
      } catch (err) {
        if (err instanceof RangeError) return "short";
        if (err.message === "Invalid HWP signature") return "signature";
        throw err;
      }
    }
    case "numbers":
      return [
        attempt(() => r.readU8()),
        attempt(() => r.readI8()),
        attempt(() => r.readU16()),
        attempt(() => r.readI16()),
        attempt(() => r.readU32()),
        attempt(() => r.readI32()),
        attempt(() => r.readI64().toString()),
        attempt(() => r.readColorRef()),
        [...r.readRemaining()],
        r.position(),
      ];
    case "string":
      return [attempt(() => r.readHwpString()), r.position(), r.remaining()];
    case "seek":
      r.setPosition(2);
      return [
        attempt(() => r.skip(1)) !== null,
        attempt(() => [...r.readBytes(2)]),
        r.isEmpty(),
        r.position(),
      ];
    default:
      throw new Error(op);
  }
}
const output = execFileSync(
  "cargo",
  [
    "run",
    "--locked",
    "--quiet",
    "--manifest-path",
    "scripts/verification/oracle/Cargo.toml",
  ],
  {
    input: `${cases.map((c) => JSON.stringify(c)).join("\n")}\n`,
    encoding: "utf8",
    stdio: ["pipe", "pipe", "inherit"],
  },
);
const results = output.trimEnd().split("\n");
assert.equal(results.length, cases.length);
for (const [i, c] of cases.entries())
  assert.deepEqual(measure(...c), JSON.parse(results[i]), JSON.stringify(c));
console.log(baselineCommit, cases.length, "Rust/TS cases matched");
