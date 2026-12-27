import type { Paragraph } from "../../model/section.js";
import {
  replaceParagraphText,
  splitParagraph,
  mergeParagraphs,
} from "./paragraph.js";
function copy(p: Paragraph): Paragraph {
  const result = {
    ...p,
    charOffsets: p.charOffsets.slice(),
    lines: p.lines.map((l) => ({ ...l })),
    charShapes: p.charShapes.map((s) => ({ ...s })),
    children: [],
  };
  if (result.tabExtended)
    result.tabExtended = result.tabExtended.map((e) => [...e]);
  if (result.columns) result.columns = [];
  if (result.tables) result.tables = [];
  if (result.pictures) result.pictures = [];
  if (result.overlaps) result.overlaps = [];
  return result;
}
function checkedCopy(source: Paragraph) {
  if (
    /[\r\ud800-\udfff]/u.test(source.text) ||
    source.text.includes("\u001e") ||
    source.text.includes("\u001f")
  )
    throw new Error("Source text requires control normalization");
  replaceParagraphText(source, 0, 0, "");
  return copy(source);
}
function metadata(p: Paragraph) {
  const { text, charOffsets, ...rest } = p;
  return rest;
}
interface Change {
  start: number;
  removed: string;
  inserted: string;
  deleted: number;
  before: ReturnType<typeof metadata>;
  after: ReturnType<typeof metadata>;
  anchor: number;
  focus: number;
  caret: number;
}
/** Independent plain paragraph session. Offsets and selection endpoints are scalar indices. */
export class ParagraphEditor {
  #p: Paragraph;
  #past: Change[] = [];
  #future: Change[] = [];
  #anchor = 0;
  #focus = 0;
  constructor(source: Paragraph) {
    this.#p = checkedCopy(source);
  }
  get text() {
    return this.#p.text;
  }
  get selection() {
    return { anchor: this.#anchor, focus: this.#focus };
  }
  get canUndo() {
    return this.#past.length > 0;
  }
  get canRedo() {
    return this.#future.length > 0;
  }
  snapshot() {
    return copy(this.#p);
  }
  select(anchor: number, focus = anchor) {
    for (const n of [anchor, focus])
      if (!Number.isSafeInteger(n) || n < 0 || n > this.#p.charOffsets.length)
        throw new RangeError("Invalid selection");
    this.#anchor = anchor;
    this.#focus = focus;
  }
  replaceSelection(text: string) {
    const { anchor, focus } = this.selection;
    const start = Math.min(anchor, focus),
      end = Math.max(anchor, focus);
    const source = this.#p;
    const { paragraph, caret, deleted } = replaceParagraphText(
      source,
      start,
      end - start,
      text,
    );
    if (source === paragraph) return;
    const removed = deleted
      ? Array.from(source.text).slice(start, end).join("")
      : "";
    this.#past.push({
      start,
      removed,
      inserted: text,
      deleted,
      before: metadata(source),
      after: metadata(paragraph),
      anchor,
      focus,
      caret,
    });
    this.#future.length = 0;
    this.#p = paragraph;
    this.select(caret);
  }
  undo() {
    return this.#move(true);
  }
  redo() {
    return this.#move(false);
  }
  clearHistory() {
    this.#past.length = 0;
    this.#future.length = 0;
  }
  #move(back: boolean) {
    const from = back ? this.#past : this.#future,
      to = back ? this.#future : this.#past;
    const change = from.at(-1);
    if (!change) return false;
    const { start, removed, inserted, deleted, caret } = change;
    const { paragraph } = replaceParagraphText(
      this.#p,
      start,
      back ? caret - start : deleted,
      back ? removed : inserted,
    );
    this.#p = {
      ...(back ? change.before : change.after),
      text: paragraph.text,
      charOffsets: paragraph.charOffsets,
    };
    this.select(back ? change.anchor : caret, back ? change.focus : caret);
    from.pop();
    to.push(change);
    return true;
  }
}

export interface TextPoint {
  paragraph: number;
  offset: number;
}
interface RangeChange {
  start: number;
  before: Paragraph[];
  after: Paragraph[];
  anchor: TextPoint;
  focus: TextPoint;
  caret: TextPoint;
}

/** Contiguous plain paragraphs. Each inserted array boundary is an Enter,
 * while a newline within a row is a soft break. */
export class ParagraphRangeEditor {
  #rows: Paragraph[];
  #anchor: TextPoint = { paragraph: 0, offset: 0 };
  #focus: TextPoint = this.#anchor;
  #past: RangeChange[] = [];
  #future: RangeChange[] = [];
  constructor(rows: readonly Paragraph[]) {
    if (!rows.length) throw new RangeError("Expected a paragraph");
    this.#rows = rows.map(checkedCopy);
  }
  snapshot() {
    return this.#rows.map(copy);
  }
  get selection() {
    return { anchor: { ...this.#anchor }, focus: { ...this.#focus } };
  }
  get canUndo() {
    return this.#past.length > 0;
  }
  get canRedo() {
    return this.#future.length > 0;
  }
  clearHistory() {
    this.#past.length = 0;
    this.#future.length = 0;
  }
  select(anchor: TextPoint, focus = anchor) {
    for (const { paragraph, offset } of [anchor, focus]) {
      const row = this.#rows[paragraph];
      if (
        !Number.isSafeInteger(paragraph) ||
        !row ||
        !Number.isSafeInteger(offset) ||
        offset < 0 ||
        offset > row.charOffsets.length
      )
        throw new RangeError("Invalid paragraph selection");
    }
    this.#anchor = { ...anchor };
    this.#focus = { ...focus };
  }
  replaceSelection(input: readonly string[]) {
    const { anchor, focus } = this.selection;
    const reverse =
      anchor.paragraph > focus.paragraph ||
      (anchor.paragraph === focus.paragraph && anchor.offset > focus.offset);
    const start = reverse ? focus : anchor,
      end = reverse ? anchor : focus;
    const before = this.#rows.slice(start.paragraph, end.paragraph + 1);
    const first = before[0],
      last = before.at(-1);
    if (!first || !last) throw new RangeError("Invalid selection");
    const same = before.length === 1;
    let base = first;
    if (!same) {
      const left = replaceParagraphText(
        first,
        start.offset,
        first.charOffsets.length - start.offset,
        "",
      ).paragraph;
      const right = replaceParagraphText(last, 0, end.offset, "").paragraph;
      base = mergeParagraphs(left, right).paragraph;
    }
    const removed = same ? end.offset - start.offset : 0;
    const after: Paragraph[] = [];
    let offset: number;
    if (input.length <= 1) {
      const change = replaceParagraphText(
        base,
        start.offset,
        removed,
        input[0] ?? "",
      );
      if (same && change.paragraph === first) return;
      after.push(change.paragraph);
      offset = change.caret;
    } else {
      const row = replaceParagraphText(
        base,
        start.offset,
        removed,
        "",
      ).paragraph;
      const [head, tail] = splitParagraph(row, start.offset);
      after.push(
        replaceParagraphText(head, start.offset, 0, input[0] ?? "").paragraph,
      );
      if (input.length > 2) {
        const [blank] = splitParagraph(tail, 0);
        for (let i = 1; i < input.length - 1; i++)
          after.push(
            replaceParagraphText(blank, 0, 0, input[i] ?? "").paragraph,
          );
      }
      const change = replaceParagraphText(tail, 0, 0, input.at(-1) ?? "");
      after.push(change.paragraph);
      offset = change.caret;
    }
    const caret = { paragraph: start.paragraph + after.length - 1, offset };
    const change = {
      start: start.paragraph,
      before,
      after,
      anchor,
      focus,
      caret,
    };
    this.#apply(change, false);
    this.#past.push(change);
    this.#future.length = 0;
  }
  undo() {
    return this.#move(true);
  }
  redo() {
    return this.#move(false);
  }
  #move(back: boolean) {
    const from = back ? this.#past : this.#future,
      to = back ? this.#future : this.#past;
    const change = from.at(-1);
    if (!change) return false;
    this.#apply(change, back);
    from.pop();
    to.push(change);
    return true;
  }
  #apply(change: RangeChange, back: boolean) {
    const { start, before, after, anchor, focus, caret } = change;
    const rows = back ? before : after;
    const count = back ? after.length : before.length;
    if (count === rows.length) {
      for (const [i, row] of rows.entries()) this.#rows[start + i] = row;
    } else
      this.#rows = this.#rows
        .slice(0, start)
        .concat(rows, this.#rows.slice(start + count));
    this.#anchor = back ? anchor : caret;
    this.#focus = back ? focus : caret;
  }
}
