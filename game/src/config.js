// Gobble Run v2 — every tuning number and colour in one place.
// The world is real 3D now: metres, not pixels. The turkey runs forward
// down -Z through four zones of one farm (Farmyard, Barn, Kitchen, Woods)
// toward the forest gate at ESCAPE_DISTANCE. Three lanes (x = -2.4, 0, 2.4);
// obstacles either span all lanes (jump them) or own one lane (dodge them).

export const STEP = 1 / 60;

/** Metres from the farmhouse door to the forest gate: reaching it is the escape. */
export const ESCAPE_DISTANCE = 1500;

/** The farmer starts this far behind the turkey, in metres; 0 means caught. */
export const START_GAP = 30;

/** Lane centres, left to right. */
export const LANES = [-2.4, 0, 2.4];

/** How far ahead items appear, and how far behind the camera they vanish. */
export const SPAWN_Z = -78;
export const DESPAWN_Z = 12;

export const TURKEY = {
  /** Seconds of mercy after a stumble, during which nothing else can hurt the turkey. */
  mercy: 1.4,
  /** Extra jump height while the gravy shield holds. */
  shieldJump: 1.15,
  /** Body half extents used for collision (x, y, z). */
  halfWidth: 0.42,
  height: 1.05,
  slideHeight: 0.5,
};

export const RUN = {
  /** World speed at the start, in metres per second. */
  startSpeed: 9,
  /** World speed at the forest gate. */
  topSpeed: 16.5,
  /** Seconds of play before the speed stops growing. */
  rampSeconds: 75,
  /** Gravity and jump, in m/s (squared for gravity). */
  gravity: 30,
  jumpVelocity: 11,
  doubleJumpVelocity: 9.5,
  /** How long a slide lasts. */
  slideSeconds: 0.7,
  /** Lane switch: seconds to slide across, and the whoosh speed. */
  laneSeconds: 0.16,
  /** Dash (Shift): burst speed multiplier, duration, cooldown. */
  dashMultiplier: 1.45,
  dashSeconds: 1.1,
  dashCooldown: 5,
  /** Metres the turkey gains per second of running, at the current speed. */
  metresPerPixel: 1,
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
  /** His z sits this far behind the turkey plus gap * gapScale. */
  baseZ: 3.2,
  gapScale: 0.42,
};

export const HEARTS = 3;
export const MAX_HEARTS = 4;

/**
 * Obstacles. `span` means it blocks every lane (jump it); otherwise it owns
 * one lane (dodge it, or jump it). `slide` means it hangs low: slide under it.
 * width/depth are in metres; height is the top of its hitbox above the ground.
 */
export const OBSTACLES = {
  fence: { width: 1.1, depth: 0.5, height: 1.15, span: true, gap: 26 },
  haybale: { width: 1.5, depth: 1.2, height: 1.05, span: true, gap: 28 },
  mud: { width: 2.0, depth: 2.4, height: 0.12, span: false, gap: 24 },
  pumpkin: { width: 0.9, depth: 0.9, height: 0.85, span: false, gap: 30, rollSpeed: 3.2 },
  crate: { width: 1.2, depth: 1.2, height: 1.15, span: true, gap: 26 },
  pitchfork: { width: 0.5, depth: 0.5, height: 1.5, span: false, gap: 28 },
  oven: { width: 1.7, depth: 1.4, height: 1.7, span: true, gap: 32 },
  knife: { width: 0.6, depth: 0.6, height: 3.1, span: false, swing: true, gap: 30 },
  pot: { width: 1.3, depth: 1.1, height: 0.95, span: true, gap: 26 },
  /** A low branch to slide under: it hangs above the ground, so a standing turkey hits it and a sliding one passes beneath. */
  branch: { width: 1.1, depth: 0.6, height: 1.35, hangBottom: 0.62, span: false, slide: true, gap: 26 },
  /** A rolling cart that comes down one lane: dodge it, never jump it (it is too tall). */
  cart: { width: 1.6, depth: 2.2, height: 1.5, span: false, gap: 34, rollSpeed: 4.5 },
};

/** Which obstacles each zone throws, and how often, in seconds between spawns. */
export const ZONES = [
  { name: 'Farmyard', from: 0, to: 400, obstacles: ['fence', 'haybale', 'mud', 'pumpkin', 'branch'], interval: 1.25, minInterval: 0.7, sky: 0xf7b733, fog: 0xf2a65e, ground: 'grass' },
  { name: 'Barn', from: 400, to: 800, obstacles: ['crate', 'pitchfork', 'haybale', 'fence', 'branch', 'cart'], interval: 1.2, minInterval: 0.68, sky: 0xe8963c, fog: 0xd97b3f, ground: 'wood' },
  { name: 'Kitchen', from: 800, to: 1200, obstacles: ['oven', 'knife', 'pot', 'crate', 'cart'], interval: 1.2, minInterval: 0.68, sky: 0xf7d9a8, fog: 0xe8c9a0, ground: 'checker' },
  { name: 'Woods', from: 1200, to: 1500, obstacles: ['fence', 'cart', 'pitchfork', 'pumpkin', 'branch', 'mud'], interval: 1.15, minInterval: 0.65, sky: 0x7ba05e, fog: 0x5e7a4a, ground: 'forest' },
];

export const PICKUPS = {
  corn: { size: 0.55, points: 10, interval: 1.1 },
  goldenCorn: { size: 0.6, points: 50, interval: 7.5 },
  gravy: { size: 0.65, shieldSeconds: 5, interval: 16 },
  feather: { size: 0.55, interval: 24 },
};

/** Haystacks to hide in: the farmer runs past while the turkey is tucked inside. */
export const HAYSTACK = { width: 2.0, depth: 1.8, height: 1.5, interval: 13 };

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
  turkeyBody: '#c07a32',
  turkeyBelly: '#f2d5a0',
  turkeyTail: ['#d95a1e', '#e07820', '#f2b234', '#e88a2e', '#c94a1e'],
  turkeyHead: '#5b9bd5',
  turkeyWattle: '#f0554b',
  turkeyBeak: '#ffc93c',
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
