// Copies the shared media + scene images (repo-root public/) into dist/ for the Vercel deploy.
import { cpSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
const here = dirname(fileURLToPath(import.meta.url));
const pub = join(here, "..", "..", "public");
const out = join(here, "..", "dist");
for (const d of ["media", "scenes"]) {
  mkdirSync(join(out, d), { recursive: true });
  cpSync(join(pub, d), join(out, d), { recursive: true });
}
console.log("copied media/ and scenes/ into dist/");
