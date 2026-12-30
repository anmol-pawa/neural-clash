// Bundles the app's own workers (git-ignored, served same-origin): the Training Grounds trainer and the Retrieval Reef bench.
import { build } from "esbuild";
import { join } from "node:path";

const root = process.cwd();
for (const [entry, dir] of [["lib/train/train.worker.ts", "train"], ["lib/reef/reef.worker.ts", "reef"]]) {
  await build({ entryPoints: [join(root, entry)], outfile: join(root, "public", dir, "worker.mjs"), bundle: true, format: "esm", target: "es2022", minify: true, logLevel: "warning", alias: { "@": root } });
  console.log(`${dir} worker staged in public/${dir}`);
}
