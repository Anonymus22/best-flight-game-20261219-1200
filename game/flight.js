// Flight model: throttle, bank-to-turn, stall, boost, fuel and hull.
// One job: advance the aircraft state. Input arrives as a plain controls object.
import { RINGS, BALLOONS, STORM_CELLS, RUNWAY, RING_RADIUS, groundHeight, overRunway } from './world.js';

export const START = { x: 0, y: 196, z: -1520, heading: 0, pitch: 0.02, speed: 58 };

export function newFlight(timeLeft) {
  return {
    pos: { x: START.x, y: START.y, z: START.z },
    heading: START.heading, pitch: START.pitch, roll: 0,
    speed: START.speed, throttle: 0.62,
    boost: 100, fuel: 100, hull: 100,
    ring: 0, score: 0, timeLeft, elapsed: 0,
    propAngle: 0, invulnerable: 0, message: '', messageTime: 0,
    stalled: false, landed: false, finished: false, outcome: '', grade: 0,
    shake: 0, events: [],
  };
}

export function forwardVector(f) {
  const cp = Math.cos(f.pitch);
  return { x: Math.sin(f.heading) * cp, y: Math.sin(f.pitch), z: Math.cos(f.heading) * cp };
}

export function headingDegrees(f) {
  const deg = Math.round(f.heading * 180 / Math.PI) % 360;
  return (deg + 360) % 360;
}

function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
function approach(v, target, step) {
  return v < target ? Math.min(target, v + step) : Math.max(target, v - step);
}

function say(f, text) { f.message = text; f.messageTime = 3.2; }

function damage(f, amount, why) {
  if (f.invulnerable > 0 || f.finished) return;
  f.hull = Math.max(0, f.hull - amount);
  f.invulnerable = 2.0;
  f.shake = 1;
  f.events.push('hit');
  say(f, why + '  Hull ' + Math.round(f.hull) + '%');
  if (f.hull <= 0) finish(f, 'wrecked', 'The Emberwing broke up. Hull gone.');
}

export function finish(f, outcome, text) {
  if (f.finished) return;
  f.finished = true;
  f.outcome = outcome;
  f.message = text;
  f.messageTime = 99;
  if (outcome === 'landed') {
    const timeBonus = Math.round(f.timeLeft) * 25;
    const hullBonus = Math.round(f.hull) * 10;
    f.score += 1500 + timeBonus + hullBonus;
    f.grade = f.score >= 12500 ? 3 : f.score >= 9500 ? 2 : 1;
    f.events.push('landed');
  } else {
    f.events.push('crash');
  }
}

// controls: { rollTarget, pitchTarget, throttleDelta, boosting } each already merged
// from keyboard and mouse by main.js.
export function stepFlight(f, controls, dt) {
  if (f.finished) { f.propAngle += dt * 2; return; }
  f.elapsed += dt;
  f.timeLeft -= dt;
  f.invulnerable = Math.max(0, f.invulnerable - dt);
  f.messageTime = Math.max(0, f.messageTime - dt);
  f.shake = Math.max(0, f.shake - dt * 2.2);
  if (f.timeLeft <= 0) { f.timeLeft = 0; finish(f, 'time', 'Out of time over the archipelago.'); return; }

  f.throttle = clamp(f.throttle + controls.throttleDelta * dt, 0, 1);
  const authority = clamp((f.speed - 22) / 30, 0.25, 1);
  f.roll = approach(f.roll, controls.rollTarget, dt * 2.6 * authority);
  f.pitch = approach(f.pitch, controls.pitchTarget, dt * 1.7 * authority);

  const boosting = controls.boosting && f.boost > 1 && f.fuel > 0;
  f.boost = clamp(f.boost + (boosting ? -34 : 7) * dt, 0, 100);
  f.fuel = clamp(f.fuel - dt * (0.22 + f.throttle * 0.62 + (boosting ? 0.5 : 0)), 0, 100);

  const engineCap = f.fuel > 0 ? 30 + f.throttle * 52 + (boosting ? 27 : 0) : 36;
  f.speed += (engineCap - f.speed) * Math.min(1, dt * 0.55);
  f.speed -= Math.sin(f.pitch) * 21 * dt;          // climbing bleeds speed, diving gains it
  f.speed = clamp(f.speed, 16, 118);

  f.stalled = f.speed < 35;
  if (f.stalled) {
    f.pitch = approach(f.pitch, -0.34, dt * 1.1);  // nose drops until speed returns
    if (f.messageTime <= 0) say(f, 'STALL - nose down, add throttle');
  }

  // Coordinated turn: bank is what turns the aircraft, faster flight turns wider.
  f.heading += Math.tan(clamp(f.roll, -1.15, 1.15)) * 21 / Math.max(30, f.speed) * dt;

  const fwd = forwardVector(f);
  f.pos.x += fwd.x * f.speed * dt;
  f.pos.y += fwd.y * f.speed * dt - (f.stalled ? 13 * dt : 0);
  f.pos.z += fwd.z * f.speed * dt;
  f.pos.y = Math.min(f.pos.y, 460);
  f.propAngle += dt * (9 + f.throttle * 46 + (boosting ? 16 : 0));

  checkRing(f);
  checkHazards(f, dt);
  checkGround(f, fwd);
}

function checkRing(f) {
  if (f.ring >= RINGS.length) return;
  const gate = RINGS[f.ring];
  const d = Math.hypot(f.pos.x - gate.x, f.pos.y - gate.y, f.pos.z - gate.z);
  if (d < RING_RADIUS + 4) {
    f.ring += 1;
    const bonus = 1000 + Math.round(f.speed);
    f.score += bonus;
    f.timeLeft += 6;
    f.fuel = clamp(f.fuel + 9, 0, 100);
    f.boost = clamp(f.boost + 35, 0, 100);
    f.events.push('ring');
    say(f, f.ring >= RINGS.length
      ? 'All rings clear - land on the home strip, heading north'
      : 'Ring ' + f.ring + ' of ' + RINGS.length + '  +' + bonus + '  +6s');
  }
}

function checkHazards(f, dt) {
  for (const b of BALLOONS) {
    const bobY = b.y + Math.sin(f.elapsed * 0.5 + b.x) * 6;
    if (Math.hypot(f.pos.x - b.x, f.pos.y - bobY, f.pos.z - b.z) < 34) {
      damage(f, 18, 'Clipped a balloon basket!');
      f.pos.y += 26; f.speed = Math.max(36, f.speed - 14);
    }
  }
  for (const cell of STORM_CELLS) {
    const d = Math.hypot(f.pos.x - cell.x, (f.pos.y - cell.y) * 1.7, f.pos.z - cell.z);
    if (d < cell.r) {
      f.roll += Math.sin(f.elapsed * 23) * dt * 2.4;   // turbulence throws the wings
      f.pitch += Math.cos(f.elapsed * 19) * dt * 0.7;
      if (f.invulnerable <= 0) damage(f, 7, 'Storm cell battering the airframe!');
    }
  }
}

function checkGround(f, fwd) {
  const ground = groundHeight(f.pos.x, f.pos.z);
  const clearance = f.pos.y - Math.max(ground, 0);
  if (clearance > 3.2) return;
  const onStrip = overRunway(f.pos.x, f.pos.z, 6) && ground > 12;
  const headingDeg = headingDegrees(f);
  const aligned = headingDeg < 28 || headingDeg > 332 || (headingDeg > 152 && headingDeg < 208);
  const gentle = f.speed < 64 && Math.abs(f.pitch) < 0.21 && Math.abs(f.roll) < 0.34 && fwd.y > -0.24;
  if (onStrip && aligned && gentle) {
    f.pos.y = RUNWAY.elevation + 3.2;
    if (f.ring >= RINGS.length) {
      f.landed = true;
      finish(f, 'landed', 'Touchdown on the home strip.');
    } else {
      say(f, 'Nice strip - but ' + (RINGS.length - f.ring) + ' rings still wait. Climb away!');
      f.pitch = 0.3; f.pos.y += 30; f.speed = Math.max(f.speed, 52);
      f.events.push('bounce');
    }
    return;
  }
  if (ground <= 1) { finish(f, 'ditched', 'Ditched in the sea. The rings win this time.'); return; }
  if (onStrip) { finish(f, 'crashland', 'Too fast or crooked - the landing gear folded.'); return; }
  damage(f, 34, 'Struck the hillside!');
  f.pos.y = ground + 46;
  f.pitch = Math.max(f.pitch, 0.24);
  f.speed = Math.max(40, f.speed - 16);
}
