import { test } from "node:test";
import assert from "node:assert/strict";
import {
  paragraphMarginHu,
  textRowMetrics,
} from "../../packages/core/dist/index.js";
test("Physical margins and signed character margins use different scales", () => {
  assert.equal(paragraphMarginHu(160, 1000), 80);
  assert.equal(paragraphMarginHu(161, 1000), 400);
  assert.equal(paragraphMarginHu(-159, 1200), -480);
});
test("Percent line spacing rounds magnitude to multiples of four", () => {
  const metrics = (lineSpacing) =>
    textRowMetrics(16, { lineSpacingType: "Percent", lineSpacing });
  assert.deepEqual(metrics(160), {
    height: 1200,
    baseline: 1020,
    spacing: 720,
  });
  assert.equal(metrics(99).spacing, -12);
  assert.throws(() => metrics(Infinity), /metrics/);
});

import {
  layoutReflowedTextPages,
  PageDef,
  CharShape,
  ParaShape,
  ParagraphRangeEditor,
  readFontMetrics,
  readDocumentText,
  renderTextPageSvg,
} from "../../packages/core/dist/index.js";
import { font } from "../fixtures/sfnt.mjs";
test("Edit, reflow across pages, undo and redo from immutable snapshots", () => {
  const face = { family: "Latin", metrics: readFontMetrics(font(4)) };
  const resolve = () => [face];
  const pageDef = Object.assign(new PageDef(), { width: 1440, height: 3000 });
  const shape = Object.assign(new CharShape(), { baseSize: 1200 });
  const style = Object.assign(new ParaShape(), {
    lineSpacing: 150,
    alignment: "Left",
  });
  const p = {
    text: "A",
    charOffsets: [0],
    charCount: 2,
    children: [],
    lines: [],
    breakFlags: 0,
    paraShapeId: 0,
    styleId: 0,
    charShapes: [{ startPos: 0, charShapeId: 0 }],
  };
  const model = {
    metadata: { charShapes: [shape], paraShapes: [style] },
    sections: [{ pageDef, paragraphs: [p] }],
  };
  const editor = new ParagraphRangeEditor([p]);
  const preview = () =>
    layoutReflowedTextPages(model, resolve, {
      section: 0,
      snapshot: () => editor.snapshot(),
    });
  const original = preview();
  editor.replaceSelection(["AAAA"]);
  const pages = preview();
  assert.deepEqual(
    pages.map((page) => page.lines.map((row) => row.start)),
    [[0, 2], [4]],
  );
  assert.deepEqual(
    pages.flatMap((page) => page.lines.map((row) => row.y)),
    [13.6, 37.6, 13.6],
  );
  assert.match(renderTextPageSvg(pages[1]), />A</);
  assert.equal(editor.snapshot()[0].needsReflow, true);
  assert.equal(p.text, "A");
  editor.undo();
  assert.deepEqual(preview(), original);
  editor.redo();
  assert.deepEqual(preview(), pages);
  editor.replaceSelection(["", "", ""]);
  assert.ok(
    preview().some((page) => page.lines.some((row) => !row.line.glyphs.length)),
  );
  p.tables = [{}];
  assert.throws(() => layoutReflowedTextPages(model, resolve), /object-free/);
});

import { flowTableFixture } from "../fixtures/flow-table.mjs";
test("Inline table preserves merged cell origins and rejects mixed or floating objects", () => {
  const model = readDocumentText(flowTableFixture());
  const p = model.sections[0].paragraphs[1];
  const table = p.tables[0];
  assert.deepEqual(
    table.cells.map((c) => c.verticalAlign),
    ["Center", "Bottom", "Top", "Top"],
  );
  const face = { family: "Latin", metrics: readFontMetrics(font(4)) };
  for (const row of [
    model.sections[0].paragraphs[0],
    ...p.children,
    model.sections[0].paragraphs[2],
  ]) {
    row.text = "A";
    row.charOffsets = [0];
    row.charCount = 2;
  }
  const preview = () => layoutReflowedTextPages(model, () => [face]);
  const [page] = preview();
  assert.deepEqual(
    page.lines.map((l) => l.cell),
    [undefined, 0, 1, 2, 3, undefined],
  );
  assert.deepEqual(
    page.lines.map((l) => Number(l.y.toFixed(2))),
    [145.88, 183.48, 273.48, 213.48, 253.48, 301.08],
  );
  table.treatAsChar = false;
  assert.throws(preview, /object-free/);
  table.treatAsChar = true;
  p.tables.push(table);
  assert.throws(preview, /object-free/);
});
