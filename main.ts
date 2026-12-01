// Sprout Hollow — the hand-in program (Node 22, standard library only).
//
// It copies this repository's game/ and screenshots/ into the output directory and
// writes the dossier.json the judge reads, using the vendored make.fun library.
// The grader runs it twice in a fresh container with no network: both runs must
// write the same bytes.
//
// Local check:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
// Outside the grader, MAKEFUN_OUTPUT_DIR stands in for /output.

import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  DOSSIER_MAX_BYTES, DOSSIER_MAX_IMAGES, DossierError, GAME_PATH_MAX_BYTES,
  INDEX_HTML_MAX_BYTES, buildDossier,
} from './vendor/makefun-game.ts';
import type { DossierCaps } from './vendor/makefun-game.ts';

const repoRoot = fileURLToPath(new URL('.', import.meta.url));
const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(outDir, { recursive: true });
cpSync(join(repoRoot, 'game'), join(outDir, 'game'), { recursive: true });
mkdirSync(join(outDir, 'screenshots'), { recursive: true });
if (existsSync(join(repoRoot, 'screenshots'))) {
  cpSync(join(repoRoot, 'screenshots'), join(outDir, 'screenshots'), { recursive: true });
}

// The scorer's own caps: only text_max_bytes shapes the dossier's bytes; the rest
// refuse an entry the scorer would refuse anyway (too many or too large screenshots;
// too many files, bytes or long paths under game/).
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

try {
  writeFileSync(join(outDir, 'dossier.json'), buildDossier(outDir, caps));
} catch (error) {
  if (!(error instanceof DossierError)) throw error;
  console.error(allRefusals(outDir, caps, error));
  process.exitCode = 1;
}

// ---- every refusal, not just the first buildDossier stops at ----

type Problem = string;

function fmt(n: number): string {
  return n.toLocaleString('en-US');
}

function isDir(path: string): boolean {
  try {
    return statSync(path).isDirectory();
  } catch {
    return false;
  }
}

function readDir(path: string, shown: string, problems: Problem[]): string[] {
  try {
    return readdirSync(path);
  } catch {
    problems.push(`dossier: ${shown} cannot be read`);
    return [];
  }
}

/** Walk a tree depth-first, collecting every entry, file size and over-long path. */
function walkTree(root: string, rel: string, maxPathBytes: number, found: { entries: number; bytes: number; longPaths: Problem[]; links: Problem[]; perTop: Map<string, number> }): void {
  for (const name of readDir(join(root, rel), `game/${rel}`, found.links)) {
    const childRel = rel === '' ? name : `${rel}/${name}`;
    if (Buffer.byteLength(childRel) > maxPathBytes) {
      found.longPaths.push(`dossier cap: game/${childRel} is a path of ${fmt(Buffer.byteLength(childRel))} bytes (max ${fmt(maxPathBytes)})`);
    }
    found.entries += 1;
    const top = childRel.split('/')[0]!;
    found.perTop.set(top, (found.perTop.get(top) ?? 0) + 1);
    let st;
    try {
      st = statSync(join(root, childRel));
    } catch {
      found.links.push(`dossier: game/${childRel} cannot be read`);
      continue;
    }
    if (st.isDirectory()) walkTree(root, childRel, maxPathBytes, found);
    else if (st.isFile()) found.bytes += st.size;
    else found.links.push(`dossier: game/${childRel} is a symbolic link or special file (game/ holds plain files and directories only)`);
  }
}

function gameRefusals(dir: string, caps: DossierCaps): Problem[] {
  const problems: Problem[] = [];
  const tree = join(dir, 'game');
  if (!isDir(tree)) {
    problems.push('dossier: game/ is missing or not a directory (it is a directory of static files, its index.html at its root)');
    return problems;
  }
  const found = { entries: 0, bytes: 0, longPaths: [] as Problem[], links: [] as Problem[], perTop: new Map<string, number>() };
  walkTree(tree, '', caps.game_path_max_bytes ?? GAME_PATH_MAX_BYTES, found);
  problems.push(...found.links);
  problems.push(...found.longPaths.slice(0, 5));
  if (found.longPaths.length > 5) {
    problems.push(`dossier cap: ... and ${fmt(found.longPaths.length - 5)} more paths under game/ over ${fmt(caps.game_path_max_bytes ?? GAME_PATH_MAX_BYTES)} bytes`);
  }
  const maxFiles = caps.game_max_files ?? Infinity;
  if (found.entries > maxFiles) {
    const most = [...found.perTop.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3)
      .map(([top, count]) => `game/${top}/ (${fmt(count)})`);
    problems.push(`dossier cap: game/ has ${fmt(found.entries)} files and directories (max ${fmt(maxFiles)})${most.length > 0 ? `; the most in ${most.join(', ')}` : ''}`);
  }
  const maxBytes = caps.game_max_bytes ?? Infinity;
  if (found.bytes > maxBytes) {
    problems.push(`dossier cap: game/'s files come to ${fmt(found.bytes)} bytes (max ${fmt(maxBytes)})`);
  }
  let indexBytes: number | undefined;
  try {
    indexBytes = statSync(join(tree, 'index.html')).size;
  } catch {
    indexBytes = undefined;
  }
  if (indexBytes === undefined && isDir(join(tree, 'index.html'))) {
    problems.push('dossier: game/index.html is a directory, not the page');
  } else if (indexBytes === undefined) {
    problems.push("dossier: game/index.html is missing (the page a browser opens, at game/'s root)");
  } else if (indexBytes > INDEX_HTML_MAX_BYTES) {
    problems.push(`dossier cap: game/index.html is ${fmt(indexBytes)} bytes (max ${fmt(INDEX_HTML_MAX_BYTES)})`);
  }
  return problems;
}

function shotRefusals(dir: string, caps: DossierCaps): Problem[] {
  const problems: Problem[] = [];
  const shotsDir = join(dir, 'screenshots');
  if (!isDir(shotsDir)) {
    problems.push('dossier: screenshots/ is missing or not a directory (it holds your PNG or JPEG screenshots, the first by name the cover)');
    return problems;
  }
  const names = readDir(shotsDir, 'screenshots/', problems)
    .filter((name) => !name.startsWith('.') && statSync(join(shotsDir, name)).isFile())
    .sort();
  const maxShots = Math.min(caps.screenshots?.max ?? DOSSIER_MAX_IMAGES, DOSSIER_MAX_IMAGES);
  const maxShotBytes = Math.min(caps.screenshots?.max_bytes ?? DOSSIER_MAX_BYTES, DOSSIER_MAX_BYTES);
  if (names.length === 0) problems.push('dossier: screenshots/ holds no image (the first by name is the cover)');
  if (names.length > maxShots) {
    problems.push(`dossier cap: screenshots/ has ${fmt(names.length)} files (max ${fmt(maxShots)}): ${names.join(', ')}`);
  }
  const pngMagic = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  for (const name of names) {
    const path = join(shotsDir, name);
    if (!/^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/.test(name)) {
      problems.push(`dossier: screenshots/${name}: a name is letters, digits and . _ -, 1 to 128 characters, not starting with . or -`);
    }
    const bytes = statSync(path).size;
    if (bytes > maxShotBytes) {
      problems.push(`dossier cap: screenshots/${name} is ${fmt(bytes)} bytes (max ${fmt(maxShotBytes)})`);
    }
    const head = readFileSync(path).subarray(0, 8);
    const isPng = head.equals(pngMagic);
    const isJpeg = head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff;
    if (!isPng && !isJpeg) {
      problems.push(`dossier: screenshots/${name} is neither a PNG nor a JPEG (screenshots/ holds only the images: keep a file such as shots.json beside it)`);
    }
  }
  return problems;
}

/** Every refusal buildDossier would make of the copied tree, one line each. */
function allRefusals(dir: string, caps: DossierCaps, error: Error): string {
  let problems: Problem[] = [];
  try {
    problems = [...gameRefusals(dir, caps), ...shotRefusals(dir, caps)];
  } catch {
    // A file that went away mid-walk: buildDossier's own words below still name it.
  }
  if (problems.length === 0) return `main.ts: no dossier.json written: ${error.message}`;
  return [
    `main.ts: no dossier.json written: buildDossier refuses this entry (${problems.length === 1 ? '1 reason' : `${problems.length} reasons`}):`,
    ...problems.map((line) => `  ${line}`),
    `(buildDossier stopped at the first it met: ${error.message})`,
  ].join('\n');
}
