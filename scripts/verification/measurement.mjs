import { execFileSync } from "node:child_process";
import assert from "node:assert/strict";
import {
  hancomDeviceAdvancePx,
  glyphLetterSpacing,
  findNextTabStop,
} from "../../packages/core/dist/index.js";
const cases = [];
for (const em of [0, 0.25, 0.5, 0.555, 1, 1.25])
  for (const size of [0, 7, 8, 9, 10, 11, 13, 15, 20])
    for (const ratio of [0.5, 0.75, 0.98, 1, 1.2, 1.5])
      for (const spacing of [-0.1, -0.05, 0, 0.05, 0.1])
        for (const space of [true, false])
          cases.push(["advance", em, (size * 100) / 75, ratio, spacing, space]);
for (const size of [0, 8, 16, 20])
  for (const width of [0, 4, 9, 18])
    for (const spacing of [-1, 0, 2])
      cases.push(["spacing", spacing, width, size]);
for (const tabType of [0, 1, 2, 3])
  for (const absX of [-10, 0, 9.49, 9.5, 50, 95, 100, 128])
    for (const width of [0, 32])
      for (const auto of [true, false])
        for (const available of [0, 90, 200])
          for (const indent of [-5, 0, 10])
            cases.push([
              "tab",
              absX,
              [
                { position: 10, tabType: 0, fillType: 0 },
                { position: 120, tabType, fillType: 3 },
              ],
              width,
              auto,
              available,
              indent,
            ]);
const results = execFileSync(
  "cargo",
  [
    "run",
    "--quiet",
    "--locked",
    "--manifest-path",
    "scripts/verification/native/Cargo.toml",
    "--",
    "--measure",
  ],
  {
    encoding: "utf8",
    input: cases.map((c) => JSON.stringify(c)).join("\n") + "\n",
  },
)
  .trim()
  .split("\n");
assert.equal(results.length, cases.length);
for (const [i, [op, ...args]] of cases.entries()) {
  const expected = JSON.parse(results[i]);
  if (op === "tab") {
    const { position, tabType, fillType } = findNextTabStop(...args);
    assert.deepEqual(
      [position, tabType, fillType],
      expected,
      JSON.stringify(cases[i]),
    );
  } else {
    const value = (
      op === "advance" ? hancomDeviceAdvancePx : glyphLetterSpacing
    )(...args);
    assert.ok(
      Math.abs(value - expected) <= 1e-12,
      JSON.stringify([cases[i], value, expected]),
    );
  }
}
console.log({ measurementCases: cases.length });
