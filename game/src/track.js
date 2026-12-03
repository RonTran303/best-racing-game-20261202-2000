// Neon Ridge circuit geometry: the control points from config become a
// smooth closed spline (Catmull-Rom), sampled into evenly spaced points
// with headings, curvature, cumulative length and checkpoints. Every other
// system — physics, AI, rendering, the minimap — reads the track from here,
// so the road the player sees is exactly the road the rules use.

import { TRACK } from './config.js';
import { clamp } from './rng.js';

const SAMPLES = 900;

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

/** Build the sampled circuit once and return its query helpers. */
export function createTrack() {
  const pts = TRACK.points;
  const raw = [];
  for (let i = 0; i < pts.length; i += 1) {
    const p0 = pts[(i - 1 + pts.length) % pts.length];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % pts.length];
    const p3 = pts[(i + 2) % pts.length];
    const steps = Math.ceil(SAMPLES / pts.length);
    for (let s = 0; s < steps; s += 1) raw.push(catmullRom(p0, p1, p2, p3, s / steps));
  }

  const points = raw.map(([x, y], i) => {
    const next = raw[(i + 1) % raw.length];
    const prev = raw[(i - 1 + raw.length) % raw.length];
    return {
      x, y,
      angle: Math.atan2(next[1] - prev[1], next[0] - prev[0]),
      dist: 0,
      curve: 0,
    };
  });
  let length = 0;
  for (let i = 0; i < points.length; i += 1) {
    const a = points[i];
    const b = points[(i + 1) % points.length];
    a.dist = length;
    length += Math.hypot(b.x - a.x, b.y - a.y);
  }
  for (let i = 0; i < points.length; i += 1) {
    const a = points[(i - 6 + points.length) % points.length];
    const b = points[(i + 6) % points.length];
    points[i].curve = Math.abs(Math.atan2(
      Math.sin(b.angle - a.angle), Math.cos(b.angle - a.angle),
    ));
  }

  // Eight checkpoints, evenly spaced; a lap only counts when a car passes
  // them in order and crosses the start line last.
  const checkpoints = [];
  for (let c = 0; c < 8; c += 1) {
    checkpoints.push(points[Math.floor((c / 8) * points.length)]);
  }
  const boostAt = new Set(TRACK.boostPads.map((f) => Math.floor(f * points.length)));

  /** The sampled point at a fractional index, wrapping around the loop. */
  function pointAt(index) {
    const n = points.length;
    const wrapped = ((index % n) + n) % n;
    return points[Math.floor(wrapped)];
  }

  /**
   * Nearest sampled point to (x, y), searching near a hint index first so a
   * moving car is cheap to place; falls back to a full scan when the hint
   * window has no close point (a reset, a teleport in a screenshot scene).
   */
  function nearest(x, y, hint) {
    const n = points.length;
    let best = -1;
    let bestSq = Infinity;
    const scan = (i) => {
      const p = points[i];
      const dx = p.x - x;
      const dy = p.y - y;
      const sq = dx * dx + dy * dy;
      if (sq < bestSq) { bestSq = sq; best = i; }
    };
    if (Number.isInteger(hint)) {
      for (let o = -40; o <= 40; o += 1) scan(((hint + o) % n + n) % n);
      if (bestSq < 260 * 260) return { index: best, distance: Math.sqrt(bestSq) };
    }
    for (let i = 0; i < n; i += 1) scan(i);
    return { index: best, distance: Math.sqrt(bestSq) };
  }

  /** Signed lateral offset of (x, y) from the centre line at index: + is left of travel. */
  function lateral(x, y, index) {
    const p = points[index];
    const nx = -Math.sin(p.angle);
    const ny = Math.cos(p.angle);
    return (x - p.x) * nx + (y - p.y) * ny;
  }

  /** True when (x, y) sits on a boost pad sample (within one pad length). */
  function onBoostPad(index) {
    const n = points.length;
    for (let o = -7; o <= 7; o += 1) if (boostAt.has(((index + o) % n + n) % n)) return true;
    return false;
  }

  /** World bounds that contain the whole circuit, for the minimap. */
  const bounds = { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity };
  for (const p of points) {
    bounds.minX = Math.min(bounds.minX, p.x);
    bounds.minY = Math.min(bounds.minY, p.y);
    bounds.maxX = Math.max(bounds.maxX, p.x);
    bounds.maxY = Math.max(bounds.maxY, p.y);
  }

  return {
    points, length, checkpoints, bounds,
    width: TRACK.width,
    pointAt, nearest, lateral, onBoostPad,
    /** Progress along one lap as a fraction in [0, 1) for a sample index. */
    fraction(index) { return points[index].dist / length; },
    /** Recommended cornering speed at a sample, from its curvature. */
    cornerSpeed(index) {
      const c = points[((Math.floor(index) % points.length) + points.length) % points.length].curve;
      return clamp(350 - c * 620, 118, 342);
    },
  };
}
