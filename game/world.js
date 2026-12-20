// Emberwing archipelago: island heightfield, ring course, hazards and the home runway.
// One job: describe where everything in the world is. No drawing, no physics here.

export const RUNWAY = { x: 0, zNear: 1830, zFar: 2370, halfWidth: 54, elevation: 26 };
export const COURSE_TIME = 150;
export const RING_RADIUS = 36;

const ISLANDS = [
  { x: -380, z: -1080, r: 540, h: 58 },   // start island, lighthouse point
  { x: -760, z: -260, r: 640, h: 168 },   // west mountain
  { x: 700, z: -380, r: 580, h: 104 },    // east hills
  { x: 40, z: 430, r: 720, h: 74 },       // harbour town island
  { x: -900, z: 1080, r: 580, h: 196 },   // high peak
  { x: 860, z: 1180, r: 640, h: 88 },     // farm island
  { x: 0, z: 2080, r: 800, h: 52 },       // home island with the runway
  { x: -1500, z: 420, r: 520, h: 120 },
  { x: 1520, z: 260, r: 560, h: 96 },
  { x: -1250, z: -1250, r: 480, h: 70 },
  { x: 1300, z: -1180, r: 520, h: 132 },
  { x: -420, z: 2680, r: 620, h: 110 },
  { x: 980, z: 2620, r: 540, h: 76 },
  { x: -1120, z: 2320, r: 580, h: 188 },   // peaks framing the home approach
  { x: 1140, z: 2280, r: 560, h: 172 },
];

// Eight gates in flight order; each faces the direction you arrive from.
export const RINGS = [
  { x: 0, y: 168, z: -940 },
  { x: -440, y: 212, z: -520 },
  { x: 390, y: 182, z: -110 },
  { x: 640, y: 236, z: 340 },
  { x: 60, y: 192, z: 730 },
  { x: -570, y: 246, z: 1090 },
  { x: -130, y: 204, z: 1430 },
  { x: 0, y: 150, z: 1660 },
];

export const BALLOONS = [
  { x: -210, y: 205, z: -700, hue: 8 },
  { x: 520, y: 225, z: 120, hue: 205 },
  { x: -320, y: 230, z: 900, hue: 130 },
  { x: 330, y: 190, z: 1280, hue: 275 },
  { x: -90, y: 260, z: -180, hue: 45 },
  { x: 760, y: 210, z: 760, hue: 330 },
];

export const STORM_CELLS = [
  { x: 180, y: 235, z: -760, r: 95 },
  { x: -620, y: 255, z: 260, r: 110 },
  { x: 430, y: 250, z: 980, r: 100 },
  { x: -300, y: 265, z: 1560, r: 90 },
];

export const LIGHTHOUSE = { x: -640, z: -880 };
export const TOWNS = [
  { x: 40, z: 430, spread: 300, count: 42, seed: 11 },
  { x: -380, z: -1080, spread: 230, count: 24, seed: 23 },
  { x: 860, z: 1180, spread: 260, count: 26, seed: 37 },
  { x: 330, z: 2070, spread: 190, count: 30, seed: 53 },  // home village by the strip
];

// Deterministic scatter so every flight (and every screenshot) sees the same world.
export function scatter(seed) {
  let s = seed * 2654435761 % 4294967296;
  return function next() {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

function islandHeight(x, z) {
  let h = -14;
  for (const isle of ISLANDS) {
    const dx = x - isle.x, dz = z - isle.z;
    const d2 = (dx * dx + dz * dz) / (isle.r * isle.r);
    if (d2 < 4) h += isle.h * Math.exp(-d2 * 1.55);
  }
  // Gentle rolling detail so slopes are not billiard-smooth.
  h += 5.5 * Math.sin(x * 0.011 + z * 0.004) * Math.cos(z * 0.009 - x * 0.003);
  return h;
}

// The home strip is graded flat: blend the island down to runway elevation nearby.
export function groundHeight(x, z) {
  let h = islandHeight(x, z);
  const dx = Math.max(0, Math.abs(x - RUNWAY.x) - RUNWAY.halfWidth - 70);
  const dz = Math.max(0, RUNWAY.zNear - 130 - z, z - (RUNWAY.zFar + 130));
  const d = Math.hypot(dx, dz);
  if (d < 340) {
    const t = d / 340;
    const blend = t * t * (3 - 2 * t);
    h = RUNWAY.elevation * (1 - blend) + h * blend;
  }
  return h;
}

export function overRunway(x, z, margin) {
  return Math.abs(x - RUNWAY.x) <= RUNWAY.halfWidth + margin &&
    z >= RUNWAY.zNear - margin && z <= RUNWAY.zFar + margin;
}

// Trees and houses are placed once, only where the ground suits them.
export function buildScenery() {
  const trees = [];
  const rnd = scatter(7);
  for (let i = 0; i < 900 && trees.length < 340; i++) {
    const x = (rnd() - 0.5) * 4400;
    const z = -1750 + rnd() * 4700;
    const h = groundHeight(x, z);
    if (h > 9 && h < 105 && !overRunway(x, z, 90)) {
      trees.push({ x, z, y: h, s: 0.75 + rnd() * 0.8, tone: rnd() });
    }
  }
  const houses = [];
  for (const town of TOWNS) {
    const tr = scatter(town.seed);
    for (let i = 0; i < town.count; i++) {
      const x = town.x + (tr() - 0.5) * 2 * town.spread;
      const z = town.z + (tr() - 0.5) * 2 * town.spread;
      const h = groundHeight(x, z);
      if (h > 6 && h < 60) {
        houses.push({ x, z, y: h, w: 17 + tr() * 16, d: 15 + tr() * 14,
          hgt: 13 + tr() * 20, rot: tr() * Math.PI, tone: tr() });
      }
    }
  }
  const clouds = [];
  const cr = scatter(41);
  for (let i = 0; i < 46; i++) {
    clouds.push({ x: (cr() - 0.5) * 5600, y: 385 + cr() * 175,
      z: -2100 + cr() * 5600, s: 62 + cr() * 105, tone: cr() });
  }
  return { trees, houses, clouds };
}
