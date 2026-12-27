import { test } from "node:test";
import assert from "node:assert/strict";
import {
  CharShape,
  PageDef,
  layoutStoredTextPages,
  renderTextPageSvg,
  readFontMetrics,
} from "../../packages/core/dist/index.js";
import { font } from "../fixtures/sfnt.mjs";
function model() {
  const c = new CharShape();
  c.baseSize = 1200;
  c.textColor = 0x563412;
  const paragraphs = [0, 1800, 0].map((verticalPos) => ({
    text: "A",
    charOffsets: [0],
    charShapes: [{ startPos: 0, charShapeId: 0 }],
    children: [],
    breakFlags: 0,
    lines: [
      {
        textStart: 0,
        verticalPos,
        lineHeight: 1200,
        textHeight: 1200,
        baselineDistance: 960,
        lineSpacing: 600,
        columnStart: 0,
        segmentWidth: 2400,
        tag: 0,
      },
    ],
  }));
  return {
    sections: [{ paragraphs, pageDef: PageDef.a4Default() }],
    metadata: { charShapes: [c], paraShapes: [], tabDefs: [] },
  };
}
const faces = () => [
  { family: 'a" onload="bad', metrics: readFontMetrics(font(4)) },
];
test("stored vertical resets and explicit breaks start a fresh page", () => {
  const input = model();
  const pages = layoutStoredTextPages(input, faces);
  assert.deepEqual(
    pages.map((p) => p.lines.length),
    [2, 1],
  );
  assert.equal(pages[0].lines[0].y, pages[1].lines[0].y);
  input.sections[0].paragraphs[1].breakFlags = 4;
  assert.equal(layoutStoredTextPages(input, faces).length, 3);
  input.sections[0].paragraphs[1].lines = [];
  assert.throws(() => layoutStoredTextPages(input, faces), /reflow/);
});
test("SVG escapes untrusted text and rejects nonfinite geometry", () => {
  const [page] = layoutStoredTextPages(model(), faces);
  const glyph = page.lines[0].line.glyphs[0];
  glyph.text = "<script>&";
  const svg = renderTextPageSvg(page);
  assert.ok(svg.includes("&lt;script&gt;&amp;"));
  assert.ok(!svg.includes(' onload="'));
  assert.ok(svg.includes('fill="#123456"'));
  glyph.x = Infinity;
  assert.throws(() => renderTextPageSvg(page), RangeError);
});

test("SVG fits the nominal advance before applying the horizontal ratio", () => {
  const [page] = layoutStoredTextPages(model(), faces);
  const glyph = page.lines[0].line.glyphs[0];
  glyph.ratio = 0.75;
  glyph.advance = 7.12345;
  assert.match(
    renderTextPageSvg(page),
    /textLength="9\.4979" lengthAdjust="spacingAndGlyphs"/,
  );
  glyph.text = "한";
  page.lines.length = 1;
  assert.doesNotMatch(renderTextPageSvg(page), /textLength/);
});
