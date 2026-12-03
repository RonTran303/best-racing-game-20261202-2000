// Boot and the one loop: input is read every frame, the race advances in
// fixed 1/60 s steps, and the renderer paints what is there. Screens: title,
// race, paused — the race itself moves grid -> countdown -> racing ->
// finished inside race.js.
//
// ?seed=N fixes the rivals. ?shot=start|race|drift|finish (with &seed=N)
// stages that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot.

import { BEST_KEY, STEP } from './config.js';
import { createAudio } from './audio.js';
import { ACTION_CONFIRM, ACTION_MUTE, ACTION_PAUSE, ACTION_RESET, createInput } from './input.js';
import { createRace, PHASE_FINISHED, PHASE_GRID } from './race.js';
import { createRenderer, SCREEN_PAUSED, SCREEN_RACE, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';
import { createTrack } from './track.js';

const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : 20261202;

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const track = createTrack();
const race = createRace(track, seed);
const renderer = createRenderer(canvas, track);
const audio = createAudio();

function readBest() {
  try { return Number.parseFloat(window.localStorage.getItem(BEST_KEY) ?? '0') || 0; } catch { return 0; }
}
function saveBest(value) {
  try { window.localStorage.setItem(BEST_KEY, String(value)); } catch { /* private window: session only */ }
}

if (shot) {
  const scene = stageShot(shot, race, track);
  let painted = 0;
  const paint = () => {
    renderer.draw(race, scene.screen);
    painted += 1;
    if (painted < 3) requestAnimationFrame(paint);
    else window.__shotReady = true;
  };
  requestAnimationFrame(paint);
} else {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  if (best && !race.player.bestLap) race.player.bestLap = 0; // best lives in the HUD via results only
  let accumulator = 0;
  let last = performance.now();

  function announce(message) { status.textContent = message; }

  function beginRace() {
    race.reset();
    race.startCountdown();
    screen = SCREEN_RACE;
    audio.unlock();
    announce('Countdown. Race starts in 3 seconds. 3 laps.');
  }

  function resetPlayerToTrack() {
    const car = race.player;
    const near = track.nearest(car.x, car.y, car.trackIndex);
    const p = track.pointAt(near.index);
    car.x = p.x; car.y = p.y;
    car.angle = p.angle;
    car.vx = 0; car.vy = 0; car.speed = 0;
    car.trackIndex = near.index;
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_MUTE) audio.toggleMute();
    if (actions & ACTION_CONFIRM) {
      audio.unlock();
      if (screen === SCREEN_TITLE) beginRace();
      else if (race.phase === PHASE_GRID) race.startCountdown();
      else if (race.phase === PHASE_FINISHED) beginRace();
      else if (screen === SCREEN_PAUSED) screen = SCREEN_RACE;
    }
    if ((actions & ACTION_PAUSE) && screen === SCREEN_RACE && race.phase !== PHASE_FINISHED) {
      screen = screen === SCREEN_PAUSED ? SCREEN_RACE : SCREEN_PAUSED;
      announce(screen === SCREEN_PAUSED ? 'Paused.' : 'Racing.');
    }
    if ((actions & ACTION_RESET) && screen === SCREEN_RACE) resetPlayerToTrack();
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_RACE) {
      while (accumulator >= STEP) {
        const control = {
          throttle: input.throttle(),
          steer: input.steer(),
          drift: input.held.drift,
          nitro: input.held.nitro,
        };
        const events = race.step(STEP, control);
        if (events & 1) audio.count(false);
        if (events & 2) { audio.count(true); if (race.phase === PHASE_FINISHED) audio.finish(); }
        if (events & 4) audio.checkpoint();
        if (events & 8) audio.boost();
        if (events & 16) audio.scrape();
        accumulator -= STEP;
        if (race.phase === PHASE_FINISHED) {
          if (race.player.bestLap && (!best || race.player.bestLap < best)) {
            best = race.player.bestLap;
            saveBest(best);
          }
          announce(`Race finished. Position ${race.playerPosition()} of ${race.cars.length}.`);
          break;
        }
      }
    } else accumulator = 0;
    audio.engine(Math.abs(race.player.speed) / 340, race.player.drifting);
    renderer.draw(race, screen);
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_RACE && race.phase !== PHASE_FINISHED) screen = SCREEN_PAUSED;
  });

  announce('Neon Ridge GP. Press Enter or click to race.');
  requestAnimationFrame(frame);
}
