import { chromium, firefox, webkit } from "playwright";
import {
  appendFileSync,
  readFileSync,
  writeFileSync,
  mkdirSync,
} from "node:fs";
import assert from "node:assert/strict";
import { prepareTextCanvas } from "../src/text-canvas.ts";
const engine = process.env.TEST_BROWSER ?? "chromium";
const root = "artifacts/text-pages/";
const folder = root + engine + "/";
mkdirSync(folder, { recursive: true });
const stored = JSON.parse(readFileSync(root + "pages.json", "utf8"));
const reflow = JSON.parse(readFileSync(root + "reflow/pages.json", "utf8"));
assert.equal(stored.length, 2);
assert.equal(reflow.length, 2);
const pagination = JSON.parse(
  readFileSync(root + "pagination/pages.json", "utf8"),
);
assert.equal(pagination.length, 3);
const table = JSON.parse(readFileSync(root + "table/pages.json", "utf8"));
assert.equal(table.length, 1);
const groups = { stored, reflow, pagination, table };
for (const name of [
  "JUSTIFY",
  "DISTRIBUTE",
  "DISTRIBUTE_SPACE",
  "controls",
  "generated",
  "stored-JUSTIFY",
  "stored-DISTRIBUTE",
  "stored-DISTRIBUTE_SPACE",
]) {
  groups[name] = JSON.parse(readFileSync(root + name + "/pages.json", "utf8"));
  assert.equal(groups[name].length, 1);
}
for (const [name, count] of [
  ["block3", 1],
  ["block26", 2],
  ["block50", 3],
  ["anchorLEFT", 1],
  ["anchorCENTER", 1],
  ["anchorRIGHT", 2],
]) {
  groups[name] = JSON.parse(readFileSync(root + name + "/pages.json", "utf8"));
  assert.equal(groups[name].length, count);
}
const pages = Object.entries(groups).flatMap(([source, group]) =>
  group.map((model, local) => ({ model, local, source })),
);
const browser = await { chromium, firefox, webkit }[engine].launch();
const results = [];
try {
  const page = await browser.newPage({
    viewport: { width: 900, height: 1200 },
    deviceScaleFactor: 1,
  });
  await page.addScriptTag({
    content: `window.prepareCanvas = ${prepareTextCanvas.toString()}`,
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
  // Exercise the actual Canvas path independently of the reference images.
  // The same Latin glyph must widen with its advance, unlike a Hangul glyph.
  const widths = await page.evaluate((input) => {
    const row = input.lines[0];
    input.lines = [row];
    const glyph = row.line.glyphs[0];
    row.line.glyphs = [glyph];
    const measure = (text, advance) => {
      glyph.text = text;
      glyph.advance = advance;
      const { canvas, ctx, metrics } = window.prepareCanvas(input);
      const before = ctx.getTransform().toString();
      window.draw(input, ctx, metrics);
      if (ctx.getTransform().toString() !== before)
        throw new Error("Canvas transform leaked");
      const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
      let min = canvas.width,
        max = -1;
      for (let j = 0; j < pixels.length; j += 4) {
        if (pixels[j] === 255 && pixels[j + 1] === 255 && pixels[j + 2] === 255)
          continue;
        const x = (j / 4) % canvas.width;
        min = Math.min(min, x);
        max = Math.max(max, x);
      }
      return max - min + 1;
    };
    return [
      measure("A", 8),
      measure("A", 16),
      measure("한", 8),
      measure("한", 16),
    ];
  }, pages[0].model);
  assert.ok(widths.every((n) => n > 0));
  assert.ok(widths[1] > widths[0]);
  assert.equal(widths[2], widths[3]);
  for (const [i, { source, local, model }] of pages.entries()) {
    const shots = {};
    for (const kind of ["rust", "svg", "canvas", "replay"]) {
      const markup =
        kind === "canvas"
          ? null
          : readFileSync(
              root +
                (source === "stored" ? local : source + "/" + local) +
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
            const { canvas, ctx, metrics } = window.prepareCanvas({
              width: Number(ref.documentElement.getAttribute("width")),
              height: Number(ref.documentElement.getAttribute("height")),
            });
            document.body.append(canvas);
            const source = document.importNode(ref.documentElement, true);
            source.style.cssText =
              "position:absolute;top:0;left:0;visibility:hidden";
            document.body.append(source);
            const box = ref.querySelector("clipPath rect");
            ctx.rect(
              ...["x", "y", "width", "height"].map((k) =>
                Number(box.getAttribute(k)),
              ),
            );
            ctx.clip();
            for (const el of source.querySelectorAll("text")) {
              ctx.save();
              const length = Number(el.getAttribute("textLength"));
              el.removeAttribute("textLength");
              const natural = el.getComputedTextLength();
              const scale = metrics.fontScale;
              ctx.font =
                Number(el.getAttribute("font-size")) * scale +
                "px " +
                el.getAttribute("font-family");
              ctx.fillStyle = el.getAttribute("fill");
              ctx.translate(
                Number(el.getAttribute("x")),
                Number(el.getAttribute("y")),
              );
              ctx.scale(
                (length && natural ? length / natural : 1) / scale,
                1 / scale,
              );
              ctx.fillText(el.textContent, 0, 0);
              ctx.restore();
            }
            source.remove();
          } else if (markup) {
            const svg = new DOMParser().parseFromString(
              markup,
              "image/svg+xml",
            ).documentElement;
            document.body.append(document.importNode(svg, true));
          } else {
            const { canvas, ctx, metrics } = window.prepareCanvas(model);
            document.body.append(canvas);
            const before = ctx.font;
            window.draw(model, ctx, metrics);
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
      results.push({
        source,
        localPage: local + 1,
        page: i + 1,
        kind,
        ...stats,
      });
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
        [
          "",
          r.source + " " + r.localPage,
          r.kind,
          r.changed,
          r.ink,
          r.outputInk,
          "",
        ].join("|"),
      ),
      "",
      "",
    ];
    appendFileSync(process.env.GITHUB_STEP_SUMMARY, lines.join("\n"));
  }
  const comparison = process.argv[2] ?? "all";
  assert.ok(["all", "svg", "canvasReplay", "canvas"].includes(comparison));
  assert.equal(results.length, pages.length * 3);
  for (const item of results) {
    if (comparison !== "all" && item.kind !== comparison) continue;
    assert.ok(item.ink > 0 && item.outputInk > 0);
    assert.equal(item.changed, 0, JSON.stringify(item));
  }
} finally {
  await browser.close();
}
