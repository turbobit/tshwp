import { execFileSync } from "node:child_process";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { ByteReader } from "../../packages/core/dist/index.js";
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
