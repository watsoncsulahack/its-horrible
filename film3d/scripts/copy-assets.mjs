// Copies the shared media + scene images (repo-root public/) into dist/ for the Vercel deploy.
// If a scene image is missing from public/scenes (binary files could not be pushed through the
// GitHub connector), it is restored from its base64 copy in film3d/assets-b64/.
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
const here = dirname(fileURLToPath(import.meta.url));
const pub = join(here, "..", "..", "public");
const out = join(here, "..", "dist");
for (const d of ["media", "scenes"]) {
  mkdirSync(join(out, d), { recursive: true });
  if (existsSync(join(pub, d))) cpSync(join(pub, d), join(out, d), { recursive: true });
}
const b64 = join(here, "..", "assets-b64");
if (existsSync(b64)) {
  for (const f of readdirSync(b64)) {
    if (!f.endsWith(".b64")) continue;
    const name = f.slice(0, -4);
    const dest = join(out, "scenes", name);
    if (!existsSync(dest)) writeFileSync(dest, Buffer.from(readFileSync(join(b64, f), "utf8"), "base64"));
  }
}
console.log("copied media/ and scenes/ into dist/");
