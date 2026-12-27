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
    prefix = 0,
    suffix = 0,
    offset = 0,
    matches = 0;
  let decoded = "";
  const controls = new Map<number, string>();
  parser.on("text", (s) => {
    if (textStart >= 0) decoded += s;
  });
  // A replacement must belong unambiguously to one text element.
  // Compare both ends independently to catch repeated text at run boundaries.
  function replacement(namespace: string) {
    if (!edit) unsupported();
    const { before, after } = edit;
    const start = offset;
    offset += decoded.length;
    if (!before.startsWith(decoded, start)) unsupported();
    const original = decoded;
    decoded = "";
    const tail = before.length - offset;
    if (prefix < start || suffix < tail || start + tail > after.length) {
      controls.clear();
      return;
    }
    if (++matches !== 1) unsupported();
    const value = after.slice(start, after.length - tail);
    const ns = namespace ? namespace + ":" : "";
    if (!controls.size) return content(value, ns);

    // Keep original control attributes by ordinal when the sequence is
    // unchanged. Otherwise only carry over controls outside the changed span.
    const same =
      original.replace(/[^\t\n]/g, "") === value.replace(/[^\t\n]/g, "");
    const parts: string[] = [];
    let previous = 0,
      sourceIndex = 0;
    for (const match of value.matchAll(/[\t\n]/g)) {
      const pos = match.index;
      if (same) sourceIndex = original.indexOf(match[0], sourceIndex);
      else if (start + pos < prefix) sourceIndex = pos;
      else if (tail + value.length - pos <= suffix)
        sourceIndex = original.length - value.length + pos;
      else sourceIndex = -1;
      parts.push(
        content(value.slice(previous, pos), ns),
        controls.get(sourceIndex) ?? content(match[0], ns),
      );
      controls.delete(sourceIndex);
      previous = pos + 1;
      sourceIndex++;
    }
    controls.clear();
    parts.push(content(value.slice(previous), ns));
    return parts.join("");
  }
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
      prefix = suffix = offset = matches = 0;
      if (edit) {
        const { before, after } = edit;
        const length = Math.min(before.length, after.length);
        while (prefix < length && before[prefix] === after[prefix]) prefix++;
        while (
          suffix < length &&
          before.at(-1 - suffix) === after.at(-1 - suffix)
        )
          suffix++;
      }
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
      controls.set(
        decoded.length,
        xml.slice(xml.lastIndexOf("<", parser.position - 1), parser.position),
      );
      decoded += tag.local === "tab" ? "\t" : "\n";
      return;
    }
    if (tag.local === "p") unsupported();
    if (parent === "p" && tag.local === "run") return;
    if (parent === "run" && tag.local === "t") {
      if (tag.isSelfClosing) {
        const value = replacement(tag.prefix);
        if (value === undefined) return;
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

      const value = replacement(tag.prefix);
      if (value !== undefined) {
        patches.push({ start: textStart, end, text: value });
        found++;
      }
      textStart = -1;
    } else if (tag.local === "linesegarray" && linesStart >= 0) {
      patches.push({ start: linesStart, end: parser.position, text: "" });
      linesStart = -1;
    } else if (tag.local === "p") {
      if (matches !== 1 || offset !== edit.before.length) unsupported();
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

/** Edit one text element per HWPX body paragraph without rebuilding unrelated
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
