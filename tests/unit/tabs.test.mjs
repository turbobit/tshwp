import { test } from "node:test";
import assert from "node:assert/strict";
import { zipSync, unzipSync, strToU8 } from "fflate";
import { emptyCellFixture } from "../fixtures/empty-cell.mjs";
import {
  parseTabDef,
  parseParagraphText,
  isUnspecifiedTab,
  readDocumentText,
  resolveTabStops,
  findNextTabStop,
} from "../../packages/core/dist/index.js";
test("binary tab records read only complete entries without allocating the declared count", () => {
  const bytes = new Uint8Array(23);
  const d = new DataView(bytes.buffer);
  d.setUint32(0, 3, true);
  d.setUint32(4, 0xffffffff, true);
  d.setUint32(8, 15000, true);
  bytes[12] = 1;
  bytes[13] = 3;
  const def = parseTabDef(bytes);
  assert.ok(def.autoTabLeft && def.autoTabRight);
  assert.deepEqual(resolveTabStops(def), [
    { position: 100, tabType: 1, fillType: 3 },
  ]);
  assert.deepEqual(parseTabDef(bytes.subarray(0, 15)).tabs, []);
});
test("HWPX case restores the odd low bit from default without replacing conflicting stops", () => {
  const zip = unzipSync(emptyCellFixture());
  zip["Contents/header.xml"] = strToU8(`<head secCnt="1"><tabProperties>
<tabPr id="0" autoTabRight="1"><switch><case required-namespace="HwpUnitChar"><tabItem unit="CHAR" pos="50" type="RIGHT" leader="SLIM_THICK"/><tabItem pos="9000" type="CENTER" leader="DASH"/></case><default><tabItem pos="101"/><tabItem pos="500"/></default></switch></tabPr>
<tabPr id="1"><switch><default><tabItem pos="7500" type="DECIMAL" leader="DOT"/></default></switch></tabPr>
<tabPr id="2"><switch><case required-namespace="HwpUnitChar"><tabItem pos="4294967295" leader="DOUBLE_SLIM"/></case></switch></tabPr>
</tabProperties><paraPr id="0" tabPrIDRef="1"/></head>`);
  const { tabDefs, paraShapes } = readDocumentText(zipSync(zip)).metadata;
  assert.equal(tabDefs[0].autoTabRight, true);
  assert.deepEqual(
    tabDefs[0].tabs.map((t) => [
      t.position,
      t.tabType,
      t.fillType,
      t.hwpxCasePositionChar,
    ]),
    [
      [101, 1, 9, true],
      [18000, 2, 3, false],
    ],
  );
  const stops = resolveTabStops(tabDefs[paraShapes[0].tabDefId]);
  assert.deepEqual(findNextTabStop(10, stops, 48, false, 100, 0), {
    position: 50,
    tabType: 3,
    fillType: 2,
  });
  assert.equal(tabDefs[2].tabs[0].position, 0xffffffff);
  assert.equal(tabDefs[2].tabs[0].fillType, 8);
});
test("inline tabs preserve ordinal, explicit zero and encoded type even across text elements", () => {
  const zip = unzipSync(emptyCellFixture());
  zip["Contents/section0.xml"] = strToU8(
    '<sec><p><run><t>가<tab/>A<tab type="0" leader="0" width="0"/></t><tab type="2" leader="3" width="17283"/><t>끝</t></run></p></sec>',
  );
  const p = readDocumentText(zipSync(zip)).sections[0].paragraphs[0];
  assert.equal(p.text, "가\tA\t\t끝");
  assert.deepEqual(p.charOffsets, [0, 1, 9, 10, 18, 26]);
  assert.deepEqual(p.tabExtended, [
    [0, 0, 0, 0, 0, 0, 9],
    [0, 0, 0, 32, 32, 32, 9],
    [17283, 0, 515, 0, 0, 0, 9],
  ]);
  assert.deepEqual(p.tabExtended.map(isUnspecifiedTab), [true, false, false]);
});
test("binary extension retains high width word and pads only missing words on truncation", () => {
  const words = [9, 1, 2, 0x201, 32, 32, 32, 9, 9, 55];
  const bytes = new Uint8Array(words.length * 2);
  const view = new DataView(bytes.buffer);
  for (const [i, n] of words.entries()) view.setUint16(i * 2, n, true);
  const p = parseParagraphText(bytes);
  assert.deepEqual(p.tabExtended, [
    [1, 2, 513, 32, 32, 32, 9],
    [55, 0, 0, 0, 0, 0, 0],
  ]);
  assert.equal(isUnspecifiedTab([0, 0, 256, 0, 0, 0, 9]), true);
});
