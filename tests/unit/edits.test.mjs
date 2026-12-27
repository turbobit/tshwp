import { test } from "node:test";
import assert from "node:assert/strict";
import {
  replaceParagraphText,
  readDocumentText,
  layoutStoredTextPages,
} from "../../packages/core/dist/index.js";
import { styledFixture } from "../fixtures/styled.mjs";
import { textPagesFixture } from "../fixtures/text-pages.mjs";
function plain() {
  return readDocumentText(styledFixture()).sections[0].paragraphs[0];
}
test("atomic replace uses scalar offsets and preserves the source and trailing style", () => {
  const p = plain(),
    original = structuredClone(p);
  const { paragraph, caret, insertedAt, deleted } = replaceParagraphText(
    p,
    1,
    3,
    "💡\t",
  );
  assert.equal(caret, 3);
  assert.equal(insertedAt, 1);
  assert.equal(deleted, 3);
  assert.equal(paragraph.text, "가💡\tCD끝");
  assert.deepEqual(paragraph.charOffsets, [0, 1, 3, 11, 12, 13]);
  assert.equal(paragraph.charShapes.at(-1).startPos, 11);
  assert.deepEqual(p, original);
  assert.equal(replaceParagraphText(p, 0, 0, "").paragraph, p);
});
test("edits invalidate existing page geometry and preserve line starts as metadata", () => {
  const d = readDocumentText(textPagesFixture());
  const p = d.sections[0].paragraphs[0];
  const next = replaceParagraphText(p, 0, 1, "새");
  assert.equal(next.paragraph.needsReflow, true);
  assert.equal(next.paragraph.lines[0].textStart, 0);
  d.sections[0].paragraphs[0] = next.paragraph;
  assert.throws(() => layoutStoredTextPages(d, () => []), /reflow/);
});
test("invalid ranges and unsupported anchors do not alter content", () => {
  const p = plain();
  for (const i of [-1, 0.5, Infinity, 8])
    assert.throws(() => replaceParagraphText(p, i, 1, ""), RangeError);
  assert.throws(() => replaceParagraphText(p, 1, 0, "\ud800"), RangeError);
  assert.throws(
    () => replaceParagraphText({ ...p, hasControls: true }, 1, 0, "abc"),
    /anchor/,
  );
  assert.equal(p.text, "가💡ABCD끝");
});
