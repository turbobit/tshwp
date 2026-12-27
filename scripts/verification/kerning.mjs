import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import {
  readFontMetrics,
  CharShape,
  positionStaticLine,
  layoutStaticParagraph,
} from "../../packages/core/dist/index.js";
const { baselineCommit } = JSON.parse(
  readFileSync("docs/upstream.json", "utf8"),
);
for (const file of [
  "tests/fixtures/fonts/RHWPExactKerningSmoke.ttf",
  "ttfs/opensource/NotoSansKR-Regular.ttf",
]) {
  const bytes = execFileSync(
    "git",
    ["-C", "reference/rhwp", "show", baselineCommit + ":" + file],
    { maxBuffer: 16 * 1024 * 1024 },
  );
  const metrics = readFontMetrics(bytes);
  const chars = Array.from(
    "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz",
  ).filter((c) => metrics.glyph(c.codePointAt(0)));
  const texts = chars.flatMap((a) => chars.map((b) => a + b));
  const raw = execFileSync(
    "cargo",
    [
      "run",
      "--quiet",
      "--locked",
      "--manifest-path",
      "scripts/verification/native/Cargo.toml",
      "--",
      "--kerning",
    ],
    { encoding: "utf8", input: JSON.stringify([Array.from(bytes), texts]) },
  );
  const rows = raw
    .trim()
    .split(/\r?\n/)
    .map((row) => JSON.parse(row));
  assert.equal(rows.length, texts.length);
  let adjusted = 0,
    ligatures = 0;
  for (const [i, pair] of texts.entries()) {
    const [left, right] = Array.from(
      pair,
      (c) => metrics.glyph(c.codePointAt(0)).glyphId,
    );
    const delta = metrics.latinPairEm(left, right);
    if (rows[i].length === 1) {
      assert.equal(rows[i][0], Math.round(delta * metrics.unitsPerEm), pair);
      ligatures++;
    } else
      assert.deepEqual(
        [Math.round(delta * metrics.unitsPerEm), 0],
        rows[i],
        file + " " + pair,
      );
    if (delta !== 0) adjusted++;
  }
  assert.ok(adjusted > 0);
  const shape = new CharShape();
  shape.baseSize = 1200;
  const options = { shapes: [shape], faces: () => [{ family: file, metrics }] };
  const line = {
    charStart: 0,
    segmentWidth: 2000,
    runs: [{ text: "AV", charShapeId: 0, language: 1 }],
  };
  const base = positionStaticLine(line, options);
  shape.kerning = true;
  const kerned = positionStaticLine(line, options);
  const expected = (rows[texts.indexOf("AV")][0] * 16) / metrics.unitsPerEm;
  assert.ok(expected < 0);
  assert.ok(Math.abs(kerned.width - base.width - expected) < 1e-9);
  assert.ok(Math.abs(kerned.glyphs[1].x - base.glyphs[1].x - expected) < 1e-9);
  const paragraph = {
    text: "AV",
    charOffsets: [0, 1],
    charShapes: [{ startPos: 0, charShapeId: 0 }],
    children: [],
    lines: [],
  };
  const layout = (widthPx) =>
    layoutStaticParagraph(paragraph, options, {
      englishBreakUnit: 0,
      koreanBreakUnit: 1,
      widthPx,
    });
  assert.equal(layout(kerned.width + 0.01).length, 1);
  const split = layout(base.glyphs[0].advance);
  assert.equal(split.length, 2);
  assert.equal(split[1].line.glyphs[0].x, 0);
  assert.equal(split[0].line.width, base.glyphs[0].advance);
  console.log(
    file,
    "Latin pairs",
    texts.length,
    "adjusted",
    adjusted,
    "single glyph",
    ligatures,
  );
}
