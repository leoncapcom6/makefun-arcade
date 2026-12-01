// STARFALL ARENA — every tuning number and colour in one place. The playfield is a fixed
// 1280x720 logical arena; the renderer scales it to the window, so no rule below depends on the
// screen size. Neon palette on deep space: the nearest threat is always the loudest colour.

export const FIELD = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

export const PLAYER = {
  radius: 16,
  accel: 2600,
  maxSpeed: 360,
  drag: 4.2,
  fireInterval: 0.13,
  bulletSpeed: 780,
  bulletRadius: 5,
  dashSpeed: 980,
  dashTime: 0.16,
  dashCooldown: 1.1,
  invulnerable: 2.0,
};

export const LIVES = 3;

/** Combo: kills chain while the timer holds; the multiplier grows every 4 chained kills. */
export const COMBO = {
  window: 3.0,
  perMultiplier: 4,
  maxMultiplier: 5,
  /** A kill closer than this to the ship pays double: the risk-reward heart of the game. */
  closeDistance: 190,
};

/** Enemy kinds. Each one moves, threatens and pays differently, so the player reads the arena. */
export const ENEMY = {
  mote: { hp: 1, speed: 95, radius: 15, score: 50, color: '#ff4fd8' },
  dart: { hp: 2, speed: 185, radius: 13, score: 100, color: '#ffb020' },
  weaver: { hp: 3, speed: 72, radius: 18, score: 150, color: '#9d6bff', shootInterval: 2.4, bulletSpeed: 210 },
};

export const BULLET = {
  enemyRadius: 7,
  life: 6,
};

/** Wave n fields 8 + 4n enemies; the mix tilts from motes toward darts and weavers as waves climb. */
export const WAVE = {
  baseCount: 8,
  perWave: 4,
  spawnInterval: 0.65,
  intervalScale: 0.95,
  minInterval: 0.28,
  clearBonus: 100,
  breather: 1.4,
};

export const PALETTE = {
  backdrop: '#05060f',
  space: '#0a0d1f',
  grid: '#151b36',
  star: '#cdd8ff',
  player: '#35f2ff',
  playerCore: '#eafcff',
  bullet: '#ffe95e',
  enemyBullet: '#ff5c7a',
  panel: '#0d1126',
  panelEdge: '#2b3a6e',
  text: '#eaf6ff',
  muted: '#8fa3c8',
  danger: '#ff3b5c',
  gold: '#ffd94a',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best score is kept between visits (this browser only). */
export const BEST_KEY = 'starfall-arena.best';
