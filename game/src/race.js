// The race itself: the grid, the countdown, laps, positions, particles,
// skid marks and the finish. This module owns the rules of the contest —
// who is winning, when a lap counts, when the race is over — while cars.js
// owns how a single car moves and render.js only draws what is here.

import { DRIVER_COLORS, DRIVER_NAMES, RACE } from './config.js';
import { aiControl, collideCars, createCar, placeOnGrid, stepCar } from './cars.js';
import { createRandom, formatTime } from './rng.js';

export const PHASE_GRID = 'grid';
export const PHASE_COUNTDOWN = 'countdown';
export const PHASE_RACING = 'racing';
export const PHASE_FINISHED = 'finished';

const MAX_PARTICLES = 260;
const MAX_SKIDS = 420;

export function createRace(track, seed) {
  const random = createRandom(seed);
  const cars = DRIVER_NAMES.map((name, i) => createCar(name, DRIVER_COLORS[i], i === 0));
  // Rivals get distinct temperaments: pace, line and aggression.
  for (let i = 1; i < cars.length; i += 1) {
    cars[i].aiPace = 0.9 + random() * 0.13;
    cars[i].aiOffset = (random() * 2 - 1) * 44;
    cars[i].aiAggro = random();
  }
  const particles = [];
  const skids = [];

  const race = {
    cars,
    player: cars[0],
    particles,
    skids,
    phase: PHASE_GRID,
    countdown: RACE.countdownSeconds,
    lastCount: 4,
    time: 0,
    message: '',
    messageTimer: 0,
    events: 0,
    results: [],
    reset,
    startCountdown,
    step,
  };

  function reset() {
    cars.forEach((car, i) => placeOnGrid(car, track, (cars.length - 1 - i)));
    // The player starts at the back of the grid: places are earned.
    placeOnGrid(race.player, track, cars.length - 1);
    race.phase = PHASE_GRID;
    race.countdown = RACE.countdownSeconds;
    race.lastCount = 4;
    race.time = 0;
    race.message = '';
    race.messageTimer = 0;
    race.results = [];
    particles.length = 0;
    skids.length = 0;
    for (const car of cars) { car.lapStart = 0; car.justCheckpoint = false; }
  }

  function startCountdown() {
    if (race.phase === PHASE_GRID) race.phase = PHASE_COUNTDOWN;
  }

  function spawnParticle(x, y, vx, vy, life, size, color) {
    if (particles.length >= MAX_PARTICLES) particles.shift();
    particles.push({ x, y, vx, vy, life, maxLife: life, size, color });
  }

  function carEffects(car, dt) {
    const backX = car.x - Math.cos(car.angle) * 20;
    const backY = car.y - Math.sin(car.angle) * 20;
    const sideX = -Math.sin(car.angle) * 9;
    const sideY = Math.cos(car.angle) * 9;
    if (car.drifting) {
      spawnParticle(backX + sideX, backY + sideY, -car.vx * 0.12, -car.vy * 0.12, 0.55, 9, 'rgba(235,235,235,0.55)');
      spawnParticle(backX - sideX, backY - sideY, -car.vx * 0.12, -car.vy * 0.12, 0.55, 9, 'rgba(235,235,235,0.55)');
      // Ring buffer: at the cap the oldest marks go first, so the two
      // segments this car just laid are always the newest two — and the
      // extend pass below touches only this car's own fresh segments.
      while (skids.length >= MAX_SKIDS) skids.shift();
      const base = skids.length;
      skids.push({ x1: backX + sideX, y1: backY + sideY, x2: backX + sideX, y2: backY + sideY, age: 0 });
      skids.push({ x1: backX - sideX, y1: backY - sideY, x2: backX - sideX, y2: backY - sideY, age: 0 });
      skids[base].x2 = backX + sideX; skids[base].y2 = backY + sideY;
      skids[base + 1].x2 = backX - sideX; skids[base + 1].y2 = backY - sideY;
    }
    if (car.boostTimer > 0 || (car.isPlayer && car.speed > 200)) {
      spawnParticle(backX, backY, -car.vx * 0.2, -car.vy * 0.2, 0.28, 6, car.onBoost || car.boostTimer > 0 ? 'rgba(255,176,46,0.8)' : 'rgba(160,190,255,0.35)');
    }
    void dt;
  }

  /** Sorted copy of the field, leader first, by total race progress. */
  function standings() {
    return [...cars].sort((a, b) => {
      if (a.finished && b.finished) return a.finishTime - b.finishTime;
      if (a.finished) return -1;
      if (b.finished) return 1;
      return b.totalProgress - a.totalProgress;
    });
  }

  function playerPosition() {
    return standings().indexOf(race.player) + 1;
  }

  /**
   * Advance the race one fixed step. `playerControl` is the human's input;
   * rivals drive themselves. Returns event flags: 1 countdown beep,
   * 2 go/finish, 4 checkpoint, 8 boost pad, 16 scrape.
   */
  function step(dt, playerControl) {
    let events = 0;
    for (let i = particles.length - 1; i >= 0; i -= 1) {
      const p = particles[i];
      p.life -= dt;
      p.x += p.vx * dt; p.y += p.vy * dt;
      if (p.life <= 0) particles.splice(i, 1);
    }
    if (race.messageTimer > 0) race.messageTimer -= dt;

    if (race.phase === PHASE_COUNTDOWN) {
      race.countdown -= dt;
      const count = Math.ceil(race.countdown);
      if (count !== race.lastCount && count >= 1) { race.lastCount = count; events |= 1; }
      if (race.countdown <= 0) {
        race.phase = PHASE_RACING;
        race.time = 0;
        for (const car of cars) car.lapStart = 0;
        events |= 2;
        race.message = 'GO!';
        race.messageTimer = 0.9;
      }
      return events;
    }
    if (race.phase !== PHASE_RACING) return events;

    race.time += dt;
    const playerBefore = playerPosition();

    for (const car of cars) {
      // A rival who has finished keeps cruising the lap, never a statue on
      // the racing line; only the player's finish ends the race (below).
      const control = car.isPlayer ? playerControl : aiControl(car, track, race.player, random);
      const carEvents = stepCar(car, track, dt, control, race.time);
      if (car.isPlayer) {
        if (carEvents & 2) { events |= 8; race.message = 'BOOST PAD!'; race.messageTimer = 0.7; }
        if (car.justCheckpoint && car.nextCheckpoint !== 1) { events |= 4; }
        if (car.justCheckpoint && car.nextCheckpoint === 1 && race.time > 5) {
          events |= 4;
          if (car.lap <= RACE.laps) {
            race.message = car.lap === RACE.laps
              ? `Final lap! Last lap ${formatTime(car.lastLap)}`
              : `Lap ${car.lap} — last lap ${formatTime(car.lastLap)}`;
            race.messageTimer = 1.4;
          }
        }
      }
      carEffects(car, dt);
    }
    for (let i = 0; i < cars.length; i += 1) {
      for (let j = i + 1; j < cars.length; j += 1) {
        if (collideCars(cars[i], cars[j])) {
          if (cars[i].isPlayer || cars[j].isPlayer) events |= 16;
        }
      }
    }

    // Finish: mark every car that crossed after the final lap first, and
    // only then snapshot the results — so a rival who finished in the very
    // same step as the player is listed with their real time, not as a
    // percentage. The player's finish is what ends the race.
    let playerFinished = false;
    for (const car of cars) {
      if (!car.finished && car.lap > RACE.laps) {
        car.finished = true;
        car.finishTime = race.time;
        if (car.isPlayer) playerFinished = true;
      }
    }
    if (playerFinished) {
      race.phase = PHASE_FINISHED;
      race.results = standings().map((c, i) => ({
        place: i + 1, name: c.name, color: c.color,
        time: c.finished ? c.finishTime : 0,
        bestLap: c.bestLap,
        progress: c.totalProgress,
      }));
      events |= 2;
    }
    const playerAfter = playerPosition();
    if (playerAfter < playerBefore && race.messageTimer <= 0) {
      race.message = `P${playerAfter} — you passed a rival!`;
      race.messageTimer = 1.0;
    }
    race.events = events;
    return events;
  }

  race.standings = standings;
  race.playerPosition = playerPosition;
  reset();
  return race;
}
