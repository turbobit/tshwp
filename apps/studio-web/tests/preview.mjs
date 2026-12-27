import assert from "node:assert/strict";
import { chromium } from "playwright";
import { build } from "vite";
import { fileURLToPath } from "node:url";
export async function previews(inputs) {
  const bundle = await build({
    configFile: false,
    logLevel: "error",
    build: {
      write: false,
      lib: {
        entry: fileURLToPath(new URL("../src/preview.ts", import.meta.url)),
        name: "DraftThumbnail",
        formats: ["iife"],
      },
    },
  });
  const { output } = Array.isArray(bundle) ? bundle[0] : bundle;
  const script = output.find((file) => file.type === "chunk" && file.isEntry);
  if (!script) throw new Error("Missing thumbnail bundle");
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    await page.addScriptTag({ content: script.code });
    const coverage = await page.evaluate(() => {
      const paper = document.createElement("canvas");
      paper.width = 280;
      paper.height = 396;
      const paragraph = "한글 ABC 가나다 123 ".repeat(300);
      window.DraftThumbnail.drawPreview(paper, paragraph);
      const first = paper.toDataURL();
      const ink = paper
        .getContext("2d")
        .getImageData(0, 330, 280, 40)
        .data.some((ch, i) => i % 4 === 0 && ch < 255);
      window.DraftThumbnail.drawPreview(paper, paragraph.repeat(250));
      return { ink, same: first === paper.toDataURL() };
    });
    assert.deepEqual(coverage, { ink: true, same: true });
    const images = [];
    for (const rows of inputs) {
      const url = await page.evaluate((rows) => {
        const paper = document.createElement("canvas");
        paper.width = 280;
        paper.height = 396;
        window.DraftThumbnail.drawPreview(paper, rows.join("\n"));
        return paper.toDataURL("image/png");
      }, rows);
      images.push(Buffer.from(url.split(",")[1], "base64"));
    }
    return images;
  } finally {
    await browser.close();
  }
}
