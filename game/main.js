// EMBERWING: Ring Run - game shell: input, state machine, frame loop, shot scenes.
// Fly 8 golden rings over an island archipelago and land on the home strip.
import { COURSE_TIME, buildScenery } from './world.js';
import { newFlight, stepFlight } from './flight.js';
import { drawScene } from './render3d.js';
import { drawHud, drawTitle, drawPaused, drawDebrief } from './hud.js';
import { startAudio, engineSound, playEvent, toggleMute, isMuted } from './audio.js';

const canvas = document.getElementById('sky');
const ctx = canvas.getContext('2d');
const scenery = buildScenery();
const shot = new URLSearchParams(location.search).get('shot');

let viewW = 1280, viewH = 720;
function resize() {
  const dpr = Math.min(1.5, window.devicePixelRatio || 1);
  viewW = window.innerWidth;
  viewH = window.innerHeight;
  canvas.width = Math.round(viewW * dpr);
  canvas.height = Math.round(viewH * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
window.addEventListener('resize', resize);
resize();

let flight = newFlight(COURSE_TIME);
let state = 'title';   // title | flying | paused | ended
let frozenShot = false;

function resetFlight() {
  flight = newFlight(COURSE_TIME);
}

function startFlying() {
  startAudio();
  resetFlight();
  state = 'flying';
  playEvent('click');
}

// Deterministic composed scenes for screenshots (?shot=cover|title|play|end).
function stageShot(name) {
  frozenShot = true;
  resetFlight();
  const f = flight;
  if (name === 'cover') {
    state = 'flying';
    f.pos = { x: -62, y: 166, z: 1292 };
    f.heading = 0.17; f.pitch = -0.03; f.roll = -0.14;
    f.speed = 74; f.throttle = 0.8; f.ring = 7; f.score = 8450;
    f.timeLeft = 74; f.hull = 86; f.fuel = 63; f.boost = 72;
    f.elapsed = 96.4; f.propAngle = 0.7;
    f.message = 'Final ring - then land her home';
    f.messageTime = 9;
  } else if (name === 'title') {
    state = 'title';
    f.pos = { x: -46, y: 192, z: -1420 };
    f.heading = 0.05; f.pitch = 0.01; f.roll = 0.08;
    f.speed = 62; f.throttle = 0.66; f.elapsed = 12.3; f.propAngle = 1.9;
  } else if (name === 'play') {
    state = 'flying';
    f.pos = { x: 318, y: 228, z: 18 };
    f.heading = 0.79; f.pitch = 0.07; f.roll = 0.62;
    f.speed = 81; f.throttle = 0.86; f.ring = 3; f.score = 3920;
    f.timeLeft = 88; f.hull = 82; f.fuel = 71; f.boost = 44;
    f.elapsed = 58.2; f.propAngle = 2.6;
    f.message = 'Ring 3 of 8  +1081  +6s';
    f.messageTime = 9;
  } else if (name === 'end') {
    state = 'ended';
    f.pos = { x: -4, y: 29.4, z: 2046 };
    f.heading = 0.04; f.pitch = 0; f.roll = 0;
    f.speed = 0; f.throttle = 0; f.ring = 8; f.score = 13950;
    f.timeLeft = 38; f.hull = 86; f.fuel = 41; f.boost = 65;
    f.elapsed = 141.6; f.propAngle = 0.4;
    f.finished = true; f.landed = true; f.outcome = 'landed'; f.grade = 3;
    f.message = 'Touchdown on the home strip.';
    f.messageTime = 99;
  }
}
if (shot) stageShot(shot);

// ---- input: keyboard and mouse merged into one controls object ----
const keys = new Set();
const mouse = { x: 0, y: 0, seenAt: -1e9 };
window.addEventListener('keydown', (event) => {
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(event.code)) event.preventDefault();
  if (event.repeat) return;
  keys.add(event.code);
  if (frozenShot) return;
  if (event.code === 'KeyM') toggleMute();
  if (event.code === 'KeyR' && state !== 'title') startFlying();
  else if (event.code === 'Enter' && (state === 'title' || state === 'ended')) startFlying();
  else if (event.code === 'KeyP' && (state === 'flying' || state === 'paused')) {
    state = state === 'flying' ? 'paused' : 'flying';
  }
});
window.addEventListener('keyup', (event) => keys.delete(event.code));
window.addEventListener('mousemove', (event) => {
  mouse.x = (event.clientX / viewW) * 2 - 1;
  mouse.y = (event.clientY / viewH) * 2 - 1;
  mouse.seenAt = performance.now();
});
canvas.addEventListener('pointerdown', () => {
  if (frozenShot) return;
  startAudio();
  if (state === 'title' || state === 'ended') startFlying();
});

function readControls(now) {
  // Once the mouse has moved it keeps steering from where it rests;
  // held keys override it while they are down.
  const mouseFresh = mouse.seenAt > 0;
  let rollTarget = 0;
  if (keys.has('KeyA') || keys.has('ArrowLeft')) rollTarget = -0.98;
  else if (keys.has('KeyD') || keys.has('ArrowRight')) rollTarget = 0.98;
  else if (mouseFresh) rollTarget = Math.max(-1, Math.min(1, mouse.x * 1.25));
  let pitchTarget = 0.015;
  if (keys.has('ArrowUp')) pitchTarget = 0.44;
  else if (keys.has('ArrowDown')) pitchTarget = -0.44;
  else if (mouseFresh) pitchTarget = Math.max(-0.48, Math.min(0.46, -mouse.y * 0.55));
  let throttleDelta = 0;
  if (keys.has('ShiftLeft') || keys.has('ShiftRight') || keys.has('KeyW')) throttleDelta += 0.6;
  if (keys.has('ControlLeft') || keys.has('ControlRight') || keys.has('KeyS')) throttleDelta -= 0.6;
  return { rollTarget, pitchTarget, throttleDelta, boosting: keys.has('Space') };
}

// ---- frame loop ----
let lastTime = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.033, Math.max(0, (now - lastTime) / 1000));
  lastTime = now;
  if (!frozenShot) {
    if (state === 'flying') {
      stepFlight(flight, readControls(now), dt);
      if (flight.finished) state = 'ended';
    } else if (state === 'title' || state === 'ended') {
      flight.propAngle += dt * (state === 'title' ? 26 : 3);
      flight.elapsed += dt;
    }
    for (const name of flight.events.splice(0)) playEvent(name);
    engineSound(flight.throttle, flight.speed, state === 'flying');
  }
  const info = drawScene(ctx, viewW, viewH, flight, scenery);
  drawHud(ctx, viewW, viewH, flight, info, { state, muted: isMuted() });
  const pulse = frozenShot ? 1 : 0.5 + 0.5 * Math.sin(now * 0.004);
  if (state === 'title') drawTitle(ctx, viewW, viewH, pulse);
  else if (state === 'paused') drawPaused(ctx, viewW, viewH);
  else if (state === 'ended') drawDebrief(ctx, viewW, viewH, flight, pulse);
}
requestAnimationFrame(frame);

// Small hook so automated playtests can read state and stage situations.
window.__emberwing = {
  get state() { return state; },
  get flight() { return flight; },
  start: startFlying,
  teleport(x, y, z, heading, ring) {
    flight.pos = { x, y, z };
    if (heading !== undefined) flight.heading = heading;
    if (ring !== undefined) flight.ring = ring;
    flight.pitch = 0; flight.roll = 0;
  },
};
