// Copies to the site only the pictures of the themes in the catalog, and drops the old ones from the cache folder.
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";

const [shots, out] = process.argv.slice(2);
const { themes } = JSON.parse(readFileSync(join(out, "index.json"), "utf8"));
const keep = new Set(themes.map((t) => `${t.id}.${t.hash}`));
mkdirSync(join(out, "shots"), { recursive: true });
for (const f of existsSync(shots) ? readdirSync(shots) : []) {
  const name = /^([a-z0-9-]+\.[0-9a-f]{16})\.(home|tiers|match)\.webp$/.exec(f)?.[1];
  if (name && keep.has(name)) copyFileSync(join(shots, f), join(out, "shots", f));
  else rmSync(join(shots, f));
}
console.log(`${readdirSync(join(out, "shots")).length} pictures`);
