import { styledFixture } from "../../../tests/fixtures/styled.mjs";
import { preview, createServer } from "vite";
import { chromium, firefox, webkit } from "playwright";
import assert from "node:assert/strict";
import { readDocumentText } from "../../../packages/core/dist/index.js";
import { readFileSync, mkdirSync, existsSync } from "node:fs";
import { zipSync, unzipSync, strToU8 } from "fflate";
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
  const field = page.locator("#draft-text");
  const sample = "한글 & <hp:t> 😀\n\n둘째\t문단";
  await page.locator("#compose").click();
  await page.locator("#draft-name").fill("테스트.hwpx");
  await field.fill(sample);
  const paper = page.locator("#draft-paper");
  const toggle = page.locator("#toggle-preview");
  await paper.waitFor({ state: "visible" });
  await page.waitForFunction(() => {
    const c = document.querySelector("#draft-paper"),
      ctx = c.getContext("2d");
    return ctx
      .getImageData(28, 20, 200, 20)
      .data.some((ch, i) => i % 4 === 0 && ch !== 255);
  });
  const previewPng = () =>
    paper.evaluate((c) => c.toDataURL("image/png").split(",")[1]);
  const initial = await previewPng();
  await field.fill("가나다");
  await page.waitForFunction(
    (previous) =>
      document
        .querySelector("#draft-paper")
        .toDataURL("image/png")
        .split(",")[1] !== previous,
    initial,
  );
  await field.fill(sample);
  await page.waitForFunction(
    (previous) =>
      document
        .querySelector("#draft-paper")
        .toDataURL("image/png")
        .split(",")[1] === previous,
    initial,
  );
  await page.screenshot({ path: "artifacts/draft.png" });
  await field.press("Escape");
  await page.locator("#compose").click();
  assert.equal(await field.inputValue(), sample);
  await page.setViewportSize({ width: 375, height: 670 });
  await paper.waitFor({ state: "hidden" });
  await page.screenshot({ path: "artifacts/draft-mobile.png" });
  await toggle.click();
  assert.equal(await field.isVisible(), false);
  assert.equal(await previewPng(), initial);
  await page.screenshot({ path: "artifacts/draft-preview-mobile.png" });
  await toggle.click();
  assert.ok(await field.isVisible());
  assert.ok(
    await page
      .locator("#draft")
      .evaluate((el) => el.scrollWidth <= el.clientWidth),
  );
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    field.press("Control+s"),
  ]);
  assert.equal(download.suggestedFilename(), "테스트.hwpx");
  const saved = readFileSync(await download.path());
  assert.deepEqual(
    Buffer.from(unzipSync(saved)["Preview/PrvImage.png"]),
    Buffer.from(initial, "base64"),
  );
  assert.deepEqual(
    readDocumentText(saved).sections[0].paragraphs.map((p) => p.text),
    sample.split("\n"),
  );
  await page.locator("#dismiss").click();
  await page.setViewportSize({ width: 1024, height: 700 });
  await upload("테스트.hwpx", saved);
  await page.getByText("테스트.hwpx", { exact: true }).waitFor();
  await page.locator("#edit-copy").click();
  await page.getByRole("textbox", { name: "사본 본문" }).waitFor();
  assert.equal(await field.inputValue(), sample);
  await field.fill("문단 수 변경");
  const discard = page.waitForEvent("dialog").then(async (popup) => {
    assert.equal(popup.type(), "confirm");
    await popup.dismiss();
  });
  await Promise.all([discard, page.locator("#dismiss").click()]);
  assert.equal(await field.inputValue(), "문단 수 변경");
  assert.ok(await page.locator("#draft").isVisible());
  await page.locator("#export").click();
  await page
    .locator("#draft-status")
    .filter({ hasText: "문단 수를 유지" })
    .waitFor();
  const revised = "첫 문단 & <새 글> 😀\n\n둘째\t문단";
  await field.fill(revised);
  await page.locator("#draft-name").fill("테스트.hwpx");
  await page.locator("#export").click();
  await page
    .locator("#draft-status")
    .filter({ hasText: "다른 파일명" })
    .waitFor();
  await page.locator("#draft-name").fill("테스트 사본");
  await page.evaluate(() => {
    function capture(event) {
      const link = event.target;
      if (!(link instanceof HTMLAnchorElement) || !link.download) return;
      document.body.dataset.requestedDownload = link.download;
      document.removeEventListener("click", capture, true);
    }
    document.addEventListener("click", capture, true);
  });
  const [copyDownload] = await Promise.all([
    page.waitForEvent("download"),
    page.locator("#export").click(),
  ]);
  assert.equal(
    await page.locator("body").getAttribute("data-requested-download"),
    "테스트 사본.hwpx",
  );
  // WebKitGTK replaces spaces in the suggested filename after the click.
  assert.equal(
    copyDownload.suggestedFilename(),
    engine === "webkit" && process.platform === "linux"
      ? "테스트_사본.hwpx"
      : "테스트 사본.hwpx",
  );
  const revisedFile = readFileSync(await copyDownload.path());
  assert.deepEqual(
    readDocumentText(revisedFile).sections[0].paragraphs.map((p) => p.text),
    revised.split("\n"),
  );
  assert.deepEqual(
    unzipSync(revisedFile)["Contents/header.xml"],
    unzipSync(saved)["Contents/header.xml"],
  );
  await page.locator("#dismiss").click();
  await page.locator("#close").click();
  await page.locator("#compose").click();
  assert.equal(await field.inputValue(), sample);
  assert.equal(await page.locator("#draft-name").inputValue(), "테스트.hwpx");
  await page.locator("#dismiss").click();
  const styledCopy = unzipSync(styledFixture());
  styledCopy["Contents/section0.xml"] = strToU8(
    '<sec><p><run charPrIDRef="0"><t>첫째</t></run><run charPrIDRef="1"><t>둘째</t></run></p></sec>',
  );
  await upload("혼합.hwpx", Buffer.from(zipSync(styledCopy)));
  await page.getByText("혼합.hwpx", { exact: true }).waitFor();
  await page.locator("#edit-copy").click();
  await page.getByRole("textbox", { name: "사본 본문" }).waitFor();
  await field.fill("전체 교체");
  await page.locator("#export").click();
  await page
    .locator("#draft-status")
    .filter({ hasText: "서식 경계" })
    .waitFor();
  await field.fill("첫째수정");
  const [changedRun] = await Promise.all([
    page.waitForEvent("download"),
    page.locator("#export").click(),
  ]);
  const paragraph = readDocumentText(readFileSync(await changedRun.path()))
    .sections[0].paragraphs[0];
  assert.equal(paragraph.text, "첫째수정");
  assert.deepEqual(
    paragraph.charShapes.map((s) => s.charShapeId),
    [0, 1],
  );
  await page.locator("#dismiss").click();
  await page.locator("#close").click();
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
  const headingFile = "156578788-tac-logo-line.hwp";
  if (existsSync("artifacts/hwpx/" + headingFile)) {
    await page.locator("#file").setInputFiles("artifacts/hwpx/" + headingFile);
    await page.getByText(headingFile, { exact: true }).waitFor();
    for (const heading of ["① 개인 분야", "② 단체 분야"]) {
      await page.locator("#query").fill(heading);
      await page.locator("#query").press("Enter");
      await page.locator("mark").filter({ hasText: heading }).waitFor();
    }
    await page.locator("#close").click();
  }
  for (const [name, size, raise] of [
    ["3200477_icao_procedure.hwpx", 9.38667, 6.45333],
    ["3092361.hwpx", 11.94667, 8.21333],
  ]) {
    const path = "artifacts/hwpx/" + name;
    if (!existsSync(path)) continue;
    await page.locator("#file").setInputFiles(path);
    await page.getByText(name, { exact: true }).waitFor();
    const matches = await page.locator("#text span").evaluateAll(
      (spans, [size, raise]) =>
        spans.some((span) => {
          const css = getComputedStyle(span);
          return (
            Math.abs(parseFloat(css.fontSize) - size) < 0.03 &&
            Math.abs(parseFloat(css.verticalAlign) - raise) < 0.03
          );
        }),
      [size, raise],
    );
    assert.ok(matches, name);
    await page.locator("#close").click();
  }
  await upload("짧은 겹침.hwpx", Buffer.from(styledFixture(true)));
  await page.getByText("짧은 겹침.hwpx", { exact: true }).waitFor();
  await page.locator("#query").fill("💡한&글끝");
  await page.locator("#query").press("Enter");
  await page.locator("mark").filter({ hasText: "💡한&글끝" }).waitFor();
  await upload("서식.hwpx", Buffer.from(styledFixture()));
  await page.getByText("서식.hwpx", { exact: true }).waitFor();
  await page.locator("#query").fill("💡한&글끝");
  await page.locator("#query").press("Enter");
  await page
    .getByText("💡한&글끝", { exact: true })
    .and(page.locator("mark"))
    .waitFor();
  const scripts = page.locator("#text p").nth(4).locator("span");
  const metrics = await scripts.evaluateAll((spans) =>
    spans.map((s) => [
      parseFloat(getComputedStyle(s).fontSize),
      parseFloat(getComputedStyle(s).verticalAlign),
    ]),
  );
  assert.equal(metrics.length, 2);
  for (const [i, [size, shift]] of [
    [10.24, 5.44],
    [7.68, -1.44],
  ].entries()) {
    assert.ok(
      Math.abs(metrics[i][0] - size) < 0.03 &&
        Math.abs(metrics[i][1] - shift) < 0.03,
      JSON.stringify(metrics),
    );
  }
  await page.locator("#larger").click();
  const zoomed = await scripts
    .last()
    .evaluate((s) => parseFloat(getComputedStyle(s).fontSize));
  assert.ok(Math.abs(zoomed - 7.68 * 1.1) < 0.03, String(zoomed));
  await page.locator("#reset").click();
  const mixed = page.locator("#text p").nth(2);
  const gapWidths = () =>
    mixed
      .locator("span")
      .evaluateAll((spans) =>
        spans.map((s) =>
          Number.parseFloat(getComputedStyle(s).marginInlineStart),
        ),
      );
  assert.deepEqual(await gapWidths(), [0, 4, 4]);
  await page.locator("#query").fill("B1나");
  await page.locator("#query").press("Enter");
  await mixed.locator("mark").waitFor();
  assert.equal(await mixed.textContent(), "📚가AB1나");
  assert.deepEqual(await gapWidths(), [0, 4, 0, 4]);
  await page.locator("#larger").click();
  const enlarged = await gapWidths();
  assert.ok(
    Math.abs(enlarged[1] - 4.4) < 0.03 && Math.abs(enlarged[3] - 4.4) < 0.03,
  );
  await page.locator("#reset").click();
  const styled = page.locator("#text p").first();
  assert.equal(
    await page
      .locator("#text p")
      .nth(1)
      .evaluate((p) => getComputedStyle(p).textAlign),
    "justify",
  );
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
  assert.ok(
    await styled
      .locator("span")
      .first()
      .evaluate((s) => s.style.fontFamily.includes("한글 글꼴")),
  );
  assert.ok(
    await styled
      .locator("span")
      .nth(1)
      .evaluate(
        (s) =>
          s.style.fontFamily.includes("Roman Test") &&
          s.style.letterSpacing === "0.05em",
      ),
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
  const para = (text) => `<p><run><t>${text}</t></run></p>`;
  const cell = (r, c, content, span = 1) =>
    `<tc header="${r === 0 ? 1 : 0}"><subList>${content}</subList><cellAddr rowAddr="${r}" colAddr="${c}"/><cellSpan colSpan="${span}" rowSpan="1"/></tc>`;
  const inner = `<p><run><tbl rowCnt="1" colCnt="1"><tr>${cell(0, 0, para("안쪽"))}</tr></tbl></run></p>`;
  const grid = `<tbl rowCnt="101" colCnt="2"><tr>${cell(0, 0, para("제목"), 2)}</tr>${Array.from({ length: 100 }, (_, i) => `<tr>${cell(i + 1, 0, para("행" + i))}${cell(i + 1, 1, i === 0 ? inner : para("값" + i))}</tr>`).join("")}</tbl>`;
  await upload(
    "중첩.hwpx",
    Buffer.from(
      zipSync({
        "Contents/content.hpf": strToU8("<package/>"),
        "Contents/header.xml": strToU8("<head/>"),
        "Contents/section0.xml": strToU8(
          `<sec><p><run>${grid}</run></p></sec>`,
        ),
      }),
    ),
  );
  await page.getByText("중첩.hwpx", { exact: true }).waitFor();
  assert.equal(await page.locator("#text table").count(), 2);
  assert.equal(
    await page
      .locator("#text > .table-scroll > table th")
      .first()
      .getAttribute("colspan"),
    "2",
  );
  assert.equal(await page.locator("#text td table").textContent(), "안쪽");
  assert.equal(await page.locator("#text p").count(), 80);
  await page.locator("#edit-copy").click();
  await page.locator("#status").filter({ hasText: "읽기 전용" }).waitFor();
  assert.equal(await page.locator("#draft").isVisible(), false);
  await page.locator("#query").fill("값99");
  await page.locator("#query").press("Enter");
  await page.locator("td mark").waitFor();
  assert.equal(await page.locator("td mark").textContent(), "값99");
  assert.equal(
    await page.locator("tr:has(mark)").getAttribute("aria-rowindex"),
    "101",
  );
  assert.equal(await page.locator("#text table").count(), 1);
  await page.locator("#close").click();
  if (existsSync("artifacts/hwpx/basic-table-01.hwpx")) {
    await page
      .locator("#file")
      .setInputFiles("artifacts/hwpx/basic-table-01.hwpx");
    await page.locator("#text table").first().waitFor();
    await page.screenshot({ path: "artifacts/table-mobile.png" });
    await page.locator("#close").click();
  }
  assert.deepEqual(issues, []);
  console.log(
    engine,
    "open, edit copy, download, bounded DOM, search, zoom, replacement, mobile, close passed",
  );
} finally {
  await browser.close();
  await server.close();
}
