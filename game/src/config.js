// Every tuning number and colour for EMBERWICK in one place. The playfield is a fixed
// 1280x720 logical area; the renderer scales it to the window, so no rule below depends on
// the screen size. All times are seconds, all speeds pixels per second.

export const FIELD = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** One full day: gather in the light, light the lamps at dusk, survive the night. */
export const CYCLE = { day: 60, dusk: 10, night: 90 };

/** How many nights the lamplighter must survive before the lighthouse can be lit. */
export const NIGHTS_TO_WIN = 3;

/** Peat it costs to light the lighthouse and end the game at dawn. */
export const LIGHTHOUSE_PEAT = 5;

export const PLAYER = {
  radius: 16,
  speed: 235,
  maxHealth: 100,
  maxHunger: 100,
  maxLamp: 100,
  /** Health lost per second standing in the dark at night. */
  darkDrain: 5,
  /** Health regained per second standing in the light. */
  lightHeal: 4,
  /** Hunger lost per second, always. */
  hungerDrain: 0.34,
  /** Lamp fuel lost per second at night. */
  lampDrain: 1.15,
  /** Lamp fuel one glow-moss restores with Q. */
  lampRefill: 55,
  /** Hunger one berry restores with E. */
  berryHeal: 30,
  /** Seconds of mercy after a crawler touch. */
  invulnerable: 1.2,
  /** Seconds standing still before crawlers smell the lamplighter. */
  idleAggro: 3,
  /** Reach of a torch swing, in pixels. */
  swingReach: 78,
  swingTime: 0.28,
};

export const HARVEST = {
  /** Click or walk-in pickup radius around a node. */
  reach: 96,
  /** What one node gives. */
  reed: 2,
  peat: 2,
  moss: 1,
  berries: 2,
  /** Nodes that regrow each dawn, by kind. */
  respawn: { reed: 5, peat: 3, moss: 3, berries: 3 },
};

/** Crafting recipes: what each craft costs, in inventory counts. */
export const RECIPES = {
  torch: { reed: 1, moss: 1 },
  brazier: { peat: 2, reed: 1 },
  flare: { moss: 1 },
};

export const LIGHT = {
  /** Radius of the lantern's own pool of light. */
  lantern: 95,
  /** Extra radius per torch level. */
  torchPerLevel: 38,
  maxTorchLevel: 3,
  lamp: 115,
  brazier: 150,
  flare: 260,
  lighthouse: 320,
};

export const TIDE = {
  /** Where the tide sits at the start of a night (below the screen). */
  restY: 724,
  /** Where it stops at the end of a night: the bottom third of the screen. */
  crestY: 500,
  /** How far one lit lamp or brazier pushes the tide line down near it. */
  lightPush: 64,
  /** Radius over which a light pushes the tide. */
  pushRadius: 170,
  /** Extra rise on the third night (the surge). */
  surgeNight3: 46,
};

export const THREATS = {
  wispSpeed: 54,
  wispSnuffRange: 26,
  wispSpawnInterval: 14,
  crawlerSpeed: 36,
  crawlerAggroSpeed: 72,
  crawlerTouchDamage: 6,
  crawlerSpawnInterval: 28,
  maxWisps: 4,
  maxCrawlers: 3,
};

export const FLARE = { life: 1.6, pushBack: 150, killRadius: 240 };

export const PALETTE = {
  skyDay: ['#b8d4e8', '#e8d9a0'],
  skyDusk: ['#5a3d6e', '#e08a4e'],
  skyNight: ['#060a18', '#0d1b33'],
  skyDawn: ['#f2c98a', '#f7e3b0'],
  moorDay: '#6f8f4e',
  moorDusk: '#4a5a3c',
  moorNight: '#1c2b26',
  moorDawn: '#7d8f57',
  path: '#8a6f4d',
  pathEdge: '#6b543a',
  water: '#0a1428',
  waterEdge: '#3d6f8a',
  amber: '#ffb347',
  ember: '#ff7b2f',
  lampGlow: '#ffd98a',
  wisp: '#9fd8ff',
  crawler: '#14100e',
  reed: '#c9d66b',
  peat: '#4a3220',
  moss: '#5fe8c0',
  berry: '#e84a5f',
  panel: 'rgba(12, 16, 28, 0.82)',
  panelEdge: '#8a6f4d',
  text: '#f2ead8',
  muted: '#b8ab8d',
  health: '#ff5a4e',
  hunger: '#7ed957',
  lamp: '#ffd23e',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best run is kept between visits (this browser only). */
export const BEST_KEY = 'emberwick.bestNights';
