import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import {
  readFontMetrics,
  CharShape,
  positionStaticLine,
} from "../../packages/core/dist/index.js";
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
  const shape = new CharShape();
  shape.baseSize = 1200;
  shape.ratios.fill(90);
  shape.spacings.fill(-5);
  const options = {
    faces: () => [{ metrics: font, family: name }],
    shapes: [shape],
  };
  let text = "",
    positions = [0],
    total = 0;
  function compare() {
    if (!text) return;
    const line = {
      runs: [{ text, charShapeId: 0, language: 0 }],
      segmentWidth: 0,
      charStart: 0,
    };
    const result = positionStaticLine(line, options);
    assert.deepEqual(result.positions, positions, name);
    total += result.glyphs.length;
    text = "";
    positions = [0];
  }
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
        glyphId: expected.readUInt16LE(pos + 12),
        advanceEm: expected.readUInt16LE(pos + 14) / em,
        leftBearingEm: expected.readInt16LE(pos + 16) / em,
      },
      name + " U+" + code.toString(16),
    );
    if (code !== 9) {
      text += String.fromCodePoint(code);
      positions.push(positions.at(-1) + expected.readDoubleLE(pos + 4));
      if (positions.length > 256) compare();
    }
    pos += 18;
  }
  assert.equal(pos, expected.length);
  compare();
  console.log(name, (pos - 2) / 18, "glyphs matched", total, "positions");
}
