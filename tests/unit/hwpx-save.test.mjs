import { readFileSync } from "node:fs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { unzipSync, strFromU8, zipSync, strToU8 } from "fflate";
import {
  createTextHwpx,
  replaceHwpxParagraphs,
  readDocumentText,
} from "../../packages/core/dist/index.js";
test("new HWPX stores the first mimetype entry and reopens with Unicode paragraphs intact", () => {
  const rows = ["  한글 A💡", "", '<hp:t> & "문자" \t끝\n두 줄', " "];
  const png = readFileSync("tests/fixtures/text-preview.png");
  const data = createTextHwpx(rows, png);
  assert.deepEqual(data, createTextHwpx(rows, png));
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  assert.equal(view.getUint16(8, true), 0);
  assert.equal(view.getUint16(28, true), 0);
  assert.equal(strFromU8(data.subarray(30, 38)), "mimetype");
  const zip = unzipSync(data);
  assert.deepEqual(Buffer.from(zip["Preview/PrvImage.png"]), png);
  assert.equal(strFromU8(zip.mimetype), "application/hwp+zip");
  assert.equal(strFromU8(zip["Preview/PrvText.txt"]), rows.join("\r\n"));
  const d = readDocumentText(data);
  assert.deepEqual(
    d.sections[0].paragraphs.map((p) => p.text),
    rows,
  );
  assert.equal(d.sections[0].pageDef.landscape, false);
  assert.equal(d.metadata.charShapes[0].baseSize, 1200);
});
test("invalid XML text cannot be saved silently", () => {
  const preview = readFileSync("tests/fixtures/blank-preview.png");
  assert.throws(() => createTextHwpx([], new Uint8Array()), /PNG/);
  for (const t of ["\r", "\0", "\ud800", "\uffff"])
    assert.throws(() => createTextHwpx([t], preview), RangeError);
  assert.equal(
    readDocumentText(createTextHwpx([], preview)).sections[0].paragraphs[0]
      .text,
    "",
  );
});

import { textPagesFixture } from "../fixtures/text-pages.mjs";
const path = "Contents/section0.xml";
const edit = {
  section: 0,
  paragraph: 0,
  before: "한글 A1",
  after: " & <새> 😀\n가\t나",
};
test("Existing HWPX keeps styles, assets, extension bytes and other paragraph geometry", () => {
  const files = unzipSync(textPagesFixture());
  files["BinData/그림.png"] = Uint8Array.of(9, 8, 7, 6);
  files["Contents/extension.xml"] = strToU8("<custom>opaque</custom>");
  const xml = strFromU8(files[path])
    .replace("<sec>", "<sec><!--😀-->")
    .replace("한글 A1", "한글 &#65;1");
  files[path] = strToU8(xml);
  const input = zipSync(files);
  const out = replaceHwpxParagraphs(input, [edit]);
  const result = unzipSync(out);
  for (const name of Object.keys(files))
    if (name !== path) assert.deepEqual(result[name], files[name]);
  assert.equal(
    strFromU8(result[path]),
    xml
      .replace(
        "한글 &#65;1",
        ' &amp; &lt;새&gt; 😀<lineBreak/>가<tab width="0" leader="0" type="1"/>나',
      )
      .replace(/<linesegarray>.*?<\/linesegarray>/, ""),
  );
  const rows = readDocumentText(out).sections[0].paragraphs;
  assert.equal(rows[0].text, edit.after);
  assert.equal(rows[0].lines.length, 0);
  assert.equal(rows[1].lines.length, 1);
  assert.equal(
    readDocumentText(input).sections[0].paragraphs[0].text,
    edit.before,
  );
});
test("HWPX saves reject stale edits and destructive changes, no-op is an owned copy", () => {
  const bytes = textPagesFixture();
  const copy = replaceHwpxParagraphs(bytes, [{ ...edit, after: edit.before }]);
  assert.deepEqual(copy, bytes);
  assert.notEqual(copy.buffer, bytes.buffer);
  for (const change of [
    { paragraph: -1 },
    { section: 1 },
    { paragraph: 20 },
    { before: "stale" },
    { after: "\0" },
  ]) {
    assert.throws(() => replaceHwpxParagraphs(bytes, [{ ...edit, ...change }]));
  }
  assert.throws(() => replaceHwpxParagraphs(bytes, [edit, edit]), /Duplicate/);
  for (const split of [
    "한글 </t><t>A1",
    "한글 </t></run><run><t>A1",
    "한글 <!--comment-->A1",
  ]) {
    const files = unzipSync(bytes);
    files[path] = strToU8(strFromU8(files[path]).replace(edit.before, split));
    assert.throws(
      () => replaceHwpxParagraphs(zipSync(files), [edit]),
      /preserve/,
    );
  }
});
test("Preview and multiple changed paragraphs are committed together", () => {
  const blank = readFileSync("tests/fixtures/blank-preview.png");
  const preview = readFileSync("tests/fixtures/text-preview.png");
  const bytes = createTextHwpx([edit.before, "다음"], blank);
  assert.throws(() => replaceHwpxParagraphs(bytes, [edit]), /PNG/);
  const result = replaceHwpxParagraphs(
    bytes,
    [edit, { section: 0, paragraph: 1, before: "다음", after: "끝" }],
    preview,
  );
  const files = unzipSync(result);
  assert.equal(strFromU8(files["Preview/PrvText.txt"]), edit.after + "\r\n끝");
  assert.deepEqual(Buffer.from(files["Preview/PrvImage.png"]), preview);
  assert.deepEqual(
    readDocumentText(result).sections[0].paragraphs.map((p) => p.text),
    [edit.after, "끝"],
  );
});

test("An empty self-closing text run keeps its qualified name and attributes", () => {
  const files = unzipSync(textPagesFixture());
  files[path] = strToU8(
    '<sec xmlns:x="urn:text"><p><run><x:t flag="unchanged" /></run></p></sec>',
  );
  const out = replaceHwpxParagraphs(zipSync(files), [
    { section: 0, paragraph: 0, before: "", after: "가\n나" },
  ]);
  assert.match(
    strFromU8(unzipSync(out)[path]),
    /<x:t flag="unchanged" >가<x:lineBreak\/>나<\/x:t>/,
  );
});

test("Mixed formatting preserves adjacent XML and rejects ambiguous style boundaries", () => {
  const files = unzipSync(textPagesFixture());
  const xml =
    '<sec><p><run charPrIDRef="0"><t>&#65;💡<tab/></t></run><run charPrIDRef="1"><t>글&amp;자</t><t>끝</t></run></p></sec>';
  files[path] = strToU8(xml);
  const input = zipSync(files);
  const before = "A💡\t글&자끝";
  const save = (after) =>
    strFromU8(
      unzipSync(replaceHwpxParagraphs(input, [{ ...edit, before, after }]))[
        path
      ],
    );
  assert.equal(
    save("A💡\t수정<문자끝"),
    xml.replace("글&amp;자", "수정&lt;문자"),
  );
  assert.equal(save("A💡\t끝"), xml.replace("글&amp;자", ""));
  assert.equal(save("A💡\t글&자마침"), xml.replace("끝", "마침"));
  for (const after of ["A💡\t글&자!끝", "A💡\t글&자끝끝", "A💡바꿈끝"])
    assert.throws(() => save(after), /preserve/);
});

test("Retain inline tab metrics and qualified break markup inside an edited run", () => {
  const files = unzipSync(textPagesFixture());
  const tab = '<h:tab width="1730" type="2" leader="4"/>';
  const br = '<h:lineBreak data="keep"/>';
  const xml =
    '<sec xmlns:h="urn:example"><p><run><h:t>앞' +
    tab +
    "중간" +
    br +
    "끝</h:t></run></p></sec>";
  files[path] = strToU8(xml);
  const bytes = zipSync(files);
  const save = (after) =>
    replaceHwpxParagraphs(bytes, [{ ...edit, before: "앞\t중간\n끝", after }]);
  const out = save("첫째\t수정한 글\n마침");
  assert.equal(
    strFromU8(unzipSync(out)[path]),
    xml
      .replace("앞", "첫째")
      .replace("중간", "수정한 글")
      .replace("끝", "마침"),
  );
  const tabs = (input) =>
    readDocumentText(input).sections[0].paragraphs[0].tabExtended;
  assert.deepEqual(tabs(out), tabs(bytes));
  const extra = save("앞\t가\t나\n끝");
  assert.deepEqual(tabs(extra)[0], tabs(bytes)[0]);
  assert.equal(tabs(extra).length, 2);
  assert.ok(strFromU8(unzipSync(extra)[path]).includes(br));
  const repeated = save("앞\t중간\n끝앞\t중간\n끝");
  assert.deepEqual(
    tabs(repeated).map((tab) => tab[0]),
    [1730, 0],
  );
});
