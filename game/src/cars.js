// Car physics and rival drivers. One arcade model drives every car: a
// velocity vector that the tyres pull toward the car's heading — strong
// grip on tarmac, weak grip while the handbrake is held, which is what
// makes a drift a drift. Rivals steer for a look-ahead point on the racing
// line, each with its own pace, line offset and temperament, and a gentle
// rubber-band keeps the field close for a whole race.

import { CAR } from './config.js';
import { angleDelta, clamp } from './rng.js';

export function createCar(name, color, isPlayer) {
  return {
    name, color, isPlayer,
    x: 0, y: 0, angle: 0, vx: 0, vy: 0,
    speed: 0, steerVisual: 0,
    trackIndex: 0, lateral: 0, offTrack: false, onBoost: false,
    lap: 1, nextCheckpoint: 1, progress: 0, totalProgress: 0, crossedLine: false,
    lapStart: 0, lastLap: 0, bestLap: 0, finished: false, finishTime: 0,
    nitro: 55, drifting: false, boostTimer: 0, scrapeTimer: 0,
    aiOffset: 0, aiPace: 1, aiAggro: 0.5, wrongWay: false,
  };
}

/** Place a car on the starting grid: two columns behind the start line. */
export function placeOnGrid(car, track, slot) {
  const startIndex = 0;
  const back = Math.floor(slot / 2) * 64 + 52;
  const side = slot % 2 === 0 ? -34 : 34;
  const idx = track.points.length - Math.floor((back / track.length) * track.points.length) + startIndex;
  const p = track.pointAt(idx);
  const nx = -Math.sin(p.angle);
  const ny = Math.cos(p.angle);
  const bx = Math.cos(p.angle);
  const by = Math.sin(p.angle);
  car.x = p.x + nx * side - bx * 0;
  car.y = p.y + ny * side - by * 0;
  car.angle = p.angle;
  car.vx = 0; car.vy = 0; car.speed = 0;
  car.trackIndex = track.nearest(car.x, car.y, idx).index;
  car.lap = 1; car.nextCheckpoint = 1;
  // The grid sits just behind the start line, so a grid slot's race
  // progress is its track fraction minus one lap: the front row is the
  // least negative, and crossing the line the first time lifts it past 0.
  car.progress = track.fraction(car.trackIndex);
  car.totalProgress = car.progress - 1;
  car.finished = false; car.finishTime = 0; car.lastLap = 0; car.bestLap = 0;
  car.crossedLine = false;
  car.nitro = 55; car.drifting = false; car.boostTimer = 0;
}

/**
 * Advance one car by dt. `control` is {throttle -1..1, steer -1..1,
 * drift bool, nitro bool}. Returns event flags for sound and effects:
 * 1 = scraped a rival or the edge, 2 = took a boost pad.
 */
export function stepCar(car, track, dt, control, raceTime) {
  let events = 0;
  const forwardX = Math.cos(car.angle);
  const forwardY = Math.sin(car.angle);
  const rightX = -forwardY;
  const rightY = forwardX;
  let forwardSpeed = car.vx * forwardX + car.vy * forwardY;
  let lateralSpeed = car.vx * rightX + car.vy * rightY;

  // Steering bites harder at speed, and a drift lets the nose swing wide.
  const speedRatio = clamp(Math.abs(forwardSpeed) / CAR.maxSpeed, 0, 1);
  const steerAuthority = (0.35 + 0.65 * speedRatio) * (control.drift ? 1.45 : 1);
  if (forwardSpeed < -1) car.angle -= control.steer * CAR.steerRate * steerAuthority * dt * 0.7;
  else car.angle += control.steer * CAR.steerRate * steerAuthority * dt * clamp(forwardSpeed / 120, -1, 1);
  car.steerVisual = control.steer;

  // Where is the car on the circuit, and what surface is under it?
  const near = track.nearest(car.x, car.y, car.trackIndex);
  car.trackIndex = near.index;
  car.lateral = track.lateral(car.x, car.y, near.index);
  car.offTrack = near.distance > track.width / 2;
  car.onBoost = !car.offTrack && track.onBoostPad(near.index);
  if (car.onBoost && car.boostTimer <= 0) {
    car.boostTimer = 0.85;
    car.nitro = Math.min(100, car.nitro + 34);
    events |= 2;
  }
  if (car.boostTimer > 0) car.boostTimer -= dt;

  // Engine, brakes and boost.
  const nitroActive = control.nitro && car.nitro > 1 && control.throttle > 0;
  if (nitroActive) car.nitro = Math.max(0, car.nitro - 34 * dt);
  if (control.throttle > 0) {
    forwardSpeed += (CAR.accel + (nitroActive ? CAR.nitroAccel : 0) + (car.boostTimer > 0 ? 210 : 0)) * dt;
  } else if (control.throttle < 0) {
    forwardSpeed -= (forwardSpeed > 12 ? CAR.brake : CAR.accel * 0.6) * dt;
  }
  if (control.drift && Math.abs(forwardSpeed) > 60) {
    forwardSpeed -= 42 * dt; // the handbrake scrubs a little speed
    car.nitro = Math.min(100, car.nitro + 13 * dt); // a clean drift earns boost
  }

  // Drag, surface limits and the grass: leaving the road costs real speed.
  forwardSpeed -= forwardSpeed * CAR.drag * dt;
  const cap = car.offTrack ? CAR.offTrackMax : (nitroActive || car.boostTimer > 0 ? CAR.nitroMax : CAR.maxSpeed);
  forwardSpeed = clamp(forwardSpeed, -CAR.maxReverse, Math.max(cap, forwardSpeed > cap ? forwardSpeed - 260 * dt : cap));
  if (car.offTrack) forwardSpeed -= forwardSpeed * CAR.offTrackDrag * dt;

  // Grip: the tyres pull the velocity toward the heading. Low grip = slide.
  const grip = control.drift ? CAR.driftGrip : CAR.grip;
  lateralSpeed -= lateralSpeed * Math.min(1, grip * dt);
  car.drifting = Math.abs(lateralSpeed) > 46 && Math.abs(forwardSpeed) > 70;

  const nfx = Math.cos(car.angle);
  const nfy = Math.sin(car.angle);
  const nrx = -nfy;
  const nry = nfx;
  car.vx = nfx * forwardSpeed + nrx * lateralSpeed;
  car.vy = nfy * forwardSpeed + nry * lateralSpeed;
  car.x += car.vx * dt;
  car.y += car.vy * dt;
  car.speed = forwardSpeed;

  updateProgress(car, track, raceTime);
  return events;
}

/** Lap and checkpoint bookkeeping: progress only counts in order. */
function updateProgress(car, track, raceTime) {
  const frac = track.fraction(car.trackIndex);
  const cpFrac = car.nextCheckpoint / 8;
  // Crossed the next checkpoint's line (with wrap-around at the start)?
  const prev = car.progress;
  let crossed = false;
  if (cpFrac === 0) crossed = prev > 0.82 && frac < 0.2;
  else crossed = prev < cpFrac && frac >= cpFrac && frac - cpFrac < 0.2;
  if (crossed) {
    if (car.nextCheckpoint === 0) {
      // Start line: a full lap. This branch only runs after checkpoints
      // 1..7 were passed in order, so the grid run-up crossing (which
      // happens while nextCheckpoint is still 1) can never land here, and
      // lapStart — set to 0 at GO — is a valid lap start, lap 1 included.
      if (raceTime > 0 && !car.finished) {
        const lapTime = raceTime - car.lapStart;
        car.lastLap = lapTime;
        if (!car.bestLap || lapTime < car.bestLap) car.bestLap = lapTime;
        car.lap += 1;
        car.lapStart = raceTime;
      }
    }
    car.nextCheckpoint = (car.nextCheckpoint + 1) % 8;
    car.justCheckpoint = true;
  } else car.justCheckpoint = false;
  car.wrongWay = false;
  // The grid starts behind the line: until a car first crosses it, a track
  // fraction above a half still belongs to the run-up, one lap back.
  if (prev > 0.82 && frac < 0.2) car.crossedLine = true;
  car.progress = frac;
  car.totalProgress = (car.lap - 1) + frac - (!car.crossedLine && frac > 0.5 ? 1 : 0);
}

/** Separate two cars that overlap: a soft push and a speed scrub, no spins. */
export function collideCars(a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const dist = Math.hypot(dx, dy);
  const min = 30;
  if (dist === 0 || dist >= min) return false;
  const push = (min - dist) / 2;
  const nx = dx / dist;
  const ny = dy / dist;
  a.x -= nx * push; a.y -= ny * push;
  b.x += nx * push; b.y += ny * push;
  a.vx *= 0.94; a.vy *= 0.94;
  b.vx *= 0.94; b.vy *= 0.94;
  return true;
}

/**
 * The rival driver: aim at a look-ahead point shifted by the driver's own
 * line, brake for the corner that is actually coming, use nitro on
 * straights, and take a gentle rubber-band from the player's progress so
 * the field stays close without ever teleporting.
 */
export function aiControl(car, track, player, random) {
  const look = 9 + Math.floor(Math.abs(car.speed) / 26);
  const target = track.pointAt(car.trackIndex + look);
  const nx = -Math.sin(target.angle);
  const ny = Math.cos(target.angle);
  const tx = target.x + nx * car.aiOffset;
  const ty = target.y + ny * car.aiOffset;
  const wanted = Math.atan2(ty - car.y, tx - car.x);
  const delta = angleDelta(car.angle, wanted);
  const steer = clamp(delta * 2.4, -1, 1);

  const ahead = track.pointAt(car.trackIndex + 16);
  const cornerLimit = Math.min(track.cornerSpeed(car.trackIndex + 8), track.cornerSpeed(car.trackIndex + 16), track.cornerSpeed(car.trackIndex + 26));
  let targetSpeed = cornerLimit * car.aiPace;
  // Rubber-band: a rival far behind gains a little pace, one far ahead
  // eases off — bounded, so skill and lines still decide the race.
  const gap = player.totalProgress - car.totalProgress;
  targetSpeed *= clamp(1 + gap * 0.55, 0.88, 1.14);
  if (car.offTrack) targetSpeed = Math.min(targetSpeed, 120);
  void ahead; void random;

  const throttle = car.speed < targetSpeed ? 1 : (car.speed > targetSpeed + 26 ? -1 : 0);
  const drift = Math.abs(delta) > 0.62 && Math.abs(car.speed) > 205;
  const nitro = Math.abs(delta) < 0.14 && car.speed > 170 && car.nitro > 25;
  return { throttle, steer, drift, nitro };
}
