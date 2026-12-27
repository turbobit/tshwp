import { test } from "node:test";
import assert from "node:assert/strict";
import {
  splitParagraph,
  mergeParagraphs,
  replaceParagraphText,
  ParagraphEditor,
  ParagraphRangeEditor,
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
test("undo restores a backward selection, original style and line validity", () => {
  const p = plain(),
    editor = new ParagraphEditor(p);
  editor.select(5, 1);
  editor.replaceSelection("새💡");
  assert.equal(editor.text, "가새💡D끝");
  assert.deepEqual(editor.selection, { anchor: 3, focus: 3 });
  const edited = editor.snapshot();
  assert.ok(editor.undo());
  assert.deepEqual(editor.snapshot(), p);
  assert.deepEqual(editor.selection, { anchor: 5, focus: 1 });
  assert.equal(editor.undo(), false);
  assert.ok(editor.redo());
  assert.deepEqual(editor.snapshot(), edited);
  assert.equal(editor.redo(), false);
  editor.clearHistory();
  assert.equal(editor.canUndo, false);
});
test("failed commands and no-ops retain redo; a new edit drops the branch", () => {
  const p = plain(),
    editor = new ParagraphEditor(p);
  p.charOffsets.length = 0;
  editor.snapshot().charShapes.length = 0;
  editor.replaceSelection("첫");
  editor.undo();
  assert.throws(() => editor.select(-1, 1), RangeError);
  assert.throws(() => editor.replaceSelection("\ud800"), RangeError);
  editor.replaceSelection("");
  assert.ok(editor.canRedo);
  editor.replaceSelection("둘");
  assert.equal(editor.canRedo, false);
  assert.deepEqual(
    editor.snapshot().charShapes,
    plain().charShapes.map((s) => ({
      ...s,
      startPos: s.startPos ? s.startPos + 1 : 0,
    })),
  );
});
test("long edits do not impose a character count limit and undo cleanly", () => {
  const p = plain(),
    editor = new ParagraphEditor(p);
  editor.select(0, p.charOffsets.length);
  editor.replaceSelection("한💡".repeat(60000));
  assert.equal(editor.selection.focus, 120000);
  assert.ok(editor.undo());
  assert.deepEqual(editor.snapshot(), p);
  assert.throws(
    () => new ParagraphEditor({ ...p, text: "\r" + p.text.slice(1) }),
    /normalization/,
  );
});

test("split preserves the first vertical position and resets the following break", () => {
  const p = plain();
  p.breakFlags = 4;
  p.lines[0] = {
    ...p.lines[0],
    verticalPos: 1234,
    lineHeight: 900,
    columnStart: 75,
  };
  const original = structuredClone(p);
  const [a, b] = splitParagraph(p, 3);
  assert.deepEqual(
    [
      a.breakFlags,
      b.breakFlags,
      a.lines[0].verticalPos,
      b.lines[0].verticalPos,
    ],
    [4, 0, 1234, 0],
  );
  assert.ok(a.needsReflow && b.needsReflow);
  assert.equal(a.lines[0].columnStart, 0);
  const merged = mergeParagraphs(a, b);
  assert.equal(merged.caret, 3);
  assert.equal(merged.paragraph.text, p.text);
  assert.deepEqual(merged.paragraph.charOffsets, p.charOffsets);
  assert.deepEqual(p, original);
  assert.throws(() => splitParagraph(p, -1), RangeError);
  assert.throws(
    () => mergeParagraphs(a, { ...b, hasControls: true }),
    /anchored/,
  );
});

test("merging an empty trailing paragraph adds no terminal style", () => {
  const [head, tail] = splitParagraph(plain(), plain().charOffsets.length);
  assert.equal(mergeParagraphs(head, tail).paragraph, head);
});

test("range replacement across paragraphs is atomic and restores reversed selection", () => {
  const p = plain();
  const editor = new ParagraphRangeEditor([p, p, p, p]);
  const anchor = { paragraph: 2, offset: 2 },
    focus = { paragraph: 0, offset: 1 };
  editor.select(anchor, focus);
  assert.throws(
    () => editor.replaceSelection(["글", "\ud800", "뒤"]),
    RangeError,
  );
  assert.equal(editor.canUndo, false);
  assert.deepEqual(editor.snapshot(), [p, p, p, p]);
  editor.replaceSelection(["문", "단\n둘", "😀"]);
  assert.deepEqual(
    editor.snapshot().map((row) => row.text),
    ["가문", "단\n둘", "😀ABCD끝", p.text],
  );
  assert.deepEqual(editor.selection.focus, { paragraph: 2, offset: 1 });
  assert.ok(editor.undo());
  assert.deepEqual(editor.selection, { anchor, focus });
  assert.ok(editor.redo());
  assert.ok(editor.undo());
  editor.replaceSelection([]);
  assert.equal(editor.canRedo, false);
  assert.equal(editor.snapshot().length, 2);
  editor.clearHistory();
  assert.equal(editor.undo(), false);
  assert.throws(() => editor.select({ paragraph: -1, offset: 0 }), RangeError);
});
