// LANTERN DEEP — entry program for "Make the best maze game"
// (best-maze-game-20261212-1200) on make.fun. Node 22+, standard library only.
//
// The game itself is the static site under game/ (game/index.html plus its ES
// module, no library, no network request — a desktop browser plays it offline).
// This program hands it in: it copies game/ and screenshots/ from beside this
// file into the output directory (/output in the grader, or $MAKEFUN_OUTPUT_DIR
// locally) and writes dossier.json there with buildDossier from the vendored
// kit library vendor/makefun-game.ts (copied unchanged from the starter kit).
//
// Local check:  mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
// Play locally: node serve.ts   then open http://localhost:8080

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

// The scorer's caps: refuse locally anything the grader would refuse (more than
// 4 screenshots or one over 256 KiB, oversized game tree), so a local run is
// where a refusal is read before submitting.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
  console.log(`LANTERN DEEP handed in: game/ + screenshots/ + dossier.json -> ${out}`);
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  console.error(`dossier refused: ${err.message}`);
  process.exitCode = 1;
}
