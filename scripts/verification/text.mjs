import { files, verifyManifest } from "./inputs.mjs";
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { emptyCellFixture } from "../../tests/fixtures/empty-cell.mjs";
import { unzipSync, zipSync, strToU8 } from "fflate";
import assert from "node:assert/strict";
import {
  effectivePadding,
  TableGrid,
  readDocumentText,
  detectLangCategory,
  HwpDocument,
  pageLayout,
  columnAreas,
  textRuns,
} from "../../packages/core/dist/index.js";
function native(mode, paths = files) {
  return execFileSync(
    "cargo",
    [
      "run",
      "--locked",
      "--quiet",
      "--manifest-path",
      "scripts/verification/native/Cargo.toml",
      "--",
      mode,
      ...paths,
    ],
    {
      encoding: "utf8",
      maxBuffer: 64 * 1024 * 1024,
      stdio: ["ignore", "pipe", "inherit"],
    },
  )
    .trimEnd()
    .split("\n");
}
const categories = execFileSync(
  "cargo",
  [
    "run",
    "--quiet",
    "--locked",
    "--manifest-path",
    "scripts/verification/native/Cargo.toml",
    "--",
    "--languages",
  ],
  { maxBuffer: 2 * 1024 * 1024 },
);
let scalarsChecked = 0,
  fonts = 0;
for (let cp = 0; cp <= 0x10ffff; cp++) {
  if (cp >= 0xd800 && cp <= 0xdfff) continue;
  const slot = detectLangCategory(String.fromCodePoint(cp));
  if (slot !== categories[scalarsChecked])
    assert.fail("Language mismatch U+" + cp.toString(16));
  scalarsChecked++;
}
assert.equal(scalarsChecked, categories.length);
const rows = native("--text"),
  queries = native("--queries");
assert.equal(rows.length, files.length);
assert.equal(queries.length, files.length);
function rangeError(fn) {
  try {
    fn();
  } catch (error) {
    assert.ok(error instanceof RangeError);
    return error.message;
  }
  assert.fail("missing range error");
}
let apiParagraphs = 0;
function projectQueries(bytes) {
  const doc = new HwpDocument(bytes);
  try {
    const count = doc.getSectionCount();
    const sections = Array.from({ length: count }, (_, i) => {
      const size = doc.getParagraphCount(i);
      const paragraphs = Array.from({ length: size }, (_, j) => {
        const n = doc.getParagraphLength(i, j);
        apiParagraphs++;
        return [
          n,
          doc.getTextRange(i, j, 0, n),
          doc.getTextRange(i, j, Math.floor(n / 2), 5),
          rangeError(() => doc.getTextRange(i, j, n + 1, 1)),
        ];
      });
      return [
        doc.getPageDef(i),
        size,
        paragraphs,
        rangeError(() => doc.getParagraphLength(i, size)),
      ];
    });
    return [
      doc.getSourceFormat(),
      doc.isEmptyDocument(),
      count,
      sections,
      JSON.parse(doc.getStyleList()),
      rangeError(() => doc.getParagraphCount(count)),
    ];
  } finally {
    doc.free();
  }
}
let slots = 0,
  tableCount = 0,
  cells = 0,
  merged = 0,
  nested = 0;
const margins = (p) => [p.left, p.right, p.top, p.bottom];
let zones = 0;
let cellParagraphs = 0,
  cellLines = 0,
  cellScalars = 0;
function projectParagraph(p, depth) {
  if (depth) {
    cellParagraphs++;
    cellLines += p.lines.length;
    cellScalars += p.charOffsets.length;
  }
  return [
    p.text,
    p.charOffsets,
    p.styleId,
    p.paraShapeId,
    p.breakFlags,
    (p.columns ?? []).map((c) => [
      c.columnType,
      c.direction,
      c.columnCount,
      c.sameWidth,
      c.spacing,
      c.widths,
      c.gaps,
      c.proportionalWidths,
      c.separatorType,
      c.separatorWidth,
      c.separatorColor,
    ]),
    textRuns(p).flatMap((r) =>
      Array.from(p.text.slice(r.start, r.end), () => r.charShapeId),
    ),
    p.charShapes.map((c) => [c.startPos, c.charShapeId]),
    p.lines.map((l) => [
      l.textStart,
      l.verticalPos,
      l.lineHeight,
      l.textHeight,
      l.baselineDistance,
      l.lineSpacing,
      l.columnStart,
      l.segmentWidth,
      l.tag,
    ]),
    tables(p, depth),
  ];
}
function tables(p, depth = 0) {
  return (p.tables ?? []).map((t) => {
    tableCount++;
    zones += t.zones.length;
    const grid = new TableGrid(t);
    const owners = [];
    for (let i = 0; i < t.rowCount; i++)
      for (let j = 0; j < t.colCount; j++)
        owners.push(grid.cellIndexAt(i, j) ?? null);
    slots += owners.length;
    if (depth) nested++;
    return [
      t.rowCount,
      t.colCount,
      t.cellSpacing,
      t.repeatHeader,
      margins(t.padding),
      margins(t.outerMargin),
      t.borderFillId,
      t.pageBreak,
      t.zones.map((z) => [
        z.startRow,
        z.startCol,
        z.endRow,
        z.endCol,
        z.borderFillId,
      ]),
      owners,
      t.cells.map((c) => {
        cells++;
        if (c.rowSpan > 1 || c.colSpan > 1) merged++;
        return [
          c.row,
          c.col,
          c.rowSpan,
          c.colSpan,
          c.width,
          c.height,
          c.borderFillId,
          c.isHeader,
          margins(c.padding),
          c.applyInnerMargin,
          margins(effectivePadding(c, t.padding)),
          c.paragraphs.map((p) => projectParagraph(p, depth + 1)),
        ];
      }),
    ];
  });
}
let columnLayouts = 0,
  multiColumn = 0,
  layoutCount = 0,
  tabDefinitions = 0,
  tabItems = 0,
  paraShapeCount = 0,
  shapeCount = 0,
  styles = 0,
  paragraphs = 0,
  lines = 0,
  scalars = 0;
for (const [i, file] of files.entries()) {
  const bytes = readFileSync(file);
  assert.deepEqual(
    projectQueries(bytes),
    JSON.parse(queries[i]),
    file + " queries",
  );
  const { sections, metadata } = readDocumentText(bytes);
  const [
    expected,
    expectedStyles,
    expectedShapes,
    expectedPara,
    pages,
    columns,
    faces,
    expectedTabs,
  ] = JSON.parse(rows[i]);
  assert.deepEqual(
    metadata.tabDefs.map((d) => [
      d.attr,
      d.autoTabLeft,
      d.autoTabRight,
      d.tabs.map((t) => [
        t.position,
        t.hwpxCasePositionChar,
        t.tabType,
        t.fillType,
      ]),
    ]),
    expectedTabs,
    file + " tabs",
  );
  tabDefinitions += metadata.tabDefs.length;
  for (const d of metadata.tabDefs) tabItems += d.tabs.length;
  assert.deepEqual(
    metadata.fontFaces.map((group) =>
      group.map((f) => [
        f.name,
        f.altType,
        f.altName,
        f.typeInfo ? [...f.typeInfo] : null,
        f.defaultName,
        f.substFont ? [f.substFont.face, f.substFont.fontType] : null,
      ]),
    ),
    faces,
    file + " fonts",
  );
  for (const group of faces) fonts += group.length;
  assert.equal(metadata.paraShapes.length, expectedPara.length, file);
  for (const [id, c] of metadata.paraShapes.entries()) {
    assert.deepEqual(
      [
        c.marginLeft,
        c.marginRight,
        c.indent,
        c.spacingBefore,
        c.spacingAfter,
        c.lineSpacing,
        c.lineSpacingType,
        c.alignment,
        c.tabDefId,
        c.numberingId,
        c.borderFillId,
        c.borderSpacing,
        c.headType,
        c.paraLevel,
        c.condenseMinSpace,
        c.autoSpaceKrEn,
        c.autoSpaceKrNum,
        c.englishBreakUnit,
        c.koreanBreakUnit,
      ],
      expectedPara[id],
      file + " paragraph shape " + id,
    );
    paraShapeCount++;
  }
  assert.equal(metadata.charShapes.length, expectedShapes.length, file);
  for (const [id, c] of metadata.charShapes.entries()) {
    assert.deepEqual(
      [
        c.fontIds,
        c.ratios,
        c.spacings,
        c.relativeSizes,
        c.charOffsets,
        c.baseSize,
        c.italic,
        c.bold,
        c.superscript,
        c.subscript,
        c.emboss,
        c.engrave,
        c.kerning,
        c.useFontSpace,
        c.emphasisDot,
        c.borderFillId,
        c.textColor,
        c.shadeColor,
        c.underlineColor,
        c.underlineType,
        c.underlineShape,
        c.strikethrough,
        c.strikeShape,
        c.strikeColor,
        c.outlineType,
        c.shadowType,
        c.shadowColor,
        c.shadowOffsetX,
        c.shadowOffsetY,
      ],
      expectedShapes[id],
      file + " char " + id,
    );
    shapeCount++;
  }
  assert.deepEqual(
    metadata.styles.map((s) => [
      s.localName,
      s.englishName,
      s.styleType,
      s.nextStyleId,
      s.langId,
      s.paraShapeId,
      s.charShapeId,
      s.lockForm,
    ]),
    expectedStyles,
    file,
  );
  styles += metadata.styles.length;
  assert.equal(sections.length, expected.length, file);
  for (const [k, s] of sections.entries()) {
    const p = s.pageDef;
    const computed = [];
    for (const paragraph of s.paragraphs)
      for (const c of paragraph.columns ?? []) {
        if (c.columnCount > 1) multiColumn++;
        for (const n of [1, 2]) {
          computed.push(
            columnAreas(p, c, n).map((a) => [a.x, a.y, a.width, a.height]),
          );
          columnLayouts++;
        }
      }
    assert.deepEqual(computed, columns[k], file + " column layout");
    const [definition, layouts] = pages[k];
    assert.deepEqual(
      [
        p.width,
        p.height,
        p.marginLeft,
        p.marginRight,
        p.marginTop,
        p.marginBottom,
        p.marginHeader,
        p.marginFooter,
        p.marginGutter,
        p.attr,
        p.landscape,
        p.binding,
      ],
      definition,
      file + " paper",
    );
    let layoutIndex = 0;
    for (const dpi of [72, 96, 144])
      for (const n of [1, 2]) {
        const l = pageLayout(p, n, dpi);
        const actual = [
          l.width,
          l.height,
          ...[l.header, l.body, l.footer].flatMap((a) => [
            a.x,
            a.y,
            a.width,
            a.height,
          ]),
        ];
        assert.deepEqual(
          actual,
          layouts[layoutIndex++],
          file + " geometry " + dpi + " " + n,
        );
        layoutCount++;
      }
    assert.equal(s.paragraphs.length, expected[k].length, file);
    for (const [n, p] of s.paragraphs.entries()) {
      const projection = projectParagraph(p, 0);
      assert.deepEqual(
        projection,
        expected[k][n],
        `${file} section ${k} paragraph ${n}`,
      );
      paragraphs++;
      lines += p.lines.length;
      scalars += p.charOffsets.length;
    }
  }
}
console.log({
  documents: files.length,
  fonts,
  scalarsChecked,
  apiParagraphs,
  styles,
  shapeCount,
  tabDefinitions,
  tabItems,
  paraShapeCount,
  layoutCount,
  columnLayouts,
  multiColumn,
  paragraphs,
  lines,
  scalars,
  tableCount,
  zones,
  slots,
  cells,
  merged,
  nested,
  cellParagraphs,
  cellScalars,
  cellLines,
});
verifyManifest(process.argv.includes("--write"));

const controls = [
  "",
  '<secPr/><ctrl><colPr colCount="1"/></ctrl><t/>',
  "<t> </t>",
  "<t>💡</t>",
  "<pic/>",
  "<pic></pic>",
  "<equation/>",
  "<equation></equation>",
  "<compose/>",
  "<unknownObj/>",
  "<textart/>",
  "<ctrl><bookmark name='a'/></ctrl>",
  "<ctrl><fieldEnd/></ctrl>",
  "<tbl/>",
  "<tbl></tbl>",
];
const paths = controls.map((run, i) => {
  const path = "artifacts/empty-query-" + i + ".hwpx";
  const members = unzipSync(emptyCellFixture());
  members["Contents/section0.xml"] = strToU8(
    "<sec><p><run>" + run + "</run></p></sec>",
  );
  writeFileSync(path, zipSync(members, { mtime: new Date(2020, 0, 1) }));
  return path;
});
const answers = native("--queries", paths);
assert.equal(answers.length, paths.length);
for (const [i, path] of paths.entries()) {
  const doc = new HwpDocument(readFileSync(path));
  assert.equal(doc.isEmptyDocument(), JSON.parse(answers[i])[1], controls[i]);
  doc.free();
}
console.log({ emptyDocumentQueries: paths.length });
