import { chromium } from "playwright";
import { textPreview } from "../src/preview.ts";
export async function previews(inputs) {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    const output = [];
    for (const rows of inputs) {
      const url = await page.evaluate(textPreview, rows);
      output.push(Buffer.from(url.split(",")[1], "base64"));
    }
    return output;
  } finally {
    await browser.close();
  }
}
