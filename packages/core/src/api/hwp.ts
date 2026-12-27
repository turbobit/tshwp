import { readDocumentText } from "./text.js";
import type { Paragraph, TextSection } from "../model/section.js";

function uint(value: number) {
  if (!Number.isInteger(value) || value < 0 || value > 0xffffffff)
    throw new RangeError("Expected unsigned 32-bit integer");
  return value;
}
function indexed<T>(items: T[], index: number, label: string): T {
  const item = items[uint(index)];
  if (!item)
    throw new RangeError(
      `렌더링 오류: ${label} 인덱스 ${index} 범위 초과 (총 ${items.length}개)`,
    );
  return item;
}

import {
  layoutStoredTextPages,
  type TextPage,
} from "../renderer/layout/text-pages.js";
import { layoutReflowedTextPages } from "../renderer/layout/reflow-pages.js";
import type { FaceResolver } from "../renderer/layout/static-line.js";
import { renderTextPageSvg } from "../renderer/text-paint.js";

/** Explicit opt-in to text projection. Embedded graphic objects are not rendered. */
export interface TextPageOptions {
  readonly layout: "stored" | "reflow";
  readonly faces: FaceResolver;
}

/** Read-only subset of the rhwp HwpDocument contract for HWP5 and HWPX. */
export class HwpDocument {
  #model: ReturnType<typeof readDocumentText> | undefined;
  #options: TextPageOptions | undefined;
  #pages: TextPage[] | undefined;
  #composing = false;
  constructor(bytes: Uint8Array, options?: TextPageOptions) {
    if (options !== undefined) {
      if (
        !options ||
        typeof options.faces !== "function" ||
        (options.layout !== "stored" && options.layout !== "reflow")
      )
        throw new TypeError("Expected a text layout mode and font resolver");
      this.#options = { layout: options.layout, faces: options.faces };
    }
    this.#model = readDocumentText(bytes);
  }
  free() {
    this.#model = undefined;
    this.#pages = undefined;
    this.#options = undefined;
  }
  #textPages() {
    const model = this.#open();
    if (this.#pages) return this.#pages;
    if (!this.#options)
      throw new Error("Page rendering requires TextPageOptions");
    if (this.#composing) throw new Error("Recursive text layout");
    this.#composing = true;
    try {
      const { layout, faces } = this.#options;
      const pages =
        layout === "stored"
          ? layoutStoredTextPages(model, faces)
          : layoutReflowedTextPages(model, faces);
      // The host font resolver may close the document while resolving a run.
      this.#open();
      this.#pages = pages;
      return pages;
    } finally {
      this.#composing = false;
    }
  }
  /** Page count for the selected text projection. */
  pageCount() {
    return this.#textPages().length;
  }
  /** Zero-based text page. Layout is shared, SVG strings are not retained. */
  renderPageSvg(pageNum: number) {
    uint(pageNum);
    return renderTextPageSvg(indexed(this.#textPages(), pageNum, "페이지"));
  }
  #open() {
    if (!this.#model) throw new Error("이미 닫힌 문서입니다");
    return this.#model;
  }
  #section(index: number): TextSection {
    return indexed<TextSection>(this.#open().sections, index, "구역");
  }
  #paragraph(section: number, paragraph: number): Paragraph {
    return indexed(this.#section(section).paragraphs, paragraph, "문단");
  }
  isEmptyDocument() {
    return this.#open().sections.every((section) =>
      section.paragraphs.every((p) => !p.text && !p.hasContentControl),
    );
  }
  getSourceFormat() {
    return this.#open().format;
  }
  getSectionCount() {
    return this.#open().sections.length;
  }
  getParagraphCount(section: number) {
    return this.#section(section).paragraphs.length;
  }
  getParagraphLength(section: number, paragraph: number) {
    return this.#paragraph(section, paragraph).charOffsets.length;
  }
  getTextRange(
    section: number,
    paragraph: number,
    offset: number,
    count: number,
  ) {
    const p = this.#paragraph(section, paragraph);
    const total = p.charOffsets.length;
    if (uint(offset) > total)
      throw new RangeError(
        `렌더링 오류: char_offset ${offset} 범위 초과 (문단 길이 ${total})`,
      );
    const end = Math.min(total, offset + uint(count));
    if (total === p.text.length) return p.text.slice(offset, end);
    if (offset === end) return "";
    if (offset === 0 && end === total) return p.text;
    let i = 0,
      start = 0,
      pos = 0;
    for (const ch of p.text) {
      if (i === offset) start = pos;
      pos += ch.length;
      if (++i === end) break;
    }
    return p.text.slice(start, pos);
  }
  getPageDef(section: number) {
    const s = this.#open().sections[uint(section)];
    if (!s) throw new RangeError(`렌더링 오류: 구역 ${section} 범위 초과`);
    const {
      width,
      height,
      marginLeft,
      marginRight,
      marginTop,
      marginBottom,
      marginHeader,
      marginFooter,
      marginGutter,
      landscape,
      binding,
    } = s.pageDef;
    return JSON.stringify({
      width,
      height,
      marginLeft,
      marginRight,
      marginTop,
      marginBottom,
      marginHeader,
      marginFooter,
      marginGutter,
      landscape,
      binding: binding === "DuplexSided" ? 1 : binding === "TopFlip" ? 2 : 0,
    });
  }
  getStyleList() {
    return JSON.stringify(
      this.#open().metadata.styles.map((s, id) => ({
        id,
        name: s.localName,
        englishName: s.englishName,
        type: s.styleType,
        nextStyleId: s.nextStyleId,
        paraShapeId: s.paraShapeId,
        charShapeId: s.charShapeId,
      })),
    );
  }
}
