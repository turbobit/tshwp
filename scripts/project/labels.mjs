import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
const groups = JSON.parse(readFileSync(".github/labels.json", "utf8"));
for (const [prefix, { color, names }] of Object.entries(groups)) {
  for (const name of names) {
    const label = prefix === "origin" ? name : `${prefix}:${name}`;
    if (process.argv[2] === "--apply")
      execFileSync(
        "gh",
        [
          "label",
          "create",
          label,
          "--color",
          color,
          "--repo",
          "turbobit/tshwp",
        ],
        { stdio: "inherit" },
      );
    else console.log(label, color);
  }
}
