// Drawing only: the track, the cars, the weather of light and tyre smoke,
// the HUD and the screens. The fixed 1280x720 view follows the player's
// car; the minimap always shows the whole Neon Ridge circuit, so the
// track's shape is readable in every single frame.

import { FONT, PALETTE, RACE, TRACK, VIEW } from './config.js';
import { PHASE_COUNTDOWN, PHASE_FINISHED, PHASE_GRID } from './race.js';
import { createRandom, formatTime } from './rng.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_RACE = 'race';
export const SCREEN_PAUSED = 'paused';

export function createRenderer(canvas, track) {
  const ctx = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };

  // Scenery placed once from a fixed seed: trees, tyre stacks and grandstand
  // blocks that never sit on the road (checked against the centre line).
  const scenery = [];
  {
    const random = createRandom(20261202);
    for (let i = 0; i < 260 && scenery.length < 150; i += 1) {
      const x = 60 + random() * 2680;
      const y = 60 + random() * 1780;
      if (track.nearest(x, y, undefined).distance < 128) continue;
      scenery.push({ x, y, kind: random() < 0.72 ? 'tree' : 'tyres', size: 13 + random() * 15, shade: random() });
    }
  }

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    canvas.width = Math.round(window.innerWidth * ratio);
    canvas.height = Math.round(window.innerHeight * ratio);
    view.scale = Math.min(canvas.width / VIEW.width, canvas.height / VIEW.height);
    view.x = (canvas.width - VIEW.width * view.scale) / 2;
    view.y = (canvas.height - VIEW.height * view.scale) / 2;
  }
  window.addEventListener('resize', resize);
  resize();

  function text(value, x, y, size, color, align = 'left', weight = 600) {
    ctx.font = `${weight} ${size}px ${FONT}`;
    ctx.fillStyle = color;
    ctx.textAlign = align;
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(value, x, y);
  }

  function panel(x, y, w, h) {
    ctx.fillStyle = PALETTE.hudPanel;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 12);
    ctx.fill();
  }

  function drawWorld(race) {
    const player = race.player;
    const camX = player.x - VIEW.width / 2;
    const camY = player.y - VIEW.height / 2;
    ctx.save();
    ctx.translate(-camX, -camY);

    // Grass: two greens in big chequer patches, so speed reads in the frame.
    ctx.fillStyle = PALETTE.grassA;
    ctx.fillRect(camX - 40, camY - 40, VIEW.width + 80, VIEW.height + 80);
    ctx.fillStyle = PALETTE.grassB;
    const patch = 180;
    const startX = Math.floor((camX - 40) / patch) * patch;
    const startY = Math.floor((camY - 40) / patch) * patch;
    for (let x = startX; x < camX + VIEW.width + patch; x += patch) {
      for (let y = startY; y < camY + VIEW.height + patch; y += patch) {
        if (((x / patch) + (y / patch)) % 2 === 0) ctx.fillRect(x, y, patch, patch);
      }
    }
    // The lake inside the hairpin, and a sand trap outside it.
    ctx.fillStyle = '#2f7fc4';
    ctx.beginPath(); ctx.ellipse(2160, 1240, 210, 130, 0.4, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = PALETTE.sand;
    ctx.beginPath(); ctx.ellipse(2550, 560, 150, 96, 0.2, 0, Math.PI * 2); ctx.fill();

    for (const item of scenery) {
      if (item.x < camX - 60 || item.x > camX + VIEW.width + 60 || item.y < camY - 60 || item.y > camY + VIEW.height + 60) continue;
      if (item.kind === 'tree') {
        ctx.fillStyle = 'rgba(0,0,0,0.18)';
        ctx.beginPath(); ctx.arc(item.x + 5, item.y + 7, item.size, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = item.shade > 0.5 ? PALETTE.treeLight : PALETTE.tree;
        ctx.beginPath(); ctx.arc(item.x, item.y, item.size, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.10)';
        ctx.beginPath(); ctx.arc(item.x - item.size * 0.3, item.y - item.size * 0.3, item.size * 0.45, 0, Math.PI * 2); ctx.fill();
      } else {
        for (let t = 0; t < 3; t += 1) {
          ctx.fillStyle = t === 1 ? PALETTE.kerbRed : PALETTE.tyre;
          ctx.beginPath(); ctx.arc(item.x + (t - 1) * 15, item.y, 10, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = '#0c0e12';
          ctx.beginPath(); ctx.arc(item.x + (t - 1) * 15, item.y, 4.5, 0, Math.PI * 2); ctx.fill();
        }
      }
    }

    // Skid marks under everything that moves.
    ctx.strokeStyle = 'rgba(18,18,22,0.5)';
    ctx.lineWidth = 5;
    ctx.beginPath();
    for (const s of race.skids) { ctx.moveTo(s.x1, s.y1); ctx.lineTo(s.x2, s.y2); }
    ctx.stroke();

    // The road: kerbs first (dashed red and white), asphalt on top.
    const path = new Path2D();
    track.points.forEach((p, i) => { if (i === 0) path.moveTo(p.x, p.y); else path.lineTo(p.x, p.y); });
    path.closePath();
    ctx.lineJoin = 'round';
    ctx.strokeStyle = PALETTE.kerbRed;
    ctx.lineWidth = track.width + TRACK.kerbWidth * 2;
    ctx.setLineDash([34, 34]);
    ctx.lineDashOffset = 0;
    ctx.stroke(path);
    ctx.strokeStyle = PALETTE.kerbWhite;
    ctx.lineDashOffset = 34;
    ctx.stroke(path);
    ctx.setLineDash([]);
    ctx.strokeStyle = PALETTE.asphaltEdge;
    ctx.lineWidth = track.width + 6;
    ctx.stroke(path);
    ctx.strokeStyle = PALETTE.asphalt;
    ctx.lineWidth = track.width;
    ctx.stroke(path);
    // Centre dashes.
    ctx.strokeStyle = 'rgba(245,243,232,0.5)';
    ctx.lineWidth = 5;
    ctx.setLineDash([36, 44]);
    ctx.stroke(path);
    ctx.setLineDash([]);

    // Boost pads: glowing orange chevrons across the road.
    for (const frac of TRACK.boostPads) {
      const p = track.pointAt(Math.floor(frac * track.points.length));
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.angle);
      for (let c = 0; c < 3; c += 1) {
        ctx.fillStyle = c === 1 ? PALETTE.boostCore : PALETTE.boost;
        ctx.beginPath();
        const bx = -22 + c * 20;
        ctx.moveTo(bx, -track.width / 2 + 16);
        ctx.lineTo(bx + 16, 0);
        ctx.lineTo(bx, track.width / 2 - 16);
        ctx.lineTo(bx + 9, 0);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }

    // The finish line: a chequered band across the road at sample 0.
    {
      const p = track.points[0];
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.angle);
      const cell = track.width / 8;
      for (let r = 0; r < 2; r += 1) {
        for (let c = 0; c < 8; c += 1) {
          ctx.fillStyle = (r + c) % 2 === 0 ? '#11131a' : '#f5f3e8';
          ctx.fillRect(-9 + r * 9, -track.width / 2 + c * cell, 9, cell);
        }
      }
      ctx.restore();
    }

    // Particles (drift smoke, boost flame) behind the cars.
    for (const p of race.particles) {
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Cars, rivals first so the player's car is never hidden.
    const ordered = [...race.cars].sort((a, b) => Number(a.isPlayer) - Number(b.isPlayer));
    for (const car of ordered) drawCar(car);
    ctx.restore();
    return { camX, camY };
  }

  function drawCar(car) {
    ctx.save();
    ctx.translate(car.x, car.y);
    ctx.rotate(car.angle);
    // Shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.30)';
    ctx.beginPath(); ctx.roundRect(-20, -8, 46, 23, 8); ctx.fill();
    // Body with a distinct silhouette per role: the player carries a wing.
    ctx.fillStyle = car.color;
    ctx.beginPath(); ctx.roundRect(-23, -11.5, 46, 23, 8); ctx.fill();
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    ctx.beginPath(); ctx.roundRect(-23, -11.5, 46, 7, 6); ctx.fill();
    // Cockpit and nose stripe.
    ctx.fillStyle = '#18202e';
    ctx.beginPath(); ctx.roundRect(-6, -8, 17, 16, 5); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.fillRect(12, -2.5, 11, 5);
    if (car.isPlayer) {
      ctx.fillStyle = '#14161c';
      ctx.fillRect(-26, -14, 6, 28);
      ctx.fillStyle = PALETTE.accent;
      ctx.fillRect(-26, -14, 6, 5); ctx.fillRect(-26, 9, 6, 5);
    }
    // Wheels, front pair turned with the steering.
    ctx.fillStyle = '#0c0e12';
    for (const [wx, wy, front] of [[13, -13, 1], [13, 10, 1], [-15, -13, 0], [-15, 10, 0]]) {
      ctx.save();
      ctx.translate(wx, wy + 1.5);
      if (front) ctx.rotate(car.steerVisual * 0.32);
      ctx.fillRect(-5, -1.5, 10, 4.5);
      ctx.restore();
    }
    ctx.restore();
    if (car.isPlayer) {
      // A floating marker so the player can always find their car.
      ctx.fillStyle = PALETTE.accent;
      ctx.beginPath();
      ctx.moveTo(car.x, car.y - 30);
      ctx.lineTo(car.x - 8, car.y - 42);
      ctx.lineTo(car.x + 8, car.y - 42);
      ctx.closePath(); ctx.fill();
    }
  }

  function drawMinimap(race) {
    const w = 216;
    const h = 148;
    const x = VIEW.width - w - 18;
    const y = 16;
    panel(x, y, w, h);
    const b = track.bounds;
    const sx = (w - 28) / (b.maxX - b.minX);
    const sy = (h - 40) / (b.maxY - b.minY);
    const s = Math.min(sx, sy);
    const ox = x + 14 + (w - 28 - (b.maxX - b.minX) * s) / 2;
    const oy = y + 26 + (h - 40 - (b.maxY - b.minY) * s) / 2;
    ctx.strokeStyle = '#e8ebf2';
    ctx.lineWidth = 5;
    ctx.beginPath();
    track.points.forEach((p, i) => {
      const mx = ox + (p.x - b.minX) * s;
      const my = oy + (p.y - b.minY) * s;
      if (i === 0) ctx.moveTo(mx, my); else ctx.lineTo(mx, my);
    });
    ctx.closePath(); ctx.stroke();
    // Finish tick on the minimap.
    const f = track.points[0];
    ctx.fillStyle = PALETTE.accent;
    ctx.fillRect(ox + (f.x - b.minX) * s - 3, oy + (f.y - b.minY) * s - 3, 6, 6);
    for (const car of race.cars) {
      const mx = ox + (car.x - b.minX) * s;
      const my = oy + (car.y - b.minY) * s;
      ctx.fillStyle = car.color;
      ctx.beginPath(); ctx.arc(mx, my, car.isPlayer ? 5 : 3.6, 0, Math.PI * 2); ctx.fill();
      if (car.isPlayer) { ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.6; ctx.stroke(); }
    }
    text('NEON RIDGE', x + 12, y + 19, 12, PALETTE.hudMuted, 'left', 700);
  }

  function drawHud(race) {
    const player = race.player;
    const position = race.playerPosition();
    panel(16, 16, 218, 96);
    text(`LAP ${Math.min(player.lap, RACE.laps)}/${RACE.laps}`, 30, 52, 30, PALETTE.hudText, 'left', 800);
    text(`POSITION  P${position} / ${race.cars.length}`, 30, 82, 19, PALETTE.accent, 'left', 700);
    text(player.nextCheckpoint === 0 ? 'Finish line next' : `Checkpoint ${player.nextCheckpoint}/8 next`, 30, 104, 13, PALETTE.hudMuted);

    panel(492, 16, 296, 62);
    text(`TIME ${formatTime(race.time)}`, 640, 42, 20, PALETTE.hudText, 'center', 700);
    text(`BEST LAP ${player.bestLap ? formatTime(player.bestLap) : '--:--.---'}`, 640, 66, 14, PALETTE.hudMuted, 'center');

    // Speed and nitro, bottom right: the numbers a driver actually watches.
    panel(986, 586, 276, 116);
    const kmh = Math.round(Math.abs(player.speed) * 0.95);
    text(String(kmh), 1070, 652, 56, PALETTE.hudText, 'center', 800);
    text('km/h', 1148, 652, 17, PALETTE.hudMuted);
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    ctx.fillRect(1004, 668, 240, 13);
    ctx.fillStyle = PALETTE.nitro;
    ctx.fillRect(1004, 668, 240 * (player.nitro / 100), 13);
    text('NITRO  SHIFT', 1004, 662, 12, PALETTE.nitro, 'left', 700);
    if (player.offTrack) text('OFF TRACK — GRASS IS SLOW', 1124, 574, 15, '#ff8a7a', 'center', 800);

    drawMinimap(race);

    if (race.messageTimer > 0 && race.message) {
      text(race.message, VIEW.width / 2, 150, 34, PALETTE.accent, 'center', 800);
    }
    // Controls reminder, quiet at the bottom left.
    text('WASD / arrows drive · SPACE drift · SHIFT nitro · R reset · P pause', 18, VIEW.height - 16, 14, 'rgba(244,246,251,0.75)');
  }

  function drawCountdown(race) {
    const n = Math.ceil(race.countdown);
    const label = race.countdown > 0.25 ? String(Math.min(3, Math.max(1, n))) : 'GO!';
    ctx.fillStyle = 'rgba(6,8,16,0.35)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    text(label, VIEW.width / 2, 330, 130, PALETTE.accent, 'center', 800);
    text('NEON RIDGE GP — 3 LAPS', VIEW.width / 2, 392, 26, PALETTE.hudText, 'center', 700);
  }

  function drawTitle(race) {
    drawWorld(race);
    ctx.fillStyle = 'rgba(6,8,16,0.55)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    panel(290, 128, 700, 452);
    text('NEON RIDGE GP', VIEW.width / 2, 228, 58, PALETTE.accent, 'center', 800);
    text('A 3-lap race against 7 rivals on one ridge circuit', VIEW.width / 2, 268, 21, PALETTE.hudText, 'center');
    const lines = [
      'Brake early for the lake hairpin — corners reward it.',
      'Drift with SPACE to charge nitro, boost with SHIFT.',
      'Orange chevron pads give a burst and refill nitro.',
      'Grass is slow. The kerbs are not. Finish line decides all.',
      '',
      'Drive: WASD or arrow keys · Drift: SPACE · Nitro: SHIFT',
      'Reset to track: R · Pause: P · Sound: M',
    ];
    lines.forEach((line, i) => text(line, VIEW.width / 2, 322 + i * 30, 18, PALETTE.hudMuted, 'center', 500));
    text('Press ENTER or click to line up on the grid', VIEW.width / 2, 552, 22, PALETTE.hudText, 'center', 700);
    drawMinimap(race);
  }

  function drawFinished(race) {
    drawWorld(race);
    drawHud(race);
    ctx.fillStyle = 'rgba(6,8,16,0.58)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    panel(340, 92, 600, 520);
    const position = race.playerPosition();
    text(position === 1 ? 'VICTORY!' : `YOU FINISHED P${position}`, VIEW.width / 2, 164, 44, PALETTE.accent, 'center', 800);
    text(`Race time ${formatTime(race.time)} · Best lap ${formatTime(race.player.bestLap)}`, VIEW.width / 2, 200, 19, PALETTE.hudText, 'center');
    race.results.forEach((r, i) => {
      const y = 248 + i * 38;
      if (r.name === 'You') {
        ctx.fillStyle = 'rgba(255,176,46,0.18)';
        ctx.fillRect(366, y - 24, 548, 32);
      }
      ctx.fillStyle = r.color;
      ctx.beginPath(); ctx.arc(392, y - 6, 8, 0, Math.PI * 2); ctx.fill();
      text(`P${r.place}`, 420, y, 19, PALETTE.hudText, 'left', 700);
      text(r.name, 472, y, 19, PALETTE.hudText);
      text(r.time > 0 ? formatTime(r.time) : `${Math.floor((r.progress / RACE.laps) * 100)}% of race`, 888, y, 17, PALETTE.hudMuted, 'right');
    });
    text('Press ENTER to race again', VIEW.width / 2, 584, 21, PALETTE.hudText, 'center', 700);
  }

  /** Paint one frame for the given screen. */
  function draw(race, screen) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = PALETTE.sky;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    if (screen === SCREEN_TITLE) { drawTitle(race); return; }
    if (race.phase === PHASE_FINISHED) { drawFinished(race); return; }
    drawWorld(race);
    drawHud(race);
    if (race.phase === PHASE_COUNTDOWN || race.phase === PHASE_GRID) drawCountdown(race);
    if (screen === SCREEN_PAUSED) {
      ctx.fillStyle = 'rgba(6,8,16,0.55)';
      ctx.fillRect(0, 0, VIEW.width, VIEW.height);
      text('PAUSED', VIEW.width / 2, 350, 54, PALETTE.hudText, 'center', 800);
      text('Press P to resume', VIEW.width / 2, 396, 21, PALETTE.hudMuted, 'center');
    }
  }

  return { draw };
}
