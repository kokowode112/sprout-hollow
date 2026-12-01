// Sprout Hollow — all canvas drawing: the garden beds and crops at every growth stage,
// the gardener with the watering can, the calendar, shop, inventories, toasts, floating
// coin text, and the title / pause / final-score screens. It also owns the layout math,
// so hit-testing lives here too and main.js just asks "what is under this point?".

import {
  BED_COUNT, CALENDAR, CROP_ORDER, CROPS, DAYS_PER_SEASON, END_DAY_BUTTON, FIELD, FONT,
  GARDEN, GARDENER, HARVEST_BAR, LEVEL_XP, MAX_LEVEL, PALETTE, POND, SEASONS, SEED_BAR,
  SHOP, TOPBAR, WEATHER,
} from './config.js';
import { growthStage } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

/** Mute and pause buttons in the top bar. */
export const MUTE_BUTTON = { x: 1196, y: 8, width: 52, height: 40 };
export const PAUSE_BUTTON = { x: 1136, y: 8, width: 52, height: 40 };

/** Shop rows: first row top and each row's height, shared by drawing and hit-testing. */
export const SHOP_ROW_TOP = SHOP.y + 28;
export const SHOP_ROW_H = (SHOP.height - 32) / CROP_ORDER.length;

function bedOrigin(bed) {
  const col = bed % GARDEN.cols;
  const row = Math.floor(bed / GARDEN.cols);
  const bedW = (GARDEN.width - (GARDEN.cols - 1) * GARDEN.gap) / GARDEN.cols;
  const bedH = (GARDEN.height - (GARDEN.rows - 1) * GARDEN.gap) / GARDEN.rows;
  return {
    x: GARDEN.x + col * (bedW + GARDEN.gap),
    y: GARDEN.y + row * (bedH + GARDEN.gap),
    w: bedW,
    h: bedH,
  };
}

/** Pixel rectangle of one plot (flat index 0-23). */
export function plotRect(index) {
  const bed = Math.floor(index / 4);
  const slot = index % 4;
  const o = bedOrigin(bed);
  const w = (o.w - GARDEN.bedPad * 2 - GARDEN.plotGap) / 2;
  const h = (o.h - GARDEN.bedPad * 2 - GARDEN.plotGap) / 2;
  return {
    x: o.x + GARDEN.bedPad + (slot % 2) * (w + GARDEN.plotGap),
    y: o.y + GARDEN.bedPad + Math.floor(slot / 2) * (h + GARDEN.plotGap),
    w,
    h,
  };
}

function inside(rect, x, y) {
  return x >= rect.x && x < rect.x + rect.width && y >= rect.y && y < rect.y + rect.height;
}

/** Flat plot index under a point, or -1. */
export function hitPlot(x, y) {
  for (let i = 0; i < BED_COUNT * 4; i += 1) {
    const r = plotRect(i);
    if (x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h) return i;
  }
  return -1;
}

/** Seed slot (0-5) in the bottom seed pouch under a point, or -1. */
export function hitSeedSlot(x, y) {
  const slotW = SEED_BAR.width / CROP_ORDER.length;
  for (let i = 0; i < CROP_ORDER.length; i += 1) {
    const r = { x: SEED_BAR.x + i * slotW + 3, y: SEED_BAR.y + 6, w: slotW - 6, h: SEED_BAR.height - 12 };
    if (x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h) return i;
  }
  return -1;
}

/** Shop row (0-5) under a point, or -1. */
export function hitShopRow(x, y) {
  if (!inside({ x: SHOP.x, y: SHOP.y, width: SHOP.width, height: SHOP.height }, x, y)) return -1;
  const row = Math.floor((y - SHOP_ROW_TOP) / SHOP_ROW_H);
  return row >= 0 && row < CROP_ORDER.length ? row : -1;
}

export function hitPond(x, y) {
  return inside({ x: POND.x, y: POND.y, width: POND.width, height: POND.height }, x, y);
}
export function hitEndDay(x, y) {
  return inside(END_DAY_BUTTON, x, y);
}
export function hitMute(x, y) {
  return inside(MUTE_BUTTON, x, y);
}
export function hitPause(x, y) {
  return inside(PAUSE_BUTTON, x, y);
}

/** Seed slot rectangle, for drawing the pouch. */
export function seedSlotRect(i) {
  const slotW = SEED_BAR.width / CROP_ORDER.length;
  return { x: SEED_BAR.x + i * slotW + 3, y: SEED_BAR.y + 6, w: slotW - 6, h: SEED_BAR.height - 12 };
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');

  function fitCanvas() {
    const scale = Math.min(window.innerWidth / FIELD.width, window.innerHeight / FIELD.height);
    canvas.width = Math.round(FIELD.width * scale * (window.devicePixelRatio || 1));
    canvas.height = Math.round(FIELD.height * scale * (window.devicePixelRatio || 1));
    canvas.style.width = `${Math.round(FIELD.width * scale)}px`;
    canvas.style.height = `${Math.round(FIELD.height * scale)}px`;
  }

  function roundRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function text(str, x, y, size, colour, align = 'left', weight = '') {
    ctx.fillStyle = colour;
    ctx.font = `${weight} ${size}px ${FONT}`;
    ctx.textAlign = align;
    ctx.textBaseline = 'middle';
    ctx.fillText(str, x, y);
  }

  function panel(x, y, w, h, fill = PALETTE.panel) {
    ctx.fillStyle = fill;
    roundRect(x, y, w, h, 12);
    ctx.fill();
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  /** The season's sky gradient, tinted by the time of day (dawn gold, noon bright, dusk amber). */
  function drawSky(state, season) {
    const g = ctx.createLinearGradient(0, 0, 0, FIELD.height);
    g.addColorStop(0, season.sky[0]);
    g.addColorStop(1, season.sky[1]);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    // Sun arc across the top bar's dial is drawn there; the garden gets a warm wash at dusk.
    const t = state.dayTime;
    if (t > 0.72) {
      ctx.fillStyle = `rgba(255, 140, 60, ${(t - 0.72) * 0.55})`;
      ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    } else if (t < 0.12) {
      ctx.fillStyle = `rgba(255, 200, 120, ${(0.12 - t) * 1.2})`;
      ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    }
  }

  function drawTopBar(state, season, dayInSeason) {
    ctx.fillStyle = 'rgba(58, 47, 34, 0.85)';
    ctx.fillRect(0, 0, FIELD.width, TOPBAR.height);
    text('🌱 Sprout Hollow', 24, 30, 26, '#fff3d6', 'left', 'bold');
    text(`🪙 ${state.coins}`, 300, 30, 22, PALETTE.coin, 'left', 'bold');
    text(`Lv ${state.level}`, 430, 30, 20, '#fff3d6', 'left', 'bold');
    // XP bar to the next level.
    const next = state.level >= MAX_LEVEL ? null : LEVEL_XP[state.level + 1];
    const base = LEVEL_XP[state.level];
    const frac = next === null ? 1 : Math.min(1, (state.xp - base) / (next - base));
    ctx.fillStyle = 'rgba(255,255,255,0.25)';
    roundRect(500, 20, 130, 16, 8);
    ctx.fill();
    ctx.fillStyle = '#8be06a';
    roundRect(500, 20, 130 * frac, 16, 8);
    ctx.fill();
    text(next === null ? 'MAX' : `${state.xp}/${next} XP`, 565, 46, 12, '#fff3d6', 'center');
    // Day + sun dial.
    text(`${season.name} · Day ${dayInSeason}/${DAYS_PER_SEASON}`, 660, 22, 16, '#fff3d6', 'left', 'bold');
    ctx.strokeStyle = '#ffd97a';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(824, 44, 12, Math.PI, 0);
    ctx.stroke();
    const angle = Math.PI + state.dayTime * Math.PI;
    const sx = 824 + Math.cos(angle) * 12;
    const sy = 44 - Math.sin(angle) * 12;
    ctx.fillStyle = '#ffd94d';
    ctx.beginPath();
    ctx.arc(sx, sy, 6, 0, Math.PI * 2);
    ctx.fill();
    const weather = WEATHER[state.weather];
    text(`${weather.icon} ${weather.name}`, 872, 30, 16, '#fff3d6', 'left');
    // Pause + mute buttons.
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    roundRect(PAUSE_BUTTON.x, PAUSE_BUTTON.y, PAUSE_BUTTON.width, PAUSE_BUTTON.height, 8);
    ctx.fill();
    text('II', PAUSE_BUTTON.x + 26, PAUSE_BUTTON.y + 21, 16, '#fff3d6', 'center', 'bold');
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    roundRect(MUTE_BUTTON.x, MUTE_BUTTON.y, MUTE_BUTTON.width, MUTE_BUTTON.height, 8);
    ctx.fill();
    text(state.muted ? '🔇' : '🔊', MUTE_BUTTON.x + 26, MUTE_BUTTON.y + 21, 16, '#fff3d6', 'center');
  }

  /** One crop plant at a growth stage, drawn inside `rect` (the plot). */
  function drawCrop(cropId, stage, rect, wilted) {
    const crop = CROPS[cropId];
    const cx = rect.x + rect.w / 2;
    const soilY = rect.y + rect.h - 14;
    const size = [10, 18, 28, 40][stage];
    if (wilted) {
      ctx.strokeStyle = '#8a6b3a';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(cx, soilY);
      ctx.quadraticCurveTo(cx - 12, soilY - 14, cx - 18, soilY - 6);
      ctx.moveTo(cx, soilY);
      ctx.quadraticCurveTo(cx + 12, soilY - 12, cx + 16, soilY - 4);
      ctx.stroke();
      text('🥀', cx, soilY - 22, 20, '#8a6b3a', 'center');
      return;
    }
    if (stage === 0) {
      // Two tiny seed leaves poking out of the soil.
      ctx.strokeStyle = crop.leafColour;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(cx, soilY);
      ctx.lineTo(cx - 6, soilY - 10);
      ctx.moveTo(cx, soilY);
      ctx.lineTo(cx + 6, soilY - 10);
      ctx.stroke();
      return;
    }
    ctx.fillStyle = crop.leafColour;
    ctx.strokeStyle = crop.leafColour;
    if (cropId === 'sunflower') {
      const stalkH = stage === 1 ? 22 : stage === 2 ? 40 : 62;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(cx, soilY);
      ctx.lineTo(cx, soilY - stalkH);
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(cx - 12, soilY - stalkH * 0.55, 12, 5, -0.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(cx + 12, soilY - stalkH * 0.7, 12, 5, 0.5, 0, Math.PI * 2);
      ctx.fill();
      if (stage >= 2) {
        const r = stage === 2 ? 9 : 16;
        const hy = soilY - stalkH - r;
        ctx.fillStyle = crop.colour;
        for (let p = 0; p < 10; p += 1) {
          const a = (p / 10) * Math.PI * 2;
          ctx.beginPath();
          ctx.ellipse(cx + Math.cos(a) * (r + 5), hy + Math.sin(a) * (r + 5), 7, 4, a, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.fillStyle = '#7a4a21';
        ctx.beginPath();
        ctx.arc(cx, hy, r, 0, Math.PI * 2);
        ctx.fill();
      }
      return;
    }
    if (cropId === 'pumpkin') {
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(cx - 20, soilY);
      ctx.quadraticCurveTo(cx, soilY - 18, cx + 22, soilY - 4);
      ctx.stroke();
      if (stage >= 2) {
        const r = stage === 2 ? 13 : 26;
        const py = soilY - r + 4;
        ctx.fillStyle = crop.colour;
        ctx.beginPath();
        ctx.arc(cx, py, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#c96a10';
        ctx.lineWidth = 2;
        for (const off of [-0.5, 0, 0.5]) {
          ctx.beginPath();
          ctx.ellipse(cx, py, r * (0.35 + Math.abs(off) * 0.6), r, 0, -Math.PI / 2 + off, Math.PI / 2 + off);
          ctx.stroke();
        }
        if (stage === 3) {
          ctx.fillStyle = 'rgba(255, 230, 120, 0.85)';
          ctx.beginPath();
          ctx.arc(cx - 8, py - 4, 3, 0, Math.PI * 2);
          ctx.arc(cx + 8, py - 4, 3, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      return;
    }
    // Leafy crops: a mound of leaves that grows with the stage, fruit on top when mature.
    for (let i = 0; i < 3 + stage * 2; i += 1) {
      const a = -Math.PI / 2 + (i - (3 + stage * 2 - 1) / 2) * 0.5;
      const lx = cx + Math.cos(a) * size * 0.55;
      const ly = soilY - 6 - Math.sin(a) * size * 0.5;
      ctx.beginPath();
      ctx.ellipse(lx, ly, size * 0.34, size * 0.2, a, 0, Math.PI * 2);
      ctx.fill();
    }
    if (cropId === 'radish' && stage >= 2) {
      ctx.fillStyle = crop.colour;
      ctx.beginPath();
      ctx.arc(cx, soilY - 8, stage === 2 ? 8 : 14, 0, Math.PI * 2);
      ctx.fill();
    }
    if (cropId === 'carrot' && stage >= 2) {
      ctx.fillStyle = crop.colour;
      ctx.beginPath();
      ctx.moveTo(cx - 7, soilY - 6);
      ctx.lineTo(cx + 7, soilY - 6);
      ctx.lineTo(cx, soilY + 4);
      ctx.closePath();
      ctx.fill();
    }
    if (cropId === 'lettuce' && stage === 3) {
      ctx.fillStyle = '#c8ec9a';
      ctx.beginPath();
      ctx.arc(cx, soilY - 12, 15, 0, Math.PI * 2);
      ctx.fill();
    }
    if (cropId === 'tomato' && stage >= 2) {
      ctx.fillStyle = stage === 2 ? '#7fb84f' : crop.colour;
      for (const [dx, dy] of [[-10, -10], [10, -14], [0, -22]]) {
        ctx.beginPath();
        ctx.arc(cx + dx, soilY + dy, stage === 2 ? 5 : 8, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  function drawPest(rect) {
    const cx = rect.x + rect.w / 2;
    const cy = rect.y + 26;
    ctx.fillStyle = '#2b2b2b';
    for (const [dx, dy] of [[-12, 0], [0, -6], [12, 2]]) {
      ctx.beginPath();
      ctx.arc(cx + dx, cy + dy, 4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#c0392b';
    ctx.beginPath();
    ctx.arc(cx, cy - 18, 9, 0, Math.PI * 2);
    ctx.fill();
    text('!', cx, cy - 18, 13, '#fff', 'center', 'bold');
  }

  function drawWaterArc(plotIndex, age) {
    const r = plotRect(plotIndex);
    const cx = r.x + r.w / 2;
    const top = r.y + 6;
    const progress = Math.min(1, age / 0.7);
    ctx.strokeStyle = 'rgba(79, 168, 224, 0.9)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 7; i += 1) {
      const a = -Math.PI * (0.15 + 0.7 * (i / 6));
      const dist = 46 * progress;
      const x = cx + Math.cos(a) * dist;
      const y = top + 18 + Math.sin(a) * dist * 0.4 + progress * 30;
      ctx.beginPath();
      ctx.arc(x, y, 3, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(79, 168, 224, 0.85)';
      ctx.fill();
    }
  }

  function drawBeds(state, season) {
    for (let bed = 0; bed < BED_COUNT; bed += 1) {
      const o = bedOrigin(bed);
      ctx.fillStyle = PALETTE.bedWood;
      roundRect(o.x - 4, o.y - 4, o.w + 8, o.h + 8, 14);
      ctx.fill();
      ctx.fillStyle = season.id === 'winter' ? '#e8eef2' : '#6b7a4a';
      roundRect(o.x, o.y, o.w, o.h, 10);
      ctx.fill();
      for (let slot = 0; slot < 4; slot += 1) {
        const index = bed * 4 + slot;
        const plot = state.plots[index];
        const r = plotRect(index);
        ctx.fillStyle = plot.watered ? PALETTE.soilWet : PALETTE.soilDry;
        roundRect(r.x, r.y, r.w, r.h, 8);
        ctx.fill();
        ctx.strokeStyle = PALETTE.soilEdge;
        ctx.lineWidth = 2;
        ctx.stroke();
        if (plot.watered) {
          ctx.fillStyle = 'rgba(120, 180, 230, 0.35)';
          roundRect(r.x + 4, r.y + r.h - 12, r.w - 8, 6, 3);
          ctx.fill();
        }
        if (plot.crop) {
          drawCrop(plot.crop, growthStage(plot), r, plot.wilted);
          if (plot.pest > 0) drawPest(r);
          const crop = CROPS[plot.crop];
          if (!plot.wilted && plot.growth >= crop.growDays) {
            ctx.fillStyle = 'rgba(255, 215, 0, 0.25)';
            roundRect(r.x, r.y, r.w, r.h, 8);
            ctx.fill();
            text('✓ ready', r.x + r.w / 2, r.y + 12, 12, '#fff8e7', 'center', 'bold');
          }
        } else {
          ctx.fillStyle = 'rgba(255,255,255,0.35)';
          text('+', r.x + r.w / 2, r.y + r.h / 2, 30, 'rgba(255,255,255,0.5)', 'center');
        }
      }
    }
    if (state.waterArc) drawWaterArc(state.waterArc.plot, state.waterArc.age);
  }

  /** The gardener at the strip's left end, watering can in hand, can tilted while watering. */
  function drawGardener(state) {
    const { x, y } = GARDENER;
    const watering = state.waterArc !== null;
    // Body: straw hat, face, green apron.
    ctx.fillStyle = '#f2c94c';
    ctx.beginPath();
    ctx.ellipse(x, y - 78, 26, 8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#e8b93a';
    ctx.beginPath();
    ctx.arc(x, y - 82, 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f6c89f';
    ctx.beginPath();
    ctx.arc(x, y - 62, 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#2b2b2b';
    ctx.beginPath();
    ctx.arc(x - 4, y - 64, 1.8, 0, Math.PI * 2);
    ctx.arc(x + 4, y - 64, 1.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#2b2b2b';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(x, y - 58, 4, 0.15 * Math.PI, 0.85 * Math.PI);
    ctx.stroke();
    ctx.fillStyle = '#4d8f3a';
    roundRect(x - 13, y - 50, 26, 34, 8);
    ctx.fill();
    ctx.fillStyle = '#3a2f22';
    ctx.fillRect(x - 12, y - 16, 9, 16);
    ctx.fillRect(x + 3, y - 16, 9, 16);
    // Arm + watering can, tilted forward while watering.
    const tilt = watering ? -0.5 : -0.15;
    ctx.save();
    ctx.translate(x + 16, y - 38);
    ctx.rotate(tilt);
    ctx.strokeStyle = '#f6c89f';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(12, 4);
    ctx.stroke();
    ctx.fillStyle = '#5b8fd6';
    roundRect(10, -8, 26, 20, 6);
    ctx.fill();
    ctx.fillStyle = '#3f6fb0';
    ctx.fillRect(34, -4, 12, 5);
    ctx.beginPath();
    ctx.arc(16, -8, 5, 0, Math.PI * 2);
    ctx.fill();
    if (watering) {
      ctx.fillStyle = 'rgba(79, 168, 224, 0.9)';
      for (let i = 0; i < 4; i += 1) {
        ctx.beginPath();
        ctx.arc(50 + i * 6, 2 + i * 5, 2.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
    text('You', x, y + 12, 12, PALETTE.muted, 'center');
  }

  function drawPond(state) {
    ctx.fillStyle = '#7fc4e8';
    ctx.beginPath();
    ctx.ellipse(POND.x + POND.width / 2, POND.y + POND.height / 2, POND.width / 2, POND.height / 2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#3f8fc0';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.5)';
    ctx.beginPath();
    ctx.ellipse(POND.x + 52, POND.y + 30, 26, 8, -0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(POND.x + 110, POND.y + 62, 18, 6, 0.2, 0, Math.PI * 2);
    ctx.fill();
    text('💧 Pond — click to refill', POND.x + POND.width / 2, POND.y + POND.height - 16, 13, '#174a6b', 'center', 'bold');
    const frac = state.canWater / 6;
    ctx.fillStyle = 'rgba(255,255,255,0.7)';
    roundRect(POND.x + 18, POND.y + 8, 60, 10, 5);
    ctx.fill();
    ctx.fillStyle = '#2f7fc0';
    roundRect(POND.x + 18, POND.y + 8, 60 * frac, 10, 5);
    ctx.fill();
    text(`Can ${state.canWater}/6`, POND.x + 86, POND.y + 13, 12, '#174a6b', 'left', 'bold');
  }

  /** Mini crop icon for the pouch, shop and harvest bar. */
  function cropIcon(cropId, x, y, size) {
    const crop = CROPS[cropId];
    ctx.fillStyle = crop.colour;
    ctx.beginPath();
    ctx.arc(x, y, size * 0.42, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = crop.leafColour;
    ctx.beginPath();
    ctx.ellipse(x - size * 0.2, y - size * 0.42, size * 0.2, size * 0.12, -0.6, 0, Math.PI * 2);
    ctx.ellipse(x + size * 0.2, y - size * 0.42, size * 0.2, size * 0.12, 0.6, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawSeedBar(state) {
    panel(SEED_BAR.x, SEED_BAR.y, SEED_BAR.width, SEED_BAR.height);
    text('🌱 Seed pouch — click to pick, W for the can', SEED_BAR.x + 12, SEED_BAR.y + 14, 13, PALETTE.muted, 'left', 'bold');
    for (let i = 0; i < CROP_ORDER.length; i += 1) {
      const id = CROP_ORDER[i];
      const crop = CROPS[id];
      const r = seedSlotRect(i);
      const selected = state.tool === id;
      const locked = crop.unlockLevel > state.level;
      ctx.fillStyle = selected ? '#ffe9a8' : locked ? '#e8e0d2' : '#fffdf6';
      roundRect(r.x, r.y + 14, r.w, r.h - 20, 8);
      ctx.fill();
      ctx.strokeStyle = selected ? '#d9a400' : '#c9b896';
      ctx.lineWidth = selected ? 3 : 1.5;
      ctx.stroke();
      cropIcon(id, r.x + r.w / 2, r.y + 44, 30);
      // Short names in the pouch: the slots are too narrow for "Dew Lettuce".
      const label = crop.name.replace(/^(Dew|Fire|Lantern) /, '');
      text(label, r.x + r.w / 2, r.y + 66, 11, locked ? '#a89a86' : PALETTE.ink, 'center', 'bold');
      if (locked) {
        text(`🔒 Lv ${crop.unlockLevel}`, r.x + r.w / 2, r.y + 84, 11, '#a89a86', 'center');
      } else {
        text(`× ${state.seeds[id]}`, r.x + r.w / 2, r.y + 84, 13, PALETTE.ink, 'center', 'bold');
        text(`${i + 1}`, r.x + 8, r.y + 24, 11, PALETTE.muted, 'left');
      }
    }
  }

  function drawHarvestBar(state) {
    panel(HARVEST_BAR.x, HARVEST_BAR.y, HARVEST_BAR.width, HARVEST_BAR.height);
    text('🧺 Harvest', HARVEST_BAR.x + 12, HARVEST_BAR.y + 14, 13, PALETTE.muted, 'left', 'bold');
    text(`Total ${state.harvestedTotal} · 🪙${state.coinsEarnedTotal}`, HARVEST_BAR.x + HARVEST_BAR.width - 12, HARVEST_BAR.y + 14, 12, PALETTE.ink, 'right', 'bold');
    for (let i = 0; i < CROP_ORDER.length; i += 1) {
      const id = CROP_ORDER[i];
      const x = HARVEST_BAR.x + 16 + (i % 3) * 58;
      const y = HARVEST_BAR.y + 44 + Math.floor(i / 3) * 34;
      cropIcon(id, x, y, 20);
      text(`×${state.harvest[id]}`, x + 14, y, 13, PALETTE.ink, 'left', 'bold');
    }
  }

  function drawEndDayButton(hover) {
    ctx.fillStyle = hover ? '#e8a13a' : '#d98a1e';
    roundRect(END_DAY_BUTTON.x, END_DAY_BUTTON.y, END_DAY_BUTTON.width, END_DAY_BUTTON.height, 14);
    ctx.fill();
    ctx.strokeStyle = '#8a5a10';
    ctx.lineWidth = 2;
    ctx.stroke();
    text('🌙 End Day  (N)', END_DAY_BUTTON.x + END_DAY_BUTTON.width / 2, END_DAY_BUTTON.y + 34, 20, '#fff', 'center', 'bold');
    text('crops grow overnight', END_DAY_BUTTON.x + END_DAY_BUTTON.width / 2, END_DAY_BUTTON.y + 62, 13, '#ffe9c0', 'center');
  }

  function drawCalendar(state, season, dayInSeason) {
    panel(CALENDAR.x, CALENDAR.y, CALENDAR.width, CALENDAR.height);
    text(`📅 ${season.name} — Day ${dayInSeason} of ${DAYS_PER_SEASON}`, CALENDAR.x + 16, CALENDAR.y + 22, 19, PALETTE.ink, 'left', 'bold');
    text(`Year day ${state.day} / 40`, CALENDAR.x + CALENDAR.width - 16, CALENDAR.y + 22, 13, PALETTE.muted, 'right');
    // Ten day dots for the season.
    for (let d = 0; d < DAYS_PER_SEASON; d += 1) {
      const x = CALENDAR.x + 26 + d * 36;
      const y = CALENDAR.y + 52;
      ctx.fillStyle = d < dayInSeason ? '#4d8f3a' : '#e0d6c2';
      ctx.beginPath();
      ctx.arc(x, y, 10, 0, Math.PI * 2);
      ctx.fill();
      if (d === dayInSeason - 1) {
        ctx.strokeStyle = '#d9a400';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(x, y, 13, 0, Math.PI * 2);
        ctx.stroke();
      }
      text(String(d + 1), x, y, 10, d < dayInSeason ? '#fff' : '#7a6a55', 'center', 'bold');
    }
    const favoured = season.favoured.map((id) => CROPS[id].name).join(' & ');
    text(`⭐ Favoured: ${favoured} · +50%`, CALENDAR.x + 16, CALENDAR.y + 84, 13, '#8a5a10', 'left', 'bold');
    const tomorrow = WEATHER[state.tomorrowWeather];
    const nextSeason = state.day % DAYS_PER_SEASON === 0 && state.day < 40
      ? SEASONS[Math.min(3, Math.floor(state.day / DAYS_PER_SEASON))]
      : null;
    text(
      `Tomorrow: ${tomorrow.icon} ${tomorrow.name}${nextSeason ? ` — ${nextSeason.name} begins!` : ''}`,
      CALENDAR.x + 16, CALENDAR.y + 110, 14, PALETTE.ink, 'left',
    );
    text(
      state.weather === 'rain' ? 'Rain today: every bed is already watered.'
        : state.weather === 'heat' ? 'Heatwave: watered soil dries out overnight.'
        : 'Sunny: water your crops before the day ends.',
      CALENDAR.x + 16, CALENDAR.y + 132, 12, PALETTE.muted, 'left',
    );
  }

  function drawShop(state) {
    panel(SHOP.x, SHOP.y, SHOP.width, SHOP.height);
    text('🛒 Seed shop — click a row to buy', SHOP.x + 16, SHOP.y + 20, 15, PALETTE.ink, 'left', 'bold');
    text(state.shopOpen ? 'B to hide' : 'B to show', SHOP.x + SHOP.width - 16, SHOP.y + 20, 12, PALETTE.muted, 'right');
    if (!state.shopOpen) {
      text('The shop is closed. Press B to open it.', SHOP.x + 16, SHOP.y + 60, 13, PALETTE.muted, 'left');
      return;
    }
    const rowH = SHOP_ROW_H;
    for (let i = 0; i < CROP_ORDER.length; i += 1) {
      const id = CROP_ORDER[i];
      const crop = CROPS[id];
      const y = SHOP_ROW_TOP + i * rowH;
      const locked = crop.unlockLevel > state.level;
      const afford = state.coins >= crop.seedPrice;
      if (i % 2 === 0) {
        ctx.fillStyle = 'rgba(138, 107, 70, 0.08)';
        ctx.fillRect(SHOP.x + 8, y - 2, SHOP.width - 16, rowH - 2);
      }
      cropIcon(id, SHOP.x + 30, y + rowH / 2, 26);
      text(crop.name, SHOP.x + 52, y + 15, 14, locked ? '#a89a86' : PALETTE.ink, 'left', 'bold');
      text(locked ? `Unlocks at level ${crop.unlockLevel}` : `${crop.blurb} · ${crop.growDays} days · sells ${crop.value}c`, SHOP.x + 52, y + 34, 11, PALETTE.muted, 'left');
      text(locked ? '🔒' : `${crop.seedPrice}c`, SHOP.x + SHOP.width - 20, y + rowH / 2, 15, locked ? '#a89a86' : afford ? '#8a5a10' : '#c0392b', 'right', 'bold');
    }
  }

  function drawToasts(state) {
    state.toasts.forEach((toast, i) => {
      const alpha = toast.age > 2.4 ? Math.max(0, 1 - (toast.age - 2.4) / 0.8) : 1;
      ctx.globalAlpha = alpha;
      const w = Math.min(620, 24 + toast.text.length * 7.4);
      const x = (FIELD.width - w) / 2;
      const y = 66 + i * 34;
      ctx.fillStyle = toast.kind === 'level' ? '#7a4a21' : toast.kind === 'warn' ? '#8a3a2b' : 'rgba(58, 47, 34, 0.9)';
      roundRect(x, y, w, 28, 14);
      ctx.fill();
      text(toast.text, x + w / 2, y + 15, 14, '#fff8e7', 'center');
      ctx.globalAlpha = 1;
    });
  }

  function drawFloats(state) {
    for (const f of state.floats) {
      ctx.globalAlpha = Math.max(0, 1 - f.age / 1.4);
      text(f.text, f.x, f.y, 18, f.colour, 'center', 'bold');
    }
    ctx.globalAlpha = 1;
  }

  function drawTooltip(state, pointer) {
    const index = hitPlot(pointer.x, pointer.y);
    if (index < 0) return;
    const plot = state.plots[index];
    const r = plotRect(index);
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 3;
    roundRect(r.x, r.y, r.w, r.h, 8);
    ctx.stroke();
    const lines = [];
    if (!plot.crop) {
      lines.push('Empty soil');
      lines.push(state.tool === 'can' ? 'Pick a seed to plant here.' : `Plant ${CROPS[state.tool].name} — click.`);
    } else {
      const crop = CROPS[plot.crop];
      const stage = growthStage(plot);
      const stageName = ['Seed', 'Sprout', 'Growing', 'Mature'][stage];
      lines.push(`${crop.name} — ${plot.wilted ? 'Wilted!' : stageName}`);
      if (plot.wilted) lines.push('Water it to revive.');
      else if (stage === 3) lines.push(`Click to harvest for ${harvestValueText(plot.crop, state.day)}.`);
      else lines.push(`${crop.growDays - plot.growth} day${crop.growDays - plot.growth === 1 ? '' : 's'} left · ${plot.watered ? 'Watered ✓' : 'Dry — water it!'}`);
      if (plot.pest > 0) lines.push('Aphids! Click to shoo them.');
    }
    const w = 230;
    const h = lines.length * 18 + 12;
    let x = Math.min(FIELD.width - w - 8, Math.max(8, pointer.x + 18));
    let y = Math.min(FIELD.height - h - 8, Math.max(64, pointer.y - h - 10));
    ctx.fillStyle = 'rgba(58, 47, 34, 0.92)';
    roundRect(x, y, w, h, 8);
    ctx.fill();
    lines.forEach((line, i) => text(line, x + 10, y + 14 + i * 18, 13, '#fff8e7', 'left'));
  }

  function harvestValueText(cropId, day) {
    const season = SEASONS[Math.min(3, Math.floor((day - 1) / 10))];
    const favoured = season.favoured.includes(cropId);
    return `${Math.round(CROPS[cropId].value * (favoured ? 1.5 : 1))}c${favoured ? ' ⭐' : ''}`;
  }

  /** The watering can that follows the pointer while the can is the tool. */
  function drawCursorCan(state, pointer) {
    if (state.tool !== 'can' || !pointer.inside) return;
    const x = pointer.x + 14;
    const y = pointer.y + 6;
    ctx.fillStyle = '#5b8fd6';
    roundRect(x, y, 26, 18, 5);
    ctx.fill();
    ctx.fillStyle = '#3f6fb0';
    ctx.fillRect(x + 24, y + 4, 12, 4);
    ctx.beginPath();
    ctx.arc(x + 6, y, 5, 0, Math.PI * 2);
    ctx.fill();
  }

  function dimOverlay(alpha) {
    ctx.fillStyle = `rgba(20, 16, 10, ${alpha})`;
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
  }

  function centredPanel(w, h, title) {
    const x = (FIELD.width - w) / 2;
    const y = (FIELD.height - h) / 2;
    panel(x, y, w, h);
    text(title, FIELD.width / 2, y + 40, 34, PALETTE.ink, 'center', 'bold');
    return { x, y, w, h };
  }

  function drawTitle(state, season) {
    dimOverlay(0.45);
    const p = centredPanel(640, 420, '🌱 Sprout Hollow');
    text('A little garden, four seasons, forty days.', FIELD.width / 2, p.y + 84, 17, PALETTE.muted, 'center');
    const lines = [
      'Pick a seed from the pouch, click empty soil to plant it.',
      'Water with the can (W) — watered crops grow overnight.',
      'Click a mature crop to harvest coins and XP.',
      'Rain waters everything · heatwaves dry the soil · shoo the aphids!',
      'Seasons favour crops: plant what the calendar rewards.',
      '',
      'Keys: 1–6 seeds · W can · R refill at the pond · N end day',
      'P pause · M mute · B shop',
    ];
    lines.forEach((line, i) => text(line, FIELD.width / 2, p.y + 122 + i * 26, 15, PALETTE.ink, 'center'));
    text('Click or press Space to start', FIELD.width / 2, p.y + 386, 18, '#8a5a10', 'center', 'bold');
  }

  function drawPaused() {
    dimOverlay(0.5);
    const p = centredPanel(460, 240, 'Paused');
    text('The garden waits for you.', FIELD.width / 2, p.y + 96, 16, PALETTE.muted, 'center');
    text('P / Esc to resume · R to restart the year', FIELD.width / 2, p.y + 136, 15, PALETTE.ink, 'center');
    text('Click or press Space to resume', FIELD.width / 2, p.y + 186, 16, '#8a5a10', 'center', 'bold');
  }

  function drawOver(state, bestCoins) {
    dimOverlay(0.55);
    const p = centredPanel(620, 400, '🌻 The year is done!');
    const rows = [
      `Coins earned: ${state.coinsEarnedTotal}`,
      `Crops harvested: ${state.harvestedTotal}`,
      `Level reached: ${state.level}  ·  XP ${state.xp}`,
      `Best year yet: ${Math.max(bestCoins, state.coinsEarnedTotal)} coins`,
    ];
    rows.forEach((row, i) => text(row, FIELD.width / 2, p.y + 96 + i * 32, 19, PALETTE.ink, 'center'));
    text('The garden is yours — keep growing in endless mode,', FIELD.width / 2, p.y + 248, 15, PALETTE.muted, 'center');
    text('or start a fresh year.', FIELD.width / 2, p.y + 272, 15, PALETTE.muted, 'center');
    text('Enter — new year · C — endless mode', FIELD.width / 2, p.y + 330, 18, '#8a5a10', 'center', 'bold');
  }

  function draw(state, screen, pointer, bestCoins) {
    const { season, dayInSeason } = (() => {
      const index = Math.min(SEASONS.length - 1, Math.floor((Math.min(state.day, 40) - 1) / DAYS_PER_SEASON));
      return { season: SEASONS[index], dayInSeason: Math.min(state.day, 40) - index * DAYS_PER_SEASON };
    })();
    fitCanvas();
    const scale = canvas.width / FIELD.width;
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    drawSky(state, season);
    // Grass strip behind the bottom HUD.
    ctx.fillStyle = season.ground;
    ctx.fillRect(0, 568, FIELD.width, 152);
    drawTopBar(state, season, dayInSeason);
    drawBeds(state, season);
    drawCalendar(state, season, dayInSeason);
    drawShop(state);
    drawGardener(state);
    drawPond(state);
    drawSeedBar(state);
    drawHarvestBar(state);
    drawEndDayButton(pointer.inside && hitEndDay(pointer.x, pointer.y));
    drawFloats(state);
    drawToasts(state);
    if (screen === SCREEN_PLAY) {
      drawTooltip(state, pointer);
      drawCursorCan(state, pointer);
    } else if (screen === SCREEN_TITLE) {
      drawTitle(state, season);
    } else if (screen === SCREEN_PAUSED) {
      drawPaused();
    } else if (screen === SCREEN_OVER) {
      drawOver(state, bestCoins);
    }
  }

  return { draw };
}
