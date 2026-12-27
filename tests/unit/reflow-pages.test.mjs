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

import { justifyTextLine } from "../../packages/core/dist/renderer/layout/justification.js";
test("Justification moves carets and origins, preserving intrinsic widths and edge spaces", () => {
  function project(text, alignment, width, last = false) {
    const line = {
      glyphs: Array.from(text, (text, i) => ({ text, x: i * 10, advance: 10 })),
      positions: Array.from({ length: text.length + 1 }, (_, i) => i * 10),
      width: text.length * 10,
    };
    justifyTextLine(line, alignment, width, last);
    assert.deepEqual(
      line.glyphs.map((g) => g.x),
      line.positions.slice(0, -1),
    );
    assert.equal(line.width, line.positions.at(-1));
    assert.ok(line.glyphs.every((g) => g.advance === 10));
    return line.positions;
  }
  assert.deepEqual(project(" A B ", "Justify", 50), [0, 10, 20, 40, 50, 60]);
  assert.deepEqual(project("A B", "Justify", 50, true), [0, 10, 20, 30]);
  assert.deepEqual(project("ABC", "Justify", 40), [0, 15, 30, 40]);
  assert.deepEqual(project("ABC", "Split", 40, true), [0, 10, 20, 30]);
  assert.deepEqual(project("A B", "Distribute", 40, true), [0, 15, 30, 40]);
  assert.deepEqual(project("A B", "Justify", 26), [0, 9, 16, 26]);
  assert.deepEqual(project("   ", "Justify", 40), [0, 10, 20, 30]);
});

import { readFileSync } from "node:fs";
import { unzipSync, zipSync, strToU8, strFromU8 } from "fflate";
import { createTextHwpx } from "../../packages/core/dist/index.js";
test("Reflow preserves leading setup offsets and refuses objects, vertical sections and multiple columns", () => {
  const archive = unzipSync(
    createTextHwpx(["A"], readFileSync("tests/fixtures/text-preview.png")),
  );
  const key = "Contents/section0.xml";
  const xml = strFromU8(archive[key]);
  const face = { family: "Latin", metrics: readFontMetrics(font(4)) };
  function model(source) {
    return readDocumentText(zipSync({ ...archive, [key]: strToU8(source) }));
  }
  const input = model(xml);
  const p = input.sections[0].paragraphs[0];
  const before = structuredClone(p);
  const pages = layoutReflowedTextPages(input, () => [face]);
  assert.equal(pages[0].lines.length, 1);
  assert.equal(p.hasControls, true);
  assert.deepEqual(p.charOffsets, [16]);
  assert.deepEqual(structuredClone(p), before);
  for (const changed of [
    xml.replace('colCount="1"', 'colCount="2"'),
    xml.replace("HORIZONTAL", "VERTICAL"),
    xml.replace("</hp:t>", "</hp:t><hp:equation/>"),
    xml.replace("</hp:t>", "</hp:t><hp:ctrl><hp:bookmark/></hp:ctrl>"),
  ]) {
    assert.notEqual(changed, xml);
    assert.throws(
      () => layoutReflowedTextPages(model(changed), () => [face]),
      /object-free/,
    );
  }
});

test("Block tables repeat the leading merged header and keep each body cell exactly once", () => {
  const model = readDocumentText(flowTableFixture(50, true));
  const [before, host, after] = model.sections[0].paragraphs;
  const table = host.tables[0];
  assert.deepEqual(table.paragraphBlock, { align: "LEFT", x: 0, y: 0 });
  for (const row of [before, ...host.children, after]) {
    row.text = "A";
    row.charOffsets = [0];
    row.charCount = 2;
  }
  const face = { family: "Latin", metrics: readFontMetrics(font(4)) };
  const render = () => layoutReflowedTextPages(model, () => [face]);
  const pages = render();
  assert.equal(pages.length, 3);
  const ids = pages.flatMap((p) =>
    p.lines.map((l) => l.cell).filter((i) => i !== undefined),
  );
  assert.equal(ids.filter((i) => i === 0).length, 3);
  assert.deepEqual(
    ids.filter((i) => i !== 0),
    table.cells.slice(1).map((_, i) => i + 1),
  );
  assert.equal(pages[1].lines[0].y, pages[2].lines[1].y);
  assert.equal(pages[2].lines[0].paragraph, 2);
  assert.equal(table.cells[pages[1].lines.at(-1).cell].row, 41);
  table.repeatHeader = false;
  assert.equal(
    render()
      .flatMap((p) => p.lines)
      .filter((l) => l.cell === 0).length,
    1,
  );
  table.pageBreak = "None";
  assert.throws(render, /fragmentation/);
});
test("Negative offsets and page-relative objects do not enter paragraph block flow", () => {
  const files = unzipSync(flowTableFixture(3, true));
  const key = "Contents/section0.xml";
  const xml = new TextDecoder().decode(files[key]);
  for (const pos of [
    'vertRelTo="PAGE"',
    'vertRelTo="PARA" horzOffset="-50"',
    'vertRelTo="PARA" vertAlign="CENTER"',
  ]) {
    const data = zipSync({
      ...files,
      [key]: strToU8(xml.replace('vertRelTo="PARA"', pos)),
    });
    assert.equal(
      readDocumentText(data).sections[0].paragraphs[1].tables[0].paragraphBlock,
      undefined,
    );
  }
});

test("Positive offsets stay on the paragraph anchor", () => {
  const files = unzipSync(flowTableFixture(3, true));
  const key = "Contents/section0.xml";
  files[key] = strToU8(
    new TextDecoder()
      .decode(files[key])
      .replace(
        "<pos ",
        '<pos horzOffset="50" vertOffset="140" horzAlign="RIGHT" ',
      ),
  );
  const table = readDocumentText(zipSync(files)).sections[0].paragraphs[1]
    .tables[0];
  assert.deepEqual(table.paragraphBlock, { align: "RIGHT", x: 50, y: 140 });
});
