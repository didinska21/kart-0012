// Three original circuits. Each is a closed Catmull-Rom loop sampled into
// a dense centerline; physics, AI, progress, minimap and rendering all
// read the same samples, so what you see is exactly what you drive on.
export function makeRng(seed) {
  let s = (seed >>> 0) || 1;
  return () => {
    s ^= s << 13; s >>>= 0;
    s ^= s >> 17;
    s ^= s << 5; s >>>= 0;
    return s / 4294967296;
  };
}

export const TRACK_DEFS = [
  {
    id: 'sunnyvale', name: 'SUNNYVALE LOOP', width: 168,
    tagline: 'meadow sweepers + a dirt shortcut through the orchard',
    sky: '#8fd35f', ground: '#69b84a', groundAlt: '#5cab40', road: '#4a4f5a',
    curbA: '#e33f2e', curbB: '#ffffff', tree: '#2e7d32', treeTop: '#43a047',
    accent: '#ffcf3f', water: '#3fa7d6',
    points: [[420,1500],[420,700],[700,360],[1250,300],[1750,430],[2150,300],[2450,620],[2300,1050],[2480,1420],[2050,1680],[1450,1560],[1000,1740],[620,1720]],
    shortcut: [0.30, 0.42],
  },
  {
    id: 'canyon', name: 'EMBER CANYON', width: 158,
    tagline: 'sunset hairpins over a river gorge, cooling strips on the straights',
    sky: '#e8915a', ground: '#c97b4a', groundAlt: '#bb6d3e', road: '#54423a',
    curbA: '#ffcf3f', curbB: '#7a2d12', tree: '#7a4a21', treeTop: '#a86a2f',
    accent: '#ff8a2a', water: '#2e8fb8',
    points: [[500,1600],[380,900],[650,450],[1150,620],[1500,330],[2050,420],[2400,800],[2050,1150],[2350,1550],[1750,1750],[1200,1450],[800,1750]],
    shortcut: [0.55, 0.66],
  },
  {
    id: 'neon', name: 'NEON HARBOR GP', width: 162,
    tagline: 'night dockyard, glowing edges, tight S-bends between containers',
    sky: '#16233f', ground: '#1d2c4d', groundAlt: '#192742', road: '#2c3448',
    curbA: '#21c8d7', curbB: '#ff5d8f', tree: '#123a4a', treeTop: '#1b5a6b',
    accent: '#21c8d7', water: '#0e3a5c',
    points: [[450,1450],[450,650],[850,380],[1300,650],[1700,350],[2250,500],[2450,1000],[2100,1300],[2400,1650],[1800,1750],[1250,1500],[750,1750]],
    shortcut: [0.12, 0.23],
  },
];

const SAMPLES = 720;

function catmull(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  return [
    0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

export function buildTrack(defIndex, seed = 7) {
  const def = TRACK_DEFS[defIndex % TRACK_DEFS.length];
  const pts = def.points;
  const center = [];
  for (let i = 0; i < SAMPLES; i++) {
    const f = (i / SAMPLES) * pts.length;
    const k = Math.floor(f), t = f - k;
    const p = catmull(
      pts[(k - 1 + pts.length) % pts.length], pts[k % pts.length],
      pts[(k + 1) % pts.length], pts[(k + 2) % pts.length], t);
    center.push({ x: p[0], y: p[1] });
  }
  let length = 0;
  for (let i = 0; i < SAMPLES; i++) {
    const a = center[i], b = center[(i + 1) % SAMPLES];
    const dx = b.x - a.x, dy = b.y - a.y;
    a.tx = dx; a.ty = dy;
    a.seg = Math.hypot(dx, dy) || 1;
    a.tx /= a.seg; a.ty /= a.seg;
    a.angle = Math.atan2(a.ty, a.tx);
    a.dist = length;
    length += a.seg;
  }
  const track = {
    def, center, length, samples: SAMPLES, width: def.width,
    bounds: { minX: 120, minY: 80, maxX: 2760, maxY: 1980 },
  };
  track.boxes = placeItemBoxes(track);
  track.coins = placeCoins(track);
  track.pads = placeBoostPads(track);
  track.strips = placeCoolingStrips(track);
  track.shortcut = shortcutSegment(track);
  track.decor = scatterDecor(track, seed + defIndex * 101);
  return track;
}

// Position + heading at a fractional sample index, offset sideways.
export function pointAt(track, indexFloat, lateral = 0) {
  const n = track.samples;
  const i = ((Math.floor(indexFloat) % n) + n) % n;
  const j = (i + 1) % n;
  const t = indexFloat - Math.floor(indexFloat);
  const a = track.center[i], b = track.center[j];
  const x = a.x + (b.x - a.x) * t, y = a.y + (b.y - a.y) * t;
  const tx = a.tx + (b.tx - a.tx) * t, ty = a.ty + (b.ty - a.ty) * t;
  const m = Math.hypot(tx, ty) || 1;
  return { x: x - (ty / m) * lateral, y: y + (tx / m) * lateral, tx: tx / m, ty: ty / m, angle: Math.atan2(ty, tx) };
}

// Nearest centerline sample near a hint index (karts move continuously).
export function nearestIndex(track, x, y, hint = 0) {
  const n = track.samples;
  let best = hint, bestD = Infinity;
  for (let o = -70; o <= 70; o++) {
    const i = (((hint + o) % n) + n) % n;
    const c = track.center[i];
    const d = (c.x - x) * (c.x - x) + (c.y - y) * (c.y - y);
    if (d < bestD) { bestD = d; best = i; }
  }
  return { index: best, dist: Math.sqrt(bestD) };
}

export function nearestAnywhere(track, x, y) {
  let best = 0, bestD = Infinity;
  for (let i = 0; i < track.samples; i += 4) {
    const c = track.center[i];
    const d = (c.x - x) * (c.x - x) + (c.y - y) * (c.y - y);
    if (d < bestD) { bestD = d; best = i; }
  }
  return nearestIndex(track, x, y, best);
}

// 12 rows of item boxes per lap: 5 across, so the whole grid can grab one.
function placeItemBoxes(track) {
  const boxes = [];
  for (let row = 0; row < 12; row++) {
    const idx = (row / 12 + 0.045) * track.samples;
    for (const lat of [-56, -28, 0, 28, 56]) {
      const p = pointAt(track, idx, lat);
      boxes.push({ x: p.x, y: p.y, index: idx, taken: 0, spin: (row * 5 + lat) * 0.37 });
    }
  }
  return boxes;
}

// Coin arcs on the racing line and off it: greed versus grip, your call.
function placeCoins(track) {
  const coins = [];
  for (let arc = 0; arc < 16; arc++) {
    const base = (arc / 16 + 0.02) * track.samples;
    const lat = [0, -42, 42, -20, 20][arc % 5];
    for (let k = 0; k < 5; k++) {
      const p = pointAt(track, base + k * 4.2, lat + Math.sin(k * 0.9) * 10);
      coins.push({ x: p.x, y: p.y, taken: false, phase: (arc * 5 + k) * 0.6 });
    }
  }
  return coins;
}

function placeBoostPads(track) {
  const pads = [];
  for (const f of [0.09, 0.24, 0.47, 0.63, 0.82, 0.94]) {
    const p = pointAt(track, f * track.samples, f % 0.2 < 0.1 ? -34 : 34);
    pads.push({ x: p.x, y: p.y, angle: p.angle, index: f * track.samples });
  }
  return pads;
}

// Blue cooling strips: drive over one to dump tire heat fast.
function placeCoolingStrips(track) {
  const strips = [];
  for (const f of [0.16, 0.38, 0.58, 0.76, 0.90]) {
    const p = pointAt(track, f * track.samples, 0);
    strips.push({ x: p.x, y: p.y, angle: p.angle, index: f * track.samples });
  }
  return strips;
}

function shortcutSegment(track) {
  const [fa, fb] = track.def.shortcut;
  const a = pointAt(track, fa * track.samples, 0);
  const b = pointAt(track, fb * track.samples, 0);
  return { ax: a.x, ay: a.y, bx: b.x, by: b.y, from: fa, to: fb };
}

export function distanceToSegment(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay;
  const len2 = dx * dx + dy * dy || 1;
  let t = ((px - ax) * dx + (py - ay) * dy) / len2;
  t = Math.max(0, Math.min(1, t));
  const cx = ax + dx * t, cy = ay + dy * t;
  return { dist: Math.hypot(px - cx, py - cy), t };
}

// Trees, flowers, rocks, tents and crowd dots scattered off the asphalt.
function scatterDecor(track, seed) {
  const rng = makeRng(seed);
  const decor = [];
  let guard = 0;
  while (decor.length < 340 && guard++ < 6000) {
    const x = 160 + rng() * 2560;
    const y = 120 + rng() * 1820;
    const near = nearestAnywhere(track, x, y);
    if (near.dist < track.width / 2 + 46) continue;
    const sc = distanceToSegment(x, y, track.shortcut.ax, track.shortcut.ay, track.shortcut.bx, track.shortcut.by);
    if (sc.dist < 70) continue;
    const r = rng();
    const kind = r < 0.52 ? 'tree' : r < 0.72 ? 'flower' : r < 0.84 ? 'rock' : r < 0.93 ? 'bush' : 'tent';
    decor.push({ kind, x, y, size: 0.7 + rng() * 0.9, hue: rng(), phase: rng() * 6.28 });
  }
  // Grandstand crowd along the start straight.
  for (let i = 0; i < 90; i++) {
    const p = pointAt(track, -26 + i * 0.62, -(track.width / 2 + 66 + (i % 3) * 17));
    decor.push({ kind: 'fan', x: p.x, y: p.y, size: 0.8 + rng() * 0.4, hue: rng(), phase: rng() * 6.28 });
  }
  return decor;
}

export function trackCounts() {
  return { tracks: TRACK_DEFS.length, boxesPerLap: 60, coinsPerLap: 80, pads: 6, strips: 5 };
}
