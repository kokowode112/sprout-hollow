// Sprout Hollow — the garden itself: plots, planting, watering, harvest, days, seasons,
// weather, pests, coins, XP and levels. No DOM here: this module imports cleanly in Node,
// which is how the smoke test exercises it headlessly. The renderer only reads `state`.

import {
  BED_COUNT, CAN_CAPACITY, CROP_ORDER, CROPS, DAYS_PER_SEASON, LEVEL_XP, MAX_LEVEL,
  PEST_DAWN_CHANCE, PEST_MAX, PEST_PATIENCE_DAYS, PLOT_COUNT, SEASONS, START_COINS,
  START_SEEDS, WEATHER, WILT_DRY_DAYS, YEAR_DAYS,
} from './config.js';
import { pickWeighted } from './random.js';

export const TOOL_CAN = 'can';
export const EVENT_NONE = 0;
export const EVENT_LEVEL_UP = 1;
export const EVENT_YEAR_OVER = 2;

/** Which season a day number (1-based) falls in, and the day within that season. */
export function seasonOf(day) {
  const index = Math.min(SEASONS.length - 1, Math.floor((day - 1) / DAYS_PER_SEASON));
  return { season: SEASONS[index], index, dayInSeason: day - index * DAYS_PER_SEASON };
}

/** Coins a harvest pays: the crop's value, half again in a season that favours it. */
export function harvestValue(cropId, day) {
  const crop = CROPS[cropId];
  const favoured = seasonOf(day).season.favoured.includes(cropId);
  return { coins: Math.round(crop.value * (favoured ? 1.5 : 1)), favoured };
}

function emptyPlot() {
  return { crop: null, growth: 0, watered: false, dryDays: 0, pest: 0, wilted: false };
}

function freshState() {
  return {
    day: 1,
    coins: START_COINS,
    xp: 0,
    level: 1,
    seeds: { ...START_SEEDS },
    harvest: Object.fromEntries(CROP_ORDER.map((id) => [id, 0])),
    canWater: CAN_CAPACITY,
    plots: Array.from({ length: PLOT_COUNT }, emptyPlot),
    weather: 'sunny',
    tomorrowWeather: 'sunny',
    tool: TOOL_CAN,
    shopOpen: true,
    dayTime: 0.32,
    over: false,
    endless: false,
    harvestedTotal: 0,
    coinsEarnedTotal: 0,
    levelUps: 0,
    toasts: [],
    floats: [],
    waterArc: null,
    muted: false,
  };
}

export function createWorld(random) {
  const state = freshState();
  let bestCoins = 0;

  function toast(text, kind = 'info') {
    state.toasts.push({ text, kind, age: 0 });
    if (state.toasts.length > 3) state.toasts.shift();
  }

  function float(x, y, text, colour = '#2e7d32') {
    state.floats.push({ x, y, text, colour, age: 0 });
  }

  /** XP in; level-ups out (as an event flag), with a toast for each new level. */
  function addXp(amount) {
    state.xp += amount;
    let levelled = false;
    while (state.level < MAX_LEVEL && state.xp >= LEVEL_XP[state.level + 1]) {
      state.level += 1;
      state.levelUps += 1;
      levelled = true;
      const unlocked = CROP_ORDER.filter((id) => CROPS[id].unlockLevel === state.level);
      toast(
        unlocked.length > 0
          ? `Level ${state.level}! New seed unlocked: ${unlocked.map((id) => CROPS[id].name).join(', ')}`
          : `Level ${state.level}!`,
        'level',
      );
    }
    return levelled;
  }

  function unlocked(cropId) {
    return CROPS[cropId].unlockLevel <= state.level;
  }

  function plotAt(index) {
    return state.plots[index] ?? null;
  }

  /** Plant the selected seed in an empty plot. Returns false with a toast when it cannot. */
  function plant(index) {
    const plot = plotAt(index);
    if (!plot || plot.crop) return false;
    const cropId = state.tool === TOOL_CAN ? null : state.tool;
    if (!cropId) {
      toast('Pick a seed first — click one in the seed pouch below.', 'warn');
      return false;
    }
    if (!unlocked(cropId)) {
      toast(`${CROPS[cropId].name} unlocks at level ${CROPS[cropId].unlockLevel}.`, 'warn');
      return false;
    }
    if (state.seeds[cropId] <= 0) {
      toast(`No ${CROPS[cropId].name} seeds left — buy more in the shop.`, 'warn');
      return false;
    }
    state.seeds[cropId] -= 1;
    plot.crop = cropId;
    plot.growth = 0;
    plot.watered = false;
    plot.dryDays = 0;
    plot.pest = 0;
    plot.wilted = false;
    return true;
  }

  /** Water one plot with the can; watering a wilted crop revives it. Returns false with a toast when it cannot. */
  function water(index) {
    const plot = plotAt(index);
    if (!plot || !plot.crop) return false;
    if (plot.watered && !plot.wilted) {
      toast('That soil is already wet.', 'warn');
      return false;
    }
    if (state.canWater <= 0) {
      toast('The can is empty — refill it at the pond.', 'warn');
      return false;
    }
    state.canWater -= 1;
    plot.watered = true;
    plot.dryDays = 0;
    if (plot.wilted) {
      plot.wilted = false;
      toast('Watered back to life!', 'good');
    }
    state.waterArc = { plot: index, age: 0 };
    return true;
  }

  /** Pick a mature crop: coins, XP and a floating "+N coins" where it stood. */
  function harvest(index) {
    const plot = plotAt(index);
    if (!plot || !plot.crop) return null;
    const crop = CROPS[plot.crop];
    if (plot.growth < crop.growDays || plot.wilted) return null;
    const { coins, favoured } = harvestValue(plot.crop, state.day);
    const cropId = plot.crop;
    state.coins += coins;
    state.coinsEarnedTotal += coins;
    state.harvestedTotal += 1;
    state.harvest[cropId] += 1;
    const levelled = addXp(crop.xp);
    Object.assign(plot, emptyPlot());
    return { cropId, coins, favoured, levelled };
  }

  /** Shoo an aphid off a plot. Returns true when one was there. */
  function shooPest(index) {
    const plot = plotAt(index);
    if (!plot || plot.pest <= 0) return false;
    plot.pest = 0;
    addXp(1);
    toast('Aphid shooed away!', 'good');
    return true;
  }

  function refillCan() {
    if (state.canWater >= CAN_CAPACITY) {
      toast('The can is already full.', 'warn');
      return false;
    }
    state.canWater = CAN_CAPACITY;
    toast('Can refilled at the pond.', 'good');
    return true;
  }

  /** Buy one seed of a crop. Returns false with a toast when it cannot. */
  function buySeed(cropId) {
    const crop = CROPS[cropId];
    if (!crop) return false;
    if (!unlocked(cropId)) {
      toast(`${crop.name} unlocks at level ${crop.unlockLevel}.`, 'warn');
      return false;
    }
    if (state.coins < crop.seedPrice) {
      toast(`Not enough coins for ${crop.name} seeds (${crop.seedPrice}c).`, 'warn');
      return false;
    }
    state.coins -= crop.seedPrice;
    state.seeds[cropId] += 1;
    return true;
  }

  function rollWeather() {
    const table = Object.entries(WEATHER).map(([id, w]) => ({ ...w, id }));
    return pickWeighted(random, table).id;
  }

  /** What the new day's dawn does to the soil, before the player acts. */
  function applyDawn(weather) {
    for (const plot of state.plots) {
      if (weather === 'rain') plot.watered = true;
      if (weather === 'heat') plot.watered = false;
    }
  }

  /** Aphids may land at dawn on a planted, unwilted crop. */
  function spawnPests() {
    const planted = state.plots
      .map((plot, index) => ({ plot, index }))
      .filter(({ plot }) => plot.crop && !plot.wilted && plot.pest <= 0);
    const active = state.plots.reduce((n, p) => n + (p.pest > 0 ? 1 : 0), 0);
    if (planted.length === 0 || active >= PEST_MAX) return;
    if (random() >= PEST_DAWN_CHANCE) return;
    const pick = planted[Math.floor(random() * planted.length)];
    pick.plot.pest = PEST_PATIENCE_DAYS;
    toast(`Aphids on the ${CROPS[pick.plot.crop].name}! Click them to shoo.`, 'warn');
  }

  /**
   * End the day: watered crops grow, dry ones stall and may wilt, pests eat growth,
   * then dawn breaks on the next day with new weather. Returns an event flag.
   */
  function endDay() {
    if (state.over && !state.endless) return EVENT_NONE;
    let grew = 0;
    let wiltedNow = 0;
    for (const plot of state.plots) {
      if (!plot.crop) continue;
      if (plot.wilted) continue;
      if (plot.watered) {
        const crop = CROPS[plot.crop];
        if (plot.growth < crop.growDays) {
          plot.growth += 1;
          grew += 1;
        }
        plot.dryDays = 0;
      } else {
        plot.dryDays += 1;
        if (plot.dryDays >= WILT_DRY_DAYS) {
          plot.wilted = true;
          wiltedNow += 1;
        }
      }
      if (plot.pest > 0) {
        plot.pest -= 1;
        if (plot.pest <= 0 && plot.crop) {
          plot.growth = Math.max(0, plot.growth - 1);
          toast(`Aphids nibbled the ${CROPS[plot.crop].name} — a day of growth lost.`, 'warn');
        }
      }
    }
    state.day += 1;
    state.dayTime = 0.05;
    state.weather = state.tomorrowWeather;
    state.tomorrowWeather = rollWeather();
    applyDawn(state.weather);
    spawnPests();
    const { season, dayInSeason } = seasonOf(Math.min(state.day, YEAR_DAYS));
    const bits = [];
    if (grew > 0) bits.push(`${grew} crop${grew === 1 ? '' : 's'} grew`);
    if (wiltedNow > 0) bits.push(`${wiltedNow} wilted from thirst`);
    if (state.weather === 'rain') bits.push('rain waters everything');
    if (state.weather === 'heat') bits.push('heatwave — soil dries out');
    toast(
      `Day ${state.day} — ${season.name} ${dayInSeason}${bits.length > 0 ? ': ' + bits.join(', ') : ''}.`,
      'info',
    );
    if (state.day > YEAR_DAYS && !state.endless) {
      state.over = true;
      bestCoins = Math.max(bestCoins, state.coinsEarnedTotal);
      return EVENT_YEAR_OVER;
    }
    return EVENT_NONE;
  }

  /** Keep the garden going past day 40 in endless mode (seasons keep cycling). */
  function continueEndless() {
    state.endless = true;
    state.over = false;
    state.day = YEAR_DAYS + 1;
    toast('Endless gardening — the seasons keep turning.', 'good');
  }

  /** Advance the sun and fade toasts/floats; called every frame with seconds elapsed. */
  function tick(dt) {
    state.dayTime = Math.min(1, state.dayTime + dt / 150);
    for (const t of state.toasts) t.age += dt;
    state.toasts = state.toasts.filter((t) => t.age < 3.2);
    for (const f of state.floats) {
      f.age += dt;
      f.y -= 22 * dt;
    }
    state.floats = state.floats.filter((f) => f.age < 1.4);
    if (state.waterArc) {
      state.waterArc.age += dt;
      if (state.waterArc.age > 0.7) state.waterArc = null;
    }
  }

  function reset() {
    const keepBest = bestCoins;
    Object.assign(state, freshState());
    bestCoins = keepBest;
    state.weather = 'sunny';
    state.tomorrowWeather = rollWeather();
  }

  return {
    state,
    get bestCoins() {
      return bestCoins;
    },
    set bestCoins(value) {
      bestCoins = value;
    },
    toast,
    float,
    addXp,
    unlocked,
    plotAt,
    plant,
    water,
    harvest,
    shooPest,
    refillCan,
    buySeed,
    endDay,
    continueEndless,
    tick,
    reset,
    seasonOf: () => seasonOf(Math.min(state.day, YEAR_DAYS)),
    /** Bed (0-5) and plot-in-bed (0-3) for a flat plot index. */
    bedOf(index) {
      return { bed: Math.floor(index / 4), slot: index % 4 };
    },
  };
}

/** Growth stage 0-3 for a plot (3 = mature, ready to pick). */
export function growthStage(plot) {
  if (!plot.crop) return -1;
  const crop = CROPS[plot.crop];
  if (plot.growth >= crop.growDays) return 3;
  return Math.min(2, Math.floor((plot.growth / crop.growDays) * 3));
}

export { BED_COUNT, PLOT_COUNT };
