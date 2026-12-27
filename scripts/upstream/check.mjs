import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
const { baselineCommit, repository, branch, fork, forkBranch } = JSON.parse(
  readFileSync("docs/upstream.json", "utf8"),
);
function head(repo, ref) {
  const sha = execFileSync(
    "git",
    [
      "ls-remote",
      "--exit-code",
      `https://github.com/${repo}.git`,
      `refs/heads/${ref}`,
    ],
    { encoding: "utf8" },
  ).split(/\s/)[0];
  if (!/^[a-f0-9]{40}$/.test(sha)) throw new Error("Invalid remote SHA");
  return sha;
}
const latestUpstreamCommit = head(repository, branch);
console.log({
  baselineCommit,
  latestUpstreamCommit,
  forkCommit: head(fork, forkBranch),
  lastCheckedAt: new Date().toISOString(),
});
if (baselineCommit !== latestUpstreamCommit) {
  const url = `repos/${repository}/compare/${baselineCommit}...${latestUpstreamCommit}`;
  execFileSync(
    "gh",
    [
      "api",
      url,
      "--jq",
      "{ahead_by,behind_by,commits:[.commits[].sha],files:[.files[]|{filename,status}]}",
    ],
    { stdio: "inherit" },
  );
  console.warn(
    "detected: review required. GitHub comparison may truncate large changes.",
  );
  process.exitCode = 1;
}
