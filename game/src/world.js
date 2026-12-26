// Ember Vale world data: one hand-authored valley, its roads, landmarks and quest route.
// Everything is procedural and offline; a fixed seed keeps every visit identical.

export const WORLD = { width: 3400, height: 2500, margin: 90 };

export const LANDMARKS = [
  { id: 'market', name: 'Ember Market', nameZh: '余烬市场', short: 'Market', shortZh: '市场', x: 620, y: 1680, icon: '⌂', color: '#e8a13a',
    task: 'Collect the first ember lantern from the market keeper.', taskZh: '从市场守灯人手里领取第一盏余烬灯。' },
  { id: 'windmill', name: 'Grainwind Mill', nameZh: '谷风风车', short: 'Windmill', shortZh: '风车', x: 980, y: 760, icon: '✦', color: '#d9c27a',
    task: 'Carry the lantern north-west and light the Grainwind Mill beacon.', taskZh: '提着灯向西北走，点亮谷风风车的灯塔。' },
  { id: 'shrine', name: 'Moss Shrine', nameZh: '青苔神社', short: 'Shrine', shortZh: '神社', x: 520, y: 430, icon: '♣', color: '#7fc46a',
    task: 'Follow the forest road to the Moss Shrine and wake its stone lanterns.', taskZh: '沿森林小路前往青苔神社，唤醒石灯笼。' },
  { id: 'harbor', name: 'Mistral Harbor', nameZh: '密斯特拉港口', short: 'Harbor', shortZh: '港口', x: 2860, y: 1960, icon: '⚓', color: '#5aa7c7',
    task: 'Cross the river bridge, ride the south road, and signal Mistral Harbor.', taskZh: '过河桥，沿南路骑行，向港口发出信号。' },
  { id: 'observatory', name: 'Starfall Observatory', nameZh: '星落天文台', short: 'Observatory', shortZh: '天文台', x: 2620, y: 620, icon: '☾', color: '#9a8ce0',
    task: 'Climb to the Starfall Observatory and align its ember lens.', taskZh: '登上星落天文台，校准余烬透镜。' },
  { id: 'lighthouse', name: 'Dusk Lighthouse', nameZh: '黄昏灯塔', short: 'Lighthouse', shortZh: '灯塔', x: 3080, y: 330, icon: '☀', color: '#f2d06b',
    task: 'Finish the route at the Dusk Lighthouse before the final night.', taskZh: '在最后一夜来临前抵达黄昏灯塔，完成路线。' },
];

// Dark forest floor: slower going (cart x0.48, foot x0.78), wolves at night.
export const FOREST_ZONES = [
  { x: 430, y: 620, rx: 430, ry: 380 }, { x: 760, y: 1120, rx: 380, ry: 330 },
  { x: 1500, y: 420, rx: 460, ry: 300 }, { x: 2380, y: 1080, rx: 420, ry: 360 },
  { x: 2900, y: 1420, rx: 360, ry: 300 }, { x: 1150, y: 2050, rx: 420, ry: 320 },
];
export function inForest(x, y) {
  return FOREST_ZONES.some((z) => ((x - z.x) / z.rx) ** 2 + ((y - z.y) / z.ry) ** 2 < 1);
}

// Gust corridors: crossing one eats the lantern wick; ride with the wind for speed.
export const WIND_ZONES = [
  { x: 1240, y: 1420, rx: 300, ry: 190 }, { x: 2150, y: 760, rx: 330, ry: 210 },
  { x: 2680, y: 1300, rx: 280, ry: 330 },
];
export function inWindZone(x, y) {
  return WIND_ZONES.some((z) => ((x - z.x) / z.rx) ** 2 + ((y - z.y) / z.ry) ** 2 < 1);
}

// Pickups and people: torch at the market, hero sword at Mill Hamlet,
// village elders grant the blessing, four side commissions.
export const ITEM_SPOTS = [
  { id: 'torch', x: 735, y: 1765, icon: '🔥' },
  { id: 'sword', x: 1185, y: 985, icon: '⚔' },
];
export const ELDERS = [
  { x: 520, y: 1560, village: 'Ember Market' },
  { x: 1010, y: 830, village: 'Mill Hamlet' },
  { x: 2760, y: 1850, village: 'Mistral Harbor' },
];
export const COMMISSIONS = [
  { id: 'parcel', giver: [660, 1590], target: [1080, 900], reward: 300,
    name: 'Deliver the parcel to Mill Hamlet', nameZh: '把包裹送到风车村',
    hint: 'Parcel → Mill Hamlet', hintZh: '包裹 → 风车村' },
  { id: 'bell', giver: [940, 700], target: [1500, 2240], reward: 350,
    name: 'Find the lost bell by the lake shore', nameZh: '在湖边找回丢失的铜铃',
    hint: 'Lost bell → south lake shore', hintZh: '铜铃 → 湖南岸' },
  { id: 'herbs', giver: [560, 500], target: [2620, 620], reward: 400,
    name: 'Carry shrine herbs to the Observatory', nameZh: '把神社草药送到天文台',
    hint: 'Herbs → Observatory', hintZh: '草药 → 天文台' },
  { id: 'fish', giver: [2820, 1870], target: [620, 1680], reward: 400,
    name: 'Rush fresh fish back to Ember Market', nameZh: '把鲜鱼赶送回余烬市场',
    hint: 'Fresh fish → Ember Market', hintZh: '鲜鱼 → 余烬市场' },
];

// The courier route: the dashed gold line on the minimap and the full map.
export const ROUTE = [
  [620, 1680], [760, 1420], [860, 1120], [980, 760], [760, 560], [520, 430],
  [820, 900], [1180, 1320], [1560, 1560], [1980, 1640], [2380, 1800], [2860, 1960],
  [2720, 1500], [2620, 1040], [2620, 620], [2880, 460], [3080, 330],
];

// Walkable roads (also the fast surface for the horse-cart).
export const ROADS = [
  ROUTE,
  [[620, 1680], [420, 1960], [380, 2240]],
  [[980, 760], [1420, 820], [1860, 980], [2260, 1240], [2620, 1040]],
  [[1560, 1560], [1600, 1120], [1860, 980]],
  [[2860, 1960], [3060, 2200]],
  [[520, 430], [1080, 340], [1680, 420], [2260, 520], [2620, 620]],
];

export const RIVER = [
  [2050, -40], [1980, 360], [2120, 760], [2020, 1160], [2140, 1560], [2060, 1980], [2160, 2540],
];
export const LAKE = { x: 1520, y: 1980, rx: 430, ry: 250 };
// New navigable waterway (annotated by the player): a western tributary
// runs south along the west edge past Ember Market, turns east into the
// lake, then leaves the lake's east shore, passes south of the harbor
// and exits at the south-east corner. Points are ordered downstream.
export const NEW_RIVER = [
  [240, 960], [270, 1240], [330, 1500], [430, 1720], [650, 1880],
  [900, 1900], [1120, 1940], [1520, 1980], [1930, 1930], [2150, 2000],
  [2400, 2060], [2750, 2140], [3050, 2180], [3400, 2320],
];
// Courtyard market around Ember Market (the green circle on the sketch).
export const COURTYARD = { x: 620, y: 1680, rx: 305, ry: 240 };
export const MARKET_STALLS = [
  { x: 405, y: 1520, rot: 0.5, color: '#c65b4e' }, { x: 520, y: 1445, rot: 0.15, color: '#4e8fc6' },
  { x: 605, y: 1422, rot: -0.15, color: '#e8a13a' }, { x: 470, y: 1630, rot: -0.55, color: '#7fc46a' },
  { x: 905, y: 1565, rot: -1.2, color: '#9a8ce0' }, { x: 395, y: 1760, rot: 1.05, color: '#d97a4e' },
  { x: 800, y: 1865, rot: -2.6, color: '#4d9c8a' },
];
export const DOCK = { x: 705, y: 1838, boatX: 735, boatY: 1892 };
// Waterway segments with different widths: the western tributary feeds
// the pond, a NARROW stream leaves the pond's east shore (the blue-box
// junction) and joins the central river, then the wider river runs on
// south of the harbor. The pond itself is open water with no channel
// drawn across it.
export const NEW_RIVER_WEST = NEW_RIVER.slice(0, 7); // .. [1120,1940] pond west shore
export const EAST_STREAM = [[1930, 1930], [2045, 1972], [2150, 2000]];
export const EAST_RIVER = NEW_RIVER.slice(9); // [2150,2000] .. south-east corner
// Courtyard NE ramp: a wide stone slope from the market plaza up to the
// courier road, open at all times (no gate) so the cart can drive in/out.
export const RAMP = { ax: 690, ay: 1720, bx: 850, by: 1360, half: 92 };
export function inRamp(x, y, pad = 0) {
  return distanceToSegment(x, y, RAMP.ax, RAMP.ay, RAMP.bx, RAMP.by) < RAMP.half + pad;
}
// How far a point is outside the cart's allowed network (roads, bridge
// decks/aprons and the courtyard ramp). <= 0 means the cart may be here.
export function cartNetworkExcess(x, y) {
  let best = Infinity;
  for (const road of ROADS) best = Math.min(best, distanceToPolyline(x, y, road) - 78);
  best = Math.min(best, distanceToSegment(x, y, RAMP.ax, RAMP.ay, RAMP.bx, RAMP.by) - 96);
  if (nearBridge(x, y, 70, 70)) best = Math.min(best, -20);
  return best;
}
export function inCourtyard(x, y, pad = 0) {
  return ((x - COURTYARD.x) / (COURTYARD.rx + pad)) ** 2
    + ((y - COURTYARD.y) / (COURTYARD.ry + pad)) ** 2 < 1;
}
// Downstream flow direction at a point (for the rowboat): the new river
// and the central river flow along their polylines, the lake drifts east.
export function flowAt(x, y) {
  const lakeD = ((x - LAKE.x) / LAKE.rx) ** 2 + ((y - LAKE.y) / LAKE.ry) ** 2;
  if (lakeD < 0.72) return { x: 0.98, y: 0.18 };
  let best = null;
  for (const line of [NEW_RIVER, RIVER]) {
    for (let i = 0; i < line.length - 1; i++) {
      const [ax, ay] = line[i], [bx, by] = line[i + 1];
      const d = distanceToSegment(x, y, ax, ay, bx, by);
      if (!best || d < best.d) {
        const len = Math.hypot(bx - ax, by - ay) || 1;
        best = { d, x: (bx - ax) / len, y: (by - ay) / len };
      }
    }
  }
  return best ? { x: best.x, y: best.y } : { x: 1, y: 0 };
}
// Bridge decks: one for EVERY road/river crossing (there are three —
// the north road to the Observatory crosses at ~(2022,479) and used to
// have no deck at all, so the road ran straight into the water and no
// cart could pass). Each deck is centred exactly on the computed
// road-centreline/river-centreline intersection and rotated to the road
// segment's own angle, so the drawn deck, the onBridge() test and the
// nearBridge() water-exemption corridor all describe the same strip of
// road. Decks are long/wide enough that the whole cart capsule stays on
// them even when steering diagonally or turning on the bridge.
export const BRIDGES = [
  { x: 2115, y: 1694, w: 540, h: 172, angle: 0.3805 }, // south: ROUTE [1980,1640]->[2380,1800]
  { x: 2036, y: 1095, w: 540, h: 172, angle: 0.5764 }, // middle: [1860,980]->[2260,1240]
  { x: 2022, y: 479, w: 540, h: 172, angle: 0.1709 },  // north: [1680,420]->[2260,520]
  { x: 536, y: 1797, w: 340, h: 138, angle: 2.191 },   // new river x SW road [620,1680]->[420,1960]
  { x: 3042, y: 2179, w: 340, h: 138, angle: 0.876 },  // new river x harbor SE road [2860,1960]->[3060,2200]
];
// Local coordinates of a point in a bridge's rotated frame.
export function bridgeLocal(b, x, y) {
  const dx = x - b.x, dy = y - b.y;
  const cos = Math.cos(-b.angle), sin = Math.sin(-b.angle);
  return { lx: dx * cos - dy * sin, ly: dx * sin + dy * cos };
}
// True when the point is on a deck or on its approach apron (used to keep
// scenery clear and to stop the water penalty wedging the cart mid-turn).
export function nearBridge(x, y, padX = 130, padY = 155) {
  return BRIDGES.some((b) => {
    const { lx, ly } = bridgeLocal(b, x, y);
    return Math.abs(lx) < b.w / 2 + padX && Math.abs(ly) < b.h / 2 + padY;
  });
}

export const VILLAGES = [
  { name: 'Ember Market', nameZh: '余烬市场', x: 620, y: 1680, houses: 9, radius: 300 },
  { name: 'Mistral Harbor', nameZh: '密斯特拉港口', x: 2860, y: 1960, houses: 7, radius: 260 },
  { name: 'Mill Hamlet', nameZh: '风车村', x: 1080, y: 900, houses: 5, radius: 200 },
];

function seededRandom(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

export function distanceToSegment(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay;
  const lengthSq = dx * dx + dy * dy || 1;
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / lengthSq));
  const cx = ax + dx * t, cy = ay + dy * t;
  return Math.hypot(px - cx, py - cy);
}

export function distanceToPolyline(px, py, line) {
  let best = Infinity;
  for (let i = 0; i < line.length - 1; i++) {
    best = Math.min(best, distanceToSegment(px, py, line[i][0], line[i][1], line[i + 1][0], line[i + 1][1]));
  }
  return best;
}

export function onRoad(x, y) {
  return ROADS.some((road) => distanceToPolyline(x, y, road) < 58);
}

// Flared mouths where waterways join: the pond's west inlet, its east
// outlet stream, and the stream's confluence with the central river.
// These discs match the widened, blended mouths drawn in render.js, so
// the boat can sail through the junctions and walkers are stopped at
// exactly the shore they see.
export const WATER_JUNCTIONS = [
  { x: 1120, y: 1940, r: 96 },  // western tributary -> pond
  { x: 1930, y: 1930, r: 88 },  // pond -> east stream
  { x: 2118, y: 1992, r: 84 },  // east stream -> central river / east river
];
export function inWater(x, y) {
  const lake = ((x - LAKE.x) / LAKE.rx) ** 2 + ((y - LAKE.y) / LAKE.ry) ** 2 < 1;
  return lake || distanceToPolyline(x, y, RIVER) < 62
    || distanceToPolyline(x, y, NEW_RIVER_WEST) < 52
    || distanceToPolyline(x, y, EAST_STREAM) < 31
    || distanceToPolyline(x, y, EAST_RIVER) < 50
    || WATER_JUNCTIONS.some((j) => Math.hypot(x - j.x, y - j.y) < j.r);
}
// How deep inside the water a point is (0 at the shoreline, growing
// toward mid-channel). Collision uses this gradient so sliding along a
// bank always works and nobody can wedge into the shallows.
export function waterDepth(x, y) {
  let depth = 0;
  const lakeVal = ((x - LAKE.x) / LAKE.rx) ** 2 + ((y - LAKE.y) / LAKE.ry) ** 2;
  if (lakeVal < 1) depth = Math.max(depth, (1 - Math.sqrt(lakeVal)) * LAKE.ry);
  depth = Math.max(depth, 62 - distanceToPolyline(x, y, RIVER));
  depth = Math.max(depth, 52 - distanceToPolyline(x, y, NEW_RIVER_WEST));
  depth = Math.max(depth, 31 - distanceToPolyline(x, y, EAST_STREAM));
  depth = Math.max(depth, 50 - distanceToPolyline(x, y, EAST_RIVER));
  for (const j of WATER_JUNCTIONS) depth = Math.max(depth, j.r - Math.hypot(x - j.x, y - j.y));
  return Math.max(0, depth);
}

export function onBridge(x, y) {
  // Rotated-rect test matching the drawn deck (the old axis-aligned box
  // let the cart clip the corners of the angled bridge).
  return BRIDGES.some((b) => {
    const { lx, ly } = bridgeLocal(b, x, y);
    return Math.abs(lx) < b.w / 2 + 44 && Math.abs(ly) < b.h / 2 + 34;
  });
}

function clearOfWorld(x, y, pad) {
  if (x < 130 || y < 130 || x > WORLD.width - 130 || y > WORLD.height - 130) return false;
  if (inWater(x, y)) return false;
  if (inCourtyard(x, y, 26)) return false; // courtyard market stays open
  if (inRamp(x, y, 46)) return false; // ramp channel stays clear for the cart
  // Trunks/rocks stay well clear of the road centreline so the long cart
  // capsule can always pass along the road without clipping scenery.
  if (ROADS.some((road) => distanceToPolyline(x, y, road) < 98)) return false;
  if (nearBridge(x, y)) return false; // bridge decks + approaches stay clear
  if (LANDMARKS.some((l) => Math.hypot(x - l.x, y - l.y) < 170 + pad)) return false;
  if (VILLAGES.some((v) => Math.hypot(x - v.x, y - v.y) < v.radius * 1.02)) return false;
  return true;
}

// Build the static scenery once: forests, rocks, flowers, houses and collectible shards.
export function buildScenery() {
  const rand = seededRandom(20261226);
  const trees = [], rocks = [], flowers = [], houses = [], shards = [], lamps = [];

  for (let i = 0; i < 2400 && trees.length < 640; i++) {
    const x = 120 + rand() * (WORLD.width - 240);
    const y = 120 + rand() * (WORLD.height - 240);
    // Denser forest in the west and north, open meadow in the south-east.
    const forestBias = (inForest(x, y) ? 1.6 : 0.55) + 0.45 - x / WORLD.width * 0.5;
    if (rand() > forestBias || !clearOfWorld(x, y, 0)) continue;
    trees.push({ x, y, r: 17 + rand() * 15, kind: rand() < 0.55 ? 'pine' : 'oak', tone: rand() });
  }
  for (let i = 0; i < 260 && rocks.length < 90; i++) {
    const x = 110 + rand() * (WORLD.width - 220), y = 110 + rand() * (WORLD.height - 220);
    if (clearOfWorld(x, y, -40)) rocks.push({ x, y, r: 12 + rand() * 22, tone: rand() });
  }
  for (let i = 0; i < 700; i++) {
    const x = 90 + rand() * (WORLD.width - 180), y = 90 + rand() * (WORLD.height - 180);
    if (!inWater(x, y)) flowers.push({ x, y, tone: rand(), size: 2 + rand() * 3 });
  }
  for (const village of VILLAGES) {
    for (let i = 0; i < village.houses; i++) {
      const angle = (i / village.houses) * Math.PI * 2 + rand() * 0.5;
      const dist = 245 + rand() * Math.max(40, village.radius - 190);
      const x = village.x + Math.cos(angle) * dist;
      const y = village.y + Math.sin(angle) * dist * 0.78;
      // Keep big cottages off the road and apart from each other so the
      // cart can always pass between them.
      if (inWater(x, y)) continue;
      if (inCourtyard(x, y, 90)) continue;
      if (ROADS.some((road) => distanceToPolyline(x, y, road) < 150)) continue;
      if (nearBridge(x, y, 130, 120)) continue;
      if (LANDMARKS.some((l) => Math.hypot(x - l.x, y - l.y) < 240)) continue;
      if (houses.some((o) => Math.hypot(x - o.x, y - o.y) < 215)) continue;
      houses.push({ x, y, w: 104 + rand() * 52, h: 82 + rand() * 36, tone: rand(), village: village.name });
    }
  }
  // Twelve optional ember shards reward leaving the road.
  const shardSpots = [
    [340, 1180], [760, 2140], [1240, 520], [1740, 700], [1500, 2240], [2320, 760],
    [2480, 1360], [3160, 1120], [3000, 2280], [420, 760], [1880, 2180], [1120, 1760],
  ];
  for (const [x, y] of shardSpots) shards.push({ x, y, taken: false, phase: rand() * Math.PI * 2 });

  // Lantern posts along the courier route.
  for (let i = 0; i < ROUTE.length - 1; i++) {
    const [ax, ay] = ROUTE[i], [bx, by] = ROUTE[i + 1];
    const steps = Math.floor(Math.hypot(bx - ax, by - ay) / 260);
    for (let s = 1; s <= steps; s++) {
      const lx = ax + (bx - ax) * (s / (steps + 1)) + 44;
      const ly = ay + (by - ay) * (s / (steps + 1)) - 30;
      if (!nearBridge(lx, ly, 10, 10)) lamps.push({ x: lx, y: ly });
    }
  }
  return { trees, rocks, flowers, houses, shards, lamps };
}

// Solid shapes the player and cart collide with. Trees collide only at
// the trunk (the canopy is overhead), houses as rectangles matching the
// drawn walls, so nothing blocks more than it looks like it should.
export function colliders(scenery) {
  const list = [];
  // kind/low drive jump rules: rocks are low (jumpable), trees, houses
  // and landmark towers are tall (never jumpable).
  for (const t of scenery.trees) list.push({ x: t.x, y: t.y + t.r * 0.4, r: 11, kind: 'tree' });
  for (const r of scenery.rocks) list.push({ x: r.x, y: r.y, r: r.r * 0.62, kind: 'rock', low: true });
  for (const h of scenery.houses) {
    // Houses are drawn at 1.45x anchored on their base line.
    list.push({
      x: h.x, y: h.y + h.h / 2 - (h.h * 1.45) / 2,
      hw: (h.w * 1.45) / 2 - 8, hh: (h.h * 1.45) / 2 - 4, kind: 'house',
    });
  }
  for (const l of LANDMARKS) list.push({ x: l.x, y: l.y - 22, r: 34, kind: 'landmark' });
  // Courtyard market stalls (solid counters) — the plaza itself is open.
  for (const st of MARKET_STALLS) list.push({ x: st.x, y: st.y, r: 44, kind: 'stall' });
  // Low fence posts around the courtyard ellipse, with wide entrances
  // where the roads leave (NE route, SW road, SE path to the dock).
  const gaps = [-1.08, 2.19, 0.92];
  for (let i = 0; i < 44; i++) {
    const a = (i / 44) * Math.PI * 2;
    if (gaps.some((g) => Math.abs(((a - g + Math.PI * 3) % (Math.PI * 2)) - Math.PI) < (g === -1.08 ? 0.52 : 0.34))) continue;
    list.push({
      x: COURTYARD.x + Math.cos(a) * COURTYARD.rx,
      y: COURTYARD.y + Math.sin(a) * COURTYARD.ry,
      r: 13, kind: 'fence', low: true,
    });
  }
  return list;
}
