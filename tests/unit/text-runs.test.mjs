import { test } from "node:test";
import assert from "node:assert/strict";
import { textRuns } from "../../packages/core/dist/index.js";
test("UTF-16 run boundaries skip hidden controls and combine repeated ids", () => {
  const p = {
    text: "가💡\tZ",
    charOffsets: [8, 9, 11, 19],
    charShapes: [
      { startPos: 0, charShapeId: 1 },
      { startPos: 9, charShapeId: 2 },
      { startPos: 9, charShapeId: 3 },
      { startPos: 11, charShapeId: 3 },
      { startPos: 15, charShapeId: 4 },
    ],
  };
  const runs = textRuns(p);
  assert.deepEqual(
    runs.map((r) => [p.text.slice(r.start, r.end), r.charShapeId]),
    [
      ["가", 1],
      ["💡\t", 3],
      ["Z", 4],
    ],
  );
  assert.deepEqual(textRuns({ ...p, text: "" }), []);
  assert.deepEqual(textRuns({ ...p, charShapes: [] }), [
    { start: 0, end: 5, charShapeId: 0 },
  ]);
});
