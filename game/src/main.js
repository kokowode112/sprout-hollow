// Sprout Hollow — boot and the one loop: input is read every frame, the world advances
// in fixed 1/60 s steps, and the renderer paints what is there. The game moves between
// four screens: title, play, paused and the end-of-year score.
//
// ?seed=N fixes the weather and pest rolls. ?shot=start|play|harvest|end (with &seed=N)
// stages that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot.
import { BEST_KEY, CROP_ORDER, CROPS, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_YEAR_OVER, TOOL_CAN } from './world.js';
import {
  ACTION_CONFIRM, ACTION_END_DAY, ACTION_MUTE, ACTION_PAUSE, ACTION_REFILL, ACTION_SHOP,
  createInput,
} from './input.js';
import {
  SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE, createRenderer, hitEndDay,
  hitMute, hitPause, hitPlot, hitPond, hitSeedSlot, hitShopRow, plotRect,
} from './render.js';
import { createAudio } from './audio.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);
const audio = createAudio();

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best score then lasts this visit only.
  }
}

/** The living garden behind the title screen: a few crops at several stages. */
function stageDemoGarden() {
  world.reset();
  const { state } = world;
  const demo = [
    [0, 'radish', 1, true], [1, 'lettuce', 0, false], [2, 'carrot', 2, true],
    [4, 'radish', 2, true], [5, 'lettuce', 1, true], [8, 'carrot', 3, true],
    [9, 'radish', 0, true], [12, 'lettuce', 2, true], [13, 'carrot', 1, false],
    [16, 'radish', 1, true], [17, 'lettuce', 2, true], [20, 'carrot', 0, true],
  ];
  for (const [index, cropId, growth, watered] of demo) {
    const plot = state.plots[index];
    plot.crop = cropId;
    plot.growth = growth;
    plot.watered = watered;
  }
  state.dayTime = 0.3;
  state.weather = 'sunny';
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, { x: -1, y: -1, inside: false }, scene.best);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();
  stageDemoGarden();

  // A small handle for scripted play-tests: the state, the screen, and the plot rects.
  window.__sprout = {
    world,
    get screen() {
      return screen;
    },
    plotRect,
  };

  function announce(message) {
    status.textContent = message;
  }

  function startYear() {
    world.reset();
    accumulator = 0;
    screen = SCREEN_PLAY;
    announce('Playing. Plant seeds, water them, harvest when they are ready.');
  }

  function endYear() {
    screen = SCREEN_OVER;
    if (world.state.coinsEarnedTotal > best) {
      best = world.state.coinsEarnedTotal;
      saveBest(best);
    }
    announce(`The year is done. ${world.state.coinsEarnedTotal} coins earned, ${world.state.harvestedTotal} crops harvested.`);
  }

  function endDay() {
    const event = world.endDay();
    audio.dayEnd();
    if (event & EVENT_YEAR_OVER) endYear();
  }

  /** One click in the garden: pond, shop, pouch, beds, or the End Day button. */
  function handleClick(click) {
    audio.unlock();
    const { x, y } = click;
    const { state } = world;
    if (hitMute(x, y)) {
      state.muted = audio.toggleMute();
      return;
    }
    if (hitPause(x, y)) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
      return;
    }
    if (hitPond(x, y)) {
      if (world.refillCan()) audio.water();
      else audio.error();
      return;
    }
    if (hitEndDay(x, y)) {
      endDay();
      return;
    }
    const slot = hitSeedSlot(x, y);
    if (slot >= 0) {
      const cropId = CROP_ORDER[slot];
      if (!world.unlocked(cropId)) {
        world.toast(`${CROPS[cropId].name} unlocks at level ${CROPS[cropId].unlockLevel}.`, 'warn');
        audio.error();
      } else {
        state.tool = cropId;
        audio.click();
      }
      return;
    }
    const row = hitShopRow(x, y);
    if (row >= 0 && state.shopOpen) {
      if (world.buySeed(CROP_ORDER[row])) audio.coin();
      else audio.error();
      return;
    }
    const plotIndex = hitPlot(x, y);
    if (plotIndex < 0) return;
    const plot = state.plots[plotIndex];
    if (plot.pest > 0) {
      if (world.shooPest(plotIndex)) audio.pest();
      return;
    }
    if (plot.crop && !plot.wilted && plot.growth >= CROPS[plot.crop].growDays) {
      const result = world.harvest(plotIndex);
      if (result) {
        const r = plotRect(plotIndex);
        world.float(r.x + r.w / 2, r.y + r.h * 0.6, `+${result.coins} coins`);
        audio.harvest();
        audio.coin();
        if (result.levelled) audio.levelUp();
      }
      return;
    }
    if (!plot.crop) {
      if (state.tool === TOOL_CAN) {
        world.toast('Pick a seed first — click one in the seed pouch below.', 'warn');
        audio.error();
        return;
      }
      if (world.plant(plotIndex)) audio.plant();
      else audio.error();
      return;
    }
    if (plot.wilted) {
      if (world.water(plotIndex)) audio.water();
      else audio.error();
      return;
    }
    if (state.tool === TOOL_CAN) {
      if (world.water(plotIndex)) audio.water();
      else audio.error();
      return;
    }
    world.toast('Something already grows here.', 'warn');
    audio.error();
  }

  function handleActions() {
    const actions = input.takeActions();
    const { state } = world;
    if (actions & ACTION_MUTE) state.muted = audio.toggleMute();
    if (actions & ACTION_SHOP && screen === SCREEN_PLAY) {
      state.shopOpen = !state.shopOpen;
      audio.click();
    }
    if (actions & ACTION_REFILL && screen === SCREEN_PLAY) {
      if (world.refillCan()) audio.water();
      else audio.error();
    }
    if (actions & ACTION_END_DAY && screen === SCREEN_PLAY) endDay();
    const seedKey = input.takeSeedKey();
    if (seedKey >= 0 && screen === SCREEN_PLAY) {
      const cropId = CROP_ORDER[seedKey];
      if (cropId && world.unlocked(cropId)) {
        state.tool = cropId;
        audio.click();
      } else if (cropId) {
        world.toast(`${CROPS[cropId].name} unlocks at level ${CROPS[cropId].unlockLevel}.`, 'warn');
        audio.error();
      }
    }
    if (input.takeCanKey() && screen === SCREEN_PLAY) {
      state.tool = TOOL_CAN;
      audio.click();
    }
    if (actions & ACTION_CONFIRM) {
      if (screen === SCREEN_TITLE) startYear();
      else if (screen === SCREEN_OVER) startYear();
      else if (screen === SCREEN_PAUSED) {
        screen = SCREEN_PLAY;
        announce('Playing.');
      }
    }
    if (actions & ACTION_PAUSE) {
      if (screen === SCREEN_PLAY) {
        screen = SCREEN_PAUSED;
        announce('Paused.');
      } else if (screen === SCREEN_PAUSED) {
        screen = SCREEN_PLAY;
        announce('Playing.');
      }
    }
    const click = input.takeClick();
    if (click) {
      if (screen === SCREEN_TITLE) startYear();
      else if (screen === SCREEN_PAUSED) {
        screen = SCREEN_PLAY;
        announce('Playing.');
      } else if (screen === SCREEN_PLAY) handleClick(click);
    }
  }

  // C on the score screen keeps the same garden going in endless mode.
  // (Enter/Space start a new year through the confirm action above.)
  window.addEventListener('keydown', (event) => {
    if (screen !== SCREEN_OVER || event.repeat) return;
    if (event.code === 'KeyC') {
      world.continueEndless();
      screen = SCREEN_PLAY;
      announce('Endless gardening. The seasons keep turning.');
    }
  });

  function step() {
    if (screen === SCREEN_TITLE) {
      world.tick(STEP);
      return;
    }
    if (screen !== SCREEN_PLAY) return;
    world.tick(STEP);
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY) {
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world.state, screen, input.pointer(), best);
  }

  // Leaving the tab pauses a running game rather than letting the sun move unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Sprout Hollow. Press Space or click to start.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
