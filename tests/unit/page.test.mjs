import { test } from "node:test";
import assert from "node:assert/strict";
import {
  PageDef,
  layoutPaperSize,
  pageAreas,
  pageLayout,
  parsePageDef,
  readHwpxText,
} from "../../packages/core/dist/index.js";
import { zipSync, strToU8 } from "fflate";
test("HWP duplex landscape swaps inner margins only on even nonzero pages", () => {
  const data = Buffer.alloc(40);
  for (const [i, n] of [
    7200, 14400, 400, 900, 200, 300, 100, 100, 50, 3,
  ].entries())
    data.writeUInt32LE(n, i * 4);
  const p = parsePageDef(data);
  assert.equal(p.binding, "DuplexSided");
  assert.deepEqual(layoutPaperSize(p), { width: 14400, height: 7200 });
  assert.deepEqual(pageAreas(p, 0), pageAreas(p, 1));
  assert.deepEqual(pageAreas(p, 1).body, {
    left: 450,
    right: 13500,
    top: 300,
    bottom: 6800,
  });
  assert.deepEqual(pageAreas(p, 2).body, {
    left: 900,
    right: 13950,
    top: 300,
    bottom: 6800,
  });
  assert.equal(pageLayout(p, 2, 96).body.x, 12);
});
test("unusable page dimensions and excessive margins recover independently", () => {
  const p = PageDef.a4Default();
  p.width = 0xffffffff;
  p.landscape = true;
  p.marginLeft = 0xffffffff;
  p.marginBottom = 0xffffffff;
  assert.deepEqual(layoutPaperSize(p), { width: 59528, height: 84188 });
  assert.deepEqual(pageAreas(p).body, {
    left: 2976,
    right: 56552,
    top: 4209,
    bottom: 79979,
  });
  assert.throws(() => pageLayout(p, 1, 0), RangeError);
  assert.throws(() => pageLayout(p, -1), RangeError);
  assert.deepEqual(parsePageDef(new Uint8Array()), PageDef.a4Default());
});
test("HWPX NARROWLY maps to landscape independently of binding bits (#1166)", () => {
  const bytes = zipSync({
    "Contents/content.hpf": strToU8("<package/>"),
    "Contents/header.xml": strToU8("<head/>"),
    "Contents/section0.xml": strToU8(
      '<sec><p><run><secPr><pagePr width="7200" height="14400" landscape="narrowly" gutterType="TOP_BOTTOM"><margin header="60" gutter="50"/></pagePr></secPr></run></p></sec>',
    ),
  });
  const p = readHwpxText(bytes).sections[0].pageDef;
  assert.deepEqual(
    [p.landscape, p.attr, p.binding, p.marginHeader, p.marginGutter],
    [true, 4, "TopFlip", 60, 50],
  );
  assert.equal(pageLayout(p).width, 192);
});
