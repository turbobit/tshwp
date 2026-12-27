import { execFileSync } from "node:child_process";
import { styledFixture } from "../../tests/fixtures/styled.mjs";
import { inlineTableFixture } from "../../tests/fixtures/inline-table.mjs";
import { readFileSync, writeFileSync } from "node:fs";
import { files, baselineCommit, verifyManifest } from "./inputs.mjs";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import {
  charOverlapPlainText,
  puaToTextSurface,
  canBreakBeforeToken,
  canBreakAfterToken,
  fitTextToken,
  wrapOverflowToken,
  LineSpaceBudget,
  lineBreakToleranceHu,
  automaticGap,
  isLineStartForbidden,
  isLineEndForbidden,
  composeTextLines,
  resolveFontMetrics,
  scriptDrawMetrics,
  lineTextStarts,
  readDocumentText,
} from "../../packages/core/dist/index.js";
const load = (name) =>
  JSON.parse(readFileSync("tests/golden/" + name + ".json", "utf8"));
const { baselineCommit: streamBaseline, summary } = load("streams");
assert.equal(streamBaseline, baselineCommit);
verifyManifest();
assert.deepEqual(
  files.slice(0, summary.length),
  summary.map((x) => x.path),
);
const inputs = files.map((path, i) => ({ path, sha256: summary[i]?.sha256 }));
// Line-only regression inputs from the pinned tree. Do not redistribute the samples.
for (const [name, sha256] of [
  [
    "issue6029/3200477_icao_procedure.hwpx",
    "d3fb34289a9a49315510a70166aa4451a11e71eb79c7ac129fdf9da6426f75a2",
  ],
  [
    "docs1269/3092361.hwpx",
    "45770d556aa555f92cd3501bb9ee1afb888854280bdcbec5ccbcf4e77e6a1bb3",
  ],
  [
    "char_overlap/hancom-mac-shapes.hwp",
    "b1c1a9c04bf63b8093e163d419a600be69a7306242fa4237c182160643ac9432",
  ],
  [
    "char_overlap/hancom-mac-shapes.hwpx",
    "b85d469c5ef101712261e07dc4686ea28360301327e06f459b401f70eb69889f",
  ],
  [
    "issue8441/156578788-tac-logo-line.hwp",
    "d775576934f8924b69737ec483690093c15c735be395e86916c06334a51ccdb3",
  ],
  [
    "issue8441/156669499-tac-logo-line.hwpx",
    "a461bb573cdccac3a01fcf400d32013b2c62ed23fc5816ba8d04581476c9deb4",
  ],
  [
    "issue8441/156715172-tac-table-picture.hwpx",
    "da3ec81e6ca1e26a1db5b1b858a0a33b2c6918950815f93b3d87393620174da3",
  ],
  [
    "issue10465/tac-table-text-host-offset-0.hwpx",
    "b304dc86569d9eee0640351d5dad9ab53ca3e72a02381f3adea5baced94c61e9",
  ],
  [
    "issue10465/tac-table-text-host-offset-206.hwpx",
    "39b5646ec2ea6c8ed88a637c269d5091eb167ed8d67e5acf90fa22e4a9cf3f3d",
  ],
  [
    "issue6167/leading_space_tac_table.hwpx",
    "e7ae566259521cc7a89a5aae35988dfd47892bfca71cf2268735c994e6ad85fa",
  ],
  [
    "issue6300/trade_report_forced_break_object.hwp",
    "6eae8426f82676bee40019fa85f86552fed9e07a95672171fef2ed4979c17861",
  ],
]) {
  const path = `artifacts/hwpx/${name.split("/").at(-1)}`;
  writeFileSync(
    path,
    execFileSync(
      "git",
      ["-C", "reference/rhwp", "show", `HEAD:samples/${name}`],
      { maxBuffer: 16 * 1024 * 1024 },
    ),
  );
  inputs.push({ path, sha256 });
}
const generated = "artifacts/hwpx/inline-table.hwpx";
writeFileSync(generated, inlineTableFixture());
inputs.push({ path: generated });
const styledPath = "artifacts/hwpx/styled.hwpx";
writeFileSync(styledPath, styledFixture());
inputs.push({ path: styledPath });
if (process.argv.includes("--self-closing-compose")) {
  const path = "artifacts/hwpx/self-closing-compose.hwpx";
  writeFileSync(path, styledFixture(true));
  inputs.unshift({ path });
}
const rows = execFileSync(
  "cargo",
  [
    "run",
    "--quiet",
    "--locked",
    "--manifest-path",
    "scripts/verification/native/Cargo.toml",
    "--",
    "--lines",
    ...inputs.map((x) => x.path),
  ],
  { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 },
)
  .trimEnd()
  .split("\n");
assert.equal(rows.length, inputs.length);
let metricSlots = 0,
  overlapCount = 0,
  pictureCount = 0,
  tabCount = 0,
  runs = 0,
  count = 0,
  paragraphs = 0,
  failed = 0;
for (const [i, file] of inputs.entries()) {
  const bytes = readFileSync(file.path);
  if (file.sha256)
    assert.equal(createHash("sha256").update(bytes).digest("hex"), file.sha256);
  const [expected, metrics] = JSON.parse(rows[i]);
  const doc = readDocumentText(bytes);
  assert.equal(metrics.length, doc.metadata.charShapes.length, file.path);
  for (const [id, c] of doc.metadata.charShapes.entries()) {
    const values = Array.from({ length: 7 }, (_, lang) =>
      resolveFontMetrics(c, lang),
    );
    for (const [column, key] of [
      "fontSize",
      "letterSpacing",
      "ratio",
      "fontPosition",
    ].entries()) {
      assert.deepEqual(
        values.map((m) => m[key]),
        metrics[id][column],
        file.path + " " + id + " " + key,
      );
    }
    assert.deepEqual(
      [c.superscript, c.subscript],
      metrics[id].slice(4),
      file.path + " script " + id,
    );
    metricSlots += 7;
  }
  let index = 0;
  function check(p) {
    const lines = composeTextLines(p);
    const actual = lines.map((l) => [
      l.charStart,
      l.text,
      l.hasLineBreak,
      l.lineHeight,
      l.baselineDistance,
      l.lineSpacing,
      l.columnStart,
      l.segmentWidth,
      l.runs.map((r) => [r.text, r.charShapeId, r.language]),
    ]);
    const [placements, pictures, overlaps, extensions, shift, starts, target] =
      expected[index++];
    assert.deepEqual(
      p.tabExtended ?? [],
      extensions,
      file.path + " tab " + index,
    );

    assert.deepEqual(
      (p.pictures ?? []).map((pic) => [pic.treatAsChar, pic.textPosition]),
      pictures,
      file.path + " picture " + index,
    );
    assert.deepEqual(
      (p.overlaps ?? []).map((c) => [
        c.textPosition,
        c.text,
        c.borderType,
        c.innerCharSize,
        c.expansion,
        c.charShapeIds,
        c.hwpWireChars,
        charOverlapPlainText(c),
        puaToTextSurface(charOverlapPlainText(c)),
      ]),
      overlaps,
      file.path + " overlap " + index,
    );
    overlapCount += overlaps.length;
    pictureCount += p.pictures?.length ?? 0;
    tabCount += extensions.length;
    assert.deepEqual(
      (p.tables ?? []).map((t) => [t.treatAsChar, t.height, t.textPosition]),
      placements,
      file.path + " " + index,
    );
    assert.equal(p.hwpxAxisShift ?? 0, shift, file.path);
    assert.deepEqual(lineTextStarts(p), starts, file.path);
    if (JSON.stringify(actual) !== JSON.stringify(target)) {
      if (failed < 8) {
        console.error(file.path, index - 1, lines.length, target.length);
        const k = actual.findIndex(
          (a, j) => JSON.stringify(a) !== JSON.stringify(target[j]),
        );
        console.error(JSON.stringify([actual[k], target[k]]).slice(0, 260));
      }
      failed++;
    }
    for (const line of lines) runs += line.runs.length;
    count += lines.length;
    paragraphs++;
    for (const t of p.tables ?? [])
      for (const c of t.cells) for (const child of c.paragraphs) check(child);
  }
  for (const s of doc.sections) for (const p of s.paragraphs) check(p);
  assert.equal(index, expected.length);
}
console.log({
  inputs: inputs.length,
  paragraphs,
  metricSlots,
  lines: count,
  runs,
  tabCount,
  pictureCount,
  overlapCount,
  failed,
});
assert.equal(failed, 0);
const flags = execFileSync(
  "cargo",
  [
    "run",
    "--quiet",
    "--locked",
    "--manifest-path",
    "scripts/verification/native/Cargo.toml",
    "--",
    "--line-rules",
  ],
  { maxBuffer: 2 * 1024 * 1024 },
);
const spacing = { autoSpaceKrEn: true, autoSpaceKrNum: true };
const size = (left) => (left ? 13.33 : 16);
const offsets = [0, 1];
const spaced = (a, b) =>
  Number(automaticGap(spacing, a, b, offsets, 1, size) > 0);
let scalar = 0;
for (let cp = 0; cp <= 0x10ffff; cp++) {
  if (cp >= 0xd800 && cp <= 0xdfff) continue;
  const ch = String.fromCodePoint(cp);
  const value =
    Number(isLineStartForbidden(ch)) |
    (Number(isLineEndForbidden(ch)) << 1) |
    (spaced(ch, "A") << 2) |
    (spaced("1", ch) << 3) |
    (spaced("한", ch) << 4) |
    (spaced(ch, "글") << 5);
  if (value !== flags[scalar++])
    assert.fail("line rule mismatch U+" + cp.toString(16));
}
assert.equal(scalar, flags.length);
console.log({ lineRuleScalars: scalar });
const replacements = JSON.parse(
  execFileSync(
    "cargo",
    [
      "run",
      "--quiet",
      "--locked",
      "--manifest-path",
      "scripts/verification/native/Cargo.toml",
      "--",
      "--symbols",
    ],
    { encoding: "utf8" },
  ),
);
for (let cp = 0; cp <= 0x10ffff; cp++) {
  if (cp >= 0xd800 && cp <= 0xdfff) continue;
  const ch = String.fromCodePoint(cp);
  assert.equal(
    puaToTextSurface(ch),
    replacements[cp] ?? ch,
    "symbol U+" + cp.toString(16),
  );
}
console.log({ symbols: Object.keys(replacements).length });
const scripts = JSON.parse(
  execFileSync(
    "cargo",
    [
      "run",
      "--quiet",
      "--locked",
      "--manifest-path",
      "scripts/verification/native/Cargo.toml",
      "--",
      "--scripts",
    ],
    { encoding: "utf8" },
  ),
);
assert.equal(scripts.length, 3 * 4 * 256);
for (const [profile, sup, sub, pos, [fontSize, baseline]] of scripts) {
  assert.deepEqual(scriptDrawMetrics(profile, 13.33, 27.5, sup, sub, pos), {
    fontSize,
    baseline,
  });
}
console.log({ scriptCases: scripts.length });

const spaceCases = [],
  actualSpaces = [];
for (const text of [" ", "    ", "  한 😀  ", "A   ", "\t ", "\u00a0 "]) {
  for (const percent of [0, 33, 50, 75, 100]) {
    for (const available of [2720, 12159, 12160, 38640]) {
      for (const widthPx of [-1, 1 / 75, 3.999999999, 4.5999]) {
        const line = new LineSpaceBudget(percent);
        const widths = [];
        for (const ch of text) {
          widths.push(widthPx);
          line.push(ch, widthPx);
        }
        for (const overflow of [0, 1, 300]) {
          for (const object of [null, [available + 1, 1], [available + 1, 0]]) {
            const width = available + overflow;
            spaceCases.push([text, widths, percent, width, available, object]);
            actualSpaces.push([
              line.savingsHu,
              line.overflowingSpaceCut(
                0,
                widths.length - 1,
                width,
                available,
                object ? { endHu: object[0], savingsHu: object[1] } : undefined,
              ) ?? null,
              lineBreakToleranceHu(available),
            ]);
          }
        }
      }
    }
  }
}
const expectedSpaces = execFileSync(
  "cargo",
  [
    "run",
    "--quiet",
    "--locked",
    "--manifest-path",
    "scripts/verification/native/Cargo.toml",
    "--",
    "--spaces",
  ],
  { input: JSON.stringify(spaceCases), encoding: "utf8" },
)
  .trim()
  .split(/\r?\n/);
assert.equal(actualSpaces.length, expectedSpaces.length);
for (const [i, row] of expectedSpaces.entries()) {
  assert.deepEqual(
    actualSpaces[i],
    JSON.parse(row),
    JSON.stringify(spaceCases[i]),
  );
}
console.log({ spaceCases: actualSpaces.length });

const wrapCases = [],
  wrapOutput = [];
for (const token of [
  "",
  "😀",
  "A",
  "123456789",
  "😀한A〇中Ａあᄀ",
  "각abc",
  "JKL",
]) {
  for (const prefix of ["", "한😀 "])
    for (const firstLine of [false, true])
      for (const maxFontSizePx of [9, 13.33]) {
        for (const widths of [
          [],
          [0, 2.999999999, 3.1],
          [12, -0.5, 7.9, 1, 5.99, 6, 4, 5, 6],
        ]) {
          for (const firstWidthHu of [0, 449, 450, 901, 1600])
            for (const normalWidthHu of [300, 900, 1700]) {
              const tokenStart = Array.from(prefix).length,
                occupiedHu = prefix ? 375 : 0;
              const gapsHu = Array.from(prefix + token, (_, i) =>
                i % 2 ? 75 : 125,
              );
              const baseWidthPx = 14.25;
              wrapCases.push([
                prefix + token,
                tokenStart,
                0,
                occupiedHu,
                maxFontSizePx,
                firstWidthHu,
                normalWidthHu,
                firstLine,
                widths,
                baseWidthPx,
                gapsHu,
              ]);
              const out = wrapOverflowToken(token, widths, {
                baseWidthPx,
                gapsHu,
                tokenStart,
                lineStart: 0,
                occupiedHu,
                maxFontSizePx,
                firstWidthHu,
                normalWidthHu,
                firstLine,
              });
              wrapOutput.push([
                out.lines.map((l) => [
                  l.start,
                  l.end,
                  l.maxFontSizePx,
                  l.hasLineBreak,
                ]),
                out.lineStart,
                out.occupiedHu,
                out.maxFontSizePx,
              ]);
            }
        }
      }
}
const expectedWrap = execFileSync(
  "cargo",
  [
    "run",
    "--quiet",
    "--locked",
    "--manifest-path",
    "scripts/verification/native/Cargo.toml",
    "--",
    "--char-wrap",
  ],
  { input: JSON.stringify(wrapCases), encoding: "utf8" },
)
  .trim()
  .split(/\r?\n/);
assert.equal(wrapOutput.length, expectedWrap.length);
for (const [i, row] of expectedWrap.entries())
  assert.deepEqual(
    wrapOutput[i],
    JSON.parse(row),
    JSON.stringify(wrapCases[i]),
  );
console.log({ wrapCases: wrapCases.length });

const fitCases = [],
  fitResults = [];
for (const availableHu of [2720, 15200, 38640]) {
  for (const excess of [0, 15, 16, 50, 51, 75]) {
    for (const beforeSeparatorHu of [undefined, availableHu - 1, availableHu]) {
      for (const trailingSpacingPx of [-1, 0, 0.4])
        for (const pairAdjustmentHu of [-10, 0, 10]) {
          for (let flags = 0; flags < 8; flags++) {
            const occupiedHu = availableHu - 100,
              advanceHu = 100 + excess,
              savingsHu = 50;
            const atWrittenLineEnd = !!(flags & 1),
              fitTerminalInk = !!(flags & 2),
              allowMetricTolerance = !!(flags & 4);
            fitCases.push([
              occupiedHu,
              advanceHu,
              availableHu,
              savingsHu,
              beforeSeparatorHu,
              trailingSpacingPx,
              pairAdjustmentHu,
              atWrittenLineEnd,
              fitTerminalInk,
              allowMetricTolerance,
            ]);
            const fit = fitTextToken({
              occupiedHu,
              advanceHu,
              availableHu,
              savingsHu,
              beforeSeparatorHu,
              trailingSpacingPx,
              pairAdjustmentHu,
              atWrittenLineEnd,
              fitTerminalInk,
              allowMetricTolerance,
            });
            fitResults.push([fit.fitWidthHu, fit.fits]);
          }
        }
    }
  }
}
const fitOracle = execFileSync(
  "cargo",
  [
    "run",
    "--quiet",
    "--locked",
    "--manifest-path",
    "scripts/verification/native/Cargo.toml",
    "--",
    "--token-fit",
  ],
  { input: JSON.stringify(fitCases), encoding: "utf8" },
)
  .trim()
  .split(/\r?\n/);
assert.equal(fitResults.length, fitOracle.length);
for (const [i, row] of fitOracle.entries())
  assert.deepEqual(fitResults[i], JSON.parse(row), JSON.stringify(fitCases[i]));
console.log({ fitCases: fitCases.length });

const boundaryCases = [],
  boundaryResults = [];
for (const prev of Array.from(
  "a가ㆍ(《<₩-․∙\ufffc\u2060\ufeff 　\u0085😀中あ★",
))
  for (const body of [
    "",
    "가",
    "ㆍ",
    "가>",
    "가\n>",
    "가<다>",
    "A",
    "1",
    "3)",
    "°",
    "“",
    "--",
    "-",
    "★",
    "ℓ",
    "😀",
    "。",
    "中。",
    "あ",
    "㌀",
    "․",
    "‧",
    "\ufffc",
    " ",
    "\ufeff",
  ])
    for (const line of [0, 1])
      for (const unit of [0, 1]) {
        const chars = Array.from(prev + body);
        boundaryCases.push([prev + body, 1, line, unit]);
        boundaryResults.push([
          canBreakBeforeToken(chars, 1, line, unit),
          canBreakAfterToken(chars.slice(1), unit),
        ]);
      }
const boundaryOracle = execFileSync(
  "cargo",
  [
    "run",
    "--quiet",
    "--locked",
    "--manifest-path",
    "scripts/verification/native/Cargo.toml",
    "--",
    "--boundaries",
  ],
  { input: JSON.stringify(boundaryCases), encoding: "utf8" },
)
  .trim()
  .split(/\r?\n/);
assert.equal(boundaryResults.length, boundaryOracle.length);
for (const [i, row] of boundaryOracle.entries())
  assert.deepEqual(
    boundaryResults[i],
    JSON.parse(row),
    JSON.stringify(boundaryCases[i]),
  );
console.log({ boundaryCases: boundaryCases.length });
