import {
  createTextHwpx,
  readDocumentText,
  replaceHwpxParagraphs,
} from "@tshwp/core";
import type { SaveRequest } from "./messages";
self.onmessage = async ({ data }: MessageEvent<SaveRequest>) => {
  try {
    const rows = data.text.split("\n");
    const source = data.source;
    if (source && source.paragraphs.length !== rows.length)
      throw new Error("Paragraph count changed");
    const bytes = source
      ? replaceHwpxParagraphs(
          new Uint8Array(await source.file.arrayBuffer()),
          source.paragraphs.map((before, paragraph) => ({
            section: 0,
            paragraph,
            before,
            after: rows[paragraph] ?? "",
          })),
          data.image,
        )
      : createTextHwpx(rows, data.image);
    const model = readDocumentText(bytes);
    const paragraphs = model.sections[0]?.paragraphs;
    if (
      model.sections.length !== 1 ||
      paragraphs?.length !== rows.length ||
      rows.some((s, i) => paragraphs[i]?.text !== s)
    )
      throw new Error("HWPX text mismatch");
    self.postMessage({ bytes }, { transfer: [bytes.buffer] });
  } catch {
    self.postMessage({ error: true });
  }
};
