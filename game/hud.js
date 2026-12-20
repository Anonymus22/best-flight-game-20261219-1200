// Cockpit HUD: lit dials for altitude, speed and heading, compass tape, bars,
// objective arrow, and the title / pause / debrief overlays. One job: instruments.
import { RINGS } from './world.js';
import { headingDegrees } from './flight.js';

const INK = '#f4f7f2';
const AMBER = '#ffc21f';
const PANEL = 'rgba(16,26,34,0.82)';

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function panel(ctx, x, y, w, h) {
  roundRect(ctx, x, y, w, h, 14);
  ctx.fillStyle = PANEL;
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,194,31,0.55)';
  ctx.lineWidth = 1.6;
  ctx.stroke();
}

function text(ctx, str, x, y, size, colour, align, weight) {
  ctx.font = (weight || '700') + ' ' + size + 'px "Trebuchet MS", Verdana, sans-serif';
  ctx.textAlign = align || 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(8,18,24,0.55)';
  ctx.fillText(str, x + 2, y + 2);
  ctx.fillStyle = colour || INK;
  ctx.fillText(str, x, y);
}

function dial(ctx, cx, cy, r, label, valueText, fraction, danger) {
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fillStyle = '#101c24';
  ctx.fill();
  ctx.strokeStyle = danger ? '#ff5a3c' : AMBER;
  ctx.lineWidth = 2.4;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx, cy, r - 7, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(140,200,220,0.35)';
  ctx.lineWidth = 1.2;
  ctx.stroke();
  for (let i = 0; i <= 10; i++) {
    const a = Math.PI * 0.75 + i / 10 * Math.PI * 1.5;
    const long = i % 5 === 0;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * (r - (long ? 15 : 11)), cy + Math.sin(a) * (r - (long ? 15 : 11)));
    ctx.lineTo(cx + Math.cos(a) * (r - 6), cy + Math.sin(a) * (r - 6));
    ctx.strokeStyle = i >= 9 ? '#ff5a3c' : '#cfe8ef';
    ctx.lineWidth = long ? 2.2 : 1.2;
    ctx.stroke();
  }
  const needleA = Math.PI * 0.75 + Math.max(0, Math.min(1, fraction)) * Math.PI * 1.5;
  ctx.beginPath();
  ctx.moveTo(cx - Math.cos(needleA) * 8, cy - Math.sin(needleA) * 8);
  ctx.lineTo(cx + Math.cos(needleA) * (r - 13), cy + Math.sin(needleA) * (r - 13));
  ctx.strokeStyle = AMBER;
  ctx.lineWidth = 3.4;
  ctx.lineCap = 'round';
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx, cy, 5, 0, Math.PI * 2);
  ctx.fillStyle = '#e8eef0';
  ctx.fill();
  text(ctx, label, cx, cy + r * 0.64, 11, '#9fd4e6', 'center', '700');
  text(ctx, valueText, cx, cy - r * 0.44, 19, INK, 'center', '800');
}

function bar(ctx, x, y, w, label, fraction, colour) {
  text(ctx, label, x, y + 7, 12, '#9fd4e6', 'left', '700');
  roundRect(ctx, x + 74, y, w, 14, 7);
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  ctx.fill();
  const fillW = Math.max(0, Math.min(1, fraction)) * w;
  if (fillW > 4) {
    roundRect(ctx, x + 74, y, fillW, 14, 7);
    ctx.fillStyle = colour;
    ctx.fill();
  }
}

function compassTape(ctx, w, heading) {
  const tapeW = 380, x0 = w / 2 - tapeW / 2, y = 16;
  panel(ctx, x0, y, tapeW, 46);
  const names = { 0: 'N', 45: 'NE', 90: 'E', 135: 'SE', 180: 'S', 225: 'SW', 270: 'W', 315: 'NW' };
  ctx.save();
  roundRect(ctx, x0 + 4, y + 4, tapeW - 8, 38, 10);
  ctx.clip();
  for (let abs = Math.ceil((heading - 78) / 15) * 15; abs <= heading + 78; abs += 15) {
    const deg = ((abs % 360) + 360) % 360;
    const x = w / 2 + (abs - heading) * 2.4;
    const label = names[deg] || (deg % 30 === 0 ? String(deg / 10) : '');
    if (label) text(ctx, label, x, y + 19, names[deg] ? 17 : 14, names[deg] ? AMBER : '#cfe8ef', 'center', '800');
    ctx.fillStyle = '#cfe8ef';
    ctx.fillRect(x - 1, y + 32, 2, 7);
  }
  ctx.restore();
  ctx.beginPath();
  ctx.moveTo(w / 2 - 8, y + 2);
  ctx.lineTo(w / 2 + 8, y + 2);
  ctx.lineTo(w / 2, y + 13);
  ctx.closePath();
  ctx.fillStyle = '#ff5a3c';
  ctx.fill();
}

function formatTime(seconds) {
  const s = Math.max(0, Math.ceil(seconds));
  return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
}

function objectiveArrow(ctx, w, h, info, f) {
  if (!info) return;
  const p = info.targetScreen;
  const marginX = 90, marginY = 120;
  const off = p.z < 0 || p.x < marginX || p.x > w - marginX || p.y < marginY || p.y > h - 190;
  const label = f.ring < RINGS.length ? 'RING ' + (f.ring + 1) : 'RUNWAY';
  const dist = Math.round(info.targetDist) + 'm';
  if (!off) {
    text(ctx, label + '  ' + dist, p.x, p.y - 74, 16, AMBER, 'center', '800');
    return;
  }
  let dx = p.x - w / 2, dy = p.y - h / 2;
  if (p.z < 0) { dx = -dx; dy = Math.abs(dy) + 60; }
  const angle = Math.atan2(dy, dx);
  const ax = w / 2 + Math.cos(angle) * (w / 2 - 110);
  const ay = h / 2 + Math.sin(angle) * (h / 2 - 170);
  ctx.save();
  ctx.translate(ax, ay);
  ctx.rotate(angle);
  ctx.beginPath();
  ctx.moveTo(26, 0);
  ctx.lineTo(-14, -17);
  ctx.lineTo(-6, 0);
  ctx.lineTo(-14, 17);
  ctx.closePath();
  ctx.fillStyle = AMBER;
  ctx.fill();
  ctx.strokeStyle = 'rgba(90,50,0,0.7)';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.restore();
  text(ctx, label + ' ' + dist, ax, ay + 36, 15, AMBER, 'center', '800');
}

export function drawHud(ctx, w, h, f, info, ui) {
  const heading = headingDegrees(f);
  const altitudeFt = Math.max(0, Math.round(f.pos.y * 3.28));
  const speedKt = Math.round(f.speed * 1.94);

  // Top-left: clock and score. Top-right: rings and hull.
  panel(ctx, 16, 16, 218, 74);
  text(ctx, 'TIME', 34, 38, 13, '#9fd4e6', 'left', '700');
  text(ctx, formatTime(f.timeLeft), 34, 68, 34, f.timeLeft < 25 ? '#ff7a5c' : INK, 'left', '800');
  text(ctx, 'SCORE', 138, 38, 13, '#9fd4e6', 'left', '700');
  text(ctx, String(f.score), 138, 68, 27, AMBER, 'left', '800');

  panel(ctx, w - 234, 16, 218, 74);
  text(ctx, 'RINGS', w - 216, 38, 13, '#9fd4e6', 'left', '700');
  for (let i = 0; i < RINGS.length; i++) {
    ctx.beginPath();
    ctx.arc(w - 202 + i * 23, 66, 8.5, 0, Math.PI * 2);
    ctx.strokeStyle = i < f.ring ? '#7ee787' : i === f.ring ? AMBER : 'rgba(207,232,239,0.5)';
    ctx.lineWidth = 3.4;
    ctx.stroke();
  }
  text(ctx, f.ring + '/' + RINGS.length, w - 52, 38, 17, INK, 'center', '800');

  compassTape(ctx, w, heading);
  if (ui.state === 'flying') objectiveArrow(ctx, w, h, info, f);

  if (f.message && f.messageTime > 0 && ui.state === 'flying') {
    const msgW = Math.min(w - 80, 34 + f.message.length * 11.5);
    panel(ctx, w / 2 - msgW / 2, 104, msgW, 44);
    text(ctx, f.message, w / 2, 127, 20, INK, 'center', '800');
  }
  if (f.stalled && ui.state === 'flying') {
    text(ctx, 'STALL', w / 2, h - 196, 34, '#ff5a3c', 'center', '900');
  }
  if (ui.muted) text(ctx, 'MUTED (M)', w - 80, 112, 14, '#cfe8ef', 'center', '700');

  // Instrument panel along the bottom: three lit dials plus engine bars.
  const panelY = h - 122;
  ctx.fillStyle = 'rgba(13,22,29,0.88)';
  ctx.fillRect(0, panelY, w, 122);
  ctx.fillStyle = AMBER;
  ctx.fillRect(0, panelY, w, 3);
  const cy = panelY + 62;
  dial(ctx, 104, cy, 47, 'ALT ft', String(altitudeFt), altitudeFt / 1600, altitudeFt < 220);
  dial(ctx, 252, cy, 47, 'SPEED kt', String(speedKt), speedKt / 230, f.stalled);
  dial(ctx, 400, cy, 47, 'HEADING', String(heading).padStart(3, '0'), heading / 360, false);
  bar(ctx, 486, panelY + 22, 190, 'THROTTLE', f.throttle, '#ffb03a');
  bar(ctx, 486, panelY + 52, 190, 'BOOST', f.boost / 100, '#4dc3ff');
  bar(ctx, 486, panelY + 82, 190, 'FUEL', f.fuel / 100, f.fuel < 22 ? '#ff5a3c' : '#7ee787');
  bar(ctx, 792, panelY + 22, 150, 'HULL', f.hull / 100, f.hull < 35 ? '#ff5a3c' : '#7ee787');
  text(ctx, 'Mouse / A D steer - arrows pitch', 792, panelY + 62, 15, '#cfe8ef', 'left', '600');
  text(ctx, 'Shift/Ctrl throttle - Space boost', 792, panelY + 86, 15, '#cfe8ef', 'left', '600');
  text(ctx, 'P pause   R restart   M mute', 792, panelY + 108, 14, '#8fb6c4', 'left', '600');
}

function star(ctx, cx, cy, r, filled) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + i * Math.PI / 5;
    const rad = i % 2 === 0 ? r : r * 0.45;
    const x = cx + Math.cos(a) * rad, y = cy + Math.sin(a) * rad;
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fillStyle = filled ? AMBER : 'rgba(207,232,239,0.25)';
  ctx.fill();
  ctx.strokeStyle = filled ? '#b97e08' : 'rgba(207,232,239,0.5)';
  ctx.lineWidth = 2;
  ctx.stroke();
}

export function drawTitle(ctx, w, h, pulse) {
  text(ctx, 'EMBERWING', w / 2, 84, 76, '#fff7e0', 'center', '900');
  text(ctx, 'R I N G   R U N', w / 2, 138, 30, AMBER, 'center', '800');
  text(ctx, 'Thread 8 golden rings over the archipelago, then land her home.', w / 2, 176, 21, INK, 'center', '700');
  // Two side panels leave the aircraft herself centre-frame.
  const boxW = Math.min(372, w * 0.3), boxY = h - 372;
  panel(ctx, 26, boxY, boxW, 232);
  panel(ctx, w - 26 - boxW, boxY, boxW, 232);
  const colA = 52, colB = w - boxW;
  text(ctx, 'FLY', colA, boxY + 36, 17, AMBER, 'left', '800');
  text(ctx, 'Mouse or A / D - bank and turn', colA, boxY + 74, 17, INK, 'left', '600');
  text(ctx, 'Up / Down arrows - pitch', colA, boxY + 108, 17, INK, 'left', '600');
  text(ctx, 'Shift / Ctrl or W / S - throttle', colA, boxY + 142, 17, INK, 'left', '600');
  text(ctx, 'SPACE - boost', colA, boxY + 176, 17, INK, 'left', '600');
  text(ctx, 'P pause    R restart    M mute', colA, boxY + 206, 16, '#cfe8ef', 'left', '600');
  text(ctx, 'WATCH OUT', colB, boxY + 36, 17, AMBER, 'left', '800');
  text(ctx, 'Slow + nose high = stall.', colB, boxY + 74, 17, INK, 'left', '600');
  text(ctx, 'Bank is what turns you.', colB, boxY + 108, 17, INK, 'left', '600');
  text(ctx, 'Balloons, storms, hills hurt hull.', colB, boxY + 142, 17, INK, 'left', '600');
  text(ctx, 'Rings pay time, fuel, boost.', colB, boxY + 176, 17, INK, 'left', '600');
  text(ctx, 'Land slow, level, along the strip.', colB, boxY + 206, 16, '#cfe8ef', 'left', '600');
  if (pulse > 0.25) {
    text(ctx, 'Press ENTER or click to take off', w / 2, h - 168, 27, '#ffffff', 'center', '900');
  }
}

export function drawPaused(ctx, w, h) {
  ctx.fillStyle = 'rgba(8,18,24,0.45)';
  ctx.fillRect(0, 0, w, h);
  text(ctx, 'PAUSED', w / 2, h / 2 - 40, 56, '#ffffff', 'center', '900');
  text(ctx, 'P to resume - R to restart', w / 2, h / 2 + 14, 22, INK, 'center', '700');
}

export function drawDebrief(ctx, w, h, f, pulse) {
  const won = f.outcome === 'landed';
  const boxW = 482, boxH = won ? 404 : 330;
  const boxX = Math.min(w - boxW - 24, w / 2 + 170);
  const boxY = Math.max(70, h / 2 - boxH / 2 - 30);
  panel(ctx, boxX, boxY, boxW, boxH);
  const cx = boxX + boxW / 2;
  text(ctx, won ? 'HOME SAFE' : 'FLIGHT OVER', cx, boxY + 52, 44, won ? '#7ee787' : '#ff7a5c', 'center', '900');
  text(ctx, f.message, cx, boxY + 96, 19, INK, 'center', '700');
  if (won) {
    for (let i = 0; i < 3; i++) star(ctx, cx - 86 + i * 86, boxY + 158, 36, i < f.grade);
  }
  const rows = [
    ['Rings threaded', f.ring + ' / ' + RINGS.length],
    ['Hull remaining', Math.round(f.hull) + '%'],
    ['Time left', formatTime(f.timeLeft)],
    ['Final score', String(f.score)],
  ];
  let y = boxY + (won ? 222 : 150);
  for (const row of rows) {
    text(ctx, row[0], boxX + 70, y, 20, '#9fd4e6', 'left', '600');
    text(ctx, row[1], boxX + boxW - 70, y, 22, INK, 'right', '800');
    y += 40;
  }
  if (pulse > 0.25) {
    text(ctx, 'Press R or ENTER to fly again', cx, boxY + boxH - 34, 22, AMBER, 'center', '800');
  }
}
