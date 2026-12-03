// Deterministic screenshot scenes behind ?shot=start|race|drift|finish.
// Every scene runs the real race simulation forward with the rival AI also
// driving the player's car, so a screenshot is a genuine frame of play —
// the same grid, the same physics, the same HUD — and the fixed seed makes
// it repeatable. The drift scene ends by holding the player's car mid-slide
// on the lake hairpin; the finish scene races the full 3 laps to the line.

import { aiControl } from './cars.js';
import { PHASE_COUNTDOWN, PHASE_FINISHED, PHASE_GRID, PHASE_RACING } from './race.js';
import { STEP } from './config.js';
import { SCREEN_RACE, SCREEN_TITLE } from './render.js';

function driveAll(race, track, seconds) {
  race.phase = PHASE_RACING;
  const steps = Math.floor(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    const control = aiControl(race.player, track, race.player, null);
    race.step(STEP, control);
    if (race.phase === PHASE_FINISHED) break;
  }
}

/** Stage the named scene on a fresh race and return the screen to draw. */
export function stageShot(name, race, track) {
  race.reset();
  if (name === 'race') {
    driveAll(race, track, 21);
    race.message = '';
    race.messageTimer = 0;
    return { screen: SCREEN_RACE };
  }
  if (name === 'drift') {
    driveAll(race, track, 47);
    // Hold the player mid-drift: velocity still pointing down the road,
    // nose swung into the corner, smoke and fresh skid marks behind.
    const car = race.player;
    const p = track.pointAt(car.trackIndex + 4);
    car.x = p.x; car.y = p.y;
    car.angle = p.angle + 0.5;
    const fx = Math.cos(p.angle);
    const fy = Math.sin(p.angle);
    car.vx = fx * 235; car.vy = fy * 235;
    car.speed = 235;
    car.drifting = true;
    car.nitro = 78;
    for (let i = 0; i < 14; i += 1) {
      const bx = car.x - fx * (18 + i * 4.4);
      const by = car.y - fy * (18 + i * 4.4);
      const sx = -fy * 9;
      const sy = fx * 9;
      // Chained segments, each starting where the last ended, so the two
      // tyre lines read as one long slide behind the car.
      race.skids.push({ x1: bx + sx, y1: by + sy, x2: bx + sx - fx * 4.4, y2: by + sy - fy * 4.4, age: 0 });
      race.skids.push({ x1: bx - sx, y1: by - sy, x2: bx - sx - fx * 4.4, y2: by - sy - fy * 4.4, age: 0 });
      race.particles.push({
        x: bx + (i % 3 - 1) * 7, y: by + (i % 2) * 9 - 4,
        vx: 0, vy: 0, life: 0.5, maxLife: 0.5, size: 8 + (i % 4) * 2.4,
        color: 'rgba(235,235,235,0.55)',
      });
    }
    race.message = '';
    race.messageTimer = 0;
    return { screen: SCREEN_RACE };
  }
  if (name === 'finish') {
    // The staged driver is a good one: a small pace edge, earned over 3 laps.
    race.player.aiPace = 1.07;
    driveAll(race, track, 240);
    return { screen: SCREEN_RACE };
  }
  // start: the grid under the title card is drawn by the title screen; for
  // the cover we show the grid itself with the countdown lit.
  race.phase = PHASE_COUNTDOWN;
  race.countdown = 2.4;
  void PHASE_GRID;
  return { screen: SCREEN_RACE };
}
