import { test } from "node:test";
import assert from "node:assert/strict";
import { composeTextLines } from "../../packages/core/dist/index.js";
const line = (textStart, verticalPos = 0) => ({
  textStart,
  verticalPos,
  lineHeight: 1000,
  textHeight: 900,
  baselineDistance: 800,
  lineSpacing: 200,
  columnStart: 0,
  segmentWidth: 3200,
  tag: 0,
});
test("stored HWP offsets separate hidden controls, supplementary characters and hard breaks", () => {
  const lines = composeTextLines({
    text: "A💡한\nB",
    charCount: 15,
    charOffsets: [8, 9, 11, 12, 13],
    lines: [line(0), line(11, 900)],
  });
  assert.deepEqual(
    lines.map((l) => [l.charStart, l.text, l.hasLineBreak, l.lineHeight]),
    [
      [0, "A💡", false, 700],
      [2, "한", true, 1000],
      [4, "B", false, 1000],
    ],
  );
});
test("decreasing segment start yields an empty range, keeping the next line intact", () => {
  const lines = composeTextLines({
    text: "ABCDE",
    charOffsets: [0, 1, 2, 3, 4],
    lines: [line(4), line(0)],
  });
  assert.deepEqual(
    lines.map((l) => l.text),
    ["", "ABCDE"],
  );
});
test("unmeasured fallback prefers word boundaries, keeps trailing spaces and respects newlines", () => {
  const text =
    "가".repeat(30) + " " + "💡".repeat(25) + "\n한" + " ".repeat(100);
  const lines = composeTextLines({ text, lines: [] });
  assert.deepEqual(
    lines.map((l) => l.charStart),
    [0, 31, 57],
  );
  assert.equal(lines.map((l) => l.text).join(""), text);
  assert.equal(lines.at(-1).hasLineBreak, false);
});
