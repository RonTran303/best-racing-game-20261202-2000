// Neon Ridge GP — every tuning number, colour and race rule in one place.
// The view is a fixed 1280x720 logical frame; the renderer scales it to the
// window, so no rule below depends on the screen size.

export const VIEW = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second. */
export const STEP = 1 / 60;

export const RACE = {
  laps: 3,
  rivals: 7,
  countdownSeconds: 3.2,
  finishHoldSeconds: 999,
};

export const TRACK = {
  width: 156,
  kerbWidth: 14,
  // Control points of the closed Neon Ridge circuit, in world units.
  // A flowing loop: a fast opening sweeper, a tight hairpin at the lake,
  // an S-bend climb and a long back straight to the finish line.
  points: [
    [400, 1450], [760, 1560], [1180, 1520], [1560, 1330],
    [1760, 1010], [1640, 720], [1870, 470], [2240, 430],
    [2470, 660], [2380, 980], [2050, 1080], [1960, 760],
    [1700, 380], [1240, 300], [830, 380], [520, 640],
    [330, 980], [300, 1220],
  ],
  boostPads: [0.06, 0.34, 0.58, 0.86],
};

export const CAR = {
  length: 46,
  width: 23,
  maxSpeed: 342,
  maxReverse: 90,
  accel: 265,
  brake: 430,
  drag: 0.55,
  grip: 9.5,
  driftGrip: 2.6,
  steerRate: 2.55,
  offTrackDrag: 2.4,
  offTrackMax: 128,
  nitroAccel: 300,
  nitroMax: 445,
};

export const PALETTE = {
  sky: '#0b1020',
  grassA: '#2e7d46',
  grassB: '#2a7441',
  sand: '#c9b078',
  asphalt: '#3a3f4a',
  asphaltEdge: '#23262e',
  kerbRed: '#d8404f',
  kerbWhite: '#f2f0e6',
  line: '#f5f3e8',
  boost: '#ffb02e',
  boostCore: '#ffe9a8',
  tree: '#1d5c33',
  treeLight: '#2f8f4e',
  tyre: '#191c22',
  hudPanel: 'rgba(10,14,26,0.72)',
  hudText: '#f4f6fb',
  hudMuted: '#aeb8cc',
  accent: '#ffb02e',
  nitro: '#39c2ff',
  player: '#ffb02e',
};

export const DRIVER_NAMES = ['You', 'Vex', 'Mira', 'Kobo', 'Sable', 'Orin', 'Pia', 'Lux'];
export const DRIVER_COLORS = ['#ffb02e', '#e84a5f', '#39c2ff', '#7ee081', '#b388ff', '#ff7a45', '#f2f0e6', '#ff5fd2'];

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';
export const BEST_KEY = 'neon-ridge-gp.best-lap';
