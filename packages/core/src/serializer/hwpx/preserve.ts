import { strToU8 } from "fflate/browser";
import { SaxesParser } from "saxes";
import { readHwpxText, parseHwpxPackage } from "../../parser/hwpx/reader.js";
import { XmlPackage } from "../../parser/hwpx/zip.js";
import { replaceMembers } from "./archive.js";
import { content, checkPreview } from "./plain.js";

export interface HwpxParagraphEdit {
  section: number;
  paragraph: number;
  /** Exact text before editing, to reject edits against another revision. */
  before: string;
  after: string;
}

type Patch = { start: number; end: number; text: string };
function unsupported(): never {
  throw new Error("Cannot preserve this HWPX paragraph structure");
}

/** XML offsets are UTF-16 indices into the original string. Preserve namespaces,
 * comments outside changed content, run attributes and unrelated controls. */
function patchSection(
  xml: string,
  edits: ReadonlyMap<number, HwpxParagraphEdit>,
) {
  const parser = new SaxesParser({ xmlns: true });
  const patches: Patch[] = [];
  const stack: string[] = [];
  let index = -1,
    edit: HwpxParagraphEdit | undefined,
    found = 0,
    runCount = 0,
    textCount = 0;
  let textStart = -1,
    linesStart = -1;
  parser.on("doctype", unsupported);
  function checkContent() {
    if (textStart >= 0) unsupported();
  }
  parser.on("comment", checkContent);
  parser.on("cdata", checkContent);
  parser.on("processinginstruction", checkContent);
  parser.on("opentag", (tag) => {
    const parent = stack.at(-1);
    stack.push(tag.local);
    if (tag.local === "p" && parent === "sec" && stack.length === 2) {
      edit = edits.get(++index);
      runCount = 0;
      textCount = 0;
      return;
    }
    if (!edit) return;
    if (textStart >= 0) {
      if (
        parent !== "t" ||
        !tag.isSelfClosing ||
        !["tab", "lineBreak"].includes(tag.local)
      )
        unsupported();
      return;
    }
    if (tag.local === "p") unsupported();
    if (parent === "p" && tag.local === "run") {
      if (++runCount !== 1) unsupported();
    } else if (parent === "run" && tag.local === "t") {
      if (++textCount !== 1) unsupported();
      if (tag.isSelfClosing) {
        const value = content(edit.after, tag.prefix ? tag.prefix + ":" : "");
        patches.push({
          start: parser.position - 2,
          end: parser.position,
          text: ">" + value + "</" + tag.name + ">",
        });
        found++;
      } else textStart = parser.position;
    } else if (parent === "p" && tag.local === "linesegarray") {
      linesStart = xml.lastIndexOf("<", parser.position - 1);
    } else if (
      parent === "run" &&
      tag.local !== "secPr" &&
      tag.local !== "ctrl"
    )
      unsupported();
    else if (parent === "ctrl" && tag.local !== "colPr") unsupported();
    else if (parent === "p") unsupported();
  });
  parser.on("closetag", (tag) => {
    stack.pop();
    if (!edit) return;
    if (tag.local === "t" && textStart >= 0) {
      const end = xml.lastIndexOf("</", parser.position - 1);
      if (end < textStart) unsupported();

      patches.push({
        start: textStart,
        end,
        text: content(edit.after, tag.prefix ? tag.prefix + ":" : ""),
      });
      textStart = -1;
      found++;
    } else if (tag.local === "linesegarray" && linesStart >= 0) {
      patches.push({ start: linesStart, end: parser.position, text: "" });
      linesStart = -1;
    } else if (tag.local === "p") {
      if (textCount !== 1) unsupported();
      edit = undefined;
    }
  });
  parser.write(xml).close();
  if (found !== edits.size) unsupported();
  const parts: string[] = [];
  let previous = 0;
  for (const { start, end, text } of patches) {
    if (start < previous) unsupported();
    parts.push(xml.slice(previous, start), text);
    previous = end;
  }
  parts.push(xml.slice(previous));
  return strToU8(parts.join(""));
}

/** Edit existing single-run HWPX body paragraphs without rebuilding unrelated
 * XML or binary streams. Caller supplies a fresh PNG if the file contains one. */
export function replaceHwpxParagraphs(
  input: Uint8Array,
  edits: readonly HwpxParagraphEdit[],
  previewPng?: Uint8Array,
): Uint8Array {
  const grouped = new Map<number, Map<number, HwpxParagraphEdit>>();
  for (const edit of edits) {
    const { section, paragraph, before, after } = edit;
    if (
      !Number.isSafeInteger(section) ||
      section < 0 ||
      !Number.isSafeInteger(paragraph) ||
      paragraph < 0
    )
      throw new RangeError("Invalid paragraph address");
    if (typeof before !== "string" || typeof after !== "string")
      throw new TypeError("Expected paragraph text");
    const group = grouped.get(section) ?? new Map<number, HwpxParagraphEdit>();
    if (group.has(paragraph)) throw new Error("Duplicate paragraph edit");
    group.set(paragraph, edit);
    grouped.set(section, group);
  }
  const changes = new Map<string, Uint8Array>();
  const files = new XmlPackage(input, true);
  const original = parseHwpxPackage(files, (section, path, source, model) => {
    const group = grouped.get(section);
    if (!group) return;
    const changed = new Map<number, HwpxParagraphEdit>();
    for (const [index, edit] of group) {
      const p = model.paragraphs[index];
      if (!p) throw new RangeError("Unknown paragraph");
      if (p.text !== edit.before) throw new Error("Stale paragraph edit");
      if (edit.before === edit.after) continue;
      if (
        p.children.length ||
        p.pictures?.length ||
        p.tables?.length ||
        p.overlaps?.length
      )
        unsupported();
      changed.set(index, edit);
    }
    if (changed.size) changes.set(path, patchSection(source, changed));
  });
  for (const section of grouped.keys())
    if (!original.sections[section]) throw new RangeError("Unknown section");
  if (!changes.size) return new Uint8Array(input);

  const image = "Preview/PrvImage.png";
  if (files.has(image)) {
    if (!previewPng) throw new Error("An updated PNG preview is required");
    checkPreview(previewPng);
    changes.set(image, previewPng);
  }
  const text = "Preview/PrvText.txt";
  if (files.has(text))
    changes.set(
      text,
      strToU8(
        original.sections
          .flatMap((s, i) =>
            s.paragraphs.map((p, j) => grouped.get(i)?.get(j)?.after ?? p.text),
          )
          .join("\r\n"),
      ),
    );
  const result = replaceMembers(input, changes);
  const reopened = readHwpxText(result);
  for (const [i, section] of original.sections.entries()) {
    const rows = reopened.sections[i]?.paragraphs;
    if (!rows || rows.length !== section.paragraphs.length) unsupported();
    for (const [j, p] of section.paragraphs.entries()) {
      if (rows[j]?.text !== (grouped.get(i)?.get(j)?.after ?? p.text))
        throw new Error("HWPX text verification failed");
    }
  }
  return result;
}
