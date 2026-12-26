import { parse } from "yaml";
import { readFileSync, readdirSync } from "node:fs";
import assert from "node:assert/strict";
const dir = ".github/ISSUE_TEMPLATE";
const files = readdirSync(dir).filter(
  (name) => name.endsWith(".yml") && name !== "config.yml",
);
assert.equal(files.length, 9);
const names = new Set();
for (const file of files) {
  const form = parse(readFileSync(`${dir}/${file}`, "utf8"));
  assert.ok(form.name && form.description);
  names.add(form.name);
  assert.ok(
    form.body.some(
      (item) => item.type === "textarea" && item.validations.required === false,
    ),
  );
}
assert.equal(names.size, files.length);
