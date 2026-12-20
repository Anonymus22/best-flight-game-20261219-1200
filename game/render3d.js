// Canvas 3D painter: sky, island heightfield, towns, rings, hazards, the Emberwing.
// One job: turn flight state + world data into one frame. Painter's algorithm, no library.
import { RINGS, BALLOONS, STORM_CELLS, RUNWAY, LIGHTHOUSE, RING_RADIUS, groundHeight } from './world.js';
import { forwardVector } from './flight.js';

const SUN = normalize({ x: -0.42, y: 0.6, z: 0.68 });
const FOG = [199, 231, 242];

function normalize(v) {
  const l = Math.hypot(v.x, v.y, v.z) || 1;
  return { x: v.x / l, y: v.y / l, z: v.z / l };
}
function cross(a, b) {
  return { x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x };
}
function dot(a, b) { return a.x * b.x + a.y * b.y + a.z * b.z; }
function sub(a, b) { return { x: a.x - b.x, y: a.y - b.y, z: a.z - b.z }; }

const rgbCache = new Map();
function rgb(hex) {
  if (!rgbCache.has(hex)) {
    rgbCache.set(hex, [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)]);
  }
  return rgbCache.get(hex);
}
// Shade a hex colour and fade it into the horizon haze by camera depth.
function paint(hex, depth, shade) {
  const c = rgb(hex);
  const fog = Math.min(0.82, Math.max(0, (depth - 900) / 3400));
  const r = Math.round((c[0] * shade) * (1 - fog) + FOG[0] * fog);
  const g = Math.round((c[1] * shade) * (1 - fog) + FOG[1] * fog);
  const b = Math.round((c[2] * shade) * (1 - fog) + FOG[2] * fog);
  return 'rgb(' + r + ',' + g + ',' + b + ')';
}

export function planeBasis(f) {
  const fwd = forwardVector(f);
  const right0 = { x: Math.cos(f.heading), y: 0, z: -Math.sin(f.heading) };
  const up0 = cross(fwd, right0);
  const cr = Math.cos(f.roll), sr = Math.sin(f.roll);
  const right = { x: right0.x * cr - up0.x * sr, y: right0.y * cr - up0.y * sr, z: right0.z * cr - up0.z * sr };
  const up = { x: right0.x * sr + up0.x * cr, y: right0.y * sr + up0.y * cr, z: right0.z * sr + up0.z * cr };
  return { fwd, right, up };
}

function makeCamera(f, w, h) {
  const basis = planeBasis(f);
  const shakeX = f.shake > 0 ? Math.sin(f.elapsed * 71) * f.shake * 1.6 : 0;
  const shakeY = f.shake > 0 ? Math.cos(f.elapsed * 83) * f.shake * 1.6 : 0;
  const cam = {
    x: f.pos.x - basis.fwd.x * 32 - basis.right.x * 5 + shakeX,
    y: f.pos.y - basis.fwd.y * 32 + 10 + shakeY,
    z: f.pos.z - basis.fwd.z * 32 - basis.right.z * 5,
  };
  const target = {
    x: f.pos.x + basis.fwd.x * 58,
    y: f.pos.y + basis.fwd.y * 58 + 1,
    z: f.pos.z + basis.fwd.z * 58,
  };
  const look = normalize(sub(target, cam));
  let right = normalize(cross({ x: 0, y: 1, z: 0 }, look));
  let up = cross(look, right);
  // Camera rolls a little with the aircraft; the horizon tilts, the plane tilts more.
  const a = f.roll * 0.45, ca = Math.cos(a), sa = Math.sin(a);
  const rolledRight = { x: right.x * ca + up.x * sa, y: right.y * ca + up.y * sa, z: right.z * ca + up.z * sa };
  const rolledUp = { x: -right.x * sa + up.x * ca, y: -right.y * sa + up.y * ca, z: -right.z * sa + up.z * ca };
  right = rolledRight; up = rolledUp;
  const focal = h * 1.02;
  return {
    cam, look, right, up, focal, cx: w / 2, cy: h * 0.46,
    project(p) {
      const rel = sub(p, cam);
      const z = dot(rel, look);
      const camX = dot(rel, right), camY = dot(rel, up);
      return {
        x: this.cx + camX / Math.max(z, 0.001) * focal,
        y: this.cy - camY / Math.max(z, 0.001) * focal,
        z, camX, camY,
      };
    },
    fromCameraSpace(camX, camY, z) {
      return { x: this.cx + camX / z * focal, y: this.cy - camY / z * focal, z };
    },
  };
}

function poly(ctx, points, fill) {
  ctx.beginPath();
  ctx.moveTo(points[0].x, points[0].y);
  for (let i = 1; i < points.length; i++) ctx.lineTo(points[i].x, points[i].y);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
}

function terrainColour(h, checker, field) {
  if (h < -9) return checker ? '#1e7ca7' : '#217fa8';
  if (h < -2.5) return checker ? '#2c98be' : '#2f9dc1';
  if (h < 1.5) return '#5fc3cf';
  if (h < 8) return checker ? '#eed9a2' : '#e9d198';
  if (h < 34) {
    if (field > 0.9) return '#d9c26a';         // wheat patch
    if (field > 0.78) return '#8fce62';        // bright pasture
    return checker ? '#5fb968' : '#5ab364';
  }
  if (h < 68) return checker ? '#419f60' : '#3d995c';
  if (h < 112) return checker ? '#2f7e50' : '#2c784b';
  if (h < 152) return checker ? '#7d8a63' : '#77855f';
  return checker ? '#b0aca2' : '#a5a198';
}

function drawSky(ctx, w, h, camera) {
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, '#2f8fd0');
  grad.addColorStop(0.45, '#7cc7ec');
  grad.addColorStop(0.72, '#c9ecf4');
  grad.addColorStop(1, '#eef7ec');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);
  const sunPoint = camera.project({
    x: camera.cam.x + SUN.x * 6000, y: camera.cam.y + SUN.y * 6000, z: camera.cam.z + SUN.z * 6000,
  });
  if (sunPoint.z > 0) {
    const glow = ctx.createRadialGradient(sunPoint.x, sunPoint.y, 4, sunPoint.x, sunPoint.y, 190);
    glow.addColorStop(0, 'rgba(255,246,200,0.95)');
    glow.addColorStop(0.18, 'rgba(255,238,170,0.55)');
    glow.addColorStop(1, 'rgba(255,238,170,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(sunPoint.x - 200, sunPoint.y - 200, 400, 400);
    ctx.beginPath();
    ctx.arc(sunPoint.x, sunPoint.y, 34, 0, Math.PI * 2);
    ctx.fillStyle = '#fff6cf';
    ctx.fill();
  }
}

// Sutherland-Hodgman clip of a projected polygon against camera depth >= 3.
function clipNearPlane(camera, points) {
  const near = 3;
  let polyPts = points.map((p) => ({ camX: p.camX, camY: p.camY, z: p.z }));
  const clipped = [];
  for (let i = 0; i < polyPts.length; i++) {
    const cur = polyPts[i];
    const prev = polyPts[(i + polyPts.length - 1) % polyPts.length];
    const curIn = cur.z >= near, prevIn = prev.z >= near;
    if (curIn !== prevIn) {
      const t = (near - prev.z) / (cur.z - prev.z);
      clipped.push({
        camX: prev.camX + (cur.camX - prev.camX) * t,
        camY: prev.camY + (cur.camY - prev.camY) * t,
        z: near,
      });
    }
    if (curIn) clipped.push(cur);
  }
  polyPts = clipped;
  return polyPts.map((p) => camera.fromCameraSpace(p.camX, p.camY, p.z));
}

function collectTerrain(draws, camera, w, h) {
  const step = 105, half = 3150, cells = Math.floor(half * 2 / step);
  const cx = Math.round(camera.cam.x / step) * step;
  const cz = Math.round(camera.cam.z / step) * step;
  const verts = [];
  for (let j = 0; j <= cells; j++) {
    const row = [];
    for (let i = 0; i <= cells; i++) {
      const x = cx - half + i * step;
      const z = cz - half + j * step;
      const ground = groundHeight(x, z);
      const y = ground < 0 ? ground * 0.1 : ground;
      row.push({ ground, screen: camera.project({ x, y, z }) });
    }
    verts.push(row);
  }
  for (let j = 0; j < cells; j++) {
    for (let i = 0; i < cells; i++) {
      const a = verts[j][i], b = verts[j][i + 1], c = verts[j + 1][i + 1], d = verts[j + 1][i];
      // Clip the quad against the near plane so low flight has no holes in the ground.
      const clipped = clipNearPlane(camera, [a.screen, b.screen, c.screen, d.screen]);
      if (clipped.length < 3) continue;
      const pts = clipped;
      const minX = Math.min(...pts.map((p) => p.x));
      const maxX = Math.max(...pts.map((p) => p.x));
      const minY = Math.min(...pts.map((p) => p.y));
      const maxY = Math.max(...pts.map((p) => p.y));
      if (maxX < -80 || minX > w + 80 || maxY < -80 || minY > h + 80) continue;
      const avgH = (a.ground + b.ground + c.ground + d.ground) / 4;
      const depth = Math.max(4, pts.reduce((s, p) => s + p.z, 0) / pts.length);
      const slope = clampShade(1 + ((a.ground + d.ground) - (b.ground + c.ground)) * 0.004);
      const hashSeed = Math.sin((cx - half + i * step) * 12.9898 + (cz - half + j * step) * 78.233) * 43758.5453;
      const fieldHash = hashSeed - Math.floor(hashSeed);
      const colour = paint(terrainColour(avgH, (i + j) % 2 === 0, fieldHash), depth, avgH < 2 ? 1 : slope);
      draws.push({ depth, draw: (ctx) => poly(ctx, pts, colour) });
    }
  }
}
function clampShade(v) { return Math.max(0.72, Math.min(1.18, v)); }

function collectRunway(draws, camera, f) {
  const y = RUNWAY.elevation + 0.7;
  const corners = [
    { x: -RUNWAY.halfWidth, y, z: RUNWAY.zNear }, { x: RUNWAY.halfWidth, y, z: RUNWAY.zNear },
    { x: RUNWAY.halfWidth, y, z: RUNWAY.zFar }, { x: -RUNWAY.halfWidth, y, z: RUNWAY.zFar },
  ].map((p) => camera.project(p));
  const clippedStrip = clipNearPlane(camera, corners);
  if (clippedStrip.length < 3) return;
  const depth = Math.max(4, clippedStrip.reduce((s, p) => s + p.z, 0) / clippedStrip.length);
  const blink = Math.sin(f.elapsed * 4) > 0;
  draws.push({
    depth,
    draw(ctx) {
      const apron = [
        { x: -RUNWAY.halfWidth - 13, y: y - 0.25, z: RUNWAY.zNear - 16 },
        { x: RUNWAY.halfWidth + 13, y: y - 0.25, z: RUNWAY.zNear - 16 },
        { x: RUNWAY.halfWidth + 13, y: y - 0.25, z: RUNWAY.zFar + 16 },
        { x: -RUNWAY.halfWidth - 13, y: y - 0.25, z: RUNWAY.zFar + 16 },
      ].map((p) => camera.project(p));
      const clippedApron = clipNearPlane(camera, apron);
      if (clippedApron.length >= 3) poly(ctx, clippedApron, paint('#d8cfb4', depth, 1));
      poly(ctx, clippedStrip, paint('#3c4148', depth, 1));
      const quad = (x0, x1, z0, z1, yy, colour) => {
        const pts = [{ x: x0, y: yy, z: z0 }, { x: x1, y: yy, z: z0 },
          { x: x1, y: yy, z: z1 }, { x: x0, y: yy, z: z1 }].map((p) => camera.project(p));
        if (pts.every((p) => p.z > 3)) poly(ctx, pts, colour);
      };
      quad(-RUNWAY.halfWidth, -RUNWAY.halfWidth + 3, RUNWAY.zNear, RUNWAY.zFar, y + 0.15, '#f4f1e4');
      quad(RUNWAY.halfWidth - 3, RUNWAY.halfWidth, RUNWAY.zNear, RUNWAY.zFar, y + 0.15, '#f4f1e4');
      for (let i = 0; i < 6; i++) {  // threshold piano keys
        const x0 = -36 + i * 13;
        quad(x0, x0 + 7, RUNWAY.zNear + 14, RUNWAY.zNear + 62, y + 0.2, '#ffffff');
      }
      for (let z = RUNWAY.zNear + 110; z < RUNWAY.zFar - 40; z += 78) {
        quad(-2.4, 2.4, z, z + 42, y + 0.2, '#ffffff');
      }
      for (let z = RUNWAY.zNear - 190; z < RUNWAY.zNear; z += 38) {  // approach light row
        const p = camera.project({ x: 0, y: y + 3, z });
        if (p.z > 3) {
          ctx.beginPath();
          ctx.arc(p.x, p.y, Math.max(1.8, 340 / p.z), 0, Math.PI * 2);
          ctx.fillStyle = blink ? '#ffffff' : '#ffd76a';
          ctx.fill();
        }
      }
      for (let z = RUNWAY.zNear; z <= RUNWAY.zFar; z += 60) {  // edge lights
        for (const sx of [-1, 1]) {
          const p = camera.project({ x: sx * (RUNWAY.halfWidth + 5), y: y + 2, z });
          if (p.z > 3) {
            ctx.beginPath();
            ctx.arc(p.x, p.y, Math.max(1.6, 260 / p.z), 0, Math.PI * 2);
            ctx.fillStyle = blink ? '#ffe27a' : '#ffb84d';
            ctx.fill();
          }
        }
      }
    },
  });
}

function ringBasis(index) {
  const gate = RINGS[index];
  const prev = index === 0 ? { x: 0, y: 196, z: -1520 } : RINGS[index - 1];
  // Face the arriving pilot: normal along the segment you fly in on.
  const normal = normalize({ x: gate.x - prev.x, y: (gate.y - prev.y) * 0.4, z: gate.z - prev.z });
  const u = normalize(cross({ x: 0, y: 1, z: 0 }, normal));
  const v = cross(normal, u);
  return { gate, u, v };
}

function collectRings(draws, camera, f) {
  for (let i = f.ring; i < RINGS.length; i++) {
    const { gate, u, v } = ringBasis(i);
    const active = i === f.ring;
    const pulse = active ? 1 + Math.sin(f.elapsed * 5) * 0.035 : 1;
    const outer = [], inner = [];
    let behind = false;
    for (let s = 0; s < 30; s++) {
      const a = s / 30 * Math.PI * 2;
      const dir = { x: u.x * Math.cos(a) + v.x * Math.sin(a), y: u.y * Math.cos(a) + v.y * Math.sin(a), z: u.z * Math.cos(a) + v.z * Math.sin(a) };
      const po = camera.project({ x: gate.x + dir.x * RING_RADIUS * pulse, y: gate.y + dir.y * RING_RADIUS * pulse, z: gate.z + dir.z * RING_RADIUS * pulse });
      const pi = camera.project({ x: gate.x + dir.x * (RING_RADIUS - 6.5), y: gate.y + dir.y * (RING_RADIUS - 6.5), z: gate.z + dir.z * (RING_RADIUS - 6.5) });
      if (po.z < 4 || pi.z < 4) behind = true;
      outer.push(po); inner.push(pi);
    }
    if (behind) continue;
    const centre = camera.project(gate);
    draws.push({
      depth: centre.z,
      draw(ctx) {
        ctx.beginPath();
        outer.forEach((p, k) => k === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y));
        ctx.closePath();
        inner.forEach((p, k) => k === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y));
        ctx.closePath();
        ctx.fillStyle = active ? '#ffc21f' : 'rgba(140,225,235,0.55)';
        ctx.fill('evenodd');
        ctx.beginPath();
        outer.forEach((p, k) => k === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y));
        ctx.closePath();
        ctx.strokeStyle = active ? 'rgba(255,150,20,0.85)' : 'rgba(220,250,255,0.7)';
        ctx.lineWidth = active ? Math.max(2, 900 / centre.z) : 2;
        ctx.stroke();
        if (active) {  // chevrons point the way through
          ctx.fillStyle = '#fff3c4';
          for (let k = 0; k < 4; k++) {
            const p = outer[Math.floor(k * outer.length / 4)];
            ctx.beginPath();
            ctx.arc(p.x, p.y, Math.max(2.5, 700 / centre.z), 0, Math.PI * 2);
            ctx.fill();
          }
        }
      },
    });
  }
}

function puff(ctx, x, y, rx, ry, colour) {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  ctx.fillStyle = colour;
  ctx.fill();
}

function collectSkyObjects(draws, camera, f, scenery) {
  for (const cloud of scenery.clouds) {
    const p = camera.project(cloud);
    if (p.z < 60 || p.z > 5200) continue;
    const s = cloud.s / p.z * camera.focal;
    if (s < 6) continue;
    draws.push({
      depth: p.z,
      draw(ctx) {
        ctx.globalAlpha = 0.9;
        puff(ctx, p.x, p.y, s, s * 0.34, '#ffffff');
        puff(ctx, p.x - s * 0.45, p.y + s * 0.08, s * 0.62, s * 0.27, '#f2f9fc');
        puff(ctx, p.x + s * 0.48, p.y + s * 0.06, s * 0.66, s * 0.29, '#ffffff');
        puff(ctx, p.x + s * 0.05, p.y - s * 0.2, s * 0.58, s * 0.3, '#ffffff');
        ctx.globalAlpha = 1;
      },
    });
  }
  for (const cell of STORM_CELLS) {
    const p = camera.project(cell);
    if (p.z < 30 || p.z > 4200) continue;
    const s = cell.r / p.z * camera.focal;
    draws.push({
      depth: p.z,
      draw(ctx) {
        puff(ctx, p.x, p.y, s, s * 0.42, '#4b5266');
        puff(ctx, p.x - s * 0.5, p.y + s * 0.12, s * 0.66, s * 0.34, '#3d4457');
        puff(ctx, p.x + s * 0.52, p.y + s * 0.1, s * 0.7, s * 0.36, '#565f75');
        puff(ctx, p.x, p.y - s * 0.3, s * 0.62, s * 0.34, '#646e86');
        ctx.strokeStyle = 'rgba(170,200,225,0.55)';
        ctx.lineWidth = Math.max(1, s * 0.02);
        ctx.beginPath();
        for (let i = -4; i <= 4; i++) {
          ctx.moveTo(p.x + i * s * 0.18, p.y + s * 0.4);
          ctx.lineTo(p.x + i * s * 0.18 - s * 0.14, p.y + s * 1.15);
        }
        ctx.stroke();
      },
    });
  }
  for (const b of BALLOONS) {
    const bobY = b.y + Math.sin(f.elapsed * 0.5 + b.x) * 6;
    const p = camera.project({ x: b.x, y: bobY, z: b.z });
    if (p.z < 25 || p.z > 3800) continue;
    const r = 19 / p.z * camera.focal;
    if (r < 3) continue;
    draws.push({
      depth: p.z,
      draw(ctx) {
        ctx.save();
        ctx.beginPath();
        ctx.ellipse(p.x, p.y, r, r * 1.12, 0, 0, Math.PI * 2);
        ctx.clip();
        for (let i = -3; i < 3; i++) {
          ctx.fillStyle = 'hsl(' + (b.hue + (i + 3) * 24) + ',80%,' + (62 - Math.abs(i + 0.5) * 4) + '%)';
          ctx.fillRect(p.x + i * r / 3, p.y - r * 1.15, r / 3 + 1, r * 2.3);
        }
        ctx.restore();
        ctx.beginPath();
        ctx.ellipse(p.x, p.y, r, r * 1.12, 0, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(60,30,20,0.35)';
        ctx.lineWidth = Math.max(1, r * 0.04);
        ctx.stroke();
        ctx.strokeStyle = 'rgba(70,45,25,0.8)';
        ctx.lineWidth = Math.max(1, r * 0.05);
        ctx.beginPath();
        ctx.moveTo(p.x - r * 0.55, p.y + r * 0.85);
        ctx.lineTo(p.x - r * 0.3, p.y + r * 1.55);
        ctx.moveTo(p.x + r * 0.55, p.y + r * 0.85);
        ctx.lineTo(p.x + r * 0.3, p.y + r * 1.55);
        ctx.stroke();
        ctx.fillStyle = '#8a5a33';
        ctx.fillRect(p.x - r * 0.34, p.y + r * 1.5, r * 0.68, r * 0.52);
      },
    });
  }
}

function collectGroundObjects(draws, camera, f, scenery) {
  for (const tree of scenery.trees) {
    const p = camera.project({ x: tree.x, y: tree.y, z: tree.z });
    if (p.z < 20 || p.z > 2300) continue;
    const s = 15 * tree.s / p.z * camera.focal;
    if (s < 3.5) continue;
    const colour = paint(tree.tone > 0.5 ? '#1f7a44' : '#27854c', p.z, 1);
    draws.push({
      depth: p.z,
      draw(ctx) {
        ctx.fillStyle = '#6d4a2f';
        ctx.fillRect(p.x - s * 0.05, p.y - s * 0.32, s * 0.1, s * 0.32);
        poly(ctx, [{ x: p.x - s * 0.42, y: p.y - s * 0.22 }, { x: p.x + s * 0.42, y: p.y - s * 0.22 }, { x: p.x, y: p.y - s * 1.05 }], colour);
        poly(ctx, [{ x: p.x - s * 0.3, y: p.y - s * 0.62 }, { x: p.x + s * 0.3, y: p.y - s * 0.62 }, { x: p.x, y: p.y - s * 1.38 }], colour);
      },
    });
  }
  const wallTones = ['#fdf3dd', '#f7dfc2', '#eaf2f7', '#f9e3e0', '#e6f2df'];
  const roofTones = ['#c2502e', '#a83e2a', '#7a4a63', '#31597a'];
  for (const house of scenery.houses) {
    const centre = camera.project({ x: house.x, y: house.y + house.hgt / 2, z: house.z });
    if (centre.z < 25 || centre.z > 3000) continue;
    const cos = Math.cos(house.rot), sin = Math.sin(house.rot);
    const corner = (lx, ly, lz) => camera.project({
      x: house.x + lx * cos - lz * sin, y: house.y + ly, z: house.z + lx * sin + lz * cos,
    });
    const hw = house.w / 2, hd = house.d / 2, hh = house.hgt;
    const base = [corner(-hw, 0, -hd), corner(hw, 0, -hd), corner(hw, 0, hd), corner(-hw, 0, hd)];
    const top = [corner(-hw, hh, -hd), corner(hw, hh, -hd), corner(hw, hh, hd), corner(-hw, hh, hd)];
    if (base.concat(top).some((p) => p.z < 3)) continue;
    const wall = paint(wallTones[Math.floor(house.tone * wallTones.length) % wallTones.length], centre.z, 0.96);
    const wallDark = paint(wallTones[Math.floor(house.tone * wallTones.length) % wallTones.length], centre.z, 0.78);
    const roof = paint(roofTones[Math.floor(house.tone * 7) % roofTones.length], centre.z, 1);
    draws.push({
      depth: centre.z,
      draw(ctx) {
        for (let i = 0; i < 4; i++) {
          const n = (i + 1) % 4;
          poly(ctx, [base[i], base[n], top[n], top[i]], i % 2 ? wallDark : wall);
        }
        const ridgeY = hh + house.w * 0.24;
        const r0 = corner(-hw * 1.08, ridgeY, 0), r1 = corner(hw * 1.08, ridgeY, 0);
        const e0 = corner(-hw * 1.08, hh, -hd * 1.12), e1 = corner(hw * 1.08, hh, -hd * 1.12);
        const e2 = corner(hw * 1.08, hh, hd * 1.12), e3 = corner(-hw * 1.08, hh, hd * 1.12);
        poly(ctx, [e0, e1, r1, r0], roof);
        poly(ctx, [e2, e3, r0, r1], roof);
      },
    });
  }
  // Lighthouse on the start island, beam sweeping.
  const baseY = groundHeight(LIGHTHOUSE.x, LIGHTHOUSE.z);
  const p = camera.project({ x: LIGHTHOUSE.x, y: baseY, z: LIGHTHOUSE.z });
  if (p.z > 20 && p.z < 4200) {
    const s = 1 / p.z * camera.focal;
    draws.push({
      depth: p.z,
      draw(ctx) {
        const bands = 5, towerH = 74 * s;
        for (let i = 0; i < bands; i++) {
          const y0 = p.y - towerH * i / bands, y1 = p.y - towerH * (i + 1) / bands;
          const w0 = (13 - i * 1.1) * s, w1 = (13 - (i + 1) * 1.1) * s;
          poly(ctx, [{ x: p.x - w0, y: y0 }, { x: p.x + w0, y: y0 }, { x: p.x + w1, y: y1 }, { x: p.x - w1, y: y1 }],
            i % 2 ? '#f6f1e6' : '#d8402a');
        }
        ctx.fillStyle = '#2c3540';
        ctx.fillRect(p.x - 8 * s, p.y - towerH - 12 * s, 16 * s, 12 * s);
        ctx.beginPath();
        ctx.arc(p.x, p.y - towerH - 6 * s, 4.6 * s, 0, Math.PI * 2);
        ctx.fillStyle = '#ffe98a';
        ctx.fill();
        const beamA = f.elapsed * 0.7;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y - towerH - 6 * s);
        ctx.lineTo(p.x + Math.cos(beamA) * 260 * s, p.y - towerH - 6 * s + Math.sin(beamA) * 46 * s - 20 * s);
        ctx.lineTo(p.x + Math.cos(beamA) * 260 * s, p.y - towerH - 6 * s + Math.sin(beamA) * 46 * s + 20 * s);
        ctx.closePath();
        ctx.fillStyle = 'rgba(255,240,170,0.20)';
        ctx.fill();
      },
    });
  }
}

// ---- the Emberwing herself: a little polygon bush plane, ember red over cream ----
function collectPlaneFaces(f, camera) {
  const { fwd, right, up } = planeBasis(f);
  const toWorld = (x, y, z) => ({
    x: f.pos.x + right.x * x + up.x * y + fwd.x * z,
    y: f.pos.y + right.y * x + up.y * y + fwd.y * z,
    z: f.pos.z + right.z * x + up.z * y + fwd.z * z,
  });
  const faces = [];
  const addFace = (localPoints, colour, flat) => {
    const world = localPoints.map((p) => toWorld(p[0], p[1], p[2]));
    const screen = world.map((p) => camera.project(p));
    if (screen.some((p) => p.z < 2)) return;
    const normal = normalize(cross(sub(world[1], world[0]), sub(world[2], world[0])));
    const shade = flat ? 1 : 0.74 + 0.4 * Math.abs(dot(normal, SUN));
    faces.push({ depth: screen.reduce((s, p) => s + p.z, 0) / screen.length, screen, colour: paint(colour, 0, shade) });
  };
  const box = (x0, x1, y0, y1, z0, z1, top, side, bottom, tipY) => {
    const ty = tipY || 0;
    const c = [
      [x0, y0, z0], [x1, y0 + ty, z0], [x1, y0 + ty, z1], [x0, y0, z1],
      [x0, y1, z0], [x1, y1 + ty, z0], [x1, y1 + ty, z1], [x0, y1, z1],
    ];
    addFace([c[4], c[5], c[6], c[7]], top);
    addFace([c[0], c[3], c[2], c[1]], bottom);
    addFace([c[3], c[7], c[6], c[2]], side);   // leading edge
    addFace([c[1], c[5], c[4], c[0]], side);   // trailing edge
    addFace([c[1], c[2], c[6], c[5]], side);   // tip
    addFace([c[0], c[4], c[7], c[3]], side);   // root
  };

  // Fuselage: tapered octagonal sections, tail to nose.
  const sections = [
    [-7.6, 0.5, 0.55], [-5.2, 1.05, 0.4], [-2.2, 1.55, 0.15], [0.8, 1.78, 0],
    [3.4, 1.62, 0.05], [5.4, 1.38, 0.12], [6.9, 0.92, 0.2],
  ];
  const sides = 8;
  const ringPoint = (sec, k) => {
    const a = k / sides * Math.PI * 2 + Math.PI / sides;
    return [Math.cos(a) * sec[1], sec[2] + Math.sin(a) * sec[1] * 0.94, sec[0]];
  };
  for (let s = 0; s < sections.length - 1; s++) {
    for (let k = 0; k < sides; k++) {
      const a = ringPoint(sections[s], k), b = ringPoint(sections[s], k + 1);
      const c = ringPoint(sections[s + 1], k + 1), d = ringPoint(sections[s + 1], k);
      const midY = (a[1] + c[1]) / 2;
      const cowling = sections[s][0] >= 3.4;
      const colour = cowling ? '#b93318' : midY > 0.75 ? '#e2481f' : midY < -0.55 ? '#f7e3c0' : '#f06423';
      addFace([a, b, c, d], colour);
    }
  }
  // Cream cheatline stripe along each flank.
  for (const sx of [-1, 1]) {
    addFace([[sx * 1.62, 0.42, -4.6], [sx * 1.8, 0.42, 0.6], [sx * 1.66, 0.42, 3.3],
      [sx * 1.66, -0.05, 3.3], [sx * 1.8, -0.05, 0.6], [sx * 1.62, -0.05, -4.6]], '#fff3d6', true);
  }
  // Wings with dihedral and cream tips, tailplane, fin.
  box(0, 7.3, -0.05, 0.34, -0.7, 2.3, '#e2481f', '#c93d1b', '#f7e3c0', 0.75);
  box(-7.3, 0, -0.05, 0.34, -0.7, 2.3, '#e2481f', '#c93d1b', '#f7e3c0', -0.75);
  box(7.3, 9.3, 0.7, 1.02, -0.55, 2.05, '#ffb03a', '#e2481f', '#fff3d6', 0.28);
  box(-9.3, -7.3, 0.7, 1.02, -0.55, 2.05, '#ffb03a', '#e2481f', '#fff3d6', -0.28);
  box(0, 3.7, 0.62, 0.88, -7.7, -6.1, '#e2481f', '#c93d1b', '#f7e3c0', 0.18);
  box(-3.7, 0, 0.62, 0.88, -7.7, -6.1, '#e2481f', '#c93d1b', '#f7e3c0', -0.18);
  const fin = [[-5.0, 0.9], [-6.2, 3.5], [-7.6, 3.3], [-7.9, 0.8]];
  addFace(fin.map((p) => [0.17, p[1], p[0]]), '#e2481f');
  addFace(fin.map((p) => [-0.17, p[1], p[0]]), '#c93d1b');
  addFace([[-0.18, 2.55, -6.05], [0.18, 2.55, -6.05], [0.18, 3.42, -6.35], [-0.18, 3.42, -6.35]], '#fff3d6', true);
  // Glass canopy.
  const canopy = [[3.3, 1.15, 0.42], [2.3, 2.35, 0.95], [0.4, 2.62, 1.0], [-1.5, 1.95, 0.8], [-2.1, 1.15, 0.4]];
  for (let i = 0; i < canopy.length - 1; i++) {
    const a = canopy[i], b = canopy[i + 1];
    addFace([[a[2], a[1], a[0]], [b[2], b[1], b[0]], [-b[2], b[1], b[0]], [-a[2], a[1], a[0]]], '#1d4a63');
    addFace([[a[2], a[1], a[0]], [a[2], 0.9, a[0]], [b[2], 0.9, b[0]], [b[2], b[1], b[0]]], '#2a6484');
    addFace([[-a[2], a[1], a[0]], [-b[2], b[1], b[0]], [-b[2], 0.9, b[0]], [-a[2], 0.9, a[0]]], '#17384a');
  }
  // Fixed bush gear with fat tyres.
  for (const sx of [-1, 1]) {
    addFace([[sx * 1.1, -1.1, 1.7], [sx * 2.3, -2.75, 1.35], [sx * 2.3, -2.75, 0.95], [sx * 1.1, -1.1, 0.7]], '#8a8f96');
    const wheel = [];
    for (let k = 0; k < 10; k++) {
      const a = k / 10 * Math.PI * 2;
      wheel.push([sx * 2.45, -3.05 + Math.sin(a) * 0.78, 1.15 + Math.cos(a) * 0.78]);
    }
    addFace(wheel, '#26292e', true);
    const hub = [];
    for (let k = 0; k < 8; k++) {
      const a = k / 8 * Math.PI * 2;
      hub.push([sx * 2.52, -3.05 + Math.sin(a) * 0.34, 1.15 + Math.cos(a) * 0.34]);
    }
    addFace(hub, '#d8d2c4', true);
  }
  // Propeller: translucent disc, two blades, spinner.
  const disc = [];
  for (let k = 0; k < 22; k++) {
    const a = k / 22 * Math.PI * 2;
    disc.push([Math.cos(a) * 3.55, 0.2 + Math.sin(a) * 3.55, 7.05]);
  }
  faces.push({
    depth: 1e9, screen: disc.map((p) => camera.project(toWorld(p[0], p[1], p[2]))),
    colour: 'rgba(40,40,46,0.16)', first: true,
  });
  for (const flip of [0, Math.PI]) {
    const a = f.propAngle + flip;
    const dx = Math.cos(a), dy = Math.sin(a);
    const px = -dy * 0.3, py = dx * 0.3;
    addFace([[px, 0.2 + py, 7.12], [dx * 3.45 + px * 0.5, 0.2 + dy * 3.45 + py * 0.5, 7.12],
      [dx * 3.45 - px * 0.5, 0.2 + dy * 3.45 - py * 0.5, 7.12], [-px, 0.2 - py, 7.12]], '#33363d', true);
    addFace([[dx * 2.95 + px * 0.55, 0.2 + dy * 2.95 + py * 0.55, 7.14],
      [dx * 3.45 + px * 0.5, 0.2 + dy * 3.45 + py * 0.5, 7.14],
      [dx * 3.45 - px * 0.5, 0.2 + dy * 3.45 - py * 0.5, 7.14],
      [dx * 2.95 - px * 0.55, 0.2 + dy * 2.95 - py * 0.55, 7.14]], '#ffc21f', true);
  }
  addFace([[0.62, 0.2, 6.9], [0, 0.82, 6.9], [-0.62, 0.2, 6.9], [0, -0.42, 6.9]], '#ffb03a');
  return faces;
}

export function drawScene(ctx, w, h, f, scenery) {
  const camera = makeCamera(f, w, h);
  drawSky(ctx, w, h, camera);
  const draws = [];
  collectTerrain(draws, camera, w, h);
  collectRunway(draws, camera, f);
  collectGroundObjects(draws, camera, f, scenery);
  collectSkyObjects(draws, camera, f, scenery);
  collectRings(draws, camera, f);
  // Soft shadow blob on the ground below, shrinking with altitude.
  const groundY = Math.max(groundHeight(f.pos.x, f.pos.z), 0);
  const shadowP = camera.project({ x: f.pos.x + 14, y: groundY + 1.5, z: f.pos.z + 8 });
  const altitude = Math.max(0, f.pos.y - groundY);
  if (shadowP.z > 5 && altitude < 330) {
    const r = Math.max(6, (1500 - altitude * 2.6) / shadowP.z * camera.focal * 0.06);
    draws.push({
      depth: shadowP.z,
      draw(c) {
        c.beginPath();
        c.ellipse(shadowP.x, shadowP.y, r * 2.1, r * 0.55, 0, 0, Math.PI * 2);
        c.fillStyle = 'rgba(20,40,35,' + Math.max(0.05, 0.34 - altitude * 0.0009) + ')';
        c.fill();
      },
    });
  }
  draws.sort((a, b) => b.depth - a.depth);
  for (const item of draws) item.draw(ctx);

  const faces = collectPlaneFaces(f, camera);
  faces.sort((a, b) => (b.first ? 1 : 0) - (a.first ? 1 : 0) || b.depth - a.depth);
  for (const face of faces) poly(ctx, face.screen, face.colour);

  const target = f.ring < RINGS.length
    ? RINGS[f.ring]
    : { x: 0, y: RUNWAY.elevation + 8, z: (RUNWAY.zNear + RUNWAY.zFar) / 2 };
  const targetScreen = camera.project(target);
  const targetDist = Math.hypot(f.pos.x - target.x, f.pos.y - target.y, f.pos.z - target.z);
  return { targetScreen, targetDist, planeScreen: camera.project(f.pos) };
}
