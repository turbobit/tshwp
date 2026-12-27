import { preview, createServer } from "vite";
import { chromium, firefox, webkit } from "playwright";
import assert from "node:assert/strict";
import { mkdirSync, existsSync } from "node:fs";
import { zipSync, strToU8 } from "fflate";
const engine = process.env.TEST_BROWSER ?? "chromium";
const browserType = { chromium, firefox, webkit }[engine];
const browser = await browserType.launch(
  process.env.TEST_CHANNEL ? { channel: process.env.TEST_CHANNEL } : {},
);
const dev = process.env.TEST_DEV === "1";
const server = dev
  ? await createServer({
      root: "apps/studio-web",
      server: { host: "127.0.0.1", port: 0 },
    })
  : await preview({
      root: "apps/studio-web",
      preview: { host: "127.0.0.1", port: 0 },
    });
try {
  if (dev) await server.listen();
  const page = await browser.newPage({
    viewport: { width: 1024, height: 700 },
  });
  page.setDefaultTimeout(6000);
  const issues = [];
  page.on("pageerror", (e) => issues.push(e.message));
  page.on("request", (r) => {
    if (
      new URL(r.url()).origin !==
        new URL(server.resolvedUrls.local[0]).origin ||
      r.method() !== "GET"
    )
      issues.push(r.url());
  });
  await page.goto(server.resolvedUrls.local[0]);
  mkdirSync("artifacts", { recursive: true });
  await page.screenshot({ path: "artifacts/start.png" });
  const upload = async (name, buffer) =>
    page
      .locator("#file")
      .setInputFiles({ name, mimeType: "application/octet-stream", buffer });
  const xml = `<sec>${Array.from({ length: 201 }, (_, i) => `<p><run><t>한글 문단 ${i + 1} &lt;img src="x"&gt;</t></run></p>`).join("")}</sec>`;
  const data = Buffer.from(
    zipSync({
      "Contents/content.hpf": strToU8("<package/>"),
      "Contents/header.xml": strToU8("<head/>"),
      "Contents/section0.xml": strToU8(xml),
    }),
  );
  const transfer = await page.evaluateHandle(
    (bytes) => {
      const dt = new DataTransfer();
      dt.items.add(new File([Uint8Array.from(bytes)], "문단.hwpx"));
      return dt;
    },
    [...data],
  );
  await page.dispatchEvent("body", "dragover", { dataTransfer: transfer });
  await page.locator("#drop").waitFor();
  await page.dispatchEvent("body", "drop", { dataTransfer: transfer });
  await transfer.dispose();
  await page.locator("#text p").first().waitFor();
  assert.equal(await page.locator("#text p").count(), 80);
  assert.equal(await page.locator("#text img").count(), 0);
  await page.locator("#next").click();
  await page.getByText("81–160 / 201문단", { exact: true }).waitFor();
  await page.keyboard.press("Control+f");
  await page.keyboard.type("201");
  await page.keyboard.press("Enter");
  await page.locator("mark").waitFor();
  assert.equal(await page.locator("#text p").count(), 41);
  await page.locator("#larger").click();
  assert.equal(await page.locator("#reset").textContent(), "110%");
  await upload("손상.hwp", Buffer.from("broken"));
  await page.locator("#status.error").waitFor();
  assert.equal(await page.locator("#name").textContent(), "문단.hwpx");
  await page.locator("#close").click();
  assert.equal(await page.locator("#text p").count(), 0);
  await page.setViewportSize({ width: 375, height: 720 });
  await page.screenshot({ path: "artifacts/mobile.png" });
  await upload("대체.hwpx", data);
  await upload("최종.hwpx", data);
  await page.getByText("최종.hwpx", { exact: true }).waitFor();
  assert.ok(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  );
  await page.screenshot({ path: "artifacts/reading.png" });
  if (existsSync("reference/rhwp/template/111111.hwp")) {
    await page
      .locator("#file")
      .setInputFiles("reference/rhwp/template/111111.hwp");
    await page.getByText("111111.hwp", { exact: true }).waitFor();
    assert.ok((await page.locator("#text p").count()) >= 8);
  }
  await page.locator("#close").click();
  if (existsSync("artifacts/hwpx/eq-002.hwpx")) {
    await page.locator("#file").setInputFiles("artifacts/hwpx/eq-002.hwpx");
    await page.getByText("eq-002.hwpx", { exact: true }).waitFor();
    assert.ok((await page.locator("#text p").count()) >= 7);
    await page.locator("#close").click();
  }
  await upload(
    "서식.hwpx",
    Buffer.from(
      zipSync({
        "Contents/content.hpf": strToU8("<package/>"),
        "Contents/header.xml": strToU8(
          '<head><charPr id="0" height="1200" textColor="#123456"><bold/></charPr><charPr id="1" height="1500"><italic/></charPr><paraPr id="0"><align horizontal="CENTER"/></paraPr></head>',
        ),
        "Contents/section0.xml": strToU8(
          '<sec><p><run charPrIDRef="0"><t>가💡AB</t></run><run charPrIDRef="1"><t>CD끝</t></run></p></sec>',
        ),
      }),
    ),
  );
  await page.getByText("서식.hwpx", { exact: true }).waitFor();
  const styled = page.locator("#text p");
  assert.equal(await styled.textContent(), "가💡ABCD끝");
  assert.equal(
    await styled.evaluate((p) => getComputedStyle(p).textAlign),
    "center",
  );
  assert.equal(
    await styled
      .locator("span")
      .first()
      .evaluate((s) => getComputedStyle(s).color),
    "rgb(18, 52, 86)",
  );
  await page.locator("#query").fill("BC");
  await page.locator("#query").press("Enter");
  await styled.locator("mark").waitFor();
  assert.equal(await styled.locator("mark").textContent(), "BC");
  assert.equal(await styled.locator("mark span").count(), 2);
  assert.equal(
    await styled
      .locator("mark span")
      .last()
      .evaluate((s) => getComputedStyle(s).fontStyle),
    "italic",
  );
  assert.equal(await styled.textContent(), "가💡ABCD끝");
  await page.locator("#close").click();
  assert.deepEqual(issues, []);
  console.log(
    engine,
    "open, bounded DOM, search, zoom, replacement, mobile, close passed",
  );
} finally {
  await browser.close();
  await server.close();
}
