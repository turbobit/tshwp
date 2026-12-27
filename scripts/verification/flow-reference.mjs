import { execFileSync, spawnSync } from "node:child_process";
import {
  readFileSync,
  writeFileSync,
  existsSync,
  mkdirSync,
  copyFileSync,
  statSync,
} from "node:fs";
import { dirname, resolve } from "node:path";
import assert from "node:assert/strict";

export function referenceFlow(
  cases,
  { observe = false, vertical = false, table = false } = {},
) {
  const { baselineCommit } = JSON.parse(
    readFileSync("docs/upstream.json", "utf8"),
  );
  const git = (...args) =>
    execFileSync("git", ["-C", "reference/rhwp", ...args], {
      encoding: "utf8",
      maxBuffer: 16 * 1024 * 1024,
    });
  assert.match(baselineCommit, /^[a-f0-9]{40}$/);
  assert.equal(git("rev-parse", "HEAD").trim(), baselineCommit);
  assert.equal(git("status", "--porcelain", "--untracked-files=no").trim(), "");
  const root = "artifacts/flow/" + baselineCommit;
  const reference = root + "/rhwp";
  const put = (path, data) => {
    if (existsSync(path) && readFileSync(path, "utf8") === data) return;
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, data);
  };
  const module = "src/renderer/composer/line_breaking.rs",
    composer = "src/renderer/composer.rs";
  for (const file of git(
    "ls-files",
    "-z",
    "--",
    "src",
    "crates",
    "vendor",
    "assets",
    "saved/blank2010.hwp",
    "Cargo.toml",
    "build.rs",
    "packaging/crates-io",
  ).split("\0")) {
    if (!file || file === module || file === composer) continue;
    const from = "reference/rhwp/" + file,
      to = reference + "/" + file;
    if (
      existsSync(to) &&
      statSync(from).size === statSync(to).size &&
      readFileSync(from).equals(readFileSync(to))
    )
      continue;
    mkdirSync(dirname(to), { recursive: true });
    copyFileSync(from, to);
  }
  put(
    reference + "/" + module,
    readFileSync("reference/rhwp/" + module, "utf8") +
      "\n" +
      readFileSync("scripts/verification/flow-reference.rs", "utf8"),
  );
  put(
    reference + "/" + composer,
    readFileSync("reference/rhwp/" + composer, "utf8") +
      "\npub use line_breaking::{tshwp_flow,tshwp_vertical,tshwp_table};\n",
  );
  put(
    root + "/Cargo.toml",
    readFileSync("scripts/verification/native/Cargo.toml", "utf8").replace(
      "../../../reference/rhwp",
      "rhwp",
    ),
  );
  put(
    root + "/Cargo.lock",
    readFileSync("scripts/verification/native/Cargo.lock", "utf8"),
  );
  put(
    root + "/src/main.rs",
    `fn main(){
 if std::env::args().nth(1).as_deref()==Some("table"){
 let input:Vec<(u16,u16,u16,Vec<(u16,u16,u16,u16,i32,i32)>,Vec<f64>)>=serde_json::from_reader(std::io::stdin()).unwrap();
 for (r,c,s,cells,heights) in input{
 println!("{}",rhwp::renderer::composer::tshwp_table(r,c,s,cells,heights));
 }
 return;
 }
 if std::env::args().nth(1).as_deref()==Some("vertical"){
 let input:Vec<(f64,u8,f64)>=serde_json::from_reader(std::io::stdin()).unwrap();
 for (size,kind,value) in input{
 println!("{}",serde_json::json!(rhwp::renderer::composer::tshwp_vertical(size,kind,value)));
 }
 return;
 }
 let input:Vec<(String,u8,u8,f64,u8,Option<Vec<f64>>,bool,Vec<i32>)>=serde_json::from_reader(std::io::stdin()).unwrap();
 for (text,en,ko,width,percent,advances,observe,gaps) in input {
 println!("{}",rhwp::renderer::composer::tshwp_flow(&text,en,ko,width,percent,advances,observe,gaps));
 }
 }`,
  );
  const target = resolve("artifacts/flow/target");
  execFileSync(
    "cargo",
    [
      "build",
      "--locked",
      "--quiet",
      "--manifest-path",
      root + "/Cargo.toml",
      "--target-dir",
      target,
    ],
    { stdio: "inherit" },
  );
  // Keep compilation outside the probe deadline. Target the child directly so
  // terminating the comparison does not leave a native process behind.
  const result = spawnSync(
    resolve(
      target,
      "debug",
      process.platform === "win32" ? "tshwp-native.exe" : "tshwp-native",
    ),
    table ? ["table"] : vertical ? ["vertical"] : [],
    {
      timeout: 15000,
      input: JSON.stringify(
        vertical || table
          ? cases
          : cases.map(
              ([text, en, ko, width, percent, advances = null, gaps = []]) => [
                text,
                en,
                ko,
                width,
                percent,
                advances,
                observe,
                gaps,
              ],
            ),
      ),
      encoding: "utf8",
      maxBuffer: 64 * 1024 * 1024,
    },
  );
  if (result.error || result.status !== 0) {
    const completed = result.stdout?.match(/\n/g)?.length ?? 0;
    throw new Error(
      "Rust flow probe stopped after " +
        completed +
        "/" +
        cases.length +
        " rows. " +
        (result.error?.message ?? result.stderr?.slice(-1000) ?? result.status),
    );
  }
  const rows = result.stdout
    .trim()
    .split(/\r?\n/)
    .map((row) => JSON.parse(row));
  assert.equal(rows.length, cases.length);
  return rows;
}
