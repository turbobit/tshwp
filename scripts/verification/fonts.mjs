import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { readFontMetrics } from "../../packages/core/dist/index.js";
const { baselineCommit } = JSON.parse(
  readFileSync("docs/upstream.json", "utf8"),
);
for (const name of [
  "NotoSansKR-Regular.ttf",
  "NotoSansSymbols2-Regular.ttf",
  "RHWPPublicBatang-Regular.ttf",
  "RHWPOldHangul-Regular.otf",
]) {
  const bytes = execFileSync(
    "git",
    [
      "-C",
      "reference/rhwp",
      "show",
      baselineCommit + ":ttfs/opensource/" + name,
    ],
    { maxBuffer: 16 * 1024 * 1024 },
  );
  const expected = execFileSync(
    "cargo",
    [
      "run",
      "--quiet",
      "--locked",
      "--manifest-path",
      "scripts/verification/native/Cargo.toml",
      "--",
      "--font",
    ],
    { input: bytes, maxBuffer: 16 * 1024 * 1024 },
  );
  const font = readFontMetrics(bytes);
  const em = expected.readUInt16LE();
  assert.equal(font.unitsPerEm, em);
  let pos = 2;
  for (let code = 0; code <= 0x10ffff; code++) {
    const g = font.glyph(code);
    if (pos === expected.length || expected.readUInt32LE(pos) !== code) {
      if (g) assert.fail(name + " unexpected U+" + code.toString(16));
      continue;
    }
    assert.deepEqual(
      g,
      {
        glyphId: expected.readUInt16LE(pos + 4),
        advanceEm: expected.readUInt16LE(pos + 6) / em,
        leftBearingEm: expected.readInt16LE(pos + 8) / em,
      },
      name + " U+" + code.toString(16),
    );
    pos += 10;
  }
  assert.equal(pos, expected.length);
  console.log(name, (pos - 2) / 10, "glyphs matched");
}
