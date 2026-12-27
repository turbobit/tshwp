import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync, readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { textPagesFixture } from "../../tests/fixtures/text-pages.mjs";
import {
  readDocumentText,
  layoutStoredTextPages,
  renderTextPageSvg,
  readFontMetrics,
} from "../../packages/core/dist/index.js";
import { createRequire } from "node:module";
const { SaxesParser } = createRequire(
  new URL("../../packages/core/package.json", import.meta.url),
)("saxes");
const { baselineCommit } = JSON.parse(
  readFileSync("docs/upstream.json", "utf8"),
);
const root = "artifacts/text-pages/";
mkdirSync(root, { recursive: true });
const input = textPagesFixture();
writeFileSync(root + "input.hwpx", input);
const family = "Noto Sans KR";
const font = execFileSync(
  "git",
  [
    "-C",
    "reference/rhwp",
    "show",
    baselineCommit + ":ttfs/opensource/NotoSansKR-Regular.ttf",
  ],
  { maxBuffer: 4 * 1024 * 1024 },
);
const metrics = readFontMetrics(font);
writeFileSync(root + "font.ttf", font);
const pages = layoutStoredTextPages(readDocumentText(input), () => [
  { family, metrics },
]);
const rust = JSON.parse(
  execFileSync("cargo", [
    "run",
    "--quiet",
    "--locked",
    "--manifest-path",
    "scripts/verification/native/Cargo.toml",
    "--",
    "--svg",
    root + "input.hwpx",
  ]),
);
function attributes(svg) {
  let dimensions;
  const glyphs = [];
  const parser = new SaxesParser();
  parser.on("opentag", ({ name, attributes: a }) => {
    if (name === "svg") dimensions = [Number(a.width), Number(a.height)];
    if (name === "text")
      glyphs.push({
        x: Number(a.x),
        y: Number(a.y),
        size: Number(a["font-size"]),
        color: a.fill,
        fit: a.textLength,
        adjust: a.lengthAdjust,
        text: "",
      });
  });
  parser.on("text", (text) => {
    if (glyphs.length && text.trim()) glyphs.at(-1).text += text;
  });
  parser.write(svg).close();
  return { dimensions, glyphs };
}
assert.equal(rust.length, 2);
assert.equal(pages.length, rust.length);
const report = [];
for (const [i, page] of pages.entries()) {
  const svg = renderTextPageSvg(page);
  writeFileSync(root + i + ".svg", svg);
  writeFileSync(root + i + ".rust.svg", rust[i]);
  const actual = attributes(svg),
    expected = attributes(rust[i]);
  assert.deepEqual(actual.dimensions, expected.dimensions);
  assert.ok(expected.glyphs.length > 0);
  assert.equal(actual.glyphs.length, expected.glyphs.length);
  let error = 0;
  for (const [j, g] of actual.glyphs.entries()) {
    const ref = expected.glyphs[j];
    assert.equal(g.text, ref.text);
    assert.equal(g.color, ref.color);
    assert.equal(g.fit, ref.fit);
    assert.equal(g.adjust, ref.adjust);
    assert.equal(g.size, ref.size);
    error = Math.max(error, Math.abs(g.x - ref.x), Math.abs(g.y - ref.y));
  }
  report.push({
    page: i + 1,
    glyphs: actual.glyphs.length,
    maxPositionErrorPx: error,
  });
  assert.ok(error <= 1e-9, JSON.stringify(report));
}
writeFileSync(
  root + "summary.json",
  JSON.stringify(
    {
      baselineCommit,
      inputSha256: createHash("sha256").update(input).digest("hex"),
      fontSha256: createHash("sha256").update(font).digest("hex"),
      family,
      report,
    },
    null,
    2,
  ),
);
console.log(report);
writeFileSync(root + "pages.json", JSON.stringify(pages));
