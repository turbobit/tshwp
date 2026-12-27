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

test("Stored line widths drive distribution and final line alignment", () => {
  const input = model();
  const p = input.sections[0].paragraphs[0];
  p.text = "AAAA";
  p.charOffsets = [0, 1, 2, 3];
  p.paraShapeId = 0;
  p.lines.push({ ...p.lines[0], textStart: 2, verticalPos: 1800 });
  const space = font(4);
  space.writeUInt16BE(32, 194 + 14);
  space.writeUInt16BE(32, 194 + 18);
  const resolve = () => [
    ...faces(),
    { family: "Space", metrics: readFontMetrics(space) },
  ];
  const read = (alignment) => {
    input.metadata.paraShapes = [{ alignment }];
    return layoutStoredTextPages(input, resolve)[0].lines;
  };
  const left = read("Left");
  const justify = read("Justify");
  assert.equal(justify[0].line.width, 32);
  assert.ok(justify[0].line.positions[1] > left[0].line.positions[1]);
  assert.deepEqual(justify[1], left[1]);
  // Split only expands inter-word spaces. A single word stays intrinsic.
  assert.deepEqual(read("Split")[1], left[1]);
  p.text = "AAA A";
  p.charOffsets.push(4);
  for (const mode of ["Split", "Distribute"]) {
    const last = read(mode)[1].line;
    assert.equal(last.width, 32);
    assert.equal(last.positions[1], last.glyphs[1].x);
  }
  p.lines[1].textStart = 4;
  const single = read("Distribute")[1];
  assert.equal(single.x, left[1].x + (32 - single.line.width) / 2);
});
