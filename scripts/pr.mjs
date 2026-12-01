// Which themes a pull request changes, and whether it touches anything else.
//   node pr.mjs <git dir of the PR> <base sha>   → prints the ids, one per line (removed ones too)
// File names come from the PR: they are only compared, never run.
import { execFileSync } from "node:child_process";

const [dir, base] = process.argv.slice(2);
const files = execFileSync("git", ["-C", dir, "diff", "--name-only", "--no-renames", "-z", base, "HEAD"], { encoding: "utf8" }).split("\0").filter(Boolean);
const other = [];
for (const f of files) {
  const m = /^themes\/([a-z0-9][a-z0-9-]{0,39})\.json$/.exec(f);
  if (m) console.log(m[1]);
  else other.push(f);
}
if (other.length && process.env.MAINTAINER !== "true") {
  console.error(`A theme pull request may only change files in themes/<id>.json. Also changed:\n${other.map((f) => `- ${JSON.stringify(f)}`).join("\n")}`);
  process.exit(1);
}
