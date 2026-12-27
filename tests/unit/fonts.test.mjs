import { test } from "node:test";
import assert from "node:assert/strict";
import {
  declaredFont,
  detectLangCategory,
  readHwpxText,
} from "../../packages/core/dist/index.js";
import { zipSync, strToU8 } from "fflate";
test("HWP language groups cover punctuation, araea and supplementary ideographs", () => {
  assert.deepEqual(
    Array.from("한a·“㈜漢𠀀カαⅠㆍ", detectLangCategory),
    [0, 1, 1, 1, 5, 2, 2, 3, 5, 5, 6],
  );
  for (const value of ["", "AB", "\ud800"])
    assert.throws(() => detectLangCategory(value), RangeError);
});
test("declared fonts follow language group order and preserve fallback information", () => {
  const input = zipSync({
    "Contents/content.hpf": strToU8("<package/>"),
    "Contents/header.xml": strToU8(
      '<head><fontface lang="HANGUL"><font face="굴림" type="TTF"><typeInfo familyType="FCAT_GOTHIC" weight="7"/></font><font face="한컴바탕" type="HFT" isEmbedded="1" binaryItemIDRef="f"><typeInfo familyType="FCAT_MYUNGJO"/><substFont face="대체" type="TTF"/></font></fontface><fontface lang="LATIN"><font face="Roman" type="TTF"/></fontface><charPr id="0"><fontRef hangul="1" latin="0"/></charPr></head>',
    ),
    "Contents/section0.xml": strToU8("<sec><p><run><t>한A</t></run></p></sec>"),
  });
  const { fontFaces, charShapes } = readHwpxText(input).metadata;
  const ko = declaredFont(fontFaces, charShapes[0], detectLangCategory("한"));
  assert.equal(ko.name, "한컴바탕");
  assert.equal(ko.substFont.face, "대체");
  assert.deepEqual(
    [
      ko.defaultName,
      ko.altType,
      ko.isEmbedded,
      ko.binItemIdRef,
      ko.typeInfo[1],
    ],
    ["Haansoft Batang", 2, true, "f", 0],
  );
  assert.deepEqual([...fontFaces[0][0].typeInfo].slice(0, 3), [2, 11, 7]);
  assert.equal(declaredFont(fontFaces, charShapes[0], 1).name, "Roman");
  assert.equal(declaredFont(fontFaces, charShapes[0], 2), undefined);
});
test("punctuation and variation selectors retain the prior language across shape changes", async () => {
  const { fontRuns } = await import("../../packages/core/dist/index.js");
  const text = "A 한! 漢\u{e0100}x";
  const p = {
    text,
    charOffsets: [0, 1, 2, 3, 4, 5, 6, 8],
    charShapes: [
      { startPos: 0, charShapeId: 0 },
      { startPos: 1, charShapeId: 1 },
    ],
  };
  const result = fontRuns(p, (id) => id === 1).map((r) => [
    text.slice(r.start, r.end),
    r.language,
  ]);
  assert.deepEqual(result, [
    ["A", 1],
    [" ", 1],
    ["한", 0],
    ["!", 1],
    [" ", 0],
    ["漢\u{e0100}", 2],
    ["x", 1],
  ]);
});
