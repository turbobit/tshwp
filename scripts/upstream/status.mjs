import { readFileSync, existsSync } from "node:fs";
import assert from "node:assert/strict";
const load = (file) => JSON.parse(readFileSync(file, "utf8"));
const map = load("docs/porting/porting-map.json");
assert.equal(map.baselineCommit, load("docs/upstream.json").baselineCommit);
for (const m of map.modules) {
  assert.ok(!m.verified || m.implemented);
  for (const path of [...m.typescript, ...m.tests])
    assert.ok(existsSync(path), path);
  for (const id of m.dependencies)
    assert.ok(map.modules.some((other) => other.id === id));
}
console.log("Tracked subset only", {
  tracked: map.modules.length,
  implemented: map.modules.filter((m) => m.implemented).length,
  verified: map.modules.filter((m) => m.verified).length,
  apiCandidates: load("docs/porting/api.json").api.length,
});
