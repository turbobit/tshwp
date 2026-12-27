import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { inflateRawSync } from "node:zlib";
import { createHash } from "node:crypto";
import assert from "node:assert/strict";
import {
  CfbReader,
  parseFileHeader,
  readRecords,
  readDocInfoMetadata,
} from "../../packages/core/dist/index.js";
const { baselineCommit } = JSON.parse(
  readFileSync("docs/upstream.json", "utf8"),
);
const root = "reference/rhwp";
const git = (...args) =>
  execFileSync("git", ["-C", root, ...args], { encoding: "utf8" }).trim();
assert.equal(git("rev-parse", "HEAD"), baselineCommit);
assert.equal(git("status", "--porcelain", "--untracked-files=no"), "");
const paths = git("ls-files", "template/*.hwp")
  .split("\n")
  .map((name) => `${root}/${name}`);
const raw = execFileSync(
  "cargo",
  [
    "run",
    "--locked",
    "--quiet",
    "--manifest-path",
    "scripts/verification/native/Cargo.toml",
    "--",
    ...paths,
  ],
  {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "inherit"],
    maxBuffer: 64 * 1024 * 1024,
  },
);
const lines = raw.trimEnd().split("\n");
assert.equal(lines.length, paths.length);
const sha = (data) => createHash("sha256").update(data).digest("hex");
const summary = [];
for (const [i, path] of paths.entries()) {
  const expected = JSON.parse(lines[i]);
  const bytes = readFileSync(path);
  const cfb = new CfbReader(bytes);
  const header = cfb.readFileHeader();
  const { version: v, flags } = parseFileHeader(header);
  assert.ok(!flags.encrypted && !flags.distribution);
  const info = cfb.readStream("/DocInfo");
  const body = cfb.readStream("/BodyText/Section0");
  // Verification adapter only. Core decompression remains a separate port.
  function records(b) {
    return readRecords(flags.compressed ? inflateRawSync(b) : b).map((r) => [
      r.tagId,
      r.level,
      r.size,
      [...r.data],
    ]);
  }
  const {
    properties: p,
    printMethod,
    fontFaces,
  } = readDocInfoMetadata(flags.compressed ? inflateRawSync(info) : info);
  assert.ok(p);
  const metadata = [
    [
      p.sectionCount,
      p.pageStartNum,
      p.footnoteStartNum,
      p.endnoteStartNum,
      p.pictureStartNum,
      p.tableStartNum,
      p.equationStartNum,
      p.caretListId,
      p.caretParaId,
      p.caretCharPos,
    ],
    printMethod,
    fontFaces.map((group) =>
      group.map((f) => [
        f.name,
        f.altType,
        f.altName,
        f.typeInfo ? [...f.typeInfo] : null,
        f.defaultName,
        f.substFont?.fontType ?? null,
      ]),
    ),
  ];
  const actual = [
    [v.major, v.minor, v.build, v.revision].join("."),
    [...header],
    [...info],
    [...body],
    records(info),
    records(body),
    metadata,
  ];
  assert.deepEqual(actual, expected, path);
  summary.push({
    path,
    sha256: sha(bytes),
    rustOutputSha256: sha(JSON.stringify(expected.slice(0, 6))),
    metadataSha256: sha(JSON.stringify(expected[6])),
    faces: fontFaces.flat().length,
    docInfoRecords: expected[4].length,
    section0Records: expected[5].length,
  });
}
const output = { baselineCommit, summary };
const file = "tests/golden/streams.json";
if (process.argv.includes("--write"))
  writeFileSync(file, `${JSON.stringify(output, null, 2)}\n`);
else assert.deepEqual(output, JSON.parse(readFileSync(file, "utf8")));
console.log(
  paths.length,
  "HWP templates matched for header, DocInfo, Section0 and records",
);
