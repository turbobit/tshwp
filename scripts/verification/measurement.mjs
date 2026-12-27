import { execFileSync } from "node:child_process";
import assert from "node:assert/strict";
import {
  hancomDeviceAdvancePx,
  glyphLetterSpacing,
  findNextTabStop,
  extractTabLeaders,
  positionMeasuredText,
  computeCharPositions,
  measurementParams,
} from "../../packages/core/dist/index.js";
const cases = [];
for (const contract of ["legacy", "hangul2024", "noteReference"])
  for (let flags = 0; flags < 256; flags++)
    for (const regenerated of [false, true])
      cases.push([
        "params",
        {
          contract,
          fontSize: flags & 1 ? 0 : 15,
          resolvedFontSize: !!(flags & 2),
          superscript: !!(flags & 4),
          subscript: !!(flags & 8),
          fontSpaceEm: flags & 16 ? 0.32 : undefined,
          inheritedHalfSpaceEm: !!(flags & 32),
          layoutHalfSpaceEm: flags & 64 ? 0.42 : undefined,
          printInkFontSize: flags & 128 ? 13 : undefined,
          ratio: flags & 1 ? 0 : 0.9,
          defaultTabWidth: flags & 2 ? 22 : 0,
        },
        regenerated,
      ]);
for (const em of [0, 0.25, 0.5, 0.555, 1, 1.25])
  for (const size of [0, 7, 8, 9, 10, 11, 13, 15, 20])
    for (const ratio of [0.5, 0.75, 0.98, 1, 1.2, 1.5])
      for (const spacing of [-0.1, -0.05, 0, 0.05, 0.1])
        for (const space of [true, false])
          cases.push(["advance", em, (size * 100) / 75, ratio, spacing, space]);
for (const size of [0, 8, 16, 20])
  for (const width of [0, 4, 9, 18])
    for (const spacing of [-1, 0, 2])
      cases.push(["spacing", spacing, width, size]);
for (const tabType of [0, 1, 2, 3])
  for (const absX of [-10, 0, 9.49, 9.5, 50, 95, 100, 128])
    for (const width of [0, 32])
      for (const auto of [true, false])
        for (const available of [0, 90, 200])
          for (const indent of [-5, 0, 10])
            cases.push([
              "tab",
              absX,
              [
                { position: 10, tabType: 0, fillType: 0 },
                { position: 120, tabType, fillType: 3 },
              ],
              width,
              auto,
              available,
              indent,
            ]);
for (const text of [
  "가\t12",
  "📚\t  1 2",
  "가\t\t123",
  "한\t글\tA",
  "\t",
  "제목\t\t  ",
])
  for (const inlineTabs of [[], [[80, 0, 256, 0, 0, 0, 9]]])
    for (const ext of [
      [],
      [[100, 0, 515, 0, 0, 0, 9]],
      [
        [0, 0, 0, 0, 0, 0, 9],
        [0, 2, 516, 0, 0, 0, 9],
      ],
    ])
      for (const positions of [
        [0, 10, 50, 95, 100, 110, 120, 125],
        [0, 8, 9, 31, 40],
        [0, 10, 80, 55, 23, 25],
        [0, 12, 15, 20],
      ]) {
        cases.push([
          "leaders",
          text,
          positions,
          {
            fontSize: 16,
            lineXOffset: 0,
            textStartOffset: 5,
            availableWidth: 110,
            defaultTabWidth: 48,
            autoTabRight: false,
            tabStops: [
              { position: 45, tabType: 0, fillType: 2 },
              { position: 112, tabType: 1, fillType: 1 },
            ],
            inlineTabs,
          },
          ext,
        ]);
      }
for (const text of ["가\t12", "A\t  B", "A\t  B\t 3", "\t1\t2", "A\tB\t"])
  for (const inlineTabs of [
    [],
    ...[0, 1, 2, 256, 512, 515, 768, 1024].map((type) => [
      [1500, 0, type, 0, 0, 0, 9],
    ]),
    [
      [0, 0, 0, 0, 0, 0, 9],
      [125, 1, 515, 0, 0, 0, 9],
    ],
  ])
    for (const autoTabRight of [false, true])
      for (const tabType of [0, 1, 2, 3]) {
        const style = {
          fontSize: 16,
          lineXOffset: 3,
          textStartOffset: 5,
          availableWidth: 110,
          defaultTabWidth: 48,
          autoTabRight,
          tabStops: [
            { position: 46, tabType, fillType: 0 },
            { position: 112, tabType: 1, fillType: 1 },
          ],
          inlineTabs,
        };
        cases.push(
          ["positions", text, null, style],
          [
            "positions",
            text,
            null,
            {
              ...style,
              autoLeftTabPosition: 22,
              rightTabBlockWidthOverride: 33,
            },
          ],
        );
      }
for (const text of [
  "각\t나",
  "AᄒᆞᆫB",
  "ᅡᆨㆍ가",
  "ᄀ낙ᆫ",
  "\ua960\ud7b0\ud7cb\t12",
  "\u115f\u11a7\u11ff",
  "\ua97f\ud7c6\ud7fb",
  "\ud7c7\ud7ca\ud7fc",
  "💡가\t나",
  "ᄀᆨᅡ",
  "ㄱㅏ",
  "",
]) {
  for (const tabType of [0, 1, 2, 3]) {
    cases.push([
      "clusters",
      text,
      null,
      {
        fontSize: 16,
        lineXOffset: 3,
        textStartOffset: 5,
        availableWidth: 110,
        defaultTabWidth: 48,
        autoTabRight: false,
        tabStops: [{ position: 90, tabType, fillType: 0 }],
        inlineTabs: [],
      },
    ]);
  }
}
const results = execFileSync(
  "cargo",
  [
    "run",
    "--quiet",
    "--locked",
    "--manifest-path",
    "scripts/verification/native/Cargo.toml",
    "--",
    "--measure",
  ],
  {
    encoding: "utf8",
    input: cases.map((c) => JSON.stringify(c)).join("\n") + "\n",
  },
)
  .trim()
  .split("\n");
assert.equal(results.length, cases.length);
for (const [i, [op, ...args]] of cases.entries()) {
  const expected = JSON.parse(results[i]);
  if (op === "params")
    assert.deepEqual(
      measurementParams(...args),
      expected,
      JSON.stringify(cases[i]),
    );
  else if (op === "clusters") {
    const [clusters, target] = expected;
    let k = 0;
    const actual = computeCharPositions(args[0], args[2], (...input) => {
      const cluster = clusters[k++];
      assert.deepEqual(input, cluster.slice(0, 3));
      return cluster[3];
    });
    assert.equal(k, clusters.length);
    assert.equal(actual.length, target.length);
    for (const [n, x] of actual.entries())
      assert.ok(
        Math.abs(x - target[n]) <= 1e-9,
        JSON.stringify([args[0], actual, target]),
      );
  } else if (op === "positions") {
    const [widths, target] = expected;
    const actual = positionMeasuredText(args[0], widths, args[2]);
    assert.equal(actual.length, target.length);
    for (const [n, x] of actual.entries())
      if (Math.abs(x - target[n]) > 1e-9 || !Number.isFinite(x))
        assert.fail(JSON.stringify([cases[i], actual, target]));
  } else if (op === "leaders") {
    assert.deepEqual(
      extractTabLeaders(...args).map((l) => [l.startX, l.endX, l.fillType]),
      expected,
      JSON.stringify(cases[i]),
    );
  } else if (op === "tab") {
    const { position, tabType, fillType } = findNextTabStop(...args);
    assert.deepEqual(
      [position, tabType, fillType],
      expected,
      JSON.stringify(cases[i]),
    );
  } else {
    const value = (
      op === "advance" ? hancomDeviceAdvancePx : glyphLetterSpacing
    )(...args);
    assert.ok(
      Math.abs(value - expected) <= 1e-12,
      JSON.stringify([cases[i], value, expected]),
    );
  }
}
console.log({ measurementCases: cases.length });
