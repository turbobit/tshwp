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

/** Read-only subset of the rhwp HwpDocument contract for HWP5 and HWPX. */
export class HwpDocument {
  #model: ReturnType<typeof readDocumentText> | undefined;
  constructor(bytes: Uint8Array) {
    this.#model = readDocumentText(bytes);
  }
  free() {
    this.#model = undefined;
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
