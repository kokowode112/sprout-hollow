// The screenshot scenes behind ?shot=start|play|harvest|end. Each one sets a real world
// state — the same plots, coins, weather and season a player could reach — and the real
// renderer paints it, so every screenshot is what the game itself looks like at that
// moment, with the same seed always giving the same frame.

import { SCREEN_OVER, SCREEN_PLAY, plotRect } from './render.js';

/** Put a crop in a plot at an exact growth, as if it had been planted and watered. */
function setPlot(state, index, cropId, growth, watered = true, pest = 0) {
  const plot = state.plots[index];
  plot.crop = cropId;
  plot.growth = growth;
  plot.watered = watered;
  plot.dryDays = 0;
  plot.pest = pest;
  plot.wilted = false;
}

function setFloat(state, plotIndex, text) {
  const r = plotRect(plotIndex);
  state.floats.push({ x: r.x + r.w / 2, y: r.y + r.h * 0.55, text, colour: '#2e7d32', age: 0.3 });
}

function stageStart(world) {
  const { state } = world;
  world.reset();
  state.day = 1;
  state.dayTime = 0.3;
  state.weather = 'sunny';
  state.tomorrowWeather = 'rain';
  state.tool = 'can';
  state.canWater = 5;
  // Day one, spring: seeds, sprouts, a growing carrot and a first mature radish.
  setPlot(state, 0, 'radish', 1, true);
  setPlot(state, 1, 'lettuce', 0, false);
  setPlot(state, 2, 'carrot', 2, true);
  setPlot(state, 4, 'radish', 2, true);
  setPlot(state, 5, 'lettuce', 1, true);
  setPlot(state, 8, 'carrot', 3, true);
  setPlot(state, 9, 'radish', 0, true);
  setPlot(state, 12, 'lettuce', 2, true);
  setPlot(state, 13, 'carrot', 1, false);
  setPlot(state, 16, 'radish', 1, true);
  setPlot(state, 17, 'lettuce', 2, true);
  setPlot(state, 20, 'carrot', 0, true);
  state.waterArc = { plot: 2, age: 0.35 };
  return { screen: SCREEN_PLAY, best: 0 };
}

function stagePlay(world) {
  const { state } = world;
  world.reset();
  state.day = 12;
  state.dayTime = 0.55;
  state.level = 2;
  state.xp = 45;
  state.coins = 132;
  state.seeds = { radish: 2, lettuce: 2, carrot: 1, sunflower: 3, tomato: 0, pumpkin: 0 };
  state.harvest = { radish: 3, lettuce: 2, carrot: 0, sunflower: 0, tomato: 0, pumpkin: 0 };
  state.harvestedTotal = 5;
  state.coinsEarnedTotal = 92;
  state.weather = 'heat';
  state.tomorrowWeather = 'rain';
  state.tool = 'can';
  state.canWater = 3;
  // Summer, mid-garden: every stage on show, one tall sunflower, aphids on a carrot.
  setPlot(state, 0, 'radish', 2, true);
  setPlot(state, 1, 'lettuce', 1, true);
  setPlot(state, 2, 'carrot', 3, true);
  setPlot(state, 3, 'sunflower', 2, true);
  setPlot(state, 4, 'lettuce', 3, true);
  setPlot(state, 5, 'radish', 0, false);
  setPlot(state, 6, 'carrot', 2, true, 2);
  setPlot(state, 7, 'sunflower', 4, true);
  setPlot(state, 8, 'radish', 1, true);
  setPlot(state, 9, 'carrot', 4, true);
  setPlot(state, 10, 'lettuce', 0, true);
  setPlot(state, 11, 'sunflower', 1, false);
  setPlot(state, 12, 'carrot', 1, true);
  setPlot(state, 13, 'radish', 2, true);
  setPlot(state, 14, 'lettuce', 2, true);
  setPlot(state, 15, 'sunflower', 3, true);
  state.waterArc = { plot: 15, age: 0.35 };
  return { screen: SCREEN_PLAY, best: 92 };
}

function stageHarvest(world) {
  const { state } = world;
  world.reset();
  state.day = 18;
  state.dayTime = 0.4;
  state.level = 3;
  state.xp = 95;
  state.coins = 268;
  state.seeds = { radish: 3, lettuce: 1, carrot: 2, sunflower: 1, tomato: 2, pumpkin: 0 };
  state.harvest = { radish: 6, lettuce: 4, carrot: 3, sunflower: 2, tomato: 1, pumpkin: 0 };
  state.harvestedTotal = 16;
  state.coinsEarnedTotal = 228;
  state.weather = 'sunny';
  state.tomorrowWeather = 'sunny';
  state.tool = 'can';
  state.canWater = 6;
  // Late summer: a row of mature crops ready to pick, coins floating up.
  setPlot(state, 0, 'radish', 2, true);
  setPlot(state, 1, 'tomato', 6, true);
  setPlot(state, 2, 'carrot', 4, true);
  setPlot(state, 3, 'sunflower', 5, true);
  setPlot(state, 4, 'lettuce', 3, true);
  setPlot(state, 5, 'radish', 1, true);
  setPlot(state, 6, 'tomato', 4, true);
  setPlot(state, 7, 'carrot', 2, true);
  setPlot(state, 8, 'sunflower', 3, true);
  setPlot(state, 9, 'lettuce', 1, false);
  setPlot(state, 10, 'radish', 2, true);
  setPlot(state, 11, 'tomato', 6, true);
  setFloat(state, 1, '+55 coins');
  setFloat(state, 2, '+26 coins');
  return { screen: SCREEN_PLAY, best: 228 };
}

function stageEnd(world) {
  const { state } = world;
  world.reset();
  state.day = 40;
  state.dayTime = 0.8;
  state.level = 4;
  state.xp = 180;
  state.coins = 420;
  state.coinsEarnedTotal = 512;
  state.harvestedTotal = 34;
  state.harvest = { radish: 9, lettuce: 7, carrot: 8, sunflower: 5, tomato: 3, pumpkin: 2 };
  state.seeds = { radish: 2, lettuce: 1, carrot: 1, sunflower: 0, tomato: 1, pumpkin: 0 };
  state.weather = 'sunny';
  state.tomorrowWeather = 'sunny';
  state.tool = 'can';
  state.canWater = 4;
  state.over = true;
  // Winter dusk, the last day: the garden still grows behind the final score.
  setPlot(state, 0, 'carrot', 3, true);
  setPlot(state, 1, 'radish', 2, true);
  setPlot(state, 2, 'lettuce', 2, true);
  setPlot(state, 4, 'carrot', 4, true);
  setPlot(state, 5, 'pumpkin', 6, true);
  setPlot(state, 8, 'radish', 1, true);
  setPlot(state, 9, 'carrot', 2, false);
  setPlot(state, 12, 'lettuce', 3, true);
  setPlot(state, 13, 'pumpkin', 8, true);
  setPlot(state, 16, 'carrot', 0, true);
  return { screen: SCREEN_OVER, best: 512 };
}

/**
 * Set `world` to the named scene (start, play, harvest or end; any other name is start)
 * and return the screen to draw over it and the best score to show.
 */
export function stageShot(name, world) {
  if (name === 'play') return stagePlay(world);
  if (name === 'harvest') return stageHarvest(world);
  if (name === 'end') return stageEnd(world);
  return stageStart(world);
}
