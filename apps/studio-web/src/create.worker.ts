import { createTextHwpx, readDocumentText } from "@tshwp/core";
self.onmessage = ({ data }: { data: { text: string; image: Uint8Array } }) => {
  try {
    const rows = data.text.split("\n");
    const bytes = createTextHwpx(rows, data.image);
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
