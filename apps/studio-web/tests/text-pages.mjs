import { chromium, firefox, webkit } from "playwright";
import {
  appendFileSync,
  readFileSync,
  writeFileSync,
  mkdirSync,
} from "node:fs";
import assert from "node:assert/strict";
const engine = process.env.TEST_BROWSER ?? "chromium";
const root = "artifacts/text-pages/";
const folder = root + engine + "/";
mkdirSync(folder, { recursive: true });
const pages = JSON.parse(readFileSync(root + "pages.json", "utf8"));
const browser = await { chromium, firefox, webkit }[engine].launch();
const results = [];
try {
  const page = await browser.newPage({
    viewport: { width: 900, height: 1200 },
    deviceScaleFactor: 1,
  });
  await page.route("**/*", (route) => route.abort());
  const font = readFileSync(root + "font.ttf").toString("base64");
  const painter = readFileSync(
    "packages/core/dist/renderer/text-paint.js",
  ).toString("base64");
  await page.evaluate(
    async ({ font, painter }) => {
      const face = new FontFace(
        "Noto Sans KR",
        "url(data:font/ttf;base64," + font + ")",
      );
      document.fonts.add(await face.load());
      document.body.style.margin = "0";
      window.draw = (
        await import("data:text/javascript;base64," + painter)
      ).paintTextPageCanvas;
    },
    { font, painter },
  );
  for (const [i, model] of pages.entries()) {
    const shots = {};
    for (const kind of ["rust", "svg", "canvas", "replay"]) {
      const markup =
        kind === "canvas"
          ? null
          : readFileSync(
              root +
                i +
                (kind === "rust" || kind === "replay" ? ".rust" : "") +
                ".svg",
              "utf8",
            );
      await page.evaluate(
        async ({ model, markup, kind }) => {
          document.body.replaceChildren();
          if (kind === "replay") {
            const ref = new DOMParser().parseFromString(
              markup,
              "image/svg+xml",
            );
            const c = document.createElement("canvas");
            c.width = Math.ceil(
              Number(ref.documentElement.getAttribute("width")),
            );
            c.height = Math.ceil(
              Number(ref.documentElement.getAttribute("height")),
            );
            document.body.append(c);
            const ctx = c.getContext("2d");
            const box = ref.querySelector("clipPath rect");
            ctx.rect(
              ...["x", "y", "width", "height"].map((k) =>
                Number(box.getAttribute(k)),
              ),
            );
            ctx.clip();
            for (const el of ref.querySelectorAll("text")) {
              ctx.font =
                el.getAttribute("font-size") +
                "px " +
                el.getAttribute("font-family");
              ctx.fillStyle = el.getAttribute("fill");
              ctx.fillText(
                el.textContent,
                Number(el.getAttribute("x")),
                Number(el.getAttribute("y")),
              );
            }
          } else if (markup) {
            const svg = new DOMParser().parseFromString(
              markup,
              "image/svg+xml",
            ).documentElement;
            document.body.append(document.importNode(svg, true));
          } else {
            const canvas = document.createElement("canvas");
            canvas.width = Math.ceil(model.width);
            canvas.height = Math.ceil(model.height);
            document.body.append(canvas);
            const ctx = canvas.getContext("2d");
            const before = ctx.font;
            window.draw(model, ctx);
            if (before !== ctx.font)
              throw new Error("Canvas font state leaked");
          }
          await document.fonts.ready;
        },
        { model, markup, kind },
      );
      shots[kind] = (
        await page.screenshot({
          path: folder + i + "-" + kind + ".png",
          clip: {
            x: 0,
            y: 0,
            width: Math.ceil(model.width),
            height: Math.ceil(model.height),
          },
        })
      ).toString("base64");
    }
    for (const kind of ["svg", "canvas", "canvasReplay"]) {
      const { diff, overlay, ...stats } = await page.evaluate(
        async (images) => {
          const layers = [];
          const canvas = document.createElement("canvas");
          const ctx = canvas.getContext("2d", { willReadFrequently: true });
          for (const data of images) {
            const image = new Image();
            image.src = "data:image/png;base64," + data;
            await image.decode();
            if (
              layers.length &&
              (canvas.width !== image.width || canvas.height !== image.height)
            )
              throw new Error("Different raster dimensions");
            canvas.width = image.width;
            canvas.height = image.height;
            ctx.drawImage(image, 0, 0);
            layers.push(ctx.getImageData(0, 0, image.width, image.height).data);
          }
          const [a, b] = layers;
          const diff = ctx.createImageData(canvas.width, canvas.height),
            overlay = ctx.createImageData(canvas.width, canvas.height);

          let minX = canvas.width,
            minY = canvas.height,
            maxX = -1,
            maxY = -1;
          let changed = 0,
            ink = 0,
            outputInk = 0;
          for (let j = 0; j < a.length; j += 4) {
            const original = Math.min(a[j], a[j + 1], a[j + 2]);
            const output = Math.min(b[j], b[j + 1], b[j + 2]);
            if (original !== 255) ink++;
            if (output !== 255) outputInk++;
            const differs =
              a[j] !== b[j] || a[j + 1] !== b[j + 1] || a[j + 2] !== b[j + 2];
            if (differs) {
              changed++;
              const x = (j / 4) % canvas.width,
                y = Math.floor(j / 4 / canvas.width);
              minX = Math.min(minX, x);
              minY = Math.min(minY, y);
              maxX = Math.max(maxX, x);
              maxY = Math.max(maxY, y);
            }
            diff.data[j] = 255;
            diff.data[j + 1] = diff.data[j + 2] = differs ? 0 : 255;
            diff.data[j + 3] = 255;
            overlay.data[j] = output;
            overlay.data[j + 1] = original;
            overlay.data[j + 2] = original;
            overlay.data[j + 3] = 255;
          }
          function png(data) {
            ctx.putImageData(data, 0, 0);
            return canvas.toDataURL().split(",")[1];
          }
          return {
            changed,
            ink,
            outputInk,
            bounds: changed ? { minX, minY, maxX, maxY } : null,
            diff: png(diff),
            overlay: png(overlay),
          };
        },
        kind === "canvasReplay"
          ? [shots.replay, shots.canvas]
          : [shots.rust, shots[kind]],
      );
      writeFileSync(
        folder + i + "-" + kind + "-diff.png",
        Buffer.from(diff, "base64"),
      );
      writeFileSync(
        folder + i + "-" + kind + "-overlay.png",
        Buffer.from(overlay, "base64"),
      );
      results.push({ page: i + 1, kind, ...stats });
    }
  }
  console.log(engine, results);
  writeFileSync(folder + "results.json", JSON.stringify(results, null, 2));
  writeFileSync(
    folder + "environment.json",
    JSON.stringify(
      {
        engine,
        version: browser.version(),
        os: process.platform,
        arch: process.arch,
        node: process.version,
        deviceScaleFactor: 1,
      },
      null,
      2,
    ),
  );
  if (process.env.GITHUB_STEP_SUMMARY) {
    const lines = [
      "### " + engine,
      "",
      "|Page|Comparison|Changed RGB pixels|Reference ink|Output ink|",
      "|---:|---|---:|---:|---:|",
      ...results.map((r) =>
        ["", r.page, r.kind, r.changed, r.ink, r.outputInk, ""].join("|"),
      ),
      "",
      "",
    ];
    appendFileSync(process.env.GITHUB_STEP_SUMMARY, lines.join("\n"));
  }
  const comparison = process.argv[2] ?? "all";
  assert.ok(["all", "svg", "canvasReplay", "canvas"].includes(comparison));
  assert.equal(results.length, 2 * 3);
  for (const item of results) {
    if (comparison !== "all" && item.kind !== comparison) continue;
    assert.ok(item.ink > 0 && item.outputInk > 0);
    assert.equal(item.changed, 0, JSON.stringify(item));
  }
} finally {
  await browser.close();
}
