import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync, readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { textPagesFixture } from "../../tests/fixtures/text-pages.mjs";
import {
  readDocumentText,
  HwpDocument,
  createTextHwpx,
  layoutStoredTextPages,
  layoutReflowedTextPages,
  ParagraphRangeEditor,
  renderTextPageSvg,
  readFontMetrics,
} from "../../packages/core/dist/index.js";
import { createRequire } from "node:module";
const { SaxesParser } = createRequire(
  new URL("../../packages/core/package.json", import.meta.url),
)("saxes");
const { baselineCommit } = JSON.parse(
  readFileSync("docs/upstream.json", "utf8"),
);
const root = "artifacts/text-pages/";
mkdirSync(root, { recursive: true });
const input = textPagesFixture();
writeFileSync(root + "input.hwpx", input);
const family = "Noto Sans KR";
const font = execFileSync(
  "git",
  [
    "-C",
    "reference/rhwp",
    "show",
    baselineCommit + ":ttfs/opensource/NotoSansKR-Regular.ttf",
  ],
  { maxBuffer: 4 * 1024 * 1024 },
);
const metrics = readFontMetrics(font);
writeFileSync(root + "font.ttf", font);
const pages = layoutStoredTextPages(readDocumentText(input), () => [
  { family, metrics },
]);
function nativePages(name) {
  return JSON.parse(
    execFileSync(
      "cargo",
      [
        "run",
        "--quiet",
        "--locked",
        "--manifest-path",
        "scripts/verification/native/Cargo.toml",
        "--",
        "--svg",
        root + name,
      ],
      { maxBuffer: 16 * 1024 * 1024 },
    ),
  );
}
const rust = nativePages("input.hwpx");
function attributes(svg) {
  let dimensions;
  const glyphs = [];
  const parser = new SaxesParser();
  parser.on("opentag", ({ name, attributes: a }) => {
    if (name === "svg") dimensions = [Number(a.width), Number(a.height)];
    if (name === "text")
      glyphs.push({
        x: Number(a.x),
        y: Number(a.y),
        size: Number(a["font-size"]),
        color: a.fill,
        fit: a.textLength,
        adjust: a.lengthAdjust,
        text: "",
      });
  });
  parser.on("text", (text) => {
    if (glyphs.length && text.trim()) glyphs.at(-1).text += text;
  });
  parser.write(svg).close();
  return { dimensions, glyphs };
}
assert.equal(rust.length, 2);
function compare(root, input, pages, rust, layout = "reflow") {
  const doc = new HwpDocument(input, {
    layout,
    faces: () => [{ family, metrics }],
  });
  assert.equal(doc.pageCount(), rust.length);
  mkdirSync(root, { recursive: true });
  assert.equal(pages.length, rust.length);
  const report = [];
  for (const [i, page] of pages.entries()) {
    const svg = doc.renderPageSvg(i);
    assert.equal(svg, renderTextPageSvg(page));
    writeFileSync(root + i + ".svg", svg);
    writeFileSync(root + i + ".rust.svg", rust[i]);
    const actual = attributes(svg),
      expected = attributes(rust[i]);
    assert.deepEqual(actual.dimensions, expected.dimensions);
    assert.ok(expected.glyphs.length > 0);
    assert.equal(actual.glyphs.length, expected.glyphs.length);
    let error = 0;
    for (const [j, g] of actual.glyphs.entries()) {
      const ref = expected.glyphs[j];
      assert.equal(g.text, ref.text);
      assert.equal(g.color, ref.color);
      assert.equal(g.fit, ref.fit);
      assert.equal(g.adjust, ref.adjust);
      assert.equal(g.size, ref.size);
      error = Math.max(error, Math.abs(g.x - ref.x), Math.abs(g.y - ref.y));
    }
    report.push({
      page: i + 1,
      glyphs: actual.glyphs.length,
      maxPositionErrorPx: error,
    });
    assert.ok(error <= 1e-9, JSON.stringify(report));
  }
  writeFileSync(
    root + "summary.json",
    JSON.stringify(
      {
        baselineCommit,
        inputSha256: createHash("sha256").update(input).digest("hex"),
        fontSha256: createHash("sha256").update(font).digest("hex"),
        family,
        report,
      },
      null,
      2,
    ),
  );
  doc.free();
  console.log(report);
  writeFileSync(root + "pages.json", JSON.stringify(pages));
}
compare(root, input, pages, rust, "stored");
import { unzipSync, zipSync, strToU8, strFromU8 } from "fflate";
const source = readDocumentText(input);
const editor = new ParagraphRangeEditor(source.sections[0].paragraphs);
editor.replaceSelection(["편집 "]);
const reflowed = layoutReflowedTextPages(source, () => [{ family, metrics }], {
  section: 0,
  snapshot: () => editor.snapshot(),
});
const archive = unzipSync(input);
const path = "Contents/section0.xml";
archive[path] = strToU8(
  strFromU8(archive[path])
    .replace("한글 A1", "편집 한글 A1")
    .replace(/<linesegarray>.*?<\/linesegarray>/g, ""),
);
writeFileSync(root + "reflow.hwpx", zipSync(archive));
const original = nativePages("reflow.hwpx");
compare(
  root + "reflow/",
  readFileSync(root + "reflow.hwpx"),
  reflowed,
  original,
);

const longArchive = unzipSync(input);
const paragraphs = Array.from(
  { length: 100 },
  (_, index) => "문단 " + (index + 1),
);
longArchive[path] = strToU8(
  "<sec>" +
    paragraphs
      .map(
        (text) =>
          '<p paraPrIDRef="0"><run charPrIDRef="0"><t>' +
          text +
          "</t></run></p>",
      )
      .join("") +
    "</sec>",
);
const longInput = zipSync(longArchive);
writeFileSync(root + "pagination.hwpx", longInput);
const longModel = readDocumentText(longInput);
const autoPages = layoutReflowedTextPages(longModel, () => [
  { family, metrics },
]);
const autoRust = nativePages("pagination.hwpx");
assert.ok(autoRust.length > 1);
compare(root + "pagination/", longInput, autoPages, autoRust);

// #10917: two independent edits, not undo. Compare every line to the
// original native layout after restoring text near and across page breaks.
for (const paragraph of new Set([
  1,
  ...autoPages.slice(1).map((page) => page.lines[0].paragraph),
  paragraphs.length - 1,
])) {
  const edits = new ParagraphRangeEditor(longModel.sections[0].paragraphs);
  const preview = () =>
    layoutReflowedTextPages(longModel, () => [{ family, metrics }], {
      section: 0,
      snapshot: () => edits.snapshot(),
    });
  const point = { paragraph, offset: 1 };
  edits.select(point);
  edits.replaceSelection(["가"]);
  assert.notDeepEqual(preview(), autoPages);
  edits.select(point, { paragraph, offset: 2 });
  edits.replaceSelection([""]);
  assert.deepEqual(preview(), autoPages);
}

import { flowTableFixture } from "../../tests/fixtures/flow-table.mjs";
const tableInput = flowTableFixture();
writeFileSync(root + "table.hwpx", tableInput);
const tableRust = nativePages("table.hwpx");
const tablePages = layoutReflowedTextPages(readDocumentText(tableInput), () => [
  { family, metrics },
]);
compare(root + "table/", tableInput, tablePages, tableRust);

// Compare word and character spacing, including unbroken Hangul, a
// one-character last line, edge spaces and mixed Latin runs.
for (const alignment of ["JUSTIFY", "DISTRIBUTE", "DISTRIBUTE_SPACE"]) {
  const files = unzipSync(input);
  const header = "Contents/header.xml";
  files[header] = strToU8(
    strFromU8(files[header]).replace(
      'horizontal="LEFT"',
      'horizontal="' + alignment + '"',
    ),
  );
  const samples = [
    "한글 문단 ".repeat(12) + "끝",
    "가나다라마바사".repeat(9),
    "두 단어",
    "  한글  문단  ",
    "가",
    "   ",
    "한글 abc 123 문단 ".repeat(9) + "끝",
  ];
  files[path] = strToU8(
    "<sec>" +
      samples
        .map(
          (text) =>
            '<p paraPrIDRef="0"><run charPrIDRef="0"><t>' +
            text +
            "</t></run></p>",
        )
        .join("") +
      "</sec>",
  );
  const data = zipSync(files, { mtime: new Date(2020, 0, 1) });
  writeFileSync(root + alignment + ".hwpx", data);
  const projected = layoutReflowedTextPages(readDocumentText(data), () => [
    { family, metrics },
  ]);
  compare(
    root + alignment + "/",
    data,
    projected,
    nativePages(alignment + ".hwpx"),
  );
  const key = "stored-" + alignment;
  const segment = (start, top) =>
    `<lineseg textpos="${start}" vertpos="${top}" vertsize="1200" textheight="1200" baseline="960" spacing="600" horzpos="0" horzsize="42520" flags="393216"/>`;
  const first = "한글 문서 ".repeat(6);
  files[path] = strToU8(
    `<sec><p paraPrIDRef="0"><run charPrIDRef="0"><t>${first}마지막 문단</t></run><linesegarray>${segment(0, 0)}${segment(first.length, 1800)}</linesegarray></p><p paraPrIDRef="0"><run charPrIDRef="0"><t>끝</t></run><linesegarray>${segment(0, 3600)}</linesegarray></p></sec>`,
  );
  const saved = zipSync(files, { mtime: new Date(2020, 0, 1) });
  writeFileSync(root + key + ".hwpx", saved);
  compare(
    root + key + "/",
    saved,
    layoutStoredTextPages(readDocumentText(saved), () => [{ family, metrics }]),
    nativePages(key + ".hwpx"),
    "stored",
  );
}

const controlFiles = unzipSync(input);
controlFiles["Contents/header.xml"] = strToU8(
  strFromU8(controlFiles["Contents/header.xml"]).replace(
    'horizontal="LEFT"',
    'horizontal="JUSTIFY"',
  ),
);
const controls = [
  "첫 줄<lineBreak/>둘째 줄",
  "<lineBreak/>시작",
  "중간<lineBreak/><lineBreak/>끝",
  "마지막<lineBreak/>",
  "다음",
  "<lineBreak/>",
  "또 다음",
  "가<tab/>나",
  "<tab/>글",
  "첫째<tab/>둘째<tab/>셋째",
  "글<tab/>A<lineBreak/>가<tab/>B",
];
controlFiles[path] = strToU8(
  "<sec>" +
    controls
      .map(
        (text) =>
          '<p paraPrIDRef="0"><run charPrIDRef="0"><t>' +
          text +
          "</t></run></p>",
      )
      .join("") +
    "</sec>",
);
const controlInput = zipSync(controlFiles, { mtime: new Date(2020, 0, 1) });
writeFileSync(root + "controls.hwpx", controlInput);
compare(
  root + "controls/",
  controlInput,
  layoutReflowedTextPages(readDocumentText(controlInput), () => [
    { family, metrics },
  ]),
  nativePages("controls.hwpx"),
);

const generated = createTextHwpx(
  ["한글 문서", "다음 문단"],
  readFileSync("tests/fixtures/text-preview.png"),
);
writeFileSync(root + "generated.hwpx", generated);
compare(
  root + "generated/",
  generated,
  layoutReflowedTextPages(readDocumentText(generated), () => [
    { family, metrics },
  ]),
  nativePages("generated.hwpx"),
);

for (const count of [3, 26, 50]) {
  const name = "block" + count;
  const input = flowTableFixture(count, true);
  writeFileSync(root + name + ".hwpx", input);
  const pages = layoutReflowedTextPages(readDocumentText(input), () => [
    { family, metrics },
  ]);
  compare(root + name + "/", input, pages, nativePages(name + ".hwpx"));
}

for (const align of ["LEFT", "CENTER", "RIGHT"]) {
  const name = "anchor" + align;
  const files = unzipSync(flowTableFixture(align === "RIGHT" ? 26 : 3, true));
  files[path] = strToU8(
    strFromU8(files[path])
      .replace(
        "<pos ",
        `<pos horzAlign="${align}" horzOffset="750" vertOffset="1500" `,
      )
      .replace(
        '<outMargin left="0" right="0" top="0" bottom="0"',
        '<outMargin left="225" right="375" top="450" bottom="600"',
      ),
  );
  const input = zipSync(files, { mtime: new Date(2020, 0, 1) });
  writeFileSync(root + name + ".hwpx", input);
  compare(
    root + name + "/",
    input,
    layoutReflowedTextPages(readDocumentText(input), () => [
      { family, metrics },
    ]),
    nativePages(name + ".hwpx"),
  );
}
