import type { Paragraph } from "../../model/section.js";
import { replaceParagraphText } from "./paragraph.js";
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
    if (
      /[\r\ud800-\udfff]/u.test(source.text) ||
      source.text.includes("\u001e") ||
      source.text.includes("\u001f")
    )
      throw new Error("Source text requires control normalization");
    replaceParagraphText(source, 0, 0, "");
    this.#p = copy(source);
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
