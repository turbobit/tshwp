import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import {
  readFontMetrics,
  CharShape,
  positionStaticLine,
  layoutOverflowWord,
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
  const alphabet = [];
  const measuredWidths = [];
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
    if (
      /^[A-Za-z0-9가-힣]$/u.test(String.fromCodePoint(code)) &&
      alphabet.length < 150
    ) {
      alphabet.push(String.fromCodePoint(code));
      measuredWidths.push(expected.readDoubleLE(pos + 4));
    }
    if (code !== 9) {
      text += String.fromCodePoint(code);
      positions.push(positions.at(-1) + expected.readDoubleLE(pos + 4));
      if (positions.length > 256) compare();
    }
    pos += 18;
  }
  assert.equal(pos, expected.length);
  compare();
  if (alphabet.length) {
    const word = alphabet.join("");
    const paragraph = {
      text: word,
      charOffsets: alphabet.map((_, i) => i),
      charShapes: [{ startPos: 0, charShapeId: 0 }],
      children: [],
      lines: [],
    };
    const cases = [];
    const outputs = [];
    for (const first of [500, 1200, 2400, 8000])
      for (const normal of [700, 1500, 4200]) {
        const rows = layoutOverflowWord(paragraph, options, first, normal);
        assert.equal(
          rows.flatMap((r) => r.line.glyphs.map((g) => g.text)).join(""),
          word,
        );
        cases.push([
          word,
          0,
          0,
          0,
          16,
          first,
          normal,
          true,
          measuredWidths,
          0,
          [],
        ]);
        outputs.push(rows.map((r) => [r.textStart, r.end]));
      }
    const results = execFileSync(
      "cargo",
      [
        "run",
        "--quiet",
        "--locked",
        "--manifest-path",
        "scripts/verification/native/Cargo.toml",
        "--",
        "--char-wrap",
      ],
      { input: JSON.stringify(cases), encoding: "utf8" },
    )
      .trim()
      .split(/\r?\n/);
    assert.equal(results.length, outputs.length);
    for (const [i, row] of results.entries()) {
      const [closed, last] = JSON.parse(row);
      assert.deepEqual(
        outputs[i],
        [
          ...closed.map(([start, end]) => [start, end]),
          [last, alphabet.length],
        ],
        name,
      );
    }
    console.log(
      name,
      "word layouts",
      results.length,
      "scalars",
      alphabet.length,
    );
  }
  console.log(name, (pos - 2) / 18, "glyphs matched", total, "positions");
}
