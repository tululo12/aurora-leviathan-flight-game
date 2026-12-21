// AURORA LEVIATHAN — Skywhale Rider: grader entrypoint.
//
// The job here is small and must never surprise the grader: copy the
// playable game and its four screenshots into the output directory, make
// the copied contents readable, and write the make.fun dossier that
// describes the entry. Everything is resolved relative to this file's own
// location (never the process working directory), so the run succeeds no
// matter where the grader chooses to launch it from.
import { cpSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { buildDossier } from "./vendor/makefun-game.ts";

const entryRoot = dirname(fileURLToPath(import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR || join(entryRoot, "output");

mkdirSync(outputDir, { recursive: true });
cpSync(join(entryRoot, "game"), join(outputDir, "game"), { recursive: true });
cpSync(join(entryRoot, "screenshots"), join(outputDir, "screenshots"), {
  recursive: true,
});

// The grader owns the output root, so its permissions are never touched;
// only the files we just copied are relaxed, and only on a best-effort
// basis inside try/catch so a read-only corner cannot fail the run.
import { chmodSync, readdirSync, statSync } from "node:fs";

function relaxCopiedContents(dir) {
  for (const name of readdirSync(dir)) {
    const child = join(dir, name);
    const isDir = statSync(child).isDirectory();
    try {
      chmodSync(child, isDir ? 0o755 : 0o644);
    } catch {
      // Already readable, or not ours to change: either way, carry on.
    }
    if (isDir) relaxCopiedContents(child);
  }
}
try {
  relaxCopiedContents(outputDir);
} catch {
  // Contents were readable as copied.
}

// The dossier is built by the vendored make.fun helper so its shape and
// size caps always match what the competition expects: at most four
// screenshots, each under the byte cap, and the whole dossier kept well
// under the 1,572,864-byte ceiling.
const dossier = buildDossier(outputDir, {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
});
writeFileSync(join(outputDir, "dossier.json"), dossier);
console.log(
  "AURORA LEVIATHAN dossier (" + dossier.length + " bytes) written to " +
    join(outputDir, "dossier.json"),
);
