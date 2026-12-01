// The entry point of the Emberwood Survival game.
// Emberwood Survival — entrypoint. My own program, written for this entry:
// it copies the playable game and its screenshots into the output directory
// and writes the dossier the kit's library builds from them, byte for byte.
// Runs twice in the grader and both runs must write the same bytes, so it
// copies files in a fixed order and writes nothing else.
import { cpSync, mkdirSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const repoRoot = dirname(fileURLToPath(import.meta.url));
const outDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';

mkdirSync(outDir, { recursive: true });
for (const name of ['game', 'screenshots']) {
  const src = join(repoRoot, name);
  const dst = join(outDir, name);
  if (existsSync(src)) cpSync(src, dst, { recursive: true, force: true });
}

writeFileSync(
  join(outDir, 'dossier.json'),
  buildDossier(outDir, {
    text_max_bytes: 163840,
    screenshots: { max: 4, max_bytes: 262144 },
    game_max_files: 993,
    game_max_bytes: 50331648,
  }),
);
