import { unzipSync } from "fflate";
import { _electron } from "playwright";
import { createRequire } from "node:module";
import { mkdtemp, rm, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import assert from "node:assert/strict";
import {
  readDocumentText,
  createTextHwpx,
} from "../../../packages/core/dist/index.js";
const profile = await mkdtemp(join(tmpdir(), "tshwp-"));
const start = performance.now();
let application;
try {
  application = await _electron.launch({
    executablePath: createRequire(import.meta.url)("electron"),
    args: ["apps/studio-desktop", "--smoke-test", "--user-data-dir=" + profile],
    timeout: 15000,
  });
  const page = await application.firstWindow({ timeout: 10000 });
  page.setDefaultTimeout(6000);
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.locator("#compose").waitFor();
  const readyMs = Math.round(performance.now() - start);
  assert.equal(page.url(), "tshwp://studio/");
  assert.deepEqual(
    await page.evaluate(() => [
      typeof window.require,
      typeof window.process,
      window.isSecureContext,
    ]),
    ["undefined", "undefined", true],
  );
  assert.equal(
    await application.evaluate(
      ({ BrowserWindow }) =>
        BrowserWindow.getAllWindows()[0].webContents.getLastWebPreferences()
          .sandbox,
    ),
    true,
  );
  assert.equal(
    await page.evaluate(() => window.open("about:blank") === null),
    true,
  );
  assert.equal(
    await page.evaluate(() =>
      fetch("https://example.invalid/").then(
        () => false,
        () => true,
      ),
    ),
    true,
  );
  const buffer = Buffer.from(
    createTextHwpx(
      ["데스크톱 본문"],
      await readFile("tests/fixtures/text-preview.png"),
    ),
  );
  await page.locator("#file").setInputFiles({
    name: "로컬.hwpx",
    mimeType: "application/hwp+zip",
    buffer,
  });
  await page.getByText("데스크톱 본문", { exact: true }).waitFor();
  await page.locator("#edit-copy").click();
  await page.getByRole("textbox", { name: "사본 본문" }).waitFor();
  assert.equal(await page.locator("#draft-text").inputValue(), "데스크톱 본문");
  await page.locator("#draft-text").fill("사본에서 편집한 본문");
  await application.evaluate(
    ({ session }, path) => {
      session.defaultSession.once("will-download", (_event, item) =>
        item.setSavePath(path),
      );
    },
    join(profile, "edited.hwpx"),
  );
  await page.locator("#export").click();
  await page
    .locator("#draft-status")
    .filter({ hasText: "HWPX 저장 완료" })
    .waitFor();
  const copy = await readFile(join(profile, "edited.hwpx"));
  assert.equal(
    readDocumentText(copy).sections[0].paragraphs[0].text,
    "사본에서 편집한 본문",
  );
  assert.deepEqual(
    unzipSync(copy)["Contents/header.xml"],
    unzipSync(buffer)["Contents/header.xml"],
  );
  await page.locator("#dismiss").click();
  await page.locator("#close").click();
  await page.locator("#compose").click();
  await page.locator("#draft-text").fill("새 문서");
  await page.locator("#draft-paper").waitFor({ state: "visible" });
  await page.waitForFunction(() =>
    document
      .querySelector("#draft-paper")
      .getContext("2d")
      .getImageData(28, 20, 200, 20)
      .data.some((v, i) => i % 4 === 0 && v < 255),
  );
  const preview = await page
    .locator("#draft-paper")
    .evaluate((c) => c.toDataURL("image/png").split(",")[1]);
  const canLeave = () =>
    page.evaluate(() => {
      const e = new Event("beforeunload", { cancelable: true });
      return window.dispatchEvent(e);
    });
  assert.equal(await canLeave(), false);
  await application.evaluate(
    ({ session }, path) => {
      session.defaultSession.once("will-download", (_event, item) => {
        item.setSavePath(path);
        item.cancel();
      });
    },
    join(profile, "cancelled.hwpx"),
  );
  await page.locator("#export").click();
  await page
    .locator("#draft-status")
    .filter({ hasText: "저장을 취소했습니다" })
    .waitFor();
  assert.equal(await canLeave(), false);
  assert.equal(await page.locator("#draft-text").inputValue(), "새 문서");
  const tracking = await application.evaluateHandle(
    ({ session }, path) => ({
      completed: new Promise((resolve) => {
        const timer = setTimeout(() => resolve("timeout"), 8000);
        session.defaultSession.once("will-download", (_event, item) => {
          item.setSavePath(path);
          item.once("done", (_e, state) => {
            clearTimeout(timer);
            resolve(state);
          });
        });
      }),
    }),
    join(profile, "draft.hwpx"),
  );
  await page.locator("#export").click();
  assert.equal(
    await tracking.evaluate((event) => event.completed),
    "completed",
  );
  await tracking.dispose();
  const savedBytes = await readFile(join(profile, "draft.hwpx"));
  assert.deepEqual(
    Buffer.from(unzipSync(savedBytes)["Preview/PrvImage.png"]),
    Buffer.from(preview, "base64"),
  );
  assert.equal(
    readDocumentText(savedBytes).sections[0].paragraphs[0].text,
    "새 문서",
  );
  await page
    .locator("#draft-status")
    .filter({ hasText: "HWPX 저장 완료" })
    .waitFor();
  assert.equal(await canLeave(), true);
  assert.deepEqual(errors, []);
  const memory = await application.evaluate(({ app }) =>
    app
      .getAppMetrics()
      .map(({ type, memory }) => [type, memory.workingSetSize]),
  );
  console.log({ readyMs, workingSetKiB: memory });
} finally {
  if (application) {
    await application
      .evaluate(({ BrowserWindow }) => {
        for (const win of BrowserWindow.getAllWindows()) win.destroy();
      })
      .catch(() => {});
    await application.close();
  }
  await rm(profile, { recursive: true, force: true, maxRetries: 5 });
}
