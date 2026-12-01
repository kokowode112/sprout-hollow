// Sprout Hollow — every tuning number, crop, season and layout constant in one place.
// The playfield is a fixed 1280x720 logical area; the renderer scales it to the window,
// so no rule below depends on the screen size.

export const FIELD = { width: 1280, height: 720 };

/** Fixed simulation step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** A day's sun arc lasts this long in real seconds while playing (screenshots freeze it). */
export const DAY_LENGTH_SECONDS = 150;

/** How many days make a season, and how many days make a year. */
export const DAYS_PER_SEASON = 10;
export const SEASONS_PER_YEAR = 4;
export const YEAR_DAYS = DAYS_PER_SEASON * SEASONS_PER_YEAR;

export const SEASONS = [
  { id: 'spring', name: 'Spring', favoured: ['radish', 'lettuce'], sky: ['#aee3f5', '#dff3d8'], ground: '#7fae62', leaf: '#5da24a' },
  { id: 'summer', name: 'Summer', favoured: ['tomato', 'sunflower'], sky: ['#8fd0f2', '#fff3b0'], ground: '#8fae4e', leaf: '#4d8f3a' },
  { id: 'autumn', name: 'Autumn', favoured: ['carrot', 'pumpkin'], sky: ['#f2c98f', '#f7e3c0'], ground: '#a8894e', leaf: '#c07f2e' },
  { id: 'winter', name: 'Winter', favoured: ['carrot', 'radish'], sky: ['#c3d4e6', '#eef3f8'], ground: '#9db3a4', leaf: '#7d9b8a' },
];

/**
 * The six crops. growDays is how many watered days seed-to-mature takes; value is the coins
 * a harvest pays (x1.5 in a season that favours the crop); xp feeds the level ladder;
 * unlockLevel 1 means available from the start.
 */
export const CROPS = {
  radish:    { id: 'radish',    name: 'Radish',          growDays: 2, seedPrice: 4,  value: 12, xp: 4,  unlockLevel: 1, colour: '#e14b5a', leafColour: '#4da24a', blurb: 'Fast and hardy.' },
  lettuce:   { id: 'lettuce',   name: 'Dew Lettuce',     growDays: 3, seedPrice: 6,  value: 18, xp: 6,  unlockLevel: 1, colour: '#a8d878', leafColour: '#6fb84f', blurb: 'Crisp morning leaves.' },
  carrot:    { id: 'carrot',    name: 'Carrot',          growDays: 4, seedPrice: 8,  value: 26, xp: 8,  unlockLevel: 1, colour: '#f08a2e', leafColour: '#3f9e4d', blurb: 'Sweet under the soil.' },
  sunflower: { id: 'sunflower', name: 'Sunflower',       growDays: 5, seedPrice: 12, value: 40, xp: 12, unlockLevel: 2, colour: '#f7c948', leafColour: '#4d8f3a', blurb: 'Turns to follow the sun.' },
  tomato:    { id: 'tomato',    name: 'Fire Tomato',     growDays: 6, seedPrice: 15, value: 55, xp: 14, unlockLevel: 3, colour: '#e23b2e', leafColour: '#3e8f46', blurb: 'Warm-weather favourite.' },
  pumpkin:   { id: 'pumpkin',   name: 'Lantern Pumpkin', growDays: 8, seedPrice: 20, value: 90, xp: 20, unlockLevel: 4, colour: '#f28c1e', leafColour: '#5da24a', blurb: 'Slow, heavy, worth it.' },
};

/** Crop ids in shop/inventory order. */
export const CROP_ORDER = ['radish', 'lettuce', 'carrot', 'sunflower', 'tomato', 'pumpkin'];

/** XP needed to reach each level (index = level). Level 1 is free. */
export const LEVEL_XP = [0, 0, 30, 80, 150, 260];
export const MAX_LEVEL = 5;

/** Starting purse and seed pouch. */
export const START_COINS = 40;
export const START_SEEDS = { radish: 4, lettuce: 3, carrot: 2, sunflower: 0, tomato: 0, pumpkin: 0 };

/** Watering can: how many plots one full can waters, and the pond refills it. */
export const CAN_CAPACITY = 6;

/** Garden geometry: 6 beds in 3 columns x 2 rows, 4 plots (2x2) per bed. */
export const GARDEN = { x: 24, y: 64, width: 832, height: 496, cols: 3, rows: 2, gap: 18, bedPad: 14, plotGap: 10 };
export const BED_COUNT = 6;
export const PLOTS_PER_BED = 4;
export const PLOT_COUNT = BED_COUNT * PLOTS_PER_BED;

/** Right-hand panel: calendar on top, seed shop below it. */
export const PANEL = { x: 872, y: 64, width: 384 };
export const CALENDAR = { x: 872, y: 64, width: 384, height: 146 };
export const SHOP = { x: 872, y: 222, width: 384, height: 338 };

/** Bottom strip: gardener, pond, seed inventory, harvest inventory, End Day button. */
export const STRIP = { y: 568, height: 144 };
export const POND = { x: 140, y: 584, width: 164, height: 116 };
export const SEED_BAR = { x: 318, y: 580, width: 482, height: 120 };
export const HARVEST_BAR = { x: 814, y: 580, width: 186, height: 120 };
export const END_DAY_BUTTON = { x: 1014, y: 596, width: 242, height: 88 };

/** Top bar. */
export const TOPBAR = { height: 56 };

/** Where the gardener stands in the bottom strip, can in hand (feet position). */
export const GARDENER = { x: 66, y: 700 };

/** Weather: how often each kind of day follows, and what it does. */
export const WEATHER = {
  sunny: { name: 'Sunny', chance: 0.55, icon: '☀' },
  rain: { name: 'Rain', chance: 0.25, icon: '☂' },
  heat: { name: 'Heatwave', chance: 0.20, icon: '≋' },
};

/** Each dawn, this chance that aphids land on a planted crop (at most this many at once). */
export const PEST_DAWN_CHANCE = 0.3;
export const PEST_MAX = 2;
/** Days an ignored aphid stays before it eats a day of growth. */
export const PEST_PATIENCE_DAYS = 2;
/** Dry days in a row before a crop wilts. */
export const WILT_DRY_DAYS = 2;

export const PALETTE = {
  panel: '#fff8e7',
  panelEdge: '#8a6b46',
  ink: '#3a2f22',
  muted: '#7a6a55',
  soilDry: '#8a6844',
  soilWet: '#5f4128',
  soilEdge: '#6b4e2e',
  bedWood: '#a9804f',
  coin: '#f2c94c',
  water: '#4fa8e0',
  danger: '#c0392b',
  good: '#2e7d32',
};

export const FONT = '"Trebuchet MS", "Segoe UI", system-ui, sans-serif';

/** Where the best harvest is kept between visits (this browser only). */
export const BEST_KEY = 'sprout-hollow.best-coins';
