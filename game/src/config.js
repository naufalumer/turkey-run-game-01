// Gobble Run — every tuning number and colour in one place.
// The playfield is a fixed 1280x720 logical area; the renderer scales it to the
// window, so no rule below depends on the screen size. The turkey runs left to
// right through three zones of one farm: Farmyard, Barn, Kitchen. Freedom is the
// forest gate at ESCAPE_DISTANCE metres.

export const FIELD = { width: 1280, height: 720, groundY: 648 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** Metres from the farmhouse door to the forest gate: reaching it is the escape. */
export const ESCAPE_DISTANCE = 1500;

/** The farmer starts this far behind the turkey, in metres; 0 means caught. */
export const START_GAP = 30;

export const TURKEY = {
  x: 300,
  width: 64,
  height: 62,
  /** Seconds of mercy after a stumble, during which nothing else can hurt the turkey. */
  mercy: 1.4,
  /** Extra jump height while the gravy shield holds. */
  shieldJump: 1.15,
};

export const RUN = {
  /** World speed at the start, in px per second. */
  startSpeed: 330,
  /** World speed at the forest gate. */
  topSpeed: 580,
  /** Seconds of play before the speed stops growing. */
  rampSeconds: 75,
  /** Gravity and jump, in px per second (squared for gravity). */
  gravity: 2500,
  jumpVelocity: 1020,
  doubleJumpVelocity: 900,
  /** How long a slide lasts, and how low the turkey ducks while sliding. */
  slideSeconds: 0.7,
  slideHeight: 30,
  /** Metres the turkey gains per second of running, at the current speed. */
  metresPerPixel: 1 / 42,
};

/** The farmer: he closes in when the turkey stumbles and falls back when it hides or sprints. */
export const FARMER = {
  /** Metres per second he gains on a stumbling turkey. */
  catchUp: 5,
  /** Metres per second he loses while the turkey runs clean. */
  fallBack: 1.8,
  /** Metres per second he loses while the turkey hides in a haystack. */
  hideFallBack: 14,
  /** A clean run of this many seconds earns a sprint burst that opens the gap. */
  sprintAfter: 6,
  sprintBonus: 6,
};

export const HEARTS = 3;
export const MAX_HEARTS = 4;

/** Obstacles. `gap` is the minimum clear run, in px, after one spawns. */
export const OBSTACLES = {
  fence: { width: 46, height: 74, kind: 'fence', jump: true, gap: 300 },
  haybale: { width: 84, height: 62, kind: 'haybale', jump: true, gap: 320 },
  mud: { width: 130, height: 14, kind: 'mud', jump: true, gap: 280 },
  pumpkin: { width: 56, height: 52, kind: 'pumpkin', jump: true, gap: 340, rollSpeed: 150 },
  crate: { width: 72, height: 72, kind: 'crate', jump: true, gap: 300 },
  pitchfork: { width: 30, height: 96, kind: 'pitchfork', jump: true, gap: 320 },
  oven: { width: 96, height: 136, kind: 'oven', jump: true, gap: 380 },
  knife: { width: 34, height: 190, kind: 'knife', swing: true, gap: 360 },
  pot: { width: 78, height: 58, kind: 'pot', jump: true, gap: 300 },
  /** A low branch to slide under: it hangs above the ground, so a standing turkey hits it and a sliding one passes beneath. */
  branch: { width: 60, height: 46, kind: 'branch', slide: true, gap: 300, hangHeight: 100 },
};

/** Which obstacles each zone throws, and how often, in seconds between spawns. */
export const ZONES = [
  { name: 'Farmyard', from: 0, to: 500, obstacles: ['fence', 'haybale', 'mud', 'pumpkin', 'branch'], interval: 1.35, minInterval: 0.75 },
  { name: 'Barn', from: 500, to: 1000, obstacles: ['crate', 'pitchfork', 'haybale', 'fence', 'branch'], interval: 1.3, minInterval: 0.75 },
  { name: 'Kitchen', from: 1000, to: 1500, obstacles: ['oven', 'knife', 'pot', 'crate'], interval: 1.3, minInterval: 0.75 },
];

export const PICKUPS = {
  corn: { size: 30, points: 10, interval: 1.1 },
  goldenCorn: { size: 34, points: 50, interval: 7.5 },
  gravy: { size: 36, shieldSeconds: 5, interval: 16 },
  feather: { size: 30, interval: 24 },
};

/** Haystacks to hide in: the farmer runs past while the turkey is tucked inside. */
export const HAYSTACK = { width: 110, height: 88, interval: 13, hideSeconds: 2.2 };

/** Points per metre run, and the bonus for escaping with hearts left. */
export const SCORE = { perMetre: 2, escapeBonus: 500, heartBonus: 150 };

/** How many obstacles and pickups can exist at once; pools are allocated once, at boot. */
export const POOL_SIZE = 96;

export const PALETTE = {
  skyTop: '#f7b733',
  skyMid: '#fc9d5c',
  skyLow: '#f0784a',
  sun: '#ffe9a3',
  cloud: '#fff3d6',
  farHill: '#b0703a',
  ground: '#7a4a22',
  groundTop: '#a06a35',
  grass: '#c98a3d',
  barnRed: '#a83c2a',
  barnDark: '#7e2c1e',
  kitchenWall: '#e8d9b8',
  kitchenFloor: '#8a5a34',
  turkeyBody: '#8a5230',
  turkeyBelly: '#d9a05b',
  turkeyTail: ['#a0522d', '#d2691e', '#e8a33c', '#c96a2e'],
  turkeyHead: '#5b7fa6',
  turkeyWattle: '#e5534b',
  turkeyBeak: '#f2c94c',
  farmerShirt: '#4a6fa5',
  farmerOveralls: '#3a5a8a',
  farmerSkin: '#e8b98a',
  farmerHat: '#d9c27a',
  knifeBlade: '#dfe5ec',
  knifeHandle: '#4a2c14',
  ovenBody: '#3c3c46',
  ovenFire: ['#ffdd55', '#ff9933', '#ff5522'],
  corn: '#f2c94c',
  cornHusk: '#7fae4e',
  goldenCorn: '#ffd94d',
  gravy: '#e8e0d0',
  panel: 'rgba(43, 26, 12, 0.82)',
  panelEdge: '#e8a33c',
  text: '#fff6e0',
  muted: '#e8c98a',
  danger: '#ff5544',
  good: '#7ddc7d',
};

export const FONT = '"Trebuchet MS", "Segoe UI", Verdana, sans-serif';

/** Where the best score is kept between visits (this browser only). */
export const BEST_KEY = 'gobble-run.best';
