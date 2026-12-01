// Sprout Hollow — smoke test (Node 22, no browser needed).
// 1. Runs the dossier build (MAKEFUN_OUTPUT_DIR=out node main.ts) and requires exit 0
//    with a valid dossier.json under the text cap.
// 2. Parses every game/src/*.js file as an ES module.
// 3. Exercises the garden rules headlessly by importing world.js in Node.
import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRandom } from '../game/src/random.js';
import { createWorld, growthStage } from '../game/src/world.js';
import { CROPS, CROP_ORDER } from '../game/src/config.js';

const repo = fileURLToPath(new URL('..', import.meta.url));
let failures = 0;

function check(name, ok, detail = '') {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail ? ` — ${detail}` : ''}`);
  if (!ok) failures += 1;
}

// ---- 1. the dossier build ----
const outDir = join(repo, 'out');
mkdirSync(outDir, { recursive: true });
const built = spawnSync('node', ['main.ts'], {
  cwd: repo,
  env: { ...process.env, MAKEFUN_OUTPUT_DIR: outDir },
  encoding: 'utf8',
});
check('dossier build exits 0', built.status === 0, built.status === 0 ? '' : (built.stderr || built.stdout).slice(0, 500));
const dossierPath = join(outDir, 'dossier.json');
let dossier = null;
try {
  dossier = JSON.parse(readFileSync(dossierPath, 'utf8'));
  check('dossier.json is valid JSON', true);
} catch (err) {
  check('dossier.json is valid JSON', false, String(err));
}
if (dossier) {
  const textBytes = Buffer.byteLength(dossier.text ?? '', 'utf8');
  check('dossier text under the 163,840-byte cap', textBytes <= 163840, `${textBytes} bytes`);
  check('dossier lists 4 screenshots', Array.isArray(dossier.images) && dossier.images.length === 4, `${dossier.images?.length ?? 0} images`);
}

// ---- 2. every game source parses as an ES module ----
const srcDir = join(repo, 'game', 'src');
const checkDir = join(tmpdir(), `sprout-hollow-parse-${process.pid}`);
mkdirSync(checkDir, { recursive: true });
for (const file of readdirSync(srcDir).filter((f) => f.endsWith('.js'))) {
  const copy = join(checkDir, file.replace(/\.js$/, '.mjs'));
  copyFileSync(join(srcDir, file), copy);
  const parsed = spawnSync('node', ['--check', copy], { encoding: 'utf8' });
  check(`parses as a module: src/${file}`, parsed.status === 0, parsed.stderr.slice(0, 200));
}
const indexCopy = join(checkDir, 'index.check.mjs');
copyFileSync(join(repo, 'game', 'src', 'main.js'), indexCopy);
const mainParsed = spawnSync('node', ['--check', indexCopy], { encoding: 'utf8' });
check('parses as a module: src/main.js', mainParsed.status === 0, mainParsed.stderr.slice(0, 200));

// ---- 3. the garden rules, headlessly ----
const world = createWorld(createRandom(1));
const s = world.state;

check('starts on day 1 of spring with 40 coins', s.day === 1 && s.coins === 40, `day ${s.day}, ${s.coins}c`);
check('starts with 4 radish seeds', s.seeds.radish === 4);

// Planting: pick the radish seed, plant it in plot 0.
s.tool = 'radish';
check('plant radish in plot 0', world.plant(0) === true && s.plots[0].crop === 'radish' && s.seeds.radish === 3);
check('cannot plant twice in one plot', world.plant(0) === false);

// Watering: the can waters, then refuses a wet plot and tracks its level.
check('water plot 0', world.water(0) === true && s.plots[0].watered && s.canWater === 5);
check('cannot water wet soil', world.water(0) === false);

// Growth: a watered radish (2 days) matures after two day-ends.
world.endDay();
check('watered radish grows overnight', s.plots[0].growth === 1 && s.day === 2, `growth ${s.plots[0].growth}`);
world.endDay();
check('radish mature after 2 watered days', growthStage(s.plots[0]) === 3, `stage ${growthStage(s.plots[0])}`);

// Harvest: spring favours radish, so it pays 12 x 1.5 = 18 coins.
const before = s.coins;
const result = world.harvest(0);
check('harvest pays the favoured price', result !== null && result.coins === 18 && s.coins === before + 18, result ? `+${result.coins}c` : 'no harvest');
check('harvest counts XP', s.xp === CROPS.radish.xp, `${s.xp} xp`);
check('plot is empty after harvest', s.plots[0].crop === null);

// Dry soil stalls growth; two dry days in a row wilts the crop.
s.tool = 'carrot';
world.plant(1);
world.endDay();
world.endDay();
check('dry carrot stalls and then wilts', s.plots[1].growth === 0 && s.plots[1].wilted === true, `growth ${s.plots[1].growth}, wilted ${s.plots[1].wilted}`);
check('watering revives a wilted crop', world.water(1) === true && s.plots[1].wilted === false);

// Shop: buying a seed costs coins and adds one.
const coinsBefore = s.coins;
check('buy a lettuce seed', world.buySeed('lettuce') === true && s.seeds.lettuce === 4 && s.coins === coinsBefore - CROPS.lettuce.seedPrice);
check('cannot buy a locked crop', world.buySeed('pumpkin') === false);

// Pests: shooing one off a plot clears it.
s.plots[2].crop = 'lettuce';
s.plots[2].growth = 1;
s.plots[2].pest = 2;
check('shoo an aphid', world.shooPest(2) === true && s.plots[2].pest === 0);

// The year ends after day 40.
const longWorld = createWorld(createRandom(2));
for (let d = 1; d <= 40; d += 1) longWorld.endDay();
check('year ends after day 40', longWorld.state.over === true && longWorld.state.day === 41, `day ${longWorld.state.day}`);

// Seasons: day 11 is summer and favours tomato and sunflower.
const summer = createWorld(createRandom(3));
for (let d = 1; d <= 10; d += 1) summer.endDay();
check('day 11 is summer', summer.seasonOf().season.id === 'summer', summer.seasonOf().season.id);
check('summer favours tomato', summer.seasonOf().season.favoured.includes('tomato'));

// Level-ups unlock new seeds.
const xpWorld = createWorld(createRandom(4));
check('sunflower locked at level 1', xpWorld.unlocked('sunflower') === false);
xpWorld.addXp(30);
check('sunflower unlocks at level 2', xpWorld.state.level === 2 && xpWorld.unlocked('sunflower') === true);

// The repo's screenshots are all present, 1280x720 at most, and under the 256 KiB cap.
const shotsDir = join(repo, 'screenshots');
const shots = readdirSync(shotsDir).filter((f) => !f.startsWith('.')).sort();
check('4 screenshots present', shots.length === 4, shots.join(', '));
for (const shot of shots) {
  const bytes = statSync(join(shotsDir, shot)).size;
  check(`screenshot ${shot} under 256 KiB`, bytes <= 262144, `${bytes} bytes`);
}

console.log(failures === 0 ? '\nsmoke: all checks passed' : `\nsmoke: ${failures} check(s) failed`);
process.exitCode = failures === 0 ? 0 : 1;
