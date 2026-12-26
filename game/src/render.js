// Canvas rendering for Ember Vale: richly textured terrain, detailed actors,
// weather/day-night overlays, HUD, maps and event modals. All art is code-drawn.
import { WORLD, LANDMARKS, ROUTE, ROADS, RIVER, NEW_RIVER, NEW_RIVER_WEST, EAST_STREAM, EAST_RIVER, LAKE, BRIDGES, VILLAGES, FOREST_ZONES, WIND_ZONES, COURTYARD, MARKET_STALLS, DOCK, RAMP } from './world.js';
import { ZH } from './lang.js';
import { t, tLines } from './i18n.js';

const INK = '#1d2b22';
// Unified scale: the courier is ~78 world units tall (1.7 m). Elders and
// villagers match, the bandit is a touch taller and broader, the wolf's
// back reaches the courier's waist, the horse-cart (horse + cabin) is
// ~252 units long (3.2x courier height, shrunk after play-test) with
// 44-unit wheels, pines run
// ~2.3x courier height (taller pines to 3x), oaks a little less, doors ~84.
const PAPER = 'rgba(255, 248, 226, 0.95)';
export const lmName = (lm) => (ZH ? lm.nameZh : lm.name);
export const lmShort = (lm) => (ZH ? lm.shortZh : lm.short);
export const lmTask = (lm) => (ZH ? lm.taskZh : lm.task);

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
const FONT = ZH ? "'Microsoft YaHei','PingFang SC',sans-serif" : "Georgia,'Times New Roman',serif";
function label(ctx, text, x, y, size, color = '#fff8e2', align = 'center', weight = 700) {
  ctx.font = `${weight} ${size}px ${FONT}`;
  ctx.textAlign = align; ctx.textBaseline = 'middle';
  if (color !== INK) {
    ctx.lineWidth = Math.max(3, size / 5);
    ctx.strokeStyle = 'rgba(24, 38, 28, 0.82)';
    ctx.strokeText(text, x, y);
  }
  ctx.fillStyle = color; ctx.fillText(text, x, y);
}
function polyline(ctx, points, width, style, dash = []) {
  ctx.beginPath();
  ctx.moveTo(points[0][0], points[0][1]);
  for (let i = 1; i < points.length; i++) ctx.lineTo(points[i][0], points[i][1]);
  ctx.lineWidth = width; ctx.strokeStyle = style;
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.setLineDash(dash); ctx.stroke(); ctx.setLineDash([]);
}
// Deterministic pseudo-random from coordinates (stable texture speckle).
function hash(x, y) { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); }


// ---------- water: one connected system, soft junctions ----------
// All waterways + the pond are drawn layer by layer (mud banks for the
// WHOLE system, then sand, then water, then light), so no bank stripe
// ever cuts across a junction. Channels are Catmull-Rom smoothed and
// flare into trumpet mouths where they meet the pond / each other,
// matching the WATER_JUNCTIONS discs used for collision in world.js.
function smoothSamples(line, widthAt, step = 30) {
  // Catmull-Rom through the control points, resampled evenly, each
  // sample carrying its channel width (widthAt takes 0..1 along line).
  const pts = [line[0], ...line, line[line.length - 1]];
  const raw = [];
  for (let i = 1; i < pts.length - 2; i++) {
    const [p0, p1, p2, p3] = [pts[i - 1], pts[i], pts[i + 1], pts[i + 2]];
    const segLen = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]);
    const n = Math.max(2, Math.round(segLen / step));
    for (let j = 0; j < n; j++) {
      const t = j / n, t2 = t * t, t3 = t2 * t;
      raw.push([
        0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
        0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
      ]);
    }
  }
  raw.push(line[line.length - 1]);
  let total = 0; const cum = [0];
  for (let i = 1; i < raw.length; i++) { total += Math.hypot(raw[i][0] - raw[i-1][0], raw[i][1] - raw[i-1][1]); cum.push(total); }
  return raw.map(([x, y], i) => {
    const [nx, ny] = raw[Math.min(i + 1, raw.length - 1)];
    const [px, py] = raw[Math.max(i - 1, 0)];
    const a = Math.atan2(ny - py, nx - px);
    return { x, y, a, d: cum[i], w: widthAt(total ? cum[i] / total : 0) };
  });
}
const flare = (base, mouth, from, to) => (t) => {
  // Smoothstep width change between t=from..to (trumpet mouths).
  const f = Math.max(0, Math.min(1, (t - from) / (to - from)));
  const s = f * f * (3 - 2 * f);
  return base + (mouth - base) * s;
};
const WATERWAYS = [
  { line: RIVER, samples: null, widthAt: () => 118 },
  { line: NEW_RIVER_WEST, samples: null, widthAt: (t) => flare(100, 178, 0.72, 1)(t) * (t < 0.06 ? 0.72 + t / 0.06 * 0.28 : 1) },
  { line: EAST_STREAM, samples: null, widthAt: (t) => t < 0.45 ? flare(152, 56, 0, 0.45)(t) : flare(56, 118, 0.62, 1)(t) },
  { line: EAST_RIVER, samples: null, widthAt: (t) => flare(132, 96, 0, 0.22)(t) },
];
for (const w of WATERWAYS) w.samples = smoothSamples(w.line, w.widthAt);
const JUNCTIONS = [[1120, 1940], [1930, 1930], [2118, 1992]];
function ribbon(ctx, samples, grow, style, view) {
  // Filled variable-width ribbon; round caps via circles at the ends.
  const left = [], right = [];
  for (const s of samples) {
    const hw = (s.w + grow) / 2;
    left.push([s.x - Math.sin(s.a) * hw, s.y + Math.cos(s.a) * hw]);
    right.push([s.x + Math.sin(s.a) * hw, s.y - Math.cos(s.a) * hw]);
  }
  ctx.fillStyle = style;
  ctx.beginPath();
  ctx.moveTo(left[0][0], left[0][1]);
  for (const [x, y] of left) ctx.lineTo(x, y);
  for (let i = right.length - 1; i >= 0; i--) ctx.lineTo(right[i][0], right[i][1]);
  ctx.closePath(); ctx.fill();
  for (const s of [samples[0], samples[samples.length - 1]]) {
    ctx.beginPath(); ctx.arc(s.x, s.y, (s.w + grow) / 2, 0, Math.PI * 2); ctx.fill();
  }
  void view;
}
// Interpolated centreline sample at arc-distance d (wraps), for drawing
// flow streaks that bend with the channel instead of cutting across it.
function sampleAt(samples, d) {
  const total = samples[samples.length - 1].d;
  const dist = ((d % total) + total) % total;
  let lo = 0, hi = samples.length - 1;
  while (lo < hi) { const mid = (lo + hi) >> 1; if (samples[mid].d < dist) lo = mid + 1; else hi = mid; }
  const b = samples[lo], a = samples[Math.max(0, lo - 1)];
  const span = Math.max(1, b.d - a.d), f = Math.max(0, Math.min(1, (dist - a.d) / span));
  let da = b.a - a.a;
  while (da > Math.PI) da -= Math.PI * 2;
  while (da < -Math.PI) da += Math.PI * 2;
  return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f, a: a.a + da * f, w: a.w + (b.w - a.w) * f };
}
function lakeEllipse(ctx, grow, style) {
  ctx.fillStyle = style;
  ctx.beginPath();
  ctx.ellipse(LAKE.x, LAKE.y, LAKE.rx + grow, LAKE.ry + grow * 0.82, 0, 0, Math.PI * 2);
  ctx.fill();
}
function drawReeds(ctx, x, y, time, seed) {
  ctx.strokeStyle = 'rgba(74,124,66,0.9)'; ctx.lineCap = 'round';
  for (let i = 0; i < 6; i++) {
    const bx = x + (hash(seed, i) - 0.5) * 26;
    const sway = Math.sin(time * 1.8 + seed + i) * 4;
    ctx.lineWidth = 2.6;
    ctx.beginPath(); ctx.moveTo(bx, y);
    ctx.quadraticCurveTo(bx + sway * 0.4, y - 16, bx + sway, y - 26 - hash(i, seed) * 12);
    ctx.stroke();
    if (i % 2 === 0) { // cattail head
      ctx.fillStyle = '#7a5230';
      ctx.beginPath(); ctx.ellipse(bx + sway, y - 30 - hash(i, seed) * 10, 3.2, 7, sway * 0.03, 0, Math.PI * 2); ctx.fill();
    }
  }
}

// --- goldfish: layered, spine-waving, leader-led schools ---
const FISH_COLORS = [
  ['#ff8a3c', '#ffc98a'], ['#e84a3c', '#ff9a7a'], ['#f5ead2', '#ffffff'],
  ['#f6c453', '#ffe9a8'], ['#3a3f4a', '#7a8494'], ['#ff6a9a', '#ffb3cc'],
];
function fishPose(i, time, state) {
  const school = i % 3, rank = Math.floor(i / 3);
  const depth = i % 3; // 0 shallow & bright, 2 deep & dim
  const pos = (tt) => {
    // Leader path: slow lissajous patrol of the pond.
    const lx = LAKE.x + Math.cos(tt * 0.11 + school * 2.1) * LAKE.rx * 0.46;
    const ly = LAKE.y + Math.sin(tt * 0.14 + school * 1.7) * LAKE.ry * 0.44;
    const la = Math.atan2(Math.cos(tt * 0.14 + school * 1.7) * 0.14 * LAKE.ry * 0.44,
                          -Math.sin(tt * 0.11 + school * 2.1) * 0.11 * LAKE.rx * 0.46);
    // Followers trail behind/beside the leader with individual wobble;
    // occasional dart bursts (hash-timed) break the formation briefly.
    const dart = Math.max(0, Math.sin(tt * 0.23 + i * 2.7)) ** 6 * 46;
    const back = rank * 34 + Math.sin(tt * 0.9 + i * 1.9) * 12 + dart;
    const side = ((rank % 3) - 1) * 30 + Math.sin(tt * 0.7 + i * 2.3) * 14;
    let x = lx - Math.cos(la) * back - Math.sin(la) * side;
    let y = ly - Math.sin(la) * back + Math.cos(la) * side;
    if (state && state.boat) { // scatter from the rowboat, then regroup
      const d = Math.hypot(x - state.boat.x, y - state.boat.y);
      if (d < 165 && d > 1) {
        const push = (165 - d) * 0.95;
        x += (x - state.boat.x) / d * push; y += (y - state.boat.y) / d * push;
      }
    }
    return [x, y];
  };
  const [x, y] = pos(time);
  const [fx, fy] = pos(time + 0.14);
  const heading = Math.atan2(fy - y, fx - x);
  const leapPhase = (time * 0.11 + i * 0.37) % 1;
  const leaping = depth === 0 && leapPhase > 0.955;
  const lift = leaping ? Math.sin((leapPhase - 0.955) / 0.045 * Math.PI) * 30 : 0;
  return { x, y, heading, depth, lift, leaping,
           size: (depth === 0 ? 1.15 : depth === 1 ? 0.95 : 0.74) * (0.85 + hash(i, 4) * 0.4) };
}
function drawOneFish(ctx, i, time, state) {
  const f = fishPose(i, time, state);
  const val = ((f.x - LAKE.x) / (LAKE.rx * 0.94)) ** 2 + ((f.y - LAKE.y) / (LAKE.ry * 0.94)) ** 2;
  if (val > 1) return;
  const [body, belly] = FISH_COLORS[i % FISH_COLORS.length];
  const S = f.size;
  // Underwater shadow, softer and offset for deeper fish.
  ctx.fillStyle = `rgba(8,34,52,${0.34 - f.depth * 0.09})`;
  ctx.beginPath();
  ctx.ellipse(f.x + 7 + f.depth * 5, f.y + 10 + f.depth * 6, 21 * S, 7.5 * S, f.heading, 0, Math.PI * 2);
  ctx.fill();
  if (f.leaping) { // splash rings where it breaks the surface
    ctx.strokeStyle = 'rgba(235,248,255,0.85)'; ctx.lineWidth = 2.4;
    for (const r of [13, 22]) {
      ctx.beginPath(); ctx.ellipse(f.x, f.y + 7, r, r * 0.34, 0, 0, Math.PI * 2); ctx.stroke();
    }
  }
  // Occasional bubbles from shallow fish.
  const bub = (time * 0.16 + i * 0.53) % 1;
  if (f.depth === 0 && bub > 0.9) {
    ctx.strokeStyle = 'rgba(235,248,255,0.75)'; ctx.lineWidth = 1.6;
    for (let b = 0; b < 3; b++) {
      ctx.beginPath();
      ctx.arc(f.x + Math.cos(f.heading) * 20 * S + b * 7 - 6,
              f.y + Math.sin(f.heading) * 20 * S - (bub - 0.9) * 130 - b * 8,
              2.4 + b * 1.1, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
  ctx.save();
  ctx.translate(f.x, f.y - f.lift);
  ctx.rotate(f.heading);
  ctx.scale(S, S);
  ctx.globalAlpha = f.depth === 2 ? 0.62 : f.depth === 1 ? 0.85 : 0.97;
  const wave = Math.sin(time * (7.5 - f.depth) + i * 2.2); // spine wave phase
  const bend = (u) => Math.sin(time * (7.5 - f.depth) + i * 2.2 - u * 2.6) * 5.2 * u; // tail lags head
  // Flowing translucent tail fin (two lobes), swept by the spine wave.
  ctx.fillStyle = body; ctx.globalAlpha *= 0.55;
  for (const lobe of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(-13, bend(0.8));
    ctx.quadraticCurveTo(-26, bend(1.15) + lobe * 7, -35, bend(1.35) + lobe * 15 + wave * 3);
    ctx.quadraticCurveTo(-27, bend(1.1) + lobe * 3, -20, bend(0.95));
    ctx.quadraticCurveTo(-16, bend(0.85), -13, bend(0.8));
    ctx.fill();
  }
  ctx.globalAlpha = f.depth === 2 ? 0.62 : f.depth === 1 ? 0.85 : 0.97;
  // Body: tapered spine from nose to tail peduncle, belly gradient.
  const grad = ctx.createLinearGradient(0, -9, 0, 9);
  grad.addColorStop(0, body); grad.addColorStop(0.55, body); grad.addColorStop(1, belly);
  ctx.fillStyle = grad;
  ctx.beginPath();
  const spine = [];
  for (let u = 0; u <= 1.001; u += 0.125) spine.push([19 - u * 34, bend(u), Math.sin(Math.min(1, u * 1.15) * Math.PI) * 7.6 + 1.2]);
  ctx.moveTo(spine[0][0], spine[0][1]);
  for (const [sx, sy, r] of spine) ctx.lineTo(sx, sy - r);
  for (let k = spine.length - 1; k >= 0; k--) ctx.lineTo(spine[k][0], spine[k][1] + spine[k][2]);
  ctx.closePath(); ctx.fill();
  if (f.depth === 2) { ctx.fillStyle = 'rgba(30,80,110,0.45)'; ctx.fill(); } // deep-water tint
  // Scale arcs + dorsal highlight.
  ctx.strokeStyle = 'rgba(255,255,255,0.4)'; ctx.lineWidth = 1.1;
  for (let k = 1; k < 6; k++) {
    const [sx, sy, r] = spine[k + 1];
    ctx.beginPath(); ctx.arc(sx, sy, r * 0.82, -1.15, 1.15); ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(255,255,255,0.65)'; ctx.lineWidth = 2;
  ctx.beginPath();
  spine.forEach(([sx, sy, r], k) => { if (k === 0) ctx.moveTo(sx, sy - r * 0.72); else ctx.lineTo(sx, sy - r * 0.72); });
  ctx.stroke();
  // Pectoral fins paddling, dorsal fin.
  ctx.fillStyle = body; ctx.globalAlpha *= 0.7;
  for (const side of [-1, 1]) {
    const flap = Math.sin(time * 9 + i * 2 + (side > 0 ? 0.6 : 0)) * 0.5;
    ctx.beginPath();
    ctx.moveTo(7, side * 5);
    ctx.quadraticCurveTo(0, side * (13 + flap * 5), -7, side * (11 + flap * 6));
    ctx.quadraticCurveTo(0, side * 6, 7, side * 5);
    ctx.fill();
  }
  ctx.beginPath(); // dorsal
  ctx.moveTo(4, -6.4); ctx.quadraticCurveTo(-3, -14 - wave * 1.6, -11, -5.4);
  ctx.quadraticCurveTo(-3, -7.6, 4, -6.4); ctx.fill();
  ctx.globalAlpha = f.depth === 2 ? 0.62 : f.depth === 1 ? 0.85 : 0.97;
  // Gill curve, eye with highlight, mouth.
  ctx.strokeStyle = 'rgba(40,30,20,0.4)'; ctx.lineWidth = 1.4;
  ctx.beginPath(); ctx.arc(9, bend(0.3), 6.4, -1.2, 1.2); ctx.stroke();
  ctx.fillStyle = '#16202a';
  ctx.beginPath(); ctx.arc(13.4, -2.6 + bend(0.16), 2.3, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  ctx.beginPath(); ctx.arc(14.1, -3.4 + bend(0.16), 0.85, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(40,30,20,0.55)'; ctx.lineWidth = 1.3;
  ctx.beginPath(); ctx.arc(18.6, 1.4, 2.4, 0.5, 2.4); ctx.stroke();
  ctx.restore(); ctx.globalAlpha = 1;
}
function drawGoldfish(ctx, time, state) {
  // Deep fish first so shallow ones swim over them.
  for (const depth of [2, 1, 0]) {
    for (let i = 0; i < 18; i++) if (i % 3 === depth) drawOneFish(ctx, i, time, state);
  }
}

function drawWaterSystem(ctx, time, view, state) {
  // Layer 1-2: wet mud then pale sand for the whole system at once.
  lakeEllipse(ctx, 42, 'rgba(96,78,52,0.85)');
  for (const w of WATERWAYS) ribbon(ctx, w.samples, 40, 'rgba(96,78,52,0.85)', view);
  lakeEllipse(ctx, 24, '#c9b183');
  for (const w of WATERWAYS) ribbon(ctx, w.samples, 22, '#c9b183', view);
  // Layer 3: shallow rim / wet edge.
  lakeEllipse(ctx, 11, '#7fb8c9');
  for (const w of WATERWAYS) ribbon(ctx, w.samples, 8, '#6d9db0', view);
  // Layer 4: the water itself — pond gradient + channels, same family
  // of blues, mouths blended with radial washes so depth reads as one
  // continuous body from tributary to pond to stream to river.
  const lg = ctx.createRadialGradient(LAKE.x - 60, LAKE.y - 40, 26, LAKE.x, LAKE.y, LAKE.rx);
  lg.addColorStop(0, '#123a56'); lg.addColorStop(0.45, '#1d5a76');
  lg.addColorStop(0.78, '#2f7d9c'); lg.addColorStop(1, '#478fab');
  lakeEllipse(ctx, 0, lg);
  for (const w of WATERWAYS) ribbon(ctx, w.samples, 0, '#2e6f8e', view);
  for (const [jx, jy] of JUNCTIONS) {
    const jg = ctx.createRadialGradient(jx, jy, 8, jx, jy, 150);
    jg.addColorStop(0, 'rgba(63,140,171,0.85)');
    jg.addColorStop(0.55, 'rgba(63,140,171,0.42)');
    jg.addColorStop(1, 'rgba(63,140,171,0)');
    ctx.fillStyle = jg;
    ctx.beginPath(); ctx.arc(jx, jy, 150, 0, Math.PI * 2); ctx.fill();
  }
  // Layer 5: mid-water and sunlit centre streaks along each channel.
  for (const w of WATERWAYS) {
    ribbon(ctx, w.samples.map((s) => ({ ...s, w: s.w * 0.78 })), 0, 'rgba(63,140,171,0.85)', view);
    ribbon(ctx, w.samples.map((s) => ({ ...s, w: s.w * 0.42 })), 0, 'rgba(140,200,224,0.5)', view);
  }
  // Pond depth contours sinking toward the middle.
  for (const f of [0.82, 0.64, 0.46, 0.3]) {
    ctx.strokeStyle = `rgba(190,230,242,${0.3 - f * 0.15})`; ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(LAKE.x, LAKE.y, LAKE.rx * f, LAKE.ry * f, 0, Math.PI * 0.08, Math.PI * 1.25);
    ctx.stroke();
  }
  // Flow streaks drifting downstream ALONG each channel. Count scales
  // with channel length (the short east stream gets a handful, not a
  // fence of white bars), each streak keeps a fixed lane inside the
  // banks and is drawn as a short curve following the centreline, so
  // it bends through junctions with the current and never cuts across
  // the water or onto land. Narrow reaches get longer, brighter
  // streaks — the current visibly quickens through the outlet stream.
  ctx.lineCap = 'round';
  WATERWAYS.forEach((w, wi) => {
    const samples = w.samples;
    const total = samples[samples.length - 1].d;
    const count = Math.max(5, Math.min(80, Math.round(total / 62)));
    for (let i = 0; i < count; i++) {
      const lane = (hash(i * 3 + wi, 17) - 0.5) * 0.6; // fixed lane, inside banks
      const speed = 48 + hash(i, wi * 7 + 3) * 26;
      const dist = i * (total / count) + hash(i, wi + 31) * 44 + time * speed;
      const s = sampleAt(samples, dist);
      if (s.x < view.x - 90 || s.x > view.x + view.w + 90 || s.y < view.y - 90 || s.y > view.y + view.h + 90) continue;
      const len = 30 + Math.max(0, 95 - s.w) * 0.55;
      const baseA = 0.24 + hash(i, 9) * 0.3 + Math.max(0, 95 - s.w) * 0.003;
      ctx.lineWidth = 2.4;
      for (let k = 0; k < 4; k++) {
        const d0 = dist - len / 2 + (len * k) / 4, d1 = dist - len / 2 + (len * (k + 1)) / 4;
        const p0 = sampleAt(samples, d0), p1 = sampleAt(samples, d1);
        ctx.strokeStyle = `rgba(235,248,255,${baseA * (0.35 + 0.65 * (k / 3))})`;
        ctx.beginPath();
        ctx.moveTo(p0.x - Math.sin(p0.a) * lane * p0.w, p0.y + Math.cos(p0.a) * lane * p0.w);
        ctx.lineTo(p1.x - Math.sin(p1.a) * lane * p1.w, p1.y + Math.cos(p1.a) * lane * p1.w);
        ctx.stroke();
      }
    }
  });
  // Pond ripples + sparkle.
  for (let i = 0; i < 26; i++) {
    const x = LAKE.x - LAKE.rx * 0.82 + hash(i, 7) * LAKE.rx * 1.64;
    const y = LAKE.y - LAKE.ry * 0.72 + hash(7, i) * LAKE.ry * 1.44;
    if (((x - LAKE.x) / LAKE.rx) ** 2 + ((y - LAKE.y) / LAKE.ry) ** 2 > 0.92) continue;
    const tw = 0.35 + 0.65 * Math.abs(Math.sin(time * 1.6 + i * 1.9));
    ctx.strokeStyle = `rgba(230,248,255,${0.45 * tw})`; ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.arc(x, y, 11 + Math.sin(time * 1.3 + i) * 3, 0.25, 2.5); ctx.stroke();
  }
  drawGoldfish(ctx, time, state);
  // Sun / moon reflection on the pond, answering the body fixed in the
  // top-left corner: a broken glitter path leaning from the upper-left,
  // silver and long at night, warm and softer by day.
  if (state && state.weather === 'clear') {
    const body = skyBodyAt(state.cycleT);
    if (body.kind) {
      const night = body.kind === 'moon';
      ctx.save();
      ctx.beginPath(); ctx.ellipse(LAKE.x, LAKE.y, LAKE.rx, LAKE.ry, 0, 0, Math.PI * 2); ctx.clip();
      const strength = body.rise * (night ? 1 : 0.72);
      // Faint reflected disc wobbling in the upper-left of the pond.
      const rx = LAKE.x - LAKE.rx * 0.42 + Math.sin(time * 0.9) * 7;
      const ry = LAKE.y - LAKE.ry * 0.46 + Math.cos(time * 1.3) * 4;
      const rg = ctx.createRadialGradient(rx, ry, 2, rx, ry, night ? 74 : 60);
      rg.addColorStop(0, night ? `rgba(240,246,255,${0.72 * strength})` : `rgba(255,226,150,${0.55 * strength})`);
      rg.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = rg;
      ctx.beginPath(); ctx.ellipse(rx, ry, night ? 74 : 60, (night ? 74 : 60) * 0.42, -0.5, 0, Math.PI * 2); ctx.fill();
      // Glitter path: dashes widening and breaking as they run down-right.
      for (let i = 0; i < 44; i++) {
        const f = i / 44;
        const gx = LAKE.x - LAKE.rx * 0.44 + f * LAKE.rx * 0.62
          + Math.sin(time * 1.9 + i * 2.1) * (8 + f * 20) + (hash(i, 41) - 0.5) * 46 * (0.4 + f);
        const gy = LAKE.y - LAKE.ry * 0.52 + f * LAKE.ry * 1.18;
        const tw = 0.25 + 0.75 * Math.abs(Math.sin(time * 2.7 + i * 1.83));
        const len = (11 + f * 34) * tw;
        ctx.strokeStyle = night
          ? `rgba(236,244,255,${0.88 * tw * strength})`
          : `rgba(255,216,130,${0.6 * tw * strength})`;
        ctx.lineWidth = 2.6 + f * 1.6;
        ctx.beginPath(); ctx.moveTo(gx - len, gy); ctx.lineTo(gx + len, gy + len * 0.16); ctx.stroke();
      }
      ctx.restore();
    }
  }
  // Junction streamlines: dashed flow lines that converge out of the
  // pond into the outlet stream, bend through the confluence into the
  // east river, fan from the west tributary into the pond, and carry
  // the central river south past the merge — always downstream, never
  // across the channel. Dashes travel along the path with the current.
  const STREAMLINES = [
    [[860, 1896], [1010, 1924], [1140, 1946], [1300, 1966]],
    [[880, 1918], [1030, 1952], [1160, 1968], [1310, 1996]],
    [[900, 1880], [1040, 1900], [1150, 1922], [1290, 1936]],
    [[1720, 1888], [1850, 1906], [1946, 1932], [2050, 1970], [2152, 2002], [2280, 2036]],
    [[1700, 1986], [1840, 1962], [1948, 1948], [2052, 1982], [2154, 2012], [2270, 2052]],
    [[1740, 2076], [1860, 2024], [1952, 1966], [2056, 1994], [2158, 2024], [2260, 2068]],
    [[2078, 1780], [2086, 1900], [2118, 2000], [2146, 2140], [2158, 2280]],
    [[2130, 1760], [2128, 1890], [2148, 1996], [2176, 2130], [2186, 2260]],
  ];
  ctx.save();
  ctx.lineCap = 'round'; ctx.lineWidth = 2.3;
  ctx.setLineDash([15, 30]); ctx.lineDashOffset = -time * 66;
  for (const path of STREAMLINES) {
    const [cx, cy] = path[Math.floor(path.length / 2)];
    if (cx < view.x - 420 || cx > view.x + view.w + 420 || cy < view.y - 320 || cy > view.y + view.h + 320) continue;
    ctx.strokeStyle = 'rgba(232,247,255,0.42)';
    ctx.beginPath();
    ctx.moveTo(path[0][0], path[0][1]);
    for (let i = 1; i < path.length - 1; i++) {
      const mx = (path[i][0] + path[i + 1][0]) / 2, my = (path[i][1] + path[i + 1][1]) / 2;
      ctx.quadraticCurveTo(path[i][0], path[i][1], mx, my);
    }
    ctx.lineTo(path[path.length - 1][0], path[path.length - 1][1]);
    ctx.stroke();
  }
  ctx.restore();
  // Foam only in small patches on the shear lines where currents meet
  // (mouth corners, confluence edges) — no rings across the water.
  const FOAM_SPOTS = [[1096, 1888], [1108, 1996], [1968, 1886], [1986, 1984], [2096, 1938], [2196, 2062], [2132, 2078]];
  for (const [fx, fy] of FOAM_SPOTS) {
    if (fx < view.x - 80 || fx > view.x + view.w + 80 || fy < view.y - 80 || fy > view.y + view.h + 80) continue;
    for (let i = 0; i < 6; i++) {
      const ox = (hash(i, fx) - 0.5) * 44, oy = (hash(fy, i) - 0.5) * 22;
      const r = 3 + hash(i, 3) * 4.5 + Math.sin(time * 2.6 + i * 1.9 + fx) * 1.1;
      ctx.strokeStyle = `rgba(255,255,255,${0.34 + hash(i, fy) * 0.3})`;
      ctx.lineWidth = 1.9;
      ctx.beginPath(); ctx.arc(fx + ox, fy + oy, r, 0.3, 2.6); ctx.stroke();
    }
  }
  // Reeds and bank stones along both shores (kept clear of the mouths
  // themselves, clustered instead at their corners to mask the seam).
  for (const w of WATERWAYS) {
    const samples = w.samples;
    const total = samples[samples.length - 1].d;
    for (let i = 0; i < 64; i++) {
      const dist = (i * (total / 64) + hash(i, 5) * 80) % total;
      let lo = 0, hi = samples.length - 1;
      while (lo < hi) { const mid = (lo + hi) >> 1; if (samples[mid].d < dist) lo = mid + 1; else hi = mid; }
      const s = samples[lo];
      if (s.x < view.x - 90 || s.x > view.x + view.w + 90 || s.y < view.y - 90 || s.y > view.y + view.h + 90) continue;
      if (JUNCTIONS.some(([jx, jy]) => Math.hypot(s.x - jx, s.y - jy) < 128)) continue;
      const side = i % 2 ? 1 : -1;
      const bx = s.x - Math.sin(s.a) * (s.w / 2 + 10) * side;
      const by = s.y + Math.cos(s.a) * (s.w / 2 + 10) * side;
      if (hash(i, 11) < 0.62) drawReeds(ctx, bx, by, time, i * 1.7 + s.d * 0.01);
      else {
        ctx.fillStyle = 'rgba(133,138,128,0.95)';
        ctx.beginPath(); ctx.ellipse(bx, by, 9 + hash(i, 13) * 8, 6 + hash(i, 17) * 4, s.a, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.35)';
        ctx.beginPath(); ctx.ellipse(bx - 3, by - 3, 5, 2.6, s.a, 0, Math.PI * 2); ctx.fill();
      }
      // Bank foam: a short dash hugging the shore, aligned with the flow.
      const fx = s.x - Math.sin(s.a) * (s.w / 2 - 4) * side, fy = s.y + Math.cos(s.a) * (s.w / 2 - 4) * side;
      const fl = 10 + Math.sin(time * 2.4 + i) * 2.5;
      ctx.strokeStyle = 'rgba(255,255,255,0.45)'; ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(fx - Math.cos(s.a) * fl, fy - Math.sin(s.a) * fl);
      ctx.lineTo(fx + Math.cos(s.a) * fl, fy + Math.sin(s.a) * fl);
      ctx.stroke();
    }
  }
  // Reed fringe around the pond shore, denser at the two mouths.
  for (let i = 0; i < 40; i++) {
    const a = (i / 40) * Math.PI * 2 + hash(i, 21) * 0.13;
    const x = LAKE.x + Math.cos(a) * (LAKE.rx + 15);
    const y = LAKE.y + Math.sin(a) * (LAKE.ry + 13);
    if (x < view.x - 80 || x > view.x + view.w + 80 || y < view.y - 80 || y > view.y + view.h + 80) continue;
    if (hash(i, 23) < 0.72) drawReeds(ctx, x, y, time, i * 2.3);
  }
  for (const [jx, jy] of JUNCTIONS.slice(0, 2)) {
    for (const [ox, oy] of [[-26, -72], [18, -84], [-14, 78], [30, 66]]) {
      drawReeds(ctx, jx + ox, jy + oy, time, jx * 0.01 + ox);
    }
  }
}

// ---------- terrain ----------
export function drawTerrain(ctx, view, time, state) {
  const grad = ctx.createLinearGradient(0, 0, WORLD.width, WORLD.height);
  grad.addColorStop(0, '#6f9e52'); grad.addColorStop(0.4, '#8ab862');
  grad.addColorStop(0.75, '#a9c06e'); grad.addColorStop(1, '#c6c47c');
  ctx.fillStyle = grad;
  ctx.fillRect(view.x - 90, view.y - 90, view.w + 180, view.h + 180);

  // Mottled meadow patches.
  const patches = [
    [420, 2050, 560, 320, '#9cbc68'], [1350, 1180, 680, 400, '#7cab58'],
    [2450, 1450, 740, 440, '#aec273'], [2900, 900, 600, 360, '#92b765'],
    [900, 330, 660, 320, '#6b9c54'], [2050, 420, 600, 320, '#84b060'],
    [1750, 2250, 620, 300, '#b9c47a'], [300, 1450, 420, 300, '#86b25e'],
  ];
  for (const [x, y, rx, ry, color] of patches) {
    const g = ctx.createRadialGradient(x, y, 10, x, y, rx);
    g.addColorStop(0, color); g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0.3, 0, Math.PI * 2); ctx.fill();
  }
  // Grass speckle texture (only near the camera, grid-hashed so it is stable).
  const step = 46;
  const x0 = Math.floor(view.x / step) * step, y0 = Math.floor(view.y / step) * step;
  for (let x = x0; x < view.x + view.w + step; x += step) {
    for (let y = y0; y < view.y + view.h + step; y += step) {
      const h1 = hash(x, y), h2 = hash(y, x);
      const px = x + h1 * 34, py = y + h2 * 34;
      ctx.strokeStyle = h1 < 0.5 ? 'rgba(70,120,50,0.5)' : 'rgba(190,215,130,0.45)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(px, py); ctx.lineTo(px - 3, py - 9 - h2 * 6);
      ctx.moveTo(px + 5, py); ctx.lineTo(px + 8, py - 8 - h1 * 6);
      ctx.stroke();
      if (h2 > 0.93) { ctx.fillStyle = 'rgba(255,240,170,0.8)'; ctx.beginPath(); ctx.arc(px + 12, py - 4, 2.6, 0, Math.PI * 2); ctx.fill(); }
    }
  }
  // Ploughed fields with crop rows.
  const fields = [[1330, 620, -0.18, '#c9a85c', '#a8c46f'], [2350, 2050, 0.12, '#b7c478', '#8ab862'], [700, 2250, 0.3, '#d9bc72', '#9cbc68']];
  for (const [fx, fy, rot, c1, c2] of fields) {
    ctx.save(); ctx.translate(fx, fy); ctx.rotate(rot);
    ctx.fillStyle = 'rgba(90,70,40,0.35)'; ctx.fillRect(-268, -158, 536, 316);
    for (let i = 0; i < 9; i++) {
      ctx.fillStyle = i % 2 ? c1 : c2;
      ctx.fillRect(-260, -150 + i * 34, 520, 30);
      ctx.fillStyle = 'rgba(255,255,255,0.13)';
      for (let j = 0; j < 16; j++) ctx.fillRect(-250 + j * 32 + (i % 2) * 10, -146 + i * 34, 4, 20);
    }
    ctx.restore();
  }
  // Dark forest floor so forest vs road/meadow reads instantly.
  for (const z of FOREST_ZONES) {
    const g = ctx.createRadialGradient(z.x, z.y, 20, z.x, z.y, z.rx);
    g.addColorStop(0, 'rgba(38,74,42,0.78)');
    g.addColorStop(0.75, 'rgba(44,86,48,0.55)');
    g.addColorStop(1, 'rgba(44,86,48,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.ellipse(z.x, z.y, z.rx, z.ry, 0.2, 0, Math.PI * 2); ctx.fill();
    // Undergrowth dots.
    for (let i = 0; i < 46; i++) {
      const a = hash(z.x + i * 7, z.y) * Math.PI * 2, r = Math.sqrt(hash(z.y, z.x + i * 13)) * 0.92;
      const px = z.x + Math.cos(a) * z.rx * r, py = z.y + Math.sin(a) * z.ry * r;
      if (px < view.x - 30 || px > view.x + view.w + 30 || py < view.y - 30 || py > view.y + view.h + 30) continue;
      ctx.fillStyle = i % 3 ? 'rgba(30,64,36,0.65)' : 'rgba(90,140,70,0.6)';
      ctx.beginPath(); ctx.ellipse(px, py, 15 + hash(i, z.x) * 16, 8 + hash(i, z.y) * 8, a, 0, Math.PI * 2); ctx.fill();
    }
  }
  // One connected water system: tributary, goldfish pond, east stream,
  // central river — layered together so junctions blend seamlessly.
  drawWaterSystem(ctx, time, view, state);

  // Roads: dark shoulder edge, packed earth with wheel ruts, pale centre dashes.
  for (const road of ROADS) polyline(ctx, road, 120, '#6e5638');
  for (const road of ROADS) polyline(ctx, road, 106, '#a8875c');
  for (const road of ROADS) polyline(ctx, road, 92, '#c8a878');
  for (const road of ROADS) {
    // twin wheel ruts
    for (const off of [-25, 25]) {
      ctx.beginPath();
      for (let i = 0; i < road.length; i++) {
        const [x, y] = road[i];
        const [nx, ny] = road[Math.min(i + 1, road.length - 1)];
        const [px2, py2] = road[Math.max(i - 1, 0)];
        const dx = nx - px2, dy = ny - py2, len = Math.hypot(dx, dy) || 1;
        const ox = x + (-dy / len) * off, oy = y + (dx / len) * off;
        if (i === 0) ctx.moveTo(ox, oy); else ctx.lineTo(ox, oy);
      }
      ctx.lineWidth = 7; ctx.strokeStyle = 'rgba(120,92,58,0.55)';
      ctx.lineJoin = 'round'; ctx.stroke();
    }
  }
  for (const road of ROADS) polyline(ctx, road, 7, 'rgba(245,228,190,0.8)', [24, 30]);
  // Shoulder stones.
  for (const road of ROADS) {
    for (let i = 0; i < road.length - 1; i++) {
      const [ax, ay] = road[i], [bx, by] = road[i + 1];
      const steps = Math.floor(Math.hypot(bx - ax, by - ay) / 88);
      for (let s = 0; s <= steps; s++) {
        const f = steps ? s / steps : 0;
        const x = ax + (bx - ax) * f, y = ay + (by - ay) * f;
        if (x < view.x - 60 || x > view.x + view.w + 60 || y < view.y - 60 || y > view.y + view.h + 60) continue;
        const dx = bx - ax, dy = by - ay, len = Math.hypot(dx, dy) || 1;
        for (const side of [-1, 1]) {
          if (hash(x * side, y) < 0.35) continue;
          const sx = x + (-dy / len) * 64 * side, sy = y + (dx / len) * 64 * side;
          ctx.fillStyle = 'rgba(140,138,126,0.9)';
          ctx.beginPath(); ctx.ellipse(sx, sy, 7 + hash(sx, sy) * 5, 5, hash(sy, sx), 0, Math.PI * 2); ctx.fill();
        }
      }
    }
  }

  // Courtyard market plaza: stone slabs inside a fenced ellipse.
  {
    const C = COURTYARD;
    ctx.fillStyle = '#8a7a5c';
    ctx.beginPath(); ctx.ellipse(C.x, C.y + 8, C.rx + 14, C.ry + 12, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#cbb98f';
    ctx.beginPath(); ctx.ellipse(C.x, C.y, C.rx, C.ry, 0, 0, Math.PI * 2); ctx.fill();
    ctx.save();
    ctx.beginPath(); ctx.ellipse(C.x, C.y, C.rx, C.ry, 0, 0, Math.PI * 2); ctx.clip();
    for (let gx = C.x - C.rx; gx < C.x + C.rx; gx += 54) {
      for (let gy = C.y - C.ry; gy < C.y + C.ry; gy += 44) {
        const h = hash(gx, gy);
        ctx.fillStyle = h < 0.33 ? '#c2ac7e' : h < 0.66 ? '#d3bf96' : '#bda678';
        roundRect(ctx, gx + 3, gy + 3, 48, 38, 7); ctx.fill();
        ctx.strokeStyle = 'rgba(120,98,64,0.5)'; ctx.lineWidth = 2; ctx.stroke();
      }
    }
    // Central medallion around the market beacon.
    ctx.strokeStyle = 'rgba(160,110,50,0.85)'; ctx.lineWidth = 6;
    ctx.beginPath(); ctx.ellipse(C.x, C.y, 118, 86, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,210,120,0.7)'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.ellipse(C.x, C.y, 96, 68, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.restore();
  }
  // Courtyard NE ramp: open stone slope from plaza to road, no gate.
  {
    const dx = RAMP.bx - RAMP.ax, dy = RAMP.by - RAMP.ay;
    const len = Math.hypot(dx, dy), ang = Math.atan2(dy, dx);
    ctx.save(); ctx.translate(RAMP.ax, RAMP.ay); ctx.rotate(ang);
    ctx.fillStyle = 'rgba(60,48,32,0.4)';
    ctx.beginPath(); ctx.moveTo(6, -RAMP.half + 12); ctx.lineTo(len + 8, -RAMP.half + 26);
    ctx.lineTo(len + 8, RAMP.half + 18); ctx.lineTo(6, RAMP.half + 10); ctx.closePath(); ctx.fill();
    const rg = ctx.createLinearGradient(0, 0, len, 0);
    rg.addColorStop(0, '#cbb98f'); rg.addColorStop(0.55, '#bfa87c'); rg.addColorStop(1, '#c8a878');
    ctx.fillStyle = rg;
    ctx.beginPath(); ctx.moveTo(0, -RAMP.half); ctx.lineTo(len, -RAMP.half + 14);
    ctx.lineTo(len, RAMP.half - 14); ctx.lineTo(0, RAMP.half); ctx.closePath(); ctx.fill();
    ctx.save();
    ctx.beginPath(); ctx.moveTo(0, -RAMP.half); ctx.lineTo(len, -RAMP.half + 14);
    ctx.lineTo(len, RAMP.half - 14); ctx.lineTo(0, RAMP.half); ctx.closePath(); ctx.clip();
    for (let x = 18; x < len; x += 42) { // slope steps / slab joints
      ctx.strokeStyle = 'rgba(120,98,64,0.55)'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(x, -RAMP.half); ctx.lineTo(x + 10, RAMP.half); ctx.stroke();
      ctx.fillStyle = 'rgba(255,244,210,0.16)'; ctx.fillRect(x, -RAMP.half, 12, RAMP.half * 2);
    }
    for (const off of [-34, 34]) { // wheel ruts up the slope
      ctx.strokeStyle = 'rgba(120,92,58,0.5)'; ctx.lineWidth = 7;
      ctx.beginPath(); ctx.moveTo(0, off); ctx.lineTo(len, off * 0.82); ctx.stroke();
    }
    ctx.restore();
    // low side walls / rails with lantern posts (open middle)
    for (const side of [-1, 1]) {
      ctx.strokeStyle = '#7a5a3a'; ctx.lineWidth = 9; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(4, side * (RAMP.half + 4)); ctx.lineTo(len - 4, side * (RAMP.half - 8)); ctx.stroke();
      ctx.strokeStyle = '#a8825c'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(4, side * (RAMP.half + 4) - 7); ctx.lineTo(len - 4, side * (RAMP.half - 8) - 7); ctx.stroke();
      for (let x = 30; x < len; x += 86) {
        const yy = side * (RAMP.half + 2 - (x / len) * 12);
        ctx.fillStyle = '#5d422a'; ctx.fillRect(x - 4, yy - 34, 8, 38);
        const glow = ctx.createRadialGradient(x, yy - 42, 2, x, yy - 42, 34);
        glow.addColorStop(0, 'rgba(255,205,90,0.9)'); glow.addColorStop(1, 'rgba(255,205,90,0)');
        ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(x, yy - 42, 34, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#ffd873'; roundRect(ctx, x - 7, yy - 52, 14, 18, 4); ctx.fill();
      }
    }
    ctx.restore();
  }
  // Bridges.
  for (const b of BRIDGES) {
    ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(b.angle);
    // Approach aprons: packed-earth ramps tapering from deck width to
    // road width at both ends, so road and deck meet without a step.
    for (const side of [-1, 1]) {
      ctx.fillStyle = '#b99a6e';
      ctx.beginPath();
      ctx.moveTo(side * b.w / 2, -b.h / 2);
      ctx.lineTo(side * (b.w / 2 + 84), -58);
      ctx.lineTo(side * (b.w / 2 + 84), 58);
      ctx.lineTo(side * b.w / 2, b.h / 2);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = 'rgba(110,86,56,0.8)'; ctx.lineWidth = 5; ctx.stroke();
    }
    ctx.fillStyle = 'rgba(30,40,35,0.35)'; roundRect(ctx, -b.w / 2 + 6, -b.h / 2 + 12, b.w, b.h, 12); ctx.fill();
    ctx.fillStyle = '#a8825c'; roundRect(ctx, -b.w / 2, -b.h / 2, b.w, b.h, 12); ctx.fill();
    for (let x = -b.w / 2 + 8; x < b.w / 2 - 8; x += 26) {
      ctx.fillStyle = (x / 26) % 2 ? '#c09a6c' : '#b28a5c';
      ctx.fillRect(x, -b.h / 2 + 6, 18, b.h - 12);
    }
    ctx.fillStyle = '#5d422a';
    ctx.fillRect(-b.w / 2, -b.h / 2 - 8, b.w, 10);
    ctx.fillRect(-b.w / 2, b.h / 2 - 2, b.w, 10);
    for (let x = -b.w / 2 + 14; x < b.w / 2; x += 52) {
      ctx.fillRect(x, -b.h / 2 - 20, 8, 16); ctx.fillRect(x, b.h / 2 + 4, 8, 16);
    }
    ctx.restore();
  }
  // Gust corridors: swirling wind streaks.
  for (const z of WIND_ZONES) {
    ctx.save();
    ctx.beginPath(); ctx.ellipse(z.x, z.y, z.rx, z.ry, 0, 0, Math.PI * 2); ctx.clip();
    ctx.fillStyle = 'rgba(220,238,245,0.13)'; ctx.fillRect(z.x - z.rx, z.y - z.ry, z.rx * 2, z.ry * 2);
    ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.lineWidth = 3.5; ctx.lineCap = 'round';
    const dir = state ? state.wind.angle : 0;
    for (let i = 0; i < 15; i++) {
      const prog = (hash(i, z.x) + time * 0.16) % 1;
      const cx = z.x - z.rx + prog * z.rx * 2;
      const cy = z.y - z.ry * 0.8 + hash(z.y, i) * z.ry * 1.6 + Math.sin(time * 2 + i) * 9;
      const len = 44 + hash(i, z.y) * 52;
      ctx.globalAlpha = 0.25 + 0.55 * Math.sin(prog * Math.PI);
      ctx.beginPath();
      ctx.moveTo(cx - Math.cos(dir) * len, cy - Math.sin(dir) * len);
      ctx.quadraticCurveTo(cx, cy - 12, cx + Math.cos(dir) * len * 0.4, cy + Math.sin(dir) * len * 0.4);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    ctx.restore();
    label(ctx, '≋', z.x, z.y - z.ry - 6, 26, '#ffffff');
  }
  // Golden courier route on top of roads.
  polyline(ctx, ROUTE, 8, 'rgba(255,190,64,0.95)', [4, 22]);
  // Mountain boundary.
  for (let x = 0; x <= WORLD.width; x += 145) { peak(ctx, x, 24, 126); peak(ctx, x + 72, WORLD.height - 24, 126); }
  for (let y = 0; y <= WORLD.height; y += 145) { peak(ctx, 24, y, 126); peak(ctx, WORLD.width - 24, y + 72, 126); }
}
function peak(ctx, x, y, size) {
  ctx.beginPath();
  ctx.moveTo(x - size / 2, y + size / 2); ctx.lineTo(x, y - size / 2); ctx.lineTo(x + size / 2, y + size / 2);
  ctx.closePath(); ctx.fillStyle = '#5c7263'; ctx.fill();
  ctx.beginPath();
  ctx.moveTo(x, y - size / 2); ctx.lineTo(x + size / 2, y + size / 2); ctx.lineTo(x + size * 0.08, y + size / 2);
  ctx.closePath(); ctx.fillStyle = 'rgba(30,45,38,0.35)'; ctx.fill();
  ctx.beginPath();
  ctx.moveTo(x - size * 0.17, y - size * 0.16); ctx.lineTo(x, y - size / 2); ctx.lineTo(x + size * 0.17, y - size * 0.16);
  ctx.lineTo(x + size * 0.05, y - size * 0.07); ctx.lineTo(x - size * 0.05, y - size * 0.13);
  ctx.closePath(); ctx.fillStyle = '#f2f6ee'; ctx.fill();
}

// ---------- scenery & pickups ----------
export function drawScenery(ctx, scenery, view, time, state) {
  const visible = (x, y, pad = 110) => x > view.x - pad && x < view.x + view.w + pad && y > view.y - pad && y < view.y + view.h + pad;
  for (const f of scenery.flowers) {
    if (!visible(f.x, f.y, 12)) continue;
    ctx.fillStyle = ['#f6e27a', '#f2a7bb', '#ffffff', '#c9a7e8'][Math.floor(f.tone * 4) % 4];
    ctx.beginPath(); ctx.arc(f.x, f.y, f.size, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#e8a13a'; ctx.beginPath(); ctx.arc(f.x, f.y, f.size * 0.4, 0, Math.PI * 2); ctx.fill();
  }
  for (const lamp of scenery.lamps) {
    if (!visible(lamp.x, lamp.y)) continue;
    const nightBoost = state && state.phase === 'night' ? 1.7 : 1;
    ctx.fillStyle = 'rgba(40,30,20,0.35)';
    ctx.beginPath(); ctx.ellipse(lamp.x + 5, lamp.y + 17, 15, 5, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#4a3826'; ctx.fillRect(lamp.x - 2.5, lamp.y - 30, 5, 47);
    ctx.fillRect(lamp.x - 2.5, lamp.y - 36, 17, 4);
    const glow = ctx.createRadialGradient(lamp.x + 12, lamp.y - 26, 2, lamp.x + 12, lamp.y - 26, 42 * nightBoost);
    glow.addColorStop(0, 'rgba(255,205,90,0.9)'); glow.addColorStop(1, 'rgba(255,205,90,0)');
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(lamp.x + 12, lamp.y - 26, 42 * nightBoost, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffd873'; roundRect(ctx, lamp.x + 5, lamp.y - 35, 14, 18, 3); ctx.fill();
    ctx.strokeStyle = '#4a3826'; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = '#fff3c4'; ctx.beginPath(); ctx.arc(lamp.x + 12, lamp.y - 26, 3.4, 0, Math.PI * 2); ctx.fill();
  }
  for (const shard of scenery.shards) {
    if (shard.taken || !visible(shard.x, shard.y)) continue;
    const bob = Math.sin(time * 2.4 + shard.phase) * 6;
    const glow = ctx.createRadialGradient(shard.x, shard.y + bob, 2, shard.x, shard.y + bob, 44);
    glow.addColorStop(0, 'rgba(255,150,60,0.85)'); glow.addColorStop(1, 'rgba(255,150,60,0)');
    ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(shard.x, shard.y + bob, 44, 0, Math.PI * 2); ctx.fill();
    ctx.save(); ctx.translate(shard.x, shard.y + bob); ctx.rotate(Math.sin(time * 1.6 + shard.phase) * 0.35);
    ctx.fillStyle = '#ff9a3c';
    ctx.beginPath(); ctx.moveTo(0, -21); ctx.lineTo(13, 0); ctx.lineTo(0, 23); ctx.lineTo(-13, 0); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ffd873';
    ctx.beginPath(); ctx.moveTo(0, -21); ctx.lineTo(13, 0); ctx.lineTo(0, 4); ctx.lineTo(-13, 0); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(120,60,20,0.6)'; ctx.lineWidth = 1.6; ctx.stroke();
    ctx.restore();
  }
  const solids = [
    ...scenery.rocks.map((r) => ({ y: r.y, x: r.x, draw: () => drawRock(ctx, r) })),
    ...scenery.houses.map((h) => ({ y: h.y + h.h / 2, x: h.x, draw: () => drawHouse(ctx, h, time) })),
    ...scenery.trees.map((tr) => ({ y: tr.y, x: tr.x, draw: () => {
      // Canopy fades when it would hide the courier: you slip *under*
      // the trees, half-seen through the leaves.
      let alpha = 1;
      if (state && state.player) {
        const d = Math.hypot(tr.x - state.player.x, tr.y - state.player.y);
        if (d < 300 && tr.y > state.player.y - 90) alpha = 0.42 + 0.58 * (d / 300);
      }
      ctx.globalAlpha = alpha; drawTree(ctx, tr, time); ctx.globalAlpha = 1;
    } })),
  ].filter((s) => visible(s.x, s.y, 360));
  solids.sort((a, b) => a.y - b.y);
  for (const s of solids) s.draw();
  drawCourtyard(ctx, time, view, state);
}


function drawStall(ctx, st, time, alpha = 1) {
  ctx.save(); ctx.globalAlpha = alpha; ctx.translate(st.x, st.y); ctx.rotate(st.rot);
  ctx.fillStyle = 'rgba(40,30,20,0.34)';
  ctx.beginPath(); ctx.ellipse(26, 46, 78, 15, 0.32, 0, Math.PI * 2); ctx.fill(); // long pavilion shadow
  // counter with goods
  ctx.fillStyle = '#8a6a44'; roundRect(ctx, -46, 2, 92, 30, 5); ctx.fill();
  ctx.fillStyle = '#a8825c'; ctx.fillRect(-46, 2, 92, 9);
  const goods = ['#e86a4a', '#f6c453', '#7fc46a', '#c65b8a', '#e8e3d5'];
  for (let i = 0; i < 9; i++) {
    ctx.fillStyle = goods[i % goods.length];
    ctx.beginPath(); ctx.arc(-36 + i * 9, -2 - (i % 3) * 3, 5.2, 0, Math.PI * 2); ctx.fill();
  }
  // Tall pavilion posts + high striped roof with eaves and hanging lanterns
  ctx.strokeStyle = '#5d422a'; ctx.lineWidth = 6; ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-44, 32); ctx.lineTo(-44, -78); ctx.moveTo(44, 32); ctx.lineTo(44, -78);
  ctx.moveTo(-44, -44); ctx.lineTo(44, -44);
  ctx.stroke();
  ctx.fillStyle = '#7a5a3a'; roundRect(ctx, -58, -84, 116, 9, 4); ctx.fill(); // eave beam
  for (let i = 0; i < 6; i++) {
    ctx.fillStyle = i % 2 ? '#f5ead2' : st.color;
    const ax = -60 + i * 20;
    ctx.beginPath();
    ctx.moveTo(ax, -80); ctx.lineTo(ax + 10, -112); ctx.lineTo(ax + 20, -80);
    ctx.quadraticCurveTo(ax + 10, -70, ax, -80);
    ctx.closePath(); ctx.fill();
  }
  ctx.fillStyle = st.color;
  ctx.beginPath(); ctx.moveTo(-8, -112); ctx.lineTo(0, -128); ctx.lineTo(8, -112); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(90,58,32,0.65)'; ctx.lineWidth = 2.4;
  ctx.beginPath(); ctx.moveTo(-60, -80); ctx.lineTo(60, -80); ctx.stroke();
  for (const lx of [-38, 0, 38]) { // lanterns hanging from the eave
    const sway = Math.sin(time * 2.2 + st.x + lx) * 3;
    ctx.strokeStyle = 'rgba(60,44,28,0.8)'; ctx.lineWidth = 1.8;
    ctx.beginPath(); ctx.moveTo(lx, -80); ctx.lineTo(lx + sway, -62); ctx.stroke();
    const glow = ctx.createRadialGradient(lx + sway, -54, 2, lx + sway, -54, 30);
    glow.addColorStop(0, 'rgba(255,205,90,0.9)'); glow.addColorStop(1, 'rgba(255,205,90,0)');
    ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(lx + sway, -54, 30, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffd873';
    ctx.beginPath(); ctx.ellipse(lx + sway, -54, 7, 9.5, 0, 0, Math.PI * 2); ctx.fill();
  }
  // crates & barrel beside the stall
  ctx.fillStyle = '#9a7648'; roundRect(ctx, 50, 12, 24, 22, 3); ctx.fill();
  ctx.strokeStyle = '#5d422a'; ctx.lineWidth = 2; ctx.strokeRect(50, 12, 24, 22);
  ctx.beginPath(); ctx.moveTo(50, 12); ctx.lineTo(74, 34); ctx.moveTo(74, 12); ctx.lineTo(50, 34); ctx.stroke();
  ctx.fillStyle = '#8a5f3c';
  ctx.beginPath(); ctx.ellipse(-58, 22, 11, 14, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#4a3826';
  ctx.beginPath(); ctx.ellipse(-58, 22, 11, 4.6, 0, 0, Math.PI * 2); ctx.stroke();
  ctx.restore();
}
function drawCourtyard(ctx, time, view, state) {
  const C = COURTYARD;
  if (C.x < view.x - 460 || C.x > view.x + view.w + 460 || C.y < view.y - 420 || C.y > view.y + view.h + 420) return;
  // Fence: posts + two rails around the ellipse, gaps at the entrances.
  const gaps = [-1.08, 2.19, 0.92];
  const inGap = (a) => gaps.some((g) => Math.abs(((a - g + Math.PI * 3) % (Math.PI * 2)) - Math.PI) < (g === -1.08 ? 0.52 : 0.34));
  ctx.strokeStyle = '#7a5a3a'; ctx.lineCap = 'round';
  for (const lift of [16, 30]) {
    ctx.lineWidth = 4;
    ctx.beginPath();
    let pen = false;
    for (let i = 0; i <= 96; i++) {
      const a = (i / 96) * Math.PI * 2;
      if (inGap(a)) { pen = false; continue; }
      const x = C.x + Math.cos(a) * C.rx, y = C.y + Math.sin(a) * C.ry - lift;
      if (!pen) { ctx.moveTo(x, y); pen = true; } else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  for (let i = 0; i < 44; i++) {
    const a = (i / 44) * Math.PI * 2;
    if (inGap(a)) continue;
    const x = C.x + Math.cos(a) * C.rx, y = C.y + Math.sin(a) * C.ry;
    ctx.fillStyle = '#5d422a'; roundRect(ctx, x - 4, y - 42, 8, 44, 3); ctx.fill();
    ctx.fillStyle = '#8a6a44'; ctx.beginPath(); ctx.arc(x, y - 44, 5.5, 0, Math.PI * 2); ctx.fill();
  }
  // Entrance posts with lanterns at side gaps; the NE ramp stays open.
  for (const g of gaps.filter((g) => g !== -1.08)) {
    for (const da of [-0.36, 0.36]) {
      const a = g + da;
      const x = C.x + Math.cos(a) * C.rx, y = C.y + Math.sin(a) * C.ry;
      ctx.fillStyle = '#4a3826'; roundRect(ctx, x - 5, y - 78, 10, 80, 4); ctx.fill();
      const glow = ctx.createRadialGradient(x, y - 86, 2, x, y - 86, 44);
      glow.addColorStop(0, 'rgba(255,205,90,0.95)'); glow.addColorStop(1, 'rgba(255,205,90,0)');
      ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(x, y - 86, 44, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffd873'; roundRect(ctx, x - 8, y - 97, 16, 21, 4); ctx.fill();
      ctx.strokeStyle = '#4a3826'; ctx.lineWidth = 2; ctx.stroke();
    }
  }
  // Lantern strings sagging between stall tops across the plaza.
  const tops = MARKET_STALLS.map((st) => [st.x, st.y - 104]);
  ctx.strokeStyle = 'rgba(60,44,28,0.75)'; ctx.lineWidth = 2;
  for (let i = 0; i < tops.length; i++) {
    const [ax, ay] = tops[i], [bx, by] = tops[(i + 2) % tops.length];
    ctx.beginPath(); ctx.moveTo(ax, ay);
    ctx.quadraticCurveTo((ax + bx) / 2, Math.max(ay, by) + 44, bx, by); ctx.stroke();
    for (let k = 1; k < 6; k++) {
      const f = k / 6;
      const x = ax + (bx - ax) * f;
      const y = ay + (by - ay) * f + Math.sin(f * Math.PI) * 30 + 8;
      const sway = Math.sin(time * 2 + i * 3 + k) * 2.5;
      ctx.fillStyle = ['#ffd873', '#ff9a6a', '#ffb3c9'][k % 3];
      ctx.beginPath(); ctx.ellipse(x + sway, y, 6.5, 8.5, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(90,58,32,0.7)'; ctx.lineWidth = 1.4; ctx.stroke();
    }
  }
  for (const st of MARKET_STALLS) {
    let alpha = 1;
    if (state && state.player) {
      const d = Math.hypot(st.x - state.player.x, st.y - state.player.y);
      if (d < 150 && st.y > state.player.y - 40) alpha = 0.45 + 0.55 * (d / 150);
    }
    drawStall(ctx, st, time, alpha);
  }
  // Dock pier reaching into the new river south-east of the courtyard.
  ctx.save(); ctx.translate(DOCK.x, DOCK.y); ctx.rotate(0.5);
  ctx.fillStyle = 'rgba(30,45,50,0.35)';
  ctx.beginPath(); ctx.ellipse(4, 34, 62, 13, 0, 0, Math.PI * 2); ctx.fill();
  for (let i = 0; i < 7; i++) {
    ctx.fillStyle = i % 2 ? '#a8825c' : '#96754e';
    ctx.fillRect(-14, i * 13, 72, 10);
  }
  ctx.fillStyle = '#5d422a';
  for (const [px, py] of [[-10, 4], [52, 4], [-10, 82], [52, 82]]) {
    ctx.beginPath(); ctx.ellipse(px, py, 6, 8, 0, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
  label(ctx, ZH ? '码头 · 小船' : 'Dock · rowboat', DOCK.x + 6, DOCK.y - 34, 17, '#ffe9a8');
}

function drawRock(ctx, r) {
  ctx.fillStyle = 'rgba(40,40,30,0.3)';
  ctx.beginPath(); ctx.ellipse(r.x + 6, r.y + r.r * 0.58, r.r * 1.05, r.r * 0.34, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = r.tone < 0.5 ? '#8d9186' : '#79806f';
  ctx.beginPath();
  ctx.moveTo(r.x - r.r, r.y + r.r * 0.5); ctx.lineTo(r.x - r.r * 0.55, r.y - r.r * 0.72);
  ctx.lineTo(r.x + r.r * 0.35, r.y - r.r); ctx.lineTo(r.x + r.r, r.y + r.r * 0.42);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.26)';
  ctx.beginPath();
  ctx.moveTo(r.x - r.r * 0.55, r.y - r.r * 0.72); ctx.lineTo(r.x + r.r * 0.35, r.y - r.r);
  ctx.lineTo(r.x + r.r * 0.18, r.y - r.r * 0.08); ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(90,130,70,0.55)';
  ctx.beginPath(); ctx.ellipse(r.x - r.r * 0.3, r.y - r.r * 0.55, r.r * 0.34, r.r * 0.16, -0.4, 0, Math.PI * 2); ctx.fill();
}

function drawHouse(ctx, h, time) {
  ctx.save();
  ctx.translate(h.x, h.y + h.h / 2); ctx.scale(1.45, 1.45); ctx.translate(-h.x, -(h.y + h.h / 2));
  ctx.fillStyle = 'rgba(40,30,20,0.32)';
  ctx.beginPath(); ctx.ellipse(h.x + 10, h.y + h.h / 2 + 10, h.w * 0.62, 15, 0, 0, Math.PI * 2); ctx.fill();
  // walls with timber framing
  const wall = ctx.createLinearGradient(h.x, h.y - h.h / 2, h.x, h.y + h.h / 2);
  wall.addColorStop(0, h.tone < 0.5 ? '#f6ead0' : '#ecd9b4'); wall.addColorStop(1, '#dcc096');
  ctx.fillStyle = wall;
  roundRect(ctx, h.x - h.w / 2, h.y - h.h / 2, h.w, h.h, 6); ctx.fill();
  ctx.strokeStyle = 'rgba(90,64,38,0.65)'; ctx.lineWidth = 2.4; ctx.stroke();
  ctx.strokeStyle = 'rgba(120,86,50,0.5)'; ctx.lineWidth = 3;
  for (const fx of [-0.32, 0, 0.32]) {
    ctx.beginPath(); ctx.moveTo(h.x + fx * h.w, h.y - h.h / 2 + 4); ctx.lineTo(h.x + fx * h.w, h.y + h.h / 2 - 4); ctx.stroke();
  }
  ctx.beginPath(); ctx.moveTo(h.x - h.w / 2 + 4, h.y); ctx.lineTo(h.x + h.w / 2 - 4, h.y); ctx.stroke();
  // roof with shingle rows + chimney smoke
  const roofC = ['#b4563e', '#9c4a3a', '#c06a44'][Math.floor(h.tone * 3) % 3];
  ctx.fillStyle = roofC;
  ctx.beginPath();
  ctx.moveTo(h.x - h.w / 2 - 12, h.y - h.h / 2 + 5);
  ctx.lineTo(h.x, h.y - h.h / 2 - 38);
  ctx.lineTo(h.x + h.w / 2 + 12, h.y - h.h / 2 + 5);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(90,40,30,0.45)'; ctx.lineWidth = 2;
  for (let i = 1; i <= 3; i++) {
    const yy = h.y - h.h / 2 + 5 - i * 10, spread = (h.w / 2 + 12) * (1 - i * 0.24);
    ctx.beginPath(); ctx.moveTo(h.x - spread, yy); ctx.lineTo(h.x + spread, yy); ctx.stroke();
  }
  ctx.fillStyle = 'rgba(255,255,255,0.2)';
  ctx.beginPath(); ctx.moveTo(h.x, h.y - h.h / 2 - 38); ctx.lineTo(h.x + h.w / 2 + 12, h.y - h.h / 2 + 5);
  ctx.lineTo(h.x + 6, h.y - h.h / 2 + 5); ctx.closePath(); ctx.fill();
  const chx = h.x + h.w * 0.26, chy = h.y - h.h / 2 - 26;
  ctx.fillStyle = '#8d7a68'; ctx.fillRect(chx - 7, chy - 16, 14, 24);
  for (let i = 0; i < 3; i++) {
    const prog = (time * 0.22 + i / 3 + h.tone) % 1;
    ctx.fillStyle = `rgba(245,245,240,${0.5 * (1 - prog)})`;
    ctx.beginPath(); ctx.arc(chx + prog * 22, chy - 22 - prog * 44, 6 + prog * 11, 0, Math.PI * 2); ctx.fill();
  }
  // door + glowing windows with shutters
  // Door is ~84 world units once scaled: a little taller than the courier.
  ctx.fillStyle = '#6b4a2e'; roundRect(ctx, h.x - 15, h.y + h.h / 2 - 58, 30, 58, 12); ctx.fill();
  ctx.strokeStyle = 'rgba(60,40,22,0.7)'; ctx.lineWidth = 2.4; ctx.stroke();
  ctx.beginPath(); ctx.moveTo(h.x, h.y + h.h / 2 - 58); ctx.lineTo(h.x, h.y + h.h / 2); ctx.stroke();
  ctx.fillStyle = '#ffd873'; ctx.beginPath(); ctx.arc(h.x + 8, h.y + h.h / 2 - 28, 3.2, 0, Math.PI * 2); ctx.fill();
  for (const wx of [h.x - h.w / 2 + 13, h.x + h.w / 2 - 29]) {
    ctx.fillStyle = '#ffe9a8'; ctx.fillRect(wx, h.y - 8, 16, 17);
    ctx.strokeStyle = '#6b4a2e'; ctx.lineWidth = 2; ctx.strokeRect(wx, h.y - 8, 16, 17);
    ctx.beginPath(); ctx.moveTo(wx + 8, h.y - 8); ctx.lineTo(wx + 8, h.y + 9); ctx.stroke();
    ctx.fillStyle = '#4d7a5e'; ctx.fillRect(wx - 6, h.y - 8, 5, 17); ctx.fillRect(wx + 17, h.y - 8, 5, 17);
  }
  // flower box
  ctx.fillStyle = '#7a5a3a'; ctx.fillRect(h.x - h.w / 2 + 10, h.y + 12, 22, 6);
  for (let i = 0; i < 4; i++) {
    ctx.fillStyle = ['#e86a8a', '#f6e27a', '#c9a7e8', '#ffffff'][i];
    ctx.beginPath(); ctx.arc(h.x - h.w / 2 + 14 + i * 6, h.y + 10, 3, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

function drawTree(ctx, tr, time) {
  // Pines 3-4x courier height, oaks slightly less, fruit trees smallest.
  const treeScale = tr.kind === 'pine' ? 2.05 : tr.tone > 0.72 ? 1.9 : 2.3;
  ctx.save();
  ctx.translate(tr.x, tr.y + tr.r * 0.85); ctx.scale(treeScale, treeScale);
  ctx.translate(-tr.x, -(tr.y + tr.r * 0.85));
  const sway = Math.sin(time * 1.15 + tr.x * 0.012) * 2.4;
  ctx.fillStyle = 'rgba(24,44,26,0.38)';
  ctx.beginPath(); ctx.ellipse(tr.x + 11, tr.y + tr.r * 0.74, tr.r * 1.18, tr.r * 0.38, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#54381f';
  ctx.beginPath();
  ctx.moveTo(tr.x - 5, tr.y + tr.r * 0.85); ctx.lineTo(tr.x - 3, tr.y - 8);
  ctx.lineTo(tr.x + 3, tr.y - 8); ctx.lineTo(tr.x + 6, tr.y + tr.r * 0.85);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#54381f'; ctx.lineWidth = 4; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(tr.x, tr.y - 4); ctx.lineTo(tr.x - tr.r * 0.5, tr.y - tr.r * 0.5); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(tr.x, tr.y - 6); ctx.lineTo(tr.x + tr.r * 0.45, tr.y - tr.r * 0.62); ctx.stroke();
  if (tr.kind === 'pine') {
    for (let i = 0; i < 4; i++) {
      const w = tr.r * (1.65 - i * 0.34), y = tr.y - 4 - i * tr.r * 0.62;
      ctx.fillStyle = ['#26572f', '#2f6b3e', '#38804a', '#439657'][i];
      ctx.beginPath();
      ctx.moveTo(tr.x - w / 2 + sway * i * 0.35, y);
      ctx.quadraticCurveTo(tr.x - w * 0.18 + sway * i * 0.4, y - tr.r * 0.55, tr.x + sway * (i + 1) * 0.4, y - tr.r * 1.05);
      ctx.quadraticCurveTo(tr.x + w * 0.18 + sway * i * 0.4, y - tr.r * 0.55, tr.x + w / 2 + sway * i * 0.35, y);
      ctx.quadraticCurveTo(tr.x, y + tr.r * 0.22, tr.x - w / 2 + sway * i * 0.35, y);
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(255,240,190,0.35)';
    ctx.beginPath(); ctx.arc(tr.x - tr.r * 0.3 + sway, tr.y - tr.r * 1.5, tr.r * 0.3, 0, Math.PI * 2); ctx.fill();
  } else {
    const greens = ['#3f7d38', '#4d9443', '#5da950', '#6fbc5c'];
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2 + tr.tone * 3;
      ctx.fillStyle = greens[i % 4];
      ctx.beginPath();
      ctx.arc(tr.x + Math.cos(a) * tr.r * 0.58 + sway, tr.y - tr.r * 0.9 + Math.sin(a) * tr.r * 0.42, tr.r * 0.68, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#84cc6c';
    ctx.beginPath(); ctx.arc(tr.x - tr.r * 0.28 + sway, tr.y - tr.r * 1.32, tr.r * 0.44, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,240,190,0.4)';
    ctx.beginPath(); ctx.arc(tr.x - tr.r * 0.42 + sway, tr.y - tr.r * 1.45, tr.r * 0.2, 0, Math.PI * 2); ctx.fill();
    if (tr.tone > 0.72) { // fruit dots
      ctx.fillStyle = '#e86a4a';
      for (let i = 0; i < 5; i++) {
        ctx.beginPath();
        ctx.arc(tr.x + Math.cos(i * 2.4 + tr.tone) * tr.r * 0.7 + sway, tr.y - tr.r * 0.9 + Math.sin(i * 2.4) * tr.r * 0.45, 3.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  ctx.restore();
}

// Foreground leaf layer: canopies south of the courier overlap the actor
// with soft translucent leaves, so walking into the forest feels like
// pushing through undergrowth rather than over a flat backdrop.
export function drawForegroundTrees(ctx, scenery, view, time, state) {
  if (!state || !state.player) return;
  for (const tr of scenery.trees) {
    const dx = tr.x - state.player.x, dy = tr.y - state.player.y;
    if (dy < 6 || dy > 300 || Math.abs(dx) > 340) continue;
    if (tr.x < view.x - 160 || tr.x > view.x + view.w + 160) continue;
    const sway = Math.sin(time * 1.15 + tr.x * 0.012) * 3;
    const r = tr.r * (tr.kind === 'pine' ? 1.7 : 2.1);
    ctx.globalAlpha = 0.34;
    ctx.fillStyle = tr.kind === 'pine' ? '#2f6b3e' : '#4d9443';
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 + tr.tone * 3;
      ctx.beginPath();
      ctx.arc(tr.x + Math.cos(a) * r * 0.42 + sway, tr.y - tr.r * 1.6 + Math.sin(a) * r * 0.3, r * 0.52, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 0.5;
    ctx.fillStyle = '#84cc6c';
    for (let i = 0; i < 7; i++) { // drifting leaf specks in front
      const lx = tr.x + Math.sin(time * 0.9 + i * 2.3 + tr.x) * r * 0.7;
      const ly = tr.y - tr.r * 1.4 + ((time * 26 + i * 37) % 90) - 45;
      ctx.beginPath(); ctx.ellipse(lx, ly, 5, 3, time + i, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
}

// Pickups, elders, commission markers, hidden egg.
export function drawMarkers(ctx, state, time) {
  for (const item of state.items) {
    if (item.taken) continue;
    const bob = Math.sin(time * 2.6 + item.x) * 5;
    const glow = ctx.createRadialGradient(item.x, item.y + bob, 2, item.x, item.y + bob, 52);
    glow.addColorStop(0, 'rgba(255,220,120,0.9)'); glow.addColorStop(1, 'rgba(255,220,120,0)');
    ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(item.x, item.y + bob, 52, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(24,38,28,0.85)';
    ctx.beginPath(); ctx.arc(item.x, item.y + bob, 24, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#ffbe40'; ctx.lineWidth = 2.5; ctx.stroke();
    label(ctx, item.icon, item.x, item.y + bob + 1, 26, '#ffffff');
    label(ctx, item.id === 'torch' ? t('torch') : t('sword'), item.x, item.y + 42, 17, '#ffe9a8');
  }
  for (const elder of state.elders) {
    drawVillager(ctx, { x: elder.x, y: elder.y, color: '#7a4a8c', hat: '#e8e2cc', phase: elder.x }, time, true);
    label(ctx, '♥', elder.x, elder.y - 76 + Math.sin(time * 2.4) * 3, 22, '#ffffff');
  }
  state.commissions.forEach((c) => {
    const pos = c.state === 'available' ? c.giver : c.state === 'active' ? c.target : null;
    if (!pos) return;
    const bounce = Math.sin(time * 3.4 + pos[0]) * 5;
    ctx.fillStyle = c.state === 'available' ? '#ffbe40' : '#7fd46a';
    ctx.beginPath(); ctx.arc(pos[0], pos[1] - 86 + bounce, 17, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = INK; ctx.lineWidth = 2.4; ctx.stroke();
    label(ctx, c.state === 'available' ? '!' : '★', pos[0], pos[1] - 85 + bounce, 20, INK);
  });
  if (state.egg && !state.egg.taken) {
    const { x, y } = state.egg;
    const bob = Math.sin(time * 3) * 6;
    const glow = ctx.createRadialGradient(x, y + bob, 2, x, y + bob, 66);
    glow.addColorStop(0, 'rgba(200,160,255,0.85)'); glow.addColorStop(1, 'rgba(200,160,255,0)');
    ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(x, y + bob, 66, 0, Math.PI * 2); ctx.fill();
    for (let i = 0; i < 6; i++) {
      const a = time * 1.8 + (i / 6) * Math.PI * 2;
      label(ctx, '✦', x + Math.cos(a) * 40, y + bob + Math.sin(a) * 22, 17, '#e8d8ff');
    }
    ctx.save(); ctx.translate(x, y + bob); ctx.rotate(Math.sin(time * 2.2) * 0.14);
    const eg = ctx.createLinearGradient(0, -30, 0, 30);
    eg.addColorStop(0, '#fdf6ff'); eg.addColorStop(0.55, '#c9a7e8'); eg.addColorStop(1, '#8a6ac8');
    ctx.fillStyle = eg;
    ctx.beginPath(); ctx.ellipse(0, 0, 23, 30, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#5c4488'; ctx.lineWidth = 2.6; ctx.stroke();
    ctx.fillStyle = '#ffd873';
    for (const [dx, dy] of [[-9, -12], [8, -4], [-4, 10], [10, 16]]) {
      ctx.beginPath(); ctx.arc(dx, dy, 4.4, 0, Math.PI * 2); ctx.fill();
    }
    label(ctx, '?', 0, 1, 26, '#3c2a5c');
    ctx.restore();
  }
}

// ---------- landmarks ----------
export function drawLandmarks(ctx, state, time) {
  for (const lm of LANDMARKS) {
    const lit = state.lit.has(lm.id);
    const isTarget = LANDMARKS[state.questIndex]?.id === lm.id && state.mode === 'playing';
    ctx.strokeStyle = isTarget ? 'rgba(255,190,64,0.98)' : 'rgba(255,248,226,0.42)';
    ctx.lineWidth = isTarget ? 5.5 : 3;
    ctx.setLineDash([14, 10]);
    ctx.beginPath(); ctx.arc(lm.x, lm.y + 26, 76 + (isTarget ? Math.sin(time * 3) * 6 : 0), 0, Math.PI * 2); ctx.stroke();
    ctx.setLineDash([]);
    if (lit || isTarget) {
      const r = state.phase === 'night' ? 175 : 135;
      const glow = ctx.createRadialGradient(lm.x, lm.y - 44, 4, lm.x, lm.y - 44, r);
      glow.addColorStop(0, lit ? 'rgba(255,205,90,0.6)' : 'rgba(255,190,64,0.38)');
      glow.addColorStop(1, 'rgba(255,205,90,0)');
      ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(lm.x, lm.y - 44, r, 0, Math.PI * 2); ctx.fill();
    }
    drawLandmarkBody(ctx, lm, time, lit);
    label(ctx, `${lm.icon} ${lmName(lm)}`, lm.x, lm.y + 120, 22, lit ? '#ffe9a8' : '#fff8e2');
    if (isTarget) {
      const bounce = Math.sin(time * 4) * 7;
      ctx.fillStyle = '#ffbe40';
      ctx.beginPath();
      ctx.moveTo(lm.x, lm.y - 172 + bounce); ctx.lineTo(lm.x - 18, lm.y - 204 + bounce); ctx.lineTo(lm.x + 18, lm.y - 204 + bounce);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = INK; ctx.lineWidth = 2.5; ctx.stroke();
    }
  }
}

function drawLandmarkBody(ctx, lm, time, lit) {
  ctx.fillStyle = 'rgba(40,30,20,0.34)';
  ctx.beginPath(); ctx.ellipse(lm.x + 12, lm.y + 54, 90, 21, 0, 0, Math.PI * 2); ctx.fill();
  ctx.save(); ctx.translate(lm.x, lm.y);
  if (lm.id === 'market') {
    for (const [dx, color] of [[-74, '#c8553d'], [0, '#e8a13a'], [74, '#4d8f6a']]) {
      ctx.fillStyle = '#8a6a44'; ctx.fillRect(dx - 35, -6, 70, 48);
      ctx.fillStyle = '#6e5232'; ctx.fillRect(dx - 35, 26, 70, 16);
      for (let i = 0; i < 4; i++) { // produce crates
        ctx.fillStyle = ['#e86a4a', '#f6c453', '#7fc46a', '#c94a6a'][i];
        ctx.beginPath(); ctx.arc(dx - 24 + i * 16, 14 + (i % 2) * 8, 7, 0, Math.PI * 2); ctx.fill();
      }
      ctx.fillStyle = color;
      ctx.beginPath(); ctx.moveTo(dx - 48, -4); ctx.lineTo(dx, -56); ctx.lineTo(dx + 48, -4); ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.88)';
      for (let i = -2; i <= 2; i++) ctx.fillRect(dx + i * 18 - 4.5, -33 + Math.abs(i) * 7.5, 9, 26 - Math.abs(i) * 6.5);
      ctx.fillStyle = '#ffd873'; ctx.beginPath(); ctx.arc(dx, -56, 5, 0, Math.PI * 2); ctx.fill();
    }
    // bunting between stalls
    ctx.strokeStyle = 'rgba(90,64,38,0.8)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(-110, -52); ctx.quadraticCurveTo(0, -26, 110, -52); ctx.stroke();
    for (let i = 0; i <= 8; i++) {
      const f = i / 8, bx = -110 + f * 220, by = -52 + Math.sin(f * Math.PI) * 17;
      ctx.fillStyle = ['#e86a4a', '#f6c453', '#4d8f6a', '#5aa7c7'][i % 4];
      ctx.beginPath(); ctx.moveTo(bx - 7, by); ctx.lineTo(bx + 7, by); ctx.lineTo(bx, by + 15); ctx.closePath(); ctx.fill();
    }
    ctx.fillStyle = '#5d422a'; ctx.fillRect(-4, -122, 8, 76);
    const lg = ctx.createRadialGradient(0, -132, 2, 0, -132, 40);
    lg.addColorStop(0, lit ? 'rgba(255,220,120,0.95)' : 'rgba(255,220,120,0.35)'); lg.addColorStop(1, 'rgba(255,220,120,0)');
    ctx.fillStyle = lg; ctx.beginPath(); ctx.arc(0, -132, 40, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = lit ? '#ffd873' : '#c8b490';
    ctx.beginPath(); ctx.arc(0, -132, 17, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#5d422a'; ctx.lineWidth = 3; ctx.stroke();
  } else if (lm.id === 'windmill') {
    ctx.fillStyle = '#e8dcc0';
    ctx.beginPath(); ctx.moveTo(-42, 54); ctx.lineTo(-25, -94); ctx.lineTo(25, -94); ctx.lineTo(42, 54); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(90,64,38,0.55)'; ctx.lineWidth = 2.4;
    for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.moveTo(-38 + i * 3, 20 - i * 32); ctx.lineTo(38 - i * 3, 20 - i * 32); ctx.stroke(); }
    ctx.fillStyle = '#9c4a3a';
    ctx.beginPath(); ctx.moveTo(-36, -90); ctx.lineTo(0, -136); ctx.lineTo(36, -90); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#6b4a2e'; roundRect(ctx, -13, 12, 26, 42, 10); ctx.fill();
    ctx.fillStyle = '#ffe9a8'; ctx.fillRect(-8, -52, 16, 18);
    ctx.strokeStyle = '#6b4a2e'; ctx.lineWidth = 2; ctx.strokeRect(-8, -52, 16, 18);
    for (const [sx, sy] of [[-58, 40], [52, 44]]) { // grain sacks
      ctx.fillStyle = '#c8a878'; ctx.beginPath(); ctx.ellipse(sx, sy, 17, 13, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#a8875c'; ctx.fillRect(sx - 6, sy - 16, 12, 7);
    }
    ctx.save(); ctx.translate(0, -86); ctx.rotate(time * 0.55);
    for (let i = 0; i < 4; i++) {
      ctx.rotate(Math.PI / 2);
      ctx.fillStyle = '#f4ead2';
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(14, -17); ctx.lineTo(14, -108); ctx.lineTo(-3, -108); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#8a6a44'; ctx.lineWidth = 2.5; ctx.stroke();
      ctx.strokeStyle = 'rgba(138,106,68,0.6)'; ctx.lineWidth = 1.6;
      for (let j = 1; j <= 3; j++) { ctx.beginPath(); ctx.moveTo(1, -j * 27); ctx.lineTo(13, -j * 27 - 4); ctx.stroke(); }
    }
    ctx.restore();
    ctx.fillStyle = '#5d422a'; ctx.beginPath(); ctx.arc(0, -86, 10, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = lit ? '#ffd873' : '#c8b490'; ctx.beginPath(); ctx.arc(0, -86, 5, 0, Math.PI * 2); ctx.fill();
  } else if (lm.id === 'shrine') {
    ctx.fillStyle = '#7c8278'; ctx.fillRect(-80, 32, 160, 20); ctx.fillRect(-60, 10, 120, 22);
    ctx.fillStyle = '#a34a3a';
    ctx.fillRect(-66, -98, 16, 132); ctx.fillRect(50, -98, 16, 132);
    ctx.beginPath(); ctx.moveTo(-96, -94); ctx.quadraticCurveTo(0, -132, 96, -94);
    ctx.lineTo(96, -73); ctx.quadraticCurveTo(0, -108, -96, -73); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#8c3d30'; ctx.fillRect(-72, -60, 144, 13);
    ctx.strokeStyle = '#f4d8a0'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(0, -60); ctx.lineTo(0, -34); ctx.stroke();
    ctx.fillStyle = '#ffd873'; ctx.beginPath(); ctx.arc(0, -28, 7, 0, Math.PI * 2); ctx.fill();
    for (const dx of [-108, 108]) {
      ctx.fillStyle = '#8d9186'; ctx.fillRect(dx - 9, -18, 18, 60);
      ctx.fillStyle = lit ? '#ffd873' : '#c8b490';
      roundRect(ctx, dx - 15, -48, 30, 32, 5); ctx.fill();
      ctx.strokeStyle = '#6f7468'; ctx.lineWidth = 2; ctx.stroke();
      ctx.fillStyle = '#6f7468';
      ctx.beginPath(); ctx.moveTo(dx - 21, -46); ctx.lineTo(dx, -67); ctx.lineTo(dx + 21, -46); ctx.closePath(); ctx.fill();
    }
    ctx.fillStyle = '#4d8f45';
    ctx.beginPath(); ctx.arc(-88, -116, 36, 0, Math.PI * 2); ctx.arc(92, -108, 29, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#6fbc5c';
    ctx.beginPath(); ctx.arc(-98, -128, 20, 0, Math.PI * 2); ctx.arc(84, -120, 16, 0, Math.PI * 2); ctx.fill();
  } else if (lm.id === 'harbor') {
    ctx.fillStyle = '#7a5a3a'; ctx.fillRect(-124, 22, 248, 21);
    for (let x = -116; x < 124; x += 28) { ctx.fillStyle = '#9a7648'; ctx.fillRect(x, 24, 20, 17); }
    const bob = Math.sin(time * 1.6) * 3;
    ctx.save(); ctx.translate(0, bob); ctx.rotate(Math.sin(time * 1.6) * 0.02);
    ctx.fillStyle = '#8a4a34';
    ctx.beginPath(); ctx.moveTo(-90, 46); ctx.lineTo(74, 46); ctx.lineTo(44, 84); ctx.lineTo(-56, 84); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#a85c40'; ctx.fillRect(-90, 40, 164, 9);
    ctx.fillStyle = '#5d422a'; ctx.fillRect(-4, -100, 8, 146);
    ctx.fillStyle = '#f4ead2';
    ctx.beginPath(); ctx.moveTo(6, -96); ctx.quadraticCurveTo(52, -40, 78, 18); ctx.lineTo(6, 18); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#e8a13a';
    ctx.beginPath(); ctx.moveTo(-8, -82); ctx.quadraticCurveTo(-42, -32, -60, 18); ctx.lineTo(-8, 18); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#c8553d';
    ctx.beginPath(); ctx.moveTo(0, -100); ctx.lineTo(40, -90 + Math.sin(time * 5) * 3); ctx.lineTo(0, -78); ctx.closePath(); ctx.fill();
    ctx.fillStyle = lit ? '#ffd873' : '#c8b490';
    ctx.beginPath(); ctx.arc(58, 30, 8, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
    for (const dx of [-108, 108]) {
      ctx.fillStyle = '#8a6a44'; ctx.fillRect(dx - 17, -10, 34, 34);
      ctx.strokeStyle = '#5d422a'; ctx.lineWidth = 2.5; ctx.strokeRect(dx - 17, -10, 34, 34);
      ctx.beginPath(); ctx.moveTo(dx - 17, -10); ctx.lineTo(dx + 17, 24); ctx.moveTo(dx + 17, -10); ctx.lineTo(dx - 17, 24); ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(255,255,255,0.7)'; ctx.lineWidth = 2.6;
    for (let i = 0; i < 4; i++) {
      ctx.beginPath(); ctx.arc(-70 + i * 46, 92 + Math.sin(time * 2 + i) * 3, 17, 0.15, Math.PI - 0.15); ctx.stroke();
    }
  } else if (lm.id === 'observatory') {
    ctx.fillStyle = '#d9d2c0'; roundRect(ctx, -60, -58, 120, 112, 10); ctx.fill();
    ctx.strokeStyle = 'rgba(90,80,60,0.6)'; ctx.lineWidth = 3; ctx.stroke();
    ctx.strokeStyle = 'rgba(90,80,60,0.35)'; ctx.lineWidth = 2;
    for (let i = 1; i < 4; i++) { ctx.beginPath(); ctx.moveTo(-60, -58 + i * 28); ctx.lineTo(60, -58 + i * 28); ctx.stroke(); }
    const dome = ctx.createLinearGradient(-64, -122, 64, -58);
    dome.addColorStop(0, '#7286b8'); dome.addColorStop(1, '#46557f');
    ctx.fillStyle = dome;
    ctx.beginPath(); ctx.arc(0, -58, 66, Math.PI, 0); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#f4ead2';
    for (const [sx, sy] of [[-38, -88], [-14, -106], [30, -96], [46, -76]]) {
      ctx.beginPath(); ctx.arc(sx, sy, 2.6, 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = '#37456b'; ctx.fillRect(-10, -128, 20, 68);
    ctx.save(); ctx.translate(30, -88); ctx.rotate(-0.7);
    ctx.fillStyle = '#c8a85c'; roundRect(ctx, -12, -76, 24, 98, 8); ctx.fill();
    ctx.fillStyle = '#a8873c'; ctx.fillRect(-12, -30, 24, 8); ctx.fillRect(-12, 4, 24, 8);
    ctx.fillStyle = lit ? '#ffe9a8' : '#8fb4cc';
    ctx.beginPath(); ctx.arc(0, -76, 14, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#7a6228'; ctx.lineWidth = 2.6; ctx.stroke();
    ctx.restore();
    ctx.fillStyle = '#ffd873';
    for (const [dx, dy] of [[-36, -16], [28, 2], [-9, 24]]) ctx.fillRect(dx, dy, 16, 20);
    ctx.fillStyle = '#4a3a5c'; roundRect(ctx, -13, 10, 26, 44, 10); ctx.fill();
  } else if (lm.id === 'lighthouse') {
    ctx.fillStyle = '#7c8278';
    ctx.beginPath(); ctx.moveTo(-90, 58); ctx.lineTo(-42, 6); ctx.lineTo(54, 2); ctx.lineTo(96, 58); ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.2)';
    ctx.beginPath(); ctx.moveTo(-42, 6); ctx.lineTo(10, 4); ctx.lineTo(-16, 58); ctx.lineTo(-58, 58); ctx.closePath(); ctx.fill();
    for (let i = 0; i < 5; i++) {
      ctx.fillStyle = i % 2 ? '#c8553d' : '#f4ead2';
      const wTop = 35 - i * 2.4, wBot = 38 - i * 2.4, y = 36 - i * 35;
      ctx.beginPath();
      ctx.moveTo(-wBot, y); ctx.lineTo(-wTop, y - 35); ctx.lineTo(wTop, y - 35); ctx.lineTo(wBot, y);
      ctx.closePath(); ctx.fill();
    }
    ctx.fillStyle = '#37424e'; ctx.fillRect(-31, -162, 62, 11);
    for (let i = 0; i < 6; i++) ctx.fillRect(-28 + i * 11, -176, 4, 15);
    ctx.fillStyle = lit ? '#ffe9a8' : '#b8c8cc';
    roundRect(ctx, -21, -198, 42, 38, 6); ctx.fill();
    ctx.strokeStyle = '#37424e'; ctx.lineWidth = 3; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, -198); ctx.lineTo(0, -160); ctx.stroke();
    ctx.fillStyle = '#37424e';
    ctx.beginPath(); ctx.moveTo(-29, -196); ctx.lineTo(0, -230); ctx.lineTo(29, -196); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ffd873'; ctx.beginPath(); ctx.arc(0, -233, 5, 0, Math.PI * 2); ctx.fill();
    if (lit) {
      ctx.save(); ctx.translate(0, -179); ctx.rotate(Math.sin(time * 0.7) * 0.5);
      const beam = ctx.createLinearGradient(0, 0, 360, 0);
      beam.addColorStop(0, 'rgba(255,233,168,0.55)'); beam.addColorStop(1, 'rgba(255,233,168,0)');
      ctx.fillStyle = beam;
      ctx.beginPath(); ctx.moveTo(0, -9); ctx.lineTo(360, -52); ctx.lineTo(360, 52); ctx.lineTo(0, 9); ctx.closePath(); ctx.fill();
      ctx.restore();
    }
  }
  ctx.restore();
}

// ---------- actors ----------
export function drawCart(ctx, cart, time) {
  const jumpH = cart.jumpH || 0;
  // Ground shadow stays on the earth and shrinks/fades as the cart leaps.
  ctx.save(); ctx.translate(cart.x, cart.y); ctx.rotate(cart.angle);
  const shScale = Math.max(0.55, 1 - jumpH / 260);
  ctx.fillStyle = `rgba(40,30,20,${0.38 * shScale})`;
  ctx.beginPath(); ctx.ellipse(4, 20, 76 * shScale, 19 * shScale, 0, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
  ctx.save(); ctx.translate(cart.x, cart.y + (cart.bounce || 0) * 0.4 - jumpH);
  ctx.rotate(cart.angle + (cart.lean || 0) - (jumpH > 4 ? 0.045 : 0));
  const airScale = 1.0 * (1 + jumpH / 900); // ~18% smaller cart (play-test)
  ctx.scale(airScale, airScale);
  ctx.translate(0, -(cart.bounce || 0));
  // Gait advances with distance travelled (set in main.js), so legs match
  // ground speed at walk, trot and gallop instead of skating.
  const gait = cart.gait !== undefined ? cart.gait * 3.4 : (cart.moving ? time * 11 : 0);
  // Trailer articulation: the horse leads into the turn, the cabin lags
  // behind the hitch, then straightens out — like a real wagon.
  ctx.save(); ctx.translate(-4, 0); ctx.rotate(cart.horseLead || 0); ctx.translate(4, 0);
  // Horse legs with knees + hooves (diagonal pairs).
  for (const [lx, phase, far] of [[30, 0, 1], [58, Math.PI, 1], [30, Math.PI, 0], [58, 0, 0]]) {
    const swing = jumpH > 6 ? (phase === 0 ? 13 : -9) : cart.moving ? Math.sin(gait + phase) * 11 : 0;
    const lift = jumpH > 6 ? 13 : cart.moving ? Math.max(0, Math.cos(gait + phase)) * 6 : 0;
    ctx.strokeStyle = far ? '#5d3d24' : '#7a4f2c'; ctx.lineWidth = 7.5; ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(lx, 6);
    ctx.lineTo(lx + swing * 0.55, 20 - lift);
    ctx.lineTo(lx + swing, 34 - lift * 0.4);
    ctx.stroke();
    ctx.fillStyle = '#33241a';
    ctx.beginPath(); ctx.ellipse(lx + swing + 2, 36 - lift * 0.4, 5.5, 3.6, 0, 0, Math.PI * 2); ctx.fill();
  }
  // Tail.
  ctx.strokeStyle = '#3d2817'; ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.moveTo(12, -12);
  ctx.quadraticCurveTo(-4, 2 + Math.sin(time * 3.2) * 4, -2, 26 + Math.sin(time * 4.1) * 3);
  ctx.stroke();
  // Horse body with shading + saddle blanket.
  const body = ctx.createLinearGradient(0, -24, 0, 16);
  body.addColorStop(0, '#a06a3e'); body.addColorStop(0.55, '#8a5a34'); body.addColorStop(1, '#6e4526');
  ctx.fillStyle = body;
  ctx.beginPath(); ctx.ellipse(44, -4, 37, 20, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(255,225,180,0.35)';
  ctx.beginPath(); ctx.ellipse(40, -14, 26, 8, -0.08, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#b4563e'; roundRect(ctx, 26, -22, 30, 24, 5); ctx.fill();
  ctx.fillStyle = '#f6c453'; ctx.fillRect(26, -6, 30, 4);
  ctx.strokeStyle = '#5d3d24'; ctx.lineWidth = 3; ctx.strokeRect(26, -22, 30, 24);
  // Neck + head: ears, mane, eye, muzzle, bridle.
  const headBob = cart.moving ? Math.sin(gait) * 2.4 : Math.sin(time * 1.6) * 1.2;
  const headLead = cart.headLead || 0; // horse looks into the turn first
  ctx.save(); ctx.translate(74, -14 + headBob); ctx.rotate(0.42 + headLead);
  ctx.fillStyle = '#96683f';
  ctx.beginPath();
  ctx.moveTo(-16, 14); ctx.quadraticCurveTo(-8, -16, 10, -20);
  ctx.lineTo(38, -10); ctx.quadraticCurveTo(48, -4, 44, 5);
  ctx.lineTo(16, 12); ctx.quadraticCurveTo(-6, 18, -16, 14);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#c89a6c'; // muzzle
  ctx.beginPath(); ctx.ellipse(40, 0, 10, 8.5, 0.2, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#4a2e1a';
  ctx.beginPath(); ctx.arc(45, 2, 2.2, 0, Math.PI * 2); ctx.fill(); // nostril
  ctx.beginPath(); ctx.arc(17, -9, 3.6, 0, Math.PI * 2); ctx.fill(); // eye
  ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(18.2, -10.2, 1.3, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#4a2e1a'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(38, 7, 6, 0.4, 2.2); ctx.stroke(); // mouth
  for (const ex of [-2, 8]) { // ears
    ctx.fillStyle = '#7a4f2c';
    ctx.beginPath(); ctx.moveTo(ex, -17); ctx.lineTo(ex + 4, -32); ctx.lineTo(ex + 10, -16); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#d8a7a0';
    ctx.beginPath(); ctx.moveTo(ex + 3, -19); ctx.lineTo(ex + 4.6, -28); ctx.lineTo(ex + 7.6, -18); ctx.closePath(); ctx.fill();
  }
  ctx.fillStyle = '#3d2817'; // mane
  ctx.beginPath();
  ctx.moveTo(-14, 12); ctx.quadraticCurveTo(-16, -18, 4, -24);
  ctx.lineTo(0, -8); ctx.lineTo(-5, -16); ctx.lineTo(-6, 0); ctx.lineTo(-10, -8);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#8c2f2f'; ctx.lineWidth = 3.4; // bridle
  ctx.beginPath(); ctx.moveTo(8, -18); ctx.lineTo(30, 8); ctx.stroke();
  ctx.fillStyle = '#f6c453'; ctx.beginPath(); ctx.arc(20, -3, 3.4, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
  // Harness straps + shafts.
  ctx.strokeStyle = '#4a3220'; ctx.lineWidth = 4.5;
  ctx.beginPath(); ctx.moveTo(66, -16); ctx.lineTo(18, -14); ctx.moveTo(66, 8); ctx.lineTo(18, 14); ctx.stroke();
  ctx.strokeStyle = '#5d422a'; ctx.lineWidth = 5.5;
  ctx.beginPath(); ctx.moveTo(16, -15); ctx.lineTo(-28, -17); ctx.moveTo(16, 15); ctx.lineTo(-28, 17); ctx.stroke();
  ctx.restore(); // end horse group
  ctx.save(); ctx.translate(-4, 0); ctx.rotate(cart.articulation || 0); ctx.translate(4, 0); // cabin lags
  // Wheels with thickness: dark far wheel, lit near wheel, hub, spokes,
  // rim highlight and a contact patch where rubber meets ground.
  const drawWheel = (wx, wy, radius, dark) => {
    ctx.save(); ctx.translate(wx, wy);
    if (jumpH <= 4) {
      ctx.fillStyle = 'rgba(35,26,16,0.42)';
      ctx.beginPath(); ctx.ellipse(3, radius * 0.92, radius * 0.95, radius * 0.3, 0, 0, Math.PI * 2); ctx.fill();
    }
    // Tire with sidewall thickness (offset rim gives the 3D edge).
    ctx.fillStyle = dark ? '#2e2118' : '#3d2c1e';
    ctx.beginPath(); ctx.ellipse(3.5, 2.5, radius, radius, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = dark ? '#4a3826' : '#6e5236'; ctx.lineWidth = radius * 0.34;
    ctx.beginPath(); ctx.ellipse(0, 0, radius * 0.86, radius * 0.86, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = dark ? 'rgba(200,168,120,0.35)' : 'rgba(255,230,180,0.75)';
    ctx.lineWidth = 2.6;
    ctx.beginPath(); ctx.ellipse(0, 0, radius * 0.98, radius * 0.98, 0, Math.PI * 1.05, Math.PI * 1.65); ctx.stroke();
    // Spokes with shading.
    for (let i = 0; i < 8; i++) {
      const a = cart.wheel + (i / 8) * Math.PI * 2;
      ctx.strokeStyle = dark ? '#8a6a44' : '#d8b888'; ctx.lineWidth = 3.6; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(a) * radius * 0.8, Math.sin(a) * radius * 0.8); ctx.stroke();
    }
    // Hub: brass cap over wooden boss.
    ctx.fillStyle = dark ? '#5d422a' : '#8a6a44';
    ctx.beginPath(); ctx.arc(0, 0, radius * 0.3, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#f6c453';
    ctx.beginPath(); ctx.arc(-1.5, -1.5, radius * 0.15, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.8)';
    ctx.beginPath(); ctx.arc(-2.4, -2.4, radius * 0.055, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  };
  // Axle + undercarriage beam beneath the cabin floor.
  ctx.strokeStyle = '#4a3826'; ctx.lineWidth = 7; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-72, 30); ctx.lineTo(-30, 30); ctx.stroke();
  ctx.fillStyle = '#5d422a'; roundRect(ctx, -80, 24, 58, 11, 4); ctx.fill();
  drawWheel(-70, 34, 20, true);    // rear wheel under the cabin, in shade
  // Front steering casters under the shafts: they visibly deflect with
  // the steering input, like a real wagon's front axle.
  for (const dy of [8, 26]) {
    ctx.save(); ctx.translate(-6, dy); ctx.rotate(cart.wheelSteer || 0);
    ctx.strokeStyle = '#4a3826'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(0, -8); ctx.lineTo(0, 4); ctx.stroke();
    ctx.restore();
    ctx.save(); ctx.translate(-6, dy + 8); ctx.rotate((cart.wheelSteer || 0) * 0.9);
    ctx.scale(1, 0.92);
    ctx.strokeStyle = dy < 20 ? '#4a3826' : '#6e5236'; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.ellipse(0, 0, 10.5, 10.5, 0, 0, Math.PI * 2); ctx.stroke();
    for (let i = 0; i < 6; i++) {
      const a = cart.wheel * 1.7 + (i / 6) * Math.PI * 2;
      ctx.strokeStyle = dy < 20 ? '#8a6a44' : '#d8b888'; ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(Math.cos(a) * 8.6, Math.sin(a) * 8.6); ctx.stroke();
    }
    ctx.fillStyle = '#f6c453'; ctx.beginPath(); ctx.arc(0, 0, 2.8, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
  drawWheel(-34, 36, 21, false);   // front wheel under the cabin, lit
  // Decorated cart, 2.5D: extruded cabin with a lit top face, shaded
  // side planks and an arched striped canopy so it reads as volume.
  // Rear face (extrusion offset up-left).
  ctx.fillStyle = '#5d422a'; roundRect(ctx, -92, -38, 62, 60, 9); ctx.fill();
  // Side face with horizontal planks + shading gradient.
  const sideGrad = ctx.createLinearGradient(0, -30, 0, 30);
  sideGrad.addColorStop(0, '#8a6a44'); sideGrad.addColorStop(0.55, '#7a5a3a'); sideGrad.addColorStop(1, '#5d422a');
  ctx.fillStyle = sideGrad; roundRect(ctx, -84, -30, 62, 60, 9); ctx.fill();
  ctx.strokeStyle = 'rgba(58,40,24,0.55)'; ctx.lineWidth = 2;
  for (let py = -18; py <= 22; py += 13) {
    ctx.beginPath(); ctx.moveTo(-82, py); ctx.lineTo(-24, py); ctx.stroke();
  }
  ctx.strokeStyle = '#4a3826'; ctx.lineWidth = 3;
  roundRect(ctx, -84, -30, 62, 60, 9); ctx.stroke();
  // Top face (parallelogram lid catching the light).
  ctx.fillStyle = '#a8825c';
  ctx.beginPath();
  ctx.moveTo(-84, -30); ctx.lineTo(-92, -38); ctx.lineTo(-30, -38); ctx.lineTo(-22, -30);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(74,56,38,0.7)'; ctx.lineWidth = 2; ctx.stroke();
  // Arched canopy: curved ribs + striped canvas with top highlight.
  for (let i = 0; i < 5; i++) {
    const cx0 = -84 + i * 12.4;
    const canopyGrad = ctx.createLinearGradient(cx0, -34, cx0, 4);
    canopyGrad.addColorStop(0, i % 2 ? '#f2b04e' : '#d96a4e');
    canopyGrad.addColorStop(1, i % 2 ? '#c97e24' : '#a03e2a');
    ctx.fillStyle = canopyGrad;
    ctx.beginPath();
    ctx.moveTo(cx0, 2);
    ctx.quadraticCurveTo(cx0 + 3, -30, cx0 + 6.2, -33);
    ctx.quadraticCurveTo(cx0 + 9.4, -30, cx0 + 12.4, 2);
    ctx.closePath(); ctx.fill();
  }
  ctx.strokeStyle = 'rgba(90,58,32,0.65)'; ctx.lineWidth = 2.2;
  for (let i = 0; i <= 5; i++) {
    const cx0 = -84 + i * 12.4;
    ctx.beginPath(); ctx.moveTo(cx0, 2);
    ctx.quadraticCurveTo(cx0 + 3, -30, cx0 + 6.2, -33); ctx.stroke();
  }
  ctx.fillStyle = 'rgba(255,255,255,0.28)';
  ctx.beginPath(); ctx.ellipse(-53, -30, 30, 5.5, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#9a7648'; roundRect(ctx, -80, 6, 24, 20, 3); ctx.fill();
  ctx.strokeStyle = '#5d422a'; ctx.lineWidth = 2; ctx.strokeRect(-80, 6, 24, 20);
  ctx.beginPath(); ctx.moveTo(-80, 6); ctx.lineTo(-56, 26); ctx.moveTo(-56, 6); ctx.lineTo(-80, 26); ctx.stroke();
  ctx.fillStyle = '#8a5f3c';
  ctx.beginPath(); ctx.ellipse(-40, 16, 12, 13, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#4a3826'; ctx.lineWidth = 2.4;
  ctx.beginPath(); ctx.ellipse(-40, 16, 12, 5, 0, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = '#e86a4a'; ctx.beginPath(); ctx.arc(-68, -2, 6, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#7fc46a'; ctx.beginPath(); ctx.arc(-56, -4, 5.4, 0, Math.PI * 2); ctx.fill();
  // flag pole
  ctx.strokeStyle = '#5d422a'; ctx.lineWidth = 3.4;
  ctx.beginPath(); ctx.moveTo(-80, -28); ctx.lineTo(-80, -66); ctx.stroke();
  ctx.fillStyle = '#2e6b5e';
  ctx.beginPath();
  ctx.moveTo(-80, -66); ctx.quadraticCurveTo(-58, -62 + Math.sin(time * 6) * 3, -42, -58);
  ctx.quadraticCurveTo(-60, -50, -80, -48); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#ffd873'; ctx.beginPath(); ctx.arc(-66, -57, 4.6, 0, Math.PI * 2); ctx.fill();
  // hanging lanterns
  for (const [dx, dy] of [[-82, 34], [-26, 34]]) {
    const glow = ctx.createRadialGradient(dx, dy, 1, dx, dy, 30);
    glow.addColorStop(0, 'rgba(255,205,90,0.95)'); glow.addColorStop(1, 'rgba(255,205,90,0)');
    ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(dx, dy, 30, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffd873'; roundRect(ctx, dx - 6.5, dy - 9, 13, 17, 3.5); ctx.fill();
    ctx.strokeStyle = '#4a3826'; ctx.lineWidth = 2; ctx.stroke();
  }
  ctx.restore(); // end cabin group
  ctx.restore();
  if (!cart.ridden && cart.showHint !== false) label(ctx, t('cartHint'), cart.x, cart.y - 92, 20, '#ffe9a8');
}


// Rowboat with a pair of oars; the courier rows when aboard (drawn by main
// via state.boat.rowPhase). Hull sits IN the water with a wake and ripples.
export function drawBoat(ctx, boat, time, state) {
  const bob = Math.sin(time * 2.1 + boat.x * 0.01) * 2.6;
  ctx.save(); ctx.translate(boat.x, boat.y + bob); ctx.rotate(boat.angle);
  // wake + hull shadow in the water
  ctx.fillStyle = 'rgba(18,52,70,0.4)';
  ctx.beginPath(); ctx.ellipse(-6, 16, 62, 17, 0, 0, Math.PI * 2); ctx.fill();
  if (boat.speed > 24) {
    ctx.strokeStyle = 'rgba(235,248,255,0.55)'; ctx.lineWidth = 3; ctx.lineCap = 'round';
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(-48, side * 10);
      ctx.quadraticCurveTo(-86, side * 24, -118 - boat.speed * 0.14, side * 34);
      ctx.stroke();
    }
  }
  ctx.strokeStyle = 'rgba(220,242,250,0.5)'; ctx.lineWidth = 2.4;
  ctx.beginPath(); ctx.ellipse(0, 8, 58 + Math.sin(time * 2.6) * 4, 19, 0, 0.15, Math.PI - 0.15); ctx.stroke();
  // hull: pointed bow (right), flat stern, planked sides, gunwale rim
  const hull = ctx.createLinearGradient(0, -24, 0, 24);
  hull.addColorStop(0, '#a8743f'); hull.addColorStop(0.55, '#8a5c30'); hull.addColorStop(1, '#68431f');
  ctx.fillStyle = hull;
  ctx.beginPath();
  ctx.moveTo(-52, -17); ctx.quadraticCurveTo(18, -27, 62, 0);
  ctx.quadraticCurveTo(18, 27, -52, 17); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#4a3016'; ctx.lineWidth = 3.4; ctx.stroke();
  ctx.fillStyle = '#6e4a26';
  ctx.beginPath();
  ctx.moveTo(-44, -11); ctx.quadraticCurveTo(14, -19, 48, 0);
  ctx.quadraticCurveTo(14, 19, -44, 11); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(50,32,14,0.65)'; ctx.lineWidth = 2;
  for (const fy of [-8, 0, 8]) {
    ctx.beginPath(); ctx.moveTo(-42, fy); ctx.quadraticCurveTo(10, fy * 1.5, 44, fy * 0.3); ctx.stroke();
  }
  // benches + lantern at the bow + cargo sack
  ctx.fillStyle = '#c09a6c'; roundRect(ctx, -34, -13, 13, 26, 3); ctx.fill();
  roundRect(ctx, -4, -14, 13, 28, 3); ctx.fill();
  ctx.strokeStyle = '#5d422a'; ctx.lineWidth = 2;
  ctx.strokeRect(-34, -13, 13, 26); ctx.strokeRect(-4, -14, 13, 28);
  ctx.fillStyle = '#b8a888';
  ctx.beginPath(); ctx.ellipse(-44, 0, 9, 11, 0.2, 0, Math.PI * 2); ctx.fill();
  const glow = ctx.createRadialGradient(52, 0, 2, 52, 0, 40);
  glow.addColorStop(0, 'rgba(255,205,90,0.9)'); glow.addColorStop(1, 'rgba(255,205,90,0)');
  ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(52, 0, 40, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#ffd873'; roundRect(ctx, 46, -7, 12, 14, 3); ctx.fill();
  ctx.strokeStyle = '#4a3826'; ctx.strokeRect(46, -7, 12, 14);
  // Oars: a pair, dipping and sweeping with the rowing phase. When nobody
  // is aboard they rest shipped along the gunwales.
  const rowing = boat.ridden && boat.speed > 8;
  const ph = boat.rowPhase || 0;
  for (const side of [-1, 1]) {
    const sweep = rowing ? Math.sin(ph) * 0.55 : 0.12;
    const dip = rowing ? Math.max(0, Math.cos(ph)) : 0.25;
    ctx.save(); ctx.translate(2, side * 13); ctx.rotate(side * (0.5 + sweep * 0.6));
    ctx.strokeStyle = '#7a5636'; ctx.lineWidth = 5; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-16, 0); ctx.lineTo(0, side * (30 + dip * 14)); ctx.stroke();
    ctx.fillStyle = '#a8743f';
    ctx.save(); ctx.translate(0, side * (38 + dip * 14)); ctx.rotate(side * 0.25);
    ctx.beginPath(); ctx.ellipse(0, 0, 6, 15, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#5d3d1e'; ctx.lineWidth = 2; ctx.stroke();
    ctx.restore(); ctx.restore();
  }
  ctx.restore();
}

export function drawCourier(ctx, p, time, state) {
  const jumpH = p.jumpH || 0;
  ctx.save();
  ctx.translate(p.x, p.y); ctx.scale(0.82, 0.82); ctx.translate(-p.x, -p.y);
  const rowLean = p.rowing ? Math.sin(p.rowPhase || 0) * 7 : 0;
  const bob = jumpH > 2 ? 0 : p.rowing ? Math.abs(Math.cos(p.rowPhase || 0)) * 3
    : p.moving ? Math.abs(Math.sin(time * 10.5)) * 4.5 : Math.sin(time * 2) * 1.3;
  const mood = state ? state.mood : 'calm'; // calm | scared | happy | determined
  const shadowSquash = (p.moving ? 1 - Math.abs(Math.sin(time * 10.5)) * 0.18 : 1) * Math.max(0.5, 1 - jumpH / 220);
  ctx.fillStyle = 'rgba(30,40,25,0.38)';
  ctx.beginPath(); ctx.ellipse(p.x + 4, p.y + 27, 26 * shadowSquash, 8.5 * shadowSquash, 0, 0, Math.PI * 2); ctx.fill();
  const wickScale = state ? Math.max(0.12, state.wick / state.wickMax) : 1;
  const glowR = (state && state.phase === 'night' ? 105 : 68) * (0.35 + wickScale * 0.75);
  const glow = ctx.createRadialGradient(p.x + 22, p.y - 16 - bob, 2, p.x + 22, p.y - 16 - bob, glowR);
  glow.addColorStop(0, `rgba(255,205,90,${0.72 * wickScale})`); glow.addColorStop(1, 'rgba(255,205,90,0)');
  ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(p.x + 22, p.y - 16 - bob, glowR, 0, Math.PI * 2); ctx.fill();
  if (state && state.blessingUntil > state.elapsed) {
    ctx.strokeStyle = 'rgba(190,235,255,0.75)'; ctx.lineWidth = 2.6;
    ctx.setLineDash([7, 7]);
    ctx.beginPath(); ctx.arc(p.x, p.y - 22 - bob, 46 + Math.sin(time * 3) * 3, 0, Math.PI * 2); ctx.stroke();
    ctx.setLineDash([]);
    label(ctx, '♥', p.x - 34, p.y - 66 - bob, 19, '#ffffff');
  }

  ctx.save(); ctx.translate(p.x + rowLean * p.facing, p.y - bob - jumpH); ctx.scale(p.facing, 1); ctx.rotate(p.rowing ? Math.sin(p.rowPhase || 0) * 0.09 : 0);
  const stride = p.rowing ? 5 : jumpH > 2 ? 9 : p.moving ? Math.sin(time * 10.5) * 11 : 0; // legs tuck mid-leap
  const armSwing = p.rowing ? Math.sin(p.rowPhase || 0) * 17
    : p.moving ? Math.sin(time * 10.5) * 8 : Math.sin(time * 2) * 1.6;
  // Legs + boots.
  for (const [lx, s] of [[-4, stride], [6, -stride]]) {
    ctx.strokeStyle = '#3c4a3a'; ctx.lineWidth = 8.5; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(lx, 8); ctx.lineTo(lx + s * 0.55, 18); ctx.lineTo(lx + s, 28); ctx.stroke();
    ctx.fillStyle = '#4a3220';
    ctx.beginPath(); ctx.ellipse(lx + s + 3, 29.5, 7, 4, 0, 0, Math.PI * 2); ctx.fill();
  }
  // Cloak with trim + flowing tail.
  const cloak = ctx.createLinearGradient(0, -40, 0, 24);
  cloak.addColorStop(0, '#35806d'); cloak.addColorStop(1, '#1f5245');
  ctx.fillStyle = cloak;
  ctx.beginPath();
  ctx.moveTo(-16, 22);
  ctx.quadraticCurveTo(-24 - stride * 0.35, -6, -12, -30);
  ctx.quadraticCurveTo(0, -42, 14, -32);
  ctx.quadraticCurveTo(21, -10, 15, 22);
  ctx.quadraticCurveTo(0, 29, -16, 22);
  ctx.closePath(); ctx.fill();
  // Side shading + rim light so the cloak reads as a volume, not a flat cut-out.
  ctx.fillStyle = 'rgba(10,30,26,0.34)';
  ctx.beginPath();
  ctx.moveTo(2, -40); ctx.quadraticCurveTo(14, -32, 15, 22);
  ctx.quadraticCurveTo(8, 26, 2, 25); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(190,240,215,0.55)'; ctx.lineWidth = 2.2;
  ctx.beginPath(); ctx.moveTo(-13, -28); ctx.quadraticCurveTo(-20 - stride * 0.3, -4, -15, 19); ctx.stroke();
  ctx.strokeStyle = '#f6c453'; ctx.lineWidth = 2.6;
  ctx.beginPath(); ctx.moveTo(-15, 19); ctx.quadraticCurveTo(0, 26, 14, 19); ctx.stroke();
  ctx.fillStyle = '#3f9682';
  ctx.beginPath(); ctx.moveTo(-8, -36); ctx.quadraticCurveTo(10, -42, 15, -24);
  ctx.quadraticCurveTo(6, -14, -4, -18); ctx.quadraticCurveTo(-12, -26, -8, -36); ctx.closePath(); ctx.fill();
  // Belt + satchel with letters.
  ctx.fillStyle = '#5d422a'; ctx.fillRect(-13, 2, 27, 6);
  ctx.fillStyle = '#f6c453'; ctx.fillRect(2, 3, 7, 4.4);
  ctx.fillStyle = '#b4763a'; roundRect(ctx, -24, -6, 19, 22, 4.5); ctx.fill();
  ctx.strokeStyle = '#7a4f24'; ctx.lineWidth = 2; ctx.stroke();
  ctx.fillStyle = '#f6ead0'; ctx.save(); ctx.translate(-14.5, -8); ctx.rotate(-0.16); ctx.fillRect(-7, -5, 14, 10); ctx.restore();
  ctx.fillStyle = '#c8553d'; ctx.beginPath(); ctx.arc(-14.5, -8, 2.6, 0, Math.PI * 2); ctx.fill();
  // Scarf flowing.
  ctx.fillStyle = '#e8a13a'; ctx.fillRect(-12, -36, 26, 9);
  ctx.beginPath();
  ctx.moveTo(-12, -30);
  ctx.quadraticCurveTo(-30 - stride * 0.5, -20 + Math.sin(time * 4) * 3, -34 - stride * 0.6, -6);
  ctx.quadraticCurveTo(-22, -8, -13, -14);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#c97e24'; ctx.fillRect(-12, -30, 26, 3);
  // Back arm swinging (or holding sword).
  ctx.strokeStyle = '#2e6b5e'; ctx.lineWidth = 8.5; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-9, -20); ctx.lineTo(-17 - armSwing * 0.6, -2); ctx.stroke();
  ctx.fillStyle = '#f2c79b'; ctx.beginPath(); ctx.arc(-17 - armSwing * 0.6, 0, 4.6, 0, Math.PI * 2); ctx.fill();
  if (state && state.itemsOwned.sword) {
    ctx.save(); ctx.translate(-17 - armSwing * 0.6, 0); ctx.rotate(2.5);
    ctx.fillStyle = '#dfe6ea';
    ctx.beginPath(); ctx.moveTo(-3, 0); ctx.lineTo(0, -34); ctx.lineTo(3, 0); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#f6c453'; ctx.fillRect(-7, 0, 14, 4);
    ctx.fillStyle = '#5d422a'; ctx.fillRect(-2.4, 4, 4.8, 9);
    ctx.restore();
  }
  // Head: face, hair, hood, expression by mood.
  ctx.fillStyle = '#f2c79b'; ctx.beginPath(); ctx.arc(3, -46, 14, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#f7d3ab'; ctx.beginPath(); ctx.arc(-3, -40, 4.6, 0, Math.PI * 2); ctx.fill(); // cheek
  ctx.fillStyle = 'rgba(240,140,130,0.55)';
  ctx.beginPath(); ctx.arc(12, -40, 3.6, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#4a3220'; // hair fringe
  ctx.beginPath(); ctx.arc(2, -52, 13.4, Math.PI * 1.02, Math.PI * 1.98); ctx.lineTo(13, -48);
  ctx.quadraticCurveTo(6, -54, 0, -48); ctx.quadraticCurveTo(-6, -54, -11, -47); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#27594e'; // hood
  ctx.beginPath(); ctx.arc(0, -50, 16.5, Math.PI * 0.92, Math.PI * 2.08);
  ctx.lineTo(16, -38); ctx.quadraticCurveTo(8, -44, 2, -42); ctx.quadraticCurveTo(-6, -44, -14, -38);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#f6c453'; ctx.beginPath(); ctx.arc(0, -66, 3.6, 0, Math.PI * 2); ctx.fill();
  // Hood-brim shadow across the upper face.
  ctx.fillStyle = 'rgba(70,45,25,0.28)';
  ctx.beginPath(); ctx.ellipse(4, -51, 11.5, 4.6, 0.06, 0, Math.PI * 2); ctx.fill();
  const blink = (time % 3.7) > 3.55;
  ctx.fillStyle = '#2b1d12';
  if (mood === 'scared') {
    ctx.beginPath(); ctx.arc(9, -46, 3.1, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(10, -47, 1.2, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#4a3220'; ctx.lineWidth = 2.2;
    ctx.beginPath(); ctx.moveTo(4, -53); ctx.lineTo(13, -55); ctx.stroke(); // raised brow
    ctx.fillStyle = '#8c4a3a';
    ctx.beginPath(); ctx.ellipse(10, -36.5, 3, 3.8, 0, 0, Math.PI * 2); ctx.fill(); // O mouth
  } else if (mood === 'happy') {
    ctx.strokeStyle = '#2b1d12'; ctx.lineWidth = 2.4; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.arc(9, -45, 3.6, Math.PI * 1.1, Math.PI * 1.9); ctx.stroke(); // happy eye arc
    ctx.beginPath(); ctx.arc(8, -39, 5, 0.25, Math.PI - 0.6); ctx.stroke(); // big smile
  } else if (mood === 'determined') {
    ctx.beginPath(); ctx.arc(9, -45.5, 2.4, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#4a3220'; ctx.lineWidth = 2.6;
    ctx.beginPath(); ctx.moveTo(3.5, -52); ctx.lineTo(13, -49.5); ctx.stroke(); // angled brow
    ctx.strokeStyle = '#8c4a3a'; ctx.lineWidth = 2.2;
    ctx.beginPath(); ctx.moveTo(6, -37); ctx.lineTo(13, -37.6); ctx.stroke();
  } else {
    if (blink) {
      ctx.strokeStyle = '#2b1d12'; ctx.lineWidth = 2.2;
      ctx.beginPath(); ctx.moveTo(5.5, -45.5); ctx.lineTo(12, -45.5); ctx.stroke();
    } else {
      ctx.beginPath(); ctx.arc(9, -45.5, 2.5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(9.9, -46.4, 0.95, 0, Math.PI * 2); ctx.fill();
    }
    ctx.strokeStyle = '#b4763a'; ctx.lineWidth = 2.1;
    ctx.beginPath(); ctx.arc(8.5, -39.5, 4.2, 0.35, 2.3); ctx.stroke();
  }
  // Front arm + lantern (flame follows wick) / torch.
  const handY = -9 + Math.sin(time * 3.1) * 2;
  ctx.strokeStyle = '#2e6b5e'; ctx.lineWidth = 8.5;
  ctx.beginPath(); ctx.moveTo(11, -20); ctx.lineTo(25, handY); ctx.stroke();
  ctx.fillStyle = '#f2c79b'; ctx.beginPath(); ctx.arc(25, handY, 4.6, 0, Math.PI * 2); ctx.fill();
  if (state && state.torchFlare > 0) {
    ctx.strokeStyle = '#6e4526'; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(25, handY); ctx.lineTo(34, handY - 26); ctx.stroke();
    const fg = ctx.createRadialGradient(36, handY - 36, 2, 36, handY - 36, 74);
    fg.addColorStop(0, 'rgba(255,170,60,0.95)'); fg.addColorStop(1, 'rgba(255,120,40,0)');
    ctx.fillStyle = fg; ctx.beginPath(); ctx.arc(36, handY - 36, 74, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ff9a3c';
    ctx.beginPath(); ctx.moveTo(36, handY - 58); ctx.quadraticCurveTo(50, handY - 34, 36, handY - 22);
    ctx.quadraticCurveTo(22, handY - 34, 36, handY - 58); ctx.fill();
    ctx.fillStyle = '#ffe9a8';
    ctx.beginPath(); ctx.moveTo(36, handY - 46); ctx.quadraticCurveTo(43, handY - 33, 36, handY - 25);
    ctx.quadraticCurveTo(29, handY - 33, 36, handY - 46); ctx.fill();
  } else {
    ctx.strokeStyle = '#5d422a'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(25, handY); ctx.lineTo(25, handY + 8); ctx.stroke();
    ctx.fillStyle = '#37424e'; ctx.fillRect(17, handY + 6, 16, 5);
    const flame = 0.35 + wickScale * 0.85 + Math.sin(time * 9) * 0.08;
    ctx.fillStyle = wickScale > 0.13 ? '#ffd873' : '#8a94a0';
    roundRect(ctx, 16.5, handY + 11, 17, 21, 4); ctx.fill();
    ctx.strokeStyle = '#5d422a'; ctx.lineWidth = 2.5; ctx.stroke();
    if (wickScale > 0.13) {
      ctx.fillStyle = '#fff3c4';
      ctx.beginPath();
      ctx.moveTo(25, handY + 13 + (1 - flame) * 7);
      ctx.quadraticCurveTo(30, handY + 22, 25, handY + 29);
      ctx.quadraticCurveTo(20, handY + 22, 25, handY + 13 + (1 - flame) * 7);
      ctx.fill();
    }
  }
  ctx.restore();
  ctx.restore();
  label(ctx, t('wren'), p.x, p.y - 74 - bob - jumpH, 19, '#ffffff');
}

export function drawVillager(ctx, v, time, elder = false) {
  ctx.save();
  ctx.translate(v.x, v.y); ctx.scale(1.04, 1.04); ctx.translate(-v.x, -v.y);
  const bob = Math.abs(Math.sin(time * 6.4 + v.phase)) * 3;
  ctx.fillStyle = 'rgba(30,40,25,0.32)';
  ctx.beginPath(); ctx.ellipse(v.x, v.y + 19, 18, 6.5, 0, 0, Math.PI * 2); ctx.fill();
  const robe = ctx.createLinearGradient(v.x, v.y - 30, v.x, v.y + 18);
  robe.addColorStop(0, v.color); robe.addColorStop(1, '#00000055');
  ctx.fillStyle = v.color;
  ctx.beginPath();
  ctx.moveTo(v.x - 13, v.y + 17 - bob);
  ctx.quadraticCurveTo(v.x - 15, v.y - 22 - bob, v.x, v.y - 29 - bob);
  ctx.quadraticCurveTo(v.x + 15, v.y - 22 - bob, v.x + 13, v.y + 17 - bob);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(0,0,0,0.18)';
  ctx.beginPath(); ctx.moveTo(v.x, v.y - 29 - bob); ctx.quadraticCurveTo(v.x + 15, v.y - 22 - bob, v.x + 13, v.y + 17 - bob);
  ctx.lineTo(v.x + 3, v.y + 17 - bob); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#f6c453'; ctx.fillRect(v.x - 11, v.y - 2 - bob, 22, 4);
  ctx.strokeStyle = v.color; ctx.lineWidth = 7; ctx.lineCap = 'round';
  const swing = Math.sin(time * 6.4 + v.phase) * 5;
  ctx.beginPath(); ctx.moveTo(v.x - 10, v.y - 16 - bob); ctx.lineTo(v.x - 16, v.y - 2 - bob + swing); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(v.x + 10, v.y - 16 - bob); ctx.lineTo(v.x + 16, v.y - 2 - bob - swing); ctx.stroke();
  ctx.fillStyle = '#f2c79b';
  ctx.beginPath(); ctx.arc(v.x - 16, v.y - bob + swing, 3.8, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(v.x + 16, v.y - bob - swing, 3.8, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(v.x, v.y - 36 - bob, 11, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#2b1d12';
  ctx.beginPath(); ctx.arc(v.x - 3.6, v.y - 37 - bob, 1.7, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(v.x + 3.6, v.y - 37 - bob, 1.7, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#b4763a'; ctx.lineWidth = 1.8;
  ctx.beginPath(); ctx.arc(v.x, v.y - 32.5 - bob, 3.6, 0.3, Math.PI - 0.3); ctx.stroke();
  if (elder) {
    ctx.fillStyle = '#e8e2cc'; // beard
    ctx.beginPath(); ctx.moveTo(v.x - 8, v.y - 33 - bob);
    ctx.quadraticCurveTo(v.x, v.y - 12 - bob, v.x + 8, v.y - 33 - bob);
    ctx.quadraticCurveTo(v.x, v.y - 27 - bob, v.x - 8, v.y - 33 - bob); ctx.fill();
    ctx.strokeStyle = '#6e4526'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(v.x + 18, v.y - 44 - bob); ctx.lineTo(v.x + 20, v.y + 18); ctx.stroke();
    ctx.fillStyle = '#ffd873'; ctx.beginPath(); ctx.arc(v.x + 18, v.y - 48 - bob, 5.4, 0, Math.PI * 2); ctx.fill();
  }
  ctx.fillStyle = 'rgba(70,45,25,0.3)'; // hat shadow on face
  ctx.beginPath(); ctx.ellipse(v.x, v.y - 41 - bob, 10, 4, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = v.hat;
  ctx.beginPath(); ctx.ellipse(v.x, v.y - 45 - bob, 16, 5.4, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillRect(v.x - 8.5, v.y - 58 - bob, 17, 13);
  ctx.fillStyle = '#f6c453'; ctx.fillRect(v.x - 8.5, v.y - 48 - bob, 17, 3.6);
  ctx.restore();
}

export function drawWolf(ctx, wolf, time) {
  ctx.save();
  ctx.translate(wolf.x, wolf.y); ctx.scale(0.88, 0.88); ctx.translate(-wolf.x, -wolf.y);
  const run = wolf.state === 'chase';
  const bob = run ? Math.abs(Math.sin(time * 13)) * 4 : 0;
  ctx.save(); ctx.translate(wolf.x, wolf.y - bob); ctx.scale(wolf.facing, 1);
  ctx.fillStyle = 'rgba(20,26,20,0.4)';
  ctx.beginPath(); ctx.ellipse(0, 24 + bob, 40, 9, 0, 0, Math.PI * 2); ctx.fill();
  for (const [lx, phase, far] of [[-22, 0, 1], [24, Math.PI, 1], [-22, Math.PI, 0], [24, 0, 0]]) {
    const swing = run ? Math.sin(time * 13 + phase) * 14 : 0;
    const lift = run ? Math.max(0, Math.cos(time * 13 + phase)) * 7 : 0;
    ctx.strokeStyle = far ? '#2c3036' : '#454b53'; ctx.lineWidth = far ? 7 : 8.5; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(lx, 6);
    ctx.lineTo(lx + swing * 0.55, 17 - lift);
    ctx.lineTo(lx + swing, 27 - lift * 0.5); ctx.stroke();
    // paw + claws
    ctx.fillStyle = far ? '#22262c' : '#33383f';
    ctx.beginPath(); ctx.ellipse(lx + swing + 3, 28.5 - lift * 0.5, 6, 3.6, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#cfd6da'; ctx.lineWidth = 1.8;
    for (let c = 0; c < 3; c++) {
      ctx.beginPath();
      ctx.moveTo(lx + swing + 7, 26.5 - lift * 0.5 + c * 2.4);
      ctx.lineTo(lx + swing + 11.5, 27.5 - lift * 0.5 + c * 2.4);
      ctx.stroke();
    }
  }
  // Bushy tail, three tapering segments swaying.
  for (let i = 0; i < 3; i++) {
    ctx.strokeStyle = ['#3a4048', '#31363e', '#262b32'][i];
    ctx.lineWidth = 13 - i * 3; ctx.lineCap = 'round';
    const sway = Math.sin(time * 5 + i * 0.8) * (4 + i * 3);
    ctx.beginPath();
    ctx.moveTo(-34 - i * 11, -9 + i * 3);
    ctx.quadraticCurveTo(-48 - i * 11, -14 + sway, -56 - i * 10, -2 + sway + i * 4);
    ctx.stroke();
  }
  const fur = ctx.createLinearGradient(0, -26, 0, 14);
  fur.addColorStop(0, '#5a6068'); fur.addColorStop(1, '#33383f');
  ctx.fillStyle = fur;
  ctx.beginPath(); ctx.ellipse(0, -6, 42, 21, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#454b53'; // hackles
  ctx.beginPath();
  for (let i = 0; i < 7; i++) {
    const hx = -30 + i * 11;
    ctx.moveTo(hx, -22); ctx.lineTo(hx + 5, -34 - (i % 2) * 4); ctx.lineTo(hx + 11, -21);
  }
  ctx.fill();
  ctx.fillStyle = '#6a7078'; ctx.beginPath(); ctx.ellipse(2, 4, 30, 11, 0, 0, Math.PI * 2); ctx.fill();
  // Volumetric shading: lit back, dark flank, chest ruff.
  ctx.fillStyle = 'rgba(220,228,235,0.28)';
  ctx.beginPath(); ctx.ellipse(-4, -17, 32, 8, -0.06, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(12,16,20,0.34)';
  ctx.beginPath(); ctx.ellipse(4, 8, 34, 10, 0, 0, Math.PI); ctx.fill();
  ctx.fillStyle = '#565d66';
  ctx.beginPath();
  for (let i = 0; i < 5; i++) {
    const rx = 26 + i * 4;
    ctx.moveTo(rx, -14 + i * 6); ctx.lineTo(rx + 13, -8 + i * 6); ctx.lineTo(rx, -2 + i * 6);
  }
  ctx.fill();
  // Rib / fur strokes.
  ctx.strokeStyle = 'rgba(24,28,34,0.5)'; ctx.lineWidth = 2;
  for (let i = 0; i < 6; i++) {
    ctx.beginPath();
    ctx.moveTo(-26 + i * 10, -12); ctx.quadraticCurveTo(-22 + i * 10, 0, -26 + i * 10, 9);
    ctx.stroke();
  }
  // Head: ears, glowing eyes, snout, fangs.
  ctx.save(); ctx.translate(42, -16);
  ctx.fillStyle = '#4a5058';
  ctx.beginPath(); ctx.ellipse(0, 0, 19, 15, 0.15, 0, Math.PI * 2); ctx.fill();
  for (const ex of [-9, 3]) {
    ctx.fillStyle = '#33383f';
    ctx.beginPath(); ctx.moveTo(ex, -11); ctx.lineTo(ex + 3, -27); ctx.lineTo(ex + 10, -10); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#c98a8a';
    ctx.beginPath(); ctx.moveTo(ex + 3, -13); ctx.lineTo(ex + 4.4, -22); ctx.lineTo(ex + 7.4, -12); ctx.closePath(); ctx.fill();
  }
  ctx.fillStyle = '#5a6068';
  ctx.beginPath(); ctx.moveTo(8, -4); ctx.lineTo(34, 3); ctx.lineTo(30, 12); ctx.lineTo(6, 10); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#1c1f24'; ctx.beginPath(); ctx.ellipse(33, 4, 5, 4.2, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#ffffff';
  for (const fx of [14, 22, 29]) {
    ctx.beginPath(); ctx.moveTo(fx, 10); ctx.lineTo(fx + 3.4, 10); ctx.lineTo(fx + 1.6, 17); ctx.closePath(); ctx.fill();
  }
  // Snapping lower jaw with tongue and lower fangs.
  const jawOpen = run ? 4 + Math.max(0, Math.sin(time * 6.5)) * 7 : 2.5;
  ctx.fillStyle = '#454b53';
  ctx.beginPath();
  ctx.moveTo(4, 11); ctx.lineTo(30, 12 + jawOpen); ctx.lineTo(26, 17 + jawOpen); ctx.lineTo(4, 16);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#c96a7a';
  ctx.beginPath(); ctx.ellipse(20, 13.5 + jawOpen * 0.8, 9, 3, 0.12, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#ffffff';
  for (const fx of [16, 24]) {
    ctx.beginPath(); ctx.moveTo(fx, 13 + jawOpen); ctx.lineTo(fx + 3, 13 + jawOpen);
    ctx.lineTo(fx + 1.4, 7.5 + jawOpen); ctx.closePath(); ctx.fill();
  }
  // Brow ridge shadow for menace.
  ctx.fillStyle = 'rgba(16,20,24,0.45)';
  ctx.beginPath(); ctx.ellipse(8, -11, 10, 4.4, 0.25, 0, Math.PI * 2); ctx.fill();
  const eyeGlow = ctx.createRadialGradient(7, -5, 1, 7, -5, 13);
  eyeGlow.addColorStop(0, 'rgba(255,80,60,0.95)'); eyeGlow.addColorStop(1, 'rgba(255,80,60,0)');
  ctx.fillStyle = eyeGlow; ctx.beginPath(); ctx.arc(7, -5, 13, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#ff5040'; ctx.beginPath(); ctx.arc(7, -5, 3.2, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
  ctx.restore();
  ctx.restore();
  if (wolf.state === 'warn') label(ctx, '!', wolf.x, wolf.y - 58 + Math.sin(time * 8) * 4, 34, '#ff6a5a');
}

export function drawBandit(ctx, b, time) {
  ctx.save();
  ctx.translate(b.x, b.y); ctx.scale(1.06, 0.95); ctx.translate(-b.x, -b.y);
  const bob = Math.sin(time * 3.4) * 2;
  ctx.fillStyle = 'rgba(30,30,25,0.4)';
  ctx.beginPath(); ctx.ellipse(b.x, b.y + 24, 24, 8, 0, 0, Math.PI * 2); ctx.fill();
  ctx.save(); ctx.translate(b.x, b.y - bob); ctx.scale(b.facing, 1);
  ctx.strokeStyle = '#33302e'; ctx.lineWidth = 9; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-5, 8); ctx.lineTo(-9, 26); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(7, 8); ctx.lineTo(12, 26); ctx.stroke();
  ctx.fillStyle = '#4a3a30';
  ctx.beginPath(); ctx.ellipse(-11, 28, 7.5, 4, 0, 0, Math.PI * 2); ctx.ellipse(14, 28, 7.5, 4, 0, 0, Math.PI * 2); ctx.fill();
  const coat = ctx.createLinearGradient(0, -34, 0, 22);
  coat.addColorStop(0, '#5c4a3a'); coat.addColorStop(1, '#3a2e24');
  ctx.fillStyle = coat;
  ctx.beginPath();
  ctx.moveTo(-17, 22); ctx.quadraticCurveTo(-20, -20, -8, -32);
  ctx.quadraticCurveTo(10, -38, 17, -18); ctx.quadraticCurveTo(20, 6, 14, 22);
  ctx.quadraticCurveTo(0, 28, -17, 22); ctx.closePath(); ctx.fill();
  // Coat side shading + torn hem for volume.
  ctx.fillStyle = 'rgba(14,10,8,0.36)';
  ctx.beginPath();
  ctx.moveTo(2, -34); ctx.quadraticCurveTo(17, -18, 14, 22);
  ctx.lineTo(4, 24); ctx.quadraticCurveTo(8, -8, 2, -34); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(255,220,170,0.4)'; ctx.lineWidth = 2.2;
  ctx.beginPath(); ctx.moveTo(-15, -24); ctx.quadraticCurveTo(-19, 0, -16, 20); ctx.stroke();
  ctx.fillStyle = '#2e2a26'; ctx.fillRect(-14, 0, 29, 7);
  ctx.fillStyle = '#f6c453'; ctx.fillRect(0, 1, 8, 5);
  // Belt pouches.
  ctx.fillStyle = '#7a5a3a'; roundRect(ctx, -13, 7, 10, 11, 3); ctx.fill();
  ctx.strokeStyle = '#4a3826'; ctx.lineWidth = 1.8; ctx.stroke();
  ctx.fillStyle = '#5d422a'; roundRect(ctx, 8, 7, 9, 10, 3); ctx.fill();
  ctx.fillStyle = '#c9a86a'; ctx.beginPath(); ctx.arc(-15, 13, 8, 0, Math.PI * 2); ctx.fill(); // coin sack
  ctx.fillStyle = '#f6c453'; label(ctx, '$', -15, 14, 12, '#7a5a1a');
  // Arms: one raised fist (ready to throw), one on hip.
  ctx.strokeStyle = '#4a3a30'; ctx.lineWidth = 9;
  const waveY = -40 + Math.sin(time * 5) * 3.5;
  ctx.beginPath(); ctx.moveTo(12, -18); ctx.quadraticCurveTo(28, -26, 30, waveY); ctx.stroke();
  ctx.fillStyle = '#e0aa7e'; ctx.beginPath(); ctx.arc(30, waveY - 2, 6.4, 0, Math.PI * 2); ctx.fill();
  // Curved dagger waved overhead: blade, edge highlight, guard, grip.
  ctx.save(); ctx.translate(30, waveY - 4); ctx.rotate(-0.5 + Math.sin(time * 5) * 0.22);
  ctx.fillStyle = '#5d422a'; ctx.fillRect(-2.6, -2, 5.2, 13);
  ctx.fillStyle = '#f6c453'; ctx.fillRect(-8, -5, 16, 4.4);
  const blade = ctx.createLinearGradient(0, -5, 0, -42);
  blade.addColorStop(0, '#aeb9c2'); blade.addColorStop(0.5, '#e8eef2'); blade.addColorStop(1, '#c8d2da');
  ctx.fillStyle = blade;
  ctx.beginPath();
  ctx.moveTo(-3.6, -5); ctx.quadraticCurveTo(-4.4, -28, 3.5, -44);
  ctx.quadraticCurveTo(4.6, -26, 3.6, -5); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = 1.8;
  ctx.beginPath(); ctx.moveTo(1.6, -8); ctx.quadraticCurveTo(2.6, -26, 3.5, -42); ctx.stroke();
  ctx.restore();
  ctx.strokeStyle = '#4a3a30';
  ctx.beginPath(); ctx.moveTo(-12, -16); ctx.quadraticCurveTo(-24, -6, -16, 4); ctx.stroke();
  // Head: mask, scar, grin, bandana.
  ctx.fillStyle = '#e0aa7e'; ctx.beginPath(); ctx.arc(2, -44, 14.5, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#2e2a26'; ctx.fillRect(-11, -50, 27, 9); // mask band
  ctx.fillStyle = '#ffffff';
  ctx.beginPath(); ctx.ellipse(-3, -45.5, 3.4, 2.6, 0, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(8, -45.5, 3.4, 2.6, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#2b1d12';
  ctx.beginPath(); ctx.arc(-2, -45.5, 1.7, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(9, -45.5, 1.7, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#8c5a4a'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(13, -40); ctx.lineTo(16, -34); ctx.stroke(); // scar
  ctx.fillStyle = '#ffffff';
  ctx.beginPath(); ctx.moveTo(-2, -35); ctx.quadraticCurveTo(5, -30, 13, -35);
  ctx.quadraticCurveTo(5, -33.4, -2, -35); ctx.fill(); // grin teeth
  ctx.fillStyle = '#8c2f2f'; // bandana
  ctx.beginPath(); ctx.arc(1, -52, 15.5, Math.PI * 0.95, Math.PI * 2.05); ctx.lineTo(15, -48); ctx.lineTo(-13, -48); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(-13, -52); ctx.quadraticCurveTo(-26, -44 + Math.sin(time * 4) * 3, -24, -32);
  ctx.quadraticCurveTo(-16, -38, -12, -44); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#f6c453'; ctx.beginPath(); ctx.arc(1, -58, 3.4, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
  ctx.restore();
  label(ctx, ZH ? '强盗' : 'Robber', b.x, b.y - 80 - bob, 19, '#ffb3a0');
}

export function drawDragon(ctx, d, time) {
  // d: {x,y,scale,facing,wingPhase,carrying}
  ctx.save(); ctx.translate(d.x, d.y); ctx.scale(d.facing * d.scale, d.scale);
  const flap = Math.sin(d.wingPhase) * 0.55;
  // Far wing.
  ctx.save(); ctx.translate(-6, -16); ctx.rotate(-0.85 - flap * 0.5);
  ctx.fillStyle = 'rgba(70,110,140,0.85)';
  ctx.beginPath();
  ctx.moveTo(0, 0); ctx.quadraticCurveTo(-70, -66, -138, -58);
  ctx.quadraticCurveTo(-104, -30, -112, -6); ctx.quadraticCurveTo(-76, -22, -66, 4);
  ctx.quadraticCurveTo(-36, -12, 0, 6); ctx.closePath(); ctx.fill();
  ctx.restore();
  // Tail with spade tip.
  ctx.strokeStyle = '#2e7a6b'; ctx.lineWidth = 15; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-62, 4);
  ctx.quadraticCurveTo(-128, 16 + Math.sin(time * 2.6) * 10, -176, -8 + Math.sin(time * 3.1) * 14);
  ctx.stroke();
  ctx.fillStyle = '#f6c453';
  ctx.save(); ctx.translate(-182, -10 + Math.sin(time * 3.1) * 14); ctx.rotate(0.5);
  ctx.beginPath(); ctx.moveTo(0, -16); ctx.lineTo(13, 8); ctx.lineTo(-13, 8); ctx.closePath(); ctx.fill();
  ctx.restore();
  // Body with belly scales.
  const body = ctx.createLinearGradient(0, -34, 0, 30);
  body.addColorStop(0, '#3fa08a'); body.addColorStop(0.6, '#2e7a6b'); body.addColorStop(1, '#1f5c50');
  ctx.fillStyle = body;
  ctx.beginPath(); ctx.ellipse(0, 0, 78, 31, -0.06, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#f2e2b8';
  ctx.beginPath(); ctx.ellipse(10, 17, 46, 11, -0.05, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(160,130,80,0.65)'; ctx.lineWidth = 2.4;
  for (let i = 0; i < 7; i++) {
    ctx.beginPath(); ctx.arc(-38 + i * 16, 13, 9, 0.15, Math.PI - 0.15); ctx.stroke();
  }
  // Back spines.
  ctx.fillStyle = '#f6c453';
  for (let i = 0; i < 8; i++) {
    const sx = -58 + i * 16, sy = -27 + Math.abs(i - 3.5) * 2.2;
    ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(sx + 7, sy - 17); ctx.lineTo(sx + 14, sy + 2); ctx.closePath(); ctx.fill();
  }
  // Scale pattern across the flank.
  ctx.strokeStyle = 'rgba(18,64,54,0.5)'; ctx.lineWidth = 2.2;
  for (let row = 0; row < 3; row++) {
    for (let i = 0; i < 9; i++) {
      ctx.beginPath();
      ctx.arc(-56 + i * 15 + (row % 2) * 7, -14 + row * 13, 8.5, 0.2, Math.PI - 0.2);
      ctx.stroke();
    }
  }
  ctx.fillStyle = 'rgba(200,255,230,0.22)';
  ctx.beginPath(); ctx.ellipse(-6, -20, 52, 10, -0.05, 0, Math.PI * 2); ctx.fill();
  // Far legs in shade (depth), then near legs + claws.
  for (const [lx, front] of [[34, 1], [-48, 0]]) {
    ctx.strokeStyle = '#1a4a3e'; ctx.lineWidth = 11;
    ctx.beginPath(); ctx.moveTo(lx, 18); ctx.lineTo(lx + (front ? 6 : -5), 42); ctx.stroke();
  }
  for (const [lx, front] of [[44, 1], [-38, 0]]) {
    ctx.strokeStyle = '#256355'; ctx.lineWidth = 13;
    ctx.beginPath(); ctx.moveTo(lx, 20); ctx.lineTo(lx + (front ? 8 : -6), 48); ctx.stroke();
    ctx.fillStyle = '#f4ead2';
    for (let c = -1; c <= 1; c++) {
      ctx.beginPath();
      ctx.moveTo(lx + (front ? 8 : -6) + c * 7 - 3, 50);
      ctx.lineTo(lx + (front ? 8 : -6) + c * 7, 63);
      ctx.lineTo(lx + (front ? 8 : -6) + c * 7 + 3, 50);
      ctx.closePath(); ctx.fill();
    }
  }
  // Neck + head: horns, whiskers, eye, nostril smoke.
  ctx.strokeStyle = '#2e7a6b'; ctx.lineWidth = 30;
  ctx.beginPath(); ctx.moveTo(62, -10); ctx.quadraticCurveTo(96, -30, 116, -42); ctx.stroke();
  ctx.save(); ctx.translate(128, -46); ctx.rotate(0.12);
  ctx.fillStyle = '#35917c';
  ctx.beginPath(); ctx.ellipse(0, 0, 34, 21, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#f2e2b8';
  ctx.beginPath(); ctx.ellipse(14, 9, 22, 10, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#ffffff';
  for (const fx of [2, 14, 26]) {
    ctx.beginPath(); ctx.moveTo(fx, 13); ctx.lineTo(fx + 5, 13); ctx.lineTo(fx + 2.4, 23); ctx.closePath(); ctx.fill();
  }
  // Lower jaw + tongue, opening as it calls.
  const jaw = 3 + Math.max(0, Math.sin(time * 2.2)) * 5;
  ctx.fillStyle = '#2a7a66';
  ctx.beginPath();
  ctx.moveTo(-6, 14); ctx.lineTo(30, 15 + jaw); ctx.lineTo(24, 21 + jaw); ctx.lineTo(-4, 19);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#d96a7a';
  ctx.beginPath(); ctx.ellipse(16, 16 + jaw * 0.8, 13, 3.6, 0.08, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#1c2b26'; ctx.beginPath(); ctx.arc(30, -3, 3.4, 0, Math.PI * 2); ctx.fill();
  for (let i = 0; i < 2; i++) {
    const prog = (time * 0.5 + i / 2) % 1;
    ctx.fillStyle = `rgba(240,240,235,${0.55 * (1 - prog)})`;
    ctx.beginPath(); ctx.arc(36 + prog * 30, -6 - prog * 16, 4 + prog * 8, 0, Math.PI * 2); ctx.fill();
  }
  const eyeGlow = ctx.createRadialGradient(6, -8, 1, 6, -8, 15);
  eyeGlow.addColorStop(0, 'rgba(255,210,90,0.95)'); eyeGlow.addColorStop(1, 'rgba(255,210,90,0)');
  ctx.fillStyle = eyeGlow; ctx.beginPath(); ctx.arc(6, -8, 15, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#f6c453'; ctx.beginPath(); ctx.arc(6, -8, 5.6, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#1c2b26'; ctx.beginPath(); ctx.ellipse(6, -8, 2, 4.6, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#f6c453'; ctx.lineWidth = 5; ctx.lineCap = 'round'; // horns
  ctx.beginPath(); ctx.moveTo(-14, -14); ctx.quadraticCurveTo(-34, -30, -30, -48); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(2, -18); ctx.quadraticCurveTo(-8, -38, 0, -52); ctx.stroke();
  ctx.strokeStyle = '#f2e2b8'; ctx.lineWidth = 3; // whiskers
  ctx.beginPath(); ctx.moveTo(26, 4); ctx.quadraticCurveTo(52, 10 + Math.sin(time * 4) * 4, 66, 0); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(24, 10); ctx.quadraticCurveTo(46, 22, 60, 18 + Math.cos(time * 4) * 4); ctx.stroke();
  ctx.fillStyle = '#e86a4a'; // crest
  ctx.beginPath(); ctx.moveTo(-20, -12); ctx.lineTo(-30, -34); ctx.lineTo(-8, -22); ctx.lineTo(-12, -40); ctx.lineTo(4, -22);
  ctx.closePath(); ctx.fill();
  ctx.restore();
  // Near wing (big, membrane + finger bones).
  ctx.save(); ctx.translate(6, -22); ctx.rotate(-0.72 - flap * 0.55);
  const wing = ctx.createLinearGradient(0, 0, -150, -90);
  wing.addColorStop(0, 'rgba(90,160,170,0.95)'); wing.addColorStop(1, 'rgba(60,120,150,0.8)');
  ctx.fillStyle = wing;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(-72, -84, -158, -78);
  ctx.quadraticCurveTo(-122, -44, -130, -12);
  ctx.quadraticCurveTo(-92, -32, -78, 2);
  ctx.quadraticCurveTo(-42, -16, 0, 8);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(30,80,80,0.75)'; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(-72, -84, -158, -78); ctx.stroke();
  for (const [tx, ty] of [[-130, -12], [-78, 2], [-104, -40]]) {
    ctx.lineWidth = 2.6;
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(tx * 0.55, ty - 26, tx, ty); ctx.stroke();
  }
  ctx.restore();
  ctx.restore();
}

// ---------- HUD ----------
function panel(ctx, x, y, w, h, r = 16) {
  ctx.fillStyle = 'rgba(22,36,27,0.88)';
  roundRect(ctx, x, y, w, h, r); ctx.fill();
  ctx.strokeStyle = 'rgba(255,190,64,0.75)'; ctx.lineWidth = 2; ctx.stroke();
}
function bar(ctx, x, y, w, h, frac, color) {
  ctx.fillStyle = 'rgba(255,248,226,0.22)';
  roundRect(ctx, x, y, w, h, h / 2); ctx.fill();
  if (frac > 0.01) {
    ctx.fillStyle = color;
    roundRect(ctx, x, y, Math.max(h, w * Math.min(1, frac)), h, h / 2); ctx.fill();
  }
}

export function drawHud(ctx, state, w, h) {
  const target = LANDMARKS[state.questIndex];
  panel(ctx, 16, 16, 384, 150); // left strip holds the sun/moon badge
  label(ctx, t('route'), 132, 42, 17, '#ffbe40', 'left');
  if (target) {
    label(ctx, `${state.questIndex + 1} / ${LANDMARKS.length}  ${target.icon} ${lmName(target)}`, 132, 70, 21, '#fff8e2', 'left');
    wrapText(ctx, lmTask(target), 132, 95, 252, 19, '#e8e2cc');
    const dist = Math.round(Math.hypot(state.player.x - target.x, state.player.y - target.y));
    label(ctx, `➤ ${dist} m`, 384, 42, 16, '#ffe9a8', 'right');
  } else label(ctx, t('routeDone'), 132, 74, 24, '#ffe9a8', 'left');
  LANDMARKS.forEach((lm, i) => {
    ctx.fillStyle = state.lit.has(lm.id) ? '#ffbe40' : 'rgba(255,248,226,0.28)';
    ctx.beginPath(); ctx.arc(141 + i * 30, 141, 8.5, 0, Math.PI * 2); ctx.fill();
    label(ctx, lm.icon, 141 + i * 30, 142, 11, state.lit.has(lm.id) ? INK : '#fff8e2');
  });
  const active = state.commissions.find((c) => c.state === 'active');
  if (active) label(ctx, `✉ ${ZH ? active.hintZh : active.hint}`, 322, 141, 13.5, '#bfe8a8', 'left', 600);

  // Top-centre: clock, phase, weather, wind, shards, score.
  panel(ctx, w / 2 - 252, 14, 560, 56, 28);
  const mins = Math.max(0, Math.floor(state.timeLeft / 60));
  const secs = Math.max(0, Math.floor(state.timeLeft % 60));
  const skyKind = skyBodyAt(state.cycleT).kind;
  const phaseIcon = skyKind === 'moon' ? '☾' : skyKind === 'sun' ? '☀' : '◐';
  label(ctx, `◷ ${mins}:${String(secs).padStart(2, '0')}`, w / 2 - 234, 42, 20, state.timeLeft < 60 ? '#ff9a7a' : '#fff8e2', 'left');
  label(ctx, `${phaseIcon} ${t(state.phase)}`, w / 2 - 128, 42, 18, '#ffe9a8', 'left');
  const weatherIcon = state.weather === 'clear' ? (skyKind === 'moon' ? '☾' : '☀')
    : { rain: '☂', storm: '⚡' }[state.weather];
  label(ctx, `${weatherIcon} ${t(state.weather)}`, w / 2 - 26, 42, 18, '#cfe8f5', 'left');
  // wind arrow
  ctx.save(); ctx.translate(w / 2 + 84, 42); ctx.rotate(state.wind.angle);
  ctx.strokeStyle = '#bfe8ff'; ctx.lineWidth = 3; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-13, 0); ctx.lineTo(11, 0); ctx.stroke();
  ctx.fillStyle = '#bfe8ff';
  ctx.beginPath(); ctx.moveTo(18, 0); ctx.lineTo(8, -6); ctx.lineTo(8, 6); ctx.closePath(); ctx.fill();
  ctx.restore();
  label(ctx, t('wind'), w / 2 + 108, 42, 16, '#bfe8ff', 'left');
  label(ctx, `◆ ${state.shards}`, w / 2 + 152, 42, 19, '#ffb35c', 'left');
  label(ctx, `${t('score')} ${state.score}`, w / 2 + 292, 42, 19, '#ffe9a8', 'right');

  // Bottom-left: mode, terrain speed, stamina, wick, items.
  panel(ctx, 16, h - 148, 300, 132);
  label(ctx, state.mounted ? `♞ ${t('riding')}` : state.inBoat ? `⛵ ${t('boatLabel')}` : `➤ ${t('onFoot')}`, 32, h - 124, 18, '#fff8e2', 'left');
  label(ctx, state.terrainLabel, 300, h - 124, 15.5, '#bfe8a8', 'right', 600);
  bar(ctx, 32, h - 108, 268, 11, state.stamina, '#8fd46a');
  label(ctx, `✦ ${t('wick')} ${Math.ceil(state.wick)}/${state.wickMax}`, 32, h - 84, 15.5,
    state.wick <= 0 ? '#ff8a7a' : '#ffe9a8', 'left', 600);
  bar(ctx, 150, h - 90, 150, 11, state.wick / state.wickMax, state.wick < 25 ? '#ff8a5a' : '#ffbe40');
  const items = [
    ['torch', t('torch'), state.itemsOwned.torch],
    ['blessing', t('blessing'), state.blessingUntil > state.elapsed],
    ['sword', t('sword'), state.itemsOwned.sword],
  ];
  items.forEach(([kind, name, owned], i) => {
    const x = 32 + i * 94;
    ctx.fillStyle = owned ? 'rgba(255,190,64,0.28)' : 'rgba(255,248,226,0.1)';
    roundRect(ctx, x, h - 68, 86, 44, 10); ctx.fill();
    ctx.strokeStyle = owned ? '#ffbe40' : 'rgba(255,248,226,0.3)'; ctx.lineWidth = 1.8; ctx.stroke();
    drawItemIcon(ctx, kind, x + 43, h - 54, owned);
    label(ctx, name, x + 43, h - 33, 12.5, owned ? '#ffe9a8' : '#9aa89a', 'center', 600);
  });
  if (state.blessingUntil > state.elapsed) {
    label(ctx, `${Math.ceil(state.blessingUntil - state.elapsed)}s`, 32 + 94 + 43, h - 76, 13, '#bfe8ff');
  }

  // Controls strip.
  ctx.fillStyle = 'rgba(22,36,27,0.8)';
  roundRect(ctx, w / 2 - 330, h - 50, 860, 38, 19); ctx.fill();
  label(ctx, t('controls'), w / 2 + 100, h - 30, 15.5, '#e8e2cc');

  if (state.toast && state.toastUntil > state.elapsed) {
    const tw = Math.min(860, 110 + state.toast.length * (ZH ? 21 : 11));
    panel(ctx, w / 2 - tw / 2, 84, tw, 54);
    label(ctx, state.toast, w / 2, 112, 20.5, '#ffe9a8');
  }
  drawMinimap(ctx, state, w);
  drawCompassArrow(ctx, state, w, h);
}

function drawItemIcon(ctx, kind, x, y, owned) {
  ctx.save(); ctx.translate(x, y);
  ctx.globalAlpha = owned ? 1 : 0.45;
  if (kind === 'torch') {
    ctx.strokeStyle = '#a8763e'; ctx.lineWidth = 4.4; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-3, 11); ctx.lineTo(1, -2); ctx.stroke();
    ctx.fillStyle = '#ff9a3c';
    ctx.beginPath(); ctx.moveTo(2, -15); ctx.quadraticCurveTo(11, -4, 2, 2); ctx.quadraticCurveTo(-7, -4, 2, -15); ctx.fill();
    ctx.fillStyle = '#ffe9a8';
    ctx.beginPath(); ctx.moveTo(2, -8); ctx.quadraticCurveTo(6.4, -3, 2, 0); ctx.quadraticCurveTo(-2.4, -3, 2, -8); ctx.fill();
  } else if (kind === 'blessing') {
    ctx.fillStyle = '#bfe8ff';
    ctx.beginPath();
    ctx.moveTo(0, 11); ctx.quadraticCurveTo(-13, 0, -10, -7);
    ctx.quadraticCurveTo(-6, -13, 0, -7); ctx.quadraticCurveTo(6, -13, 10, -7);
    ctx.quadraticCurveTo(13, 0, 0, 11); ctx.fill();
    ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(-3.4, -5, 2.6, 0, Math.PI * 2); ctx.fill();
  } else {
    ctx.save(); ctx.rotate(0.7);
    ctx.fillStyle = '#dfe6ea';
    ctx.beginPath(); ctx.moveTo(-3, 6); ctx.lineTo(0, -15); ctx.lineTo(3, 6); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#f6c453'; ctx.fillRect(-7.5, 6, 15, 3.6);
    ctx.fillStyle = '#7a4f24'; ctx.fillRect(-2.2, 9.6, 4.4, 7);
    ctx.restore();
  }
  ctx.restore();
}
function wrapText(ctx, text, x, y, maxWidth, lineHeight, color) {
  ctx.font = `400 16.5px ${FONT}`;
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillStyle = color;
  if (ZH) {
    let line = '', yy = y;
    for (const ch of text) {
      if (ctx.measureText(line + ch).width > maxWidth && line) { ctx.fillText(line, x, yy); line = ch; yy += lineHeight; }
      else line += ch;
    }
    if (line) ctx.fillText(line, x, yy);
    return;
  }
  const words = text.split(' ');
  let line = '', yy = y;
  for (const word of words) {
    if (ctx.measureText(`${line} ${word}`).width > maxWidth && line) {
      ctx.fillText(line, x, yy); line = word; yy += lineHeight;
    } else line = line ? `${line} ${word}` : word;
  }
  if (line) ctx.fillText(line, x, yy);
}

function mapTransform(x, y, w, h) {
  const scale = Math.min(w / WORLD.width, h / WORLD.height);
  return { scale, ox: x + (w - WORLD.width * scale) / 2, oy: y + (h - WORLD.height * scale) / 2 };
}

function drawMapContents(ctx, state, x, y, w, h, detailed) {
  const { scale, ox, oy } = mapTransform(x, y, w, h);
  const px = (wx) => ox + wx * scale;
  const py = (wy) => oy + wy * scale;
  const grad = ctx.createLinearGradient(px(0), py(0), px(WORLD.width), py(WORLD.height));
  grad.addColorStop(0, '#7cab58'); grad.addColorStop(1, '#b9c47a');
  ctx.fillStyle = grad;
  ctx.fillRect(px(0), py(0), WORLD.width * scale, WORLD.height * scale);
  for (const z of FOREST_ZONES) {
    ctx.fillStyle = 'rgba(38,74,42,0.75)';
    ctx.beginPath(); ctx.ellipse(px(z.x), py(z.y), z.rx * scale, z.ry * scale, 0.2, 0, Math.PI * 2); ctx.fill();
  }
  // Water system on the map: smoothed channels in one blue, flared
  // mouths overlapping the pond so every junction reads continuous.
  const smoothLine = (line, width, style) => {
    const pts = line.map(([rx, ry]) => [px(rx), py(ry)]);
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length - 1; i++) {
      const mx = (pts[i][0] + pts[i + 1][0]) / 2, my = (pts[i][1] + pts[i + 1][1]) / 2;
      ctx.quadraticCurveTo(pts[i][0], pts[i][1], mx, my);
    }
    ctx.lineTo(pts[pts.length - 1][0], pts[pts.length - 1][1]);
    ctx.lineWidth = width; ctx.strokeStyle = style;
    ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.stroke();
  };
  ctx.fillStyle = '#4a90ad';
  ctx.beginPath(); ctx.ellipse(px(LAKE.x), py(LAKE.y), LAKE.rx * scale, LAKE.ry * scale, 0, 0, Math.PI * 2); ctx.fill();
  smoothLine(RIVER, Math.max(3, 118 * scale), '#4a90ad');
  smoothLine(NEW_RIVER_WEST, Math.max(3, 104 * scale), '#4a90ad');
  smoothLine(EAST_STREAM, Math.max(2, 58 * scale), '#4a90ad');
  smoothLine(EAST_RIVER, Math.max(3, 100 * scale), '#4a90ad');
  for (const [jx, jy, jr] of [[1120, 1940, 92], [1930, 1930, 84], [2118, 1992, 80]]) {
    ctx.fillStyle = '#4a90ad';
    ctx.beginPath(); ctx.arc(px(jx), py(jy), jr * scale, 0, Math.PI * 2); ctx.fill();
  }
  ctx.fillStyle = 'rgba(29,90,118,0.85)';
  ctx.beginPath(); ctx.ellipse(px(LAKE.x), py(LAKE.y), LAKE.rx * 0.55 * scale, LAKE.ry * 0.55 * scale, 0, 0, Math.PI * 2); ctx.fill();
  polyline(ctx, [[RAMP.ax, RAMP.ay], [RAMP.bx, RAMP.by]].map(([rx, ry]) => [px(rx), py(ry)]), Math.max(2.4, 90 * scale), '#d9bc8a');
  // courtyard market + dock/boat markers
  ctx.fillStyle = 'rgba(214,192,144,0.95)';
  ctx.beginPath(); ctx.ellipse(px(COURTYARD.x), py(COURTYARD.y), COURTYARD.rx * scale, COURTYARD.ry * scale, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#8a6a44'; ctx.lineWidth = 1.8; ctx.stroke();
  if (detailed) label(ctx, ZH ? '庭院集市' : 'Courtyard market', px(COURTYARD.x) - COURTYARD.rx * scale - 34, py(COURTYARD.y) + 26, 14, '#fff8e2');
  if (state.boat) {
    label(ctx, '⛵', px(state.boat.x), py(state.boat.y), detailed ? 21 : 14, '#ffffff');
    if (detailed) label(ctx, ZH ? '小船' : 'Boat', px(state.boat.x) + 30, py(state.boat.y) + 16, 13.5, '#dff2fa');
  }
  for (const z of WIND_ZONES) {
    ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.lineWidth = detailed ? 2.4 : 1.6;
    ctx.setLineDash([5, 5]);
    ctx.beginPath(); ctx.ellipse(px(z.x), py(z.y), z.rx * scale, z.ry * scale, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.setLineDash([]);
    if (detailed) label(ctx, '≋', px(z.x), py(z.y), 18, '#ffffff');
  }
  for (const road of ROADS) polyline(ctx, road.map(([rx, ry]) => [px(rx), py(ry)]), Math.max(2.4, 58 * scale), '#d9bc8a');
  polyline(ctx, ROUTE.map(([rx, ry]) => [px(rx), py(ry)]), detailed ? 4.4 : 2.6, '#ffbe40', [7, 6]);
  for (const village of VILLAGES) {
    ctx.fillStyle = '#b4563e';
    ctx.beginPath(); ctx.arc(px(village.x), py(village.y), detailed ? 7 : 4, 0, Math.PI * 2); ctx.fill();
    if (detailed && village.name === 'Mill Hamlet') label(ctx, ZH ? village.nameZh : village.name, px(village.x), py(village.y) + 20, 14.5, '#fff8e2');
  }
  LANDMARKS.forEach((lm, i) => {
    const lit = state.lit.has(lm.id);
    const isTarget = i === state.questIndex;
    ctx.fillStyle = lit ? '#ffbe40' : isTarget ? '#ff8a3c' : '#fff8e2';
    ctx.beginPath(); ctx.arc(px(lm.x), py(lm.y), detailed ? 15 : 8.5, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = INK; ctx.lineWidth = 2; ctx.stroke();
    label(ctx, lm.icon, px(lm.x), py(lm.y) + 1, detailed ? 16 : 10.5, INK);
    if (detailed) label(ctx, lmName(lm), px(lm.x), py(lm.y) - 29, 16.5, '#fff8e2');
  });
  for (const item of state.items) {
    if (item.taken) continue;
    label(ctx, item.icon, px(item.x), py(item.y), detailed ? 19 : 13, '#ffffff');
  }
  state.commissions.forEach((c) => {
    const pos = c.state === 'available' ? c.giver : c.state === 'active' ? c.target : null;
    if (pos) label(ctx, c.state === 'available' ? '!' : '★', px(pos[0]), py(pos[1]) - (detailed ? 16 : 10),
      detailed ? 21 : 14, c.state === 'available' ? '#ffbe40' : '#7fd46a');
  });
  if (state.egg && !state.egg.taken) {
    label(ctx, '?', px(state.egg.x), py(state.egg.y), detailed ? 24 : 16, '#e8d8ff');
  }
  ctx.fillStyle = '#8a5f3c';
  ctx.beginPath(); ctx.arc(px(state.cart.x), py(state.cart.y), detailed ? 8 : 5, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath(); ctx.arc(px(state.player.x), py(state.player.y), detailed ? 10 : 6.5, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#2e6b5e'; ctx.lineWidth = 3.5; ctx.stroke();
  if (detailed) label(ctx, t('you'), px(state.player.x), py(state.player.y) + 25, 14, '#ffffff');
}

export function drawMinimap(ctx, state, w) {
  const mw = 272, mh = 206, x = w - mw - 16, y = 16;
  panel(ctx, x - 8, y - 8, mw + 16, mh + 44);
  label(ctx, t('mapTitle'), x + mw / 2, y + mh + 18, 15, '#ffe9a8');
  ctx.save();
  roundRect(ctx, x, y, mw, mh, 10); ctx.clip();
  drawMapContents(ctx, state, x, y, mw, mh, false);
  ctx.restore();
}

export function drawFullMap(ctx, state, w, h) {
  ctx.fillStyle = 'rgba(16,26,19,0.74)';
  ctx.fillRect(0, 0, w, h);
  const mh = Math.min(h - 196, 624), mw = mh * (WORLD.width / WORLD.height);
  const x = (w - mw) / 2, y = (h - mh) / 2 + 20;
  ctx.fillStyle = PAPER;
  roundRect(ctx, x - 26, y - 76, mw + 52, mh + 122, 22); ctx.fill();
  ctx.strokeStyle = '#8a6a44'; ctx.lineWidth = 4; ctx.stroke();
  label(ctx, t('fullMapTitle'), w / 2, y - 44, 30, INK);
  ctx.save();
  roundRect(ctx, x, y, mw, mh, 14); ctx.clip();
  drawMapContents(ctx, state, x, y, mw, mh, true);
  ctx.restore();
  ctx.strokeStyle = '#8a6a44'; ctx.lineWidth = 3;
  roundRect(ctx, x, y, mw, mh, 14); ctx.stroke();
  label(ctx, t('fullMapHint'), w / 2, y + mh + 30, 17.5, INK);
}

function drawCompassArrow(ctx, state, w, h) {
  const target = LANDMARKS[state.questIndex];
  if (!target || state.mode !== 'playing') return;
  const angle = Math.atan2(target.y - state.player.y, target.x - state.player.x);
  const cx = w - 80, cy = h - 150;
  ctx.fillStyle = 'rgba(22,36,27,0.88)';
  ctx.beginPath(); ctx.arc(cx, cy, 45, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(255,190,64,0.85)'; ctx.lineWidth = 2; ctx.stroke();
  label(ctx, 'N', cx, cy - 31, 15, '#ffe9a8');
  ctx.save(); ctx.translate(cx, cy); ctx.rotate(angle);
  ctx.fillStyle = '#ffbe40';
  ctx.beginPath(); ctx.moveTo(29, 0); ctx.lineTo(-14, -11); ctx.lineTo(-6, 0); ctx.lineTo(-14, 11); ctx.closePath(); ctx.fill();
  ctx.restore();
  label(ctx, lmShort(target), cx, cy + 62, 15.5, '#fff8e2');
}

// ---------- atmosphere overlays ----------
// The sun and moon live FIXED in the top-left corner (screen space, in
// the HUD panel's celestial badge) and hand over strictly in sequence:
// the sun sets completely before the moon rises, the moon sets before
// the sun returns — they are never on screen together. skyBodyAt is the
// single source of truth (kind is 'sun', 'moon', or null in the brief
// twilight handover), so co-appearance is impossible by construction.
export function skyBodyAt(cycleT) {
  const ct = ((cycleT % 240) + 240) % 240;
  const smooth = (a, b, x) => { const f = Math.max(0, Math.min(1, (x - a) / (b - a))); return f * f * (3 - 2 * f); };
  if (ct >= 2 && ct < 146) { // sun: dawn rise 2-22, dusk set 128-146
    const rise = Math.min(smooth(2, 22, ct), 1 - smooth(128, 146, ct));
    const warm = Math.max(1 - smooth(2, 42, ct), smooth(112, 146, ct)); // orange near horizon
    return { kind: 'sun', rise, warm };
  }
  if (ct >= 152 && ct < 238) { // moon: rise 152-170, set 222-238
    const rise = Math.min(smooth(152, 170, ct), 1 - smooth(222, 238, ct));
    return { kind: 'moon', rise, warm: 0 };
  }
  return { kind: null, rise: 0, warm: 0 }; // twilight handover: neither
}
export const SKY_ANCHOR = { x: 72, y: 82 };
export function drawSkyBody(ctx, state, w, h, time) {
  const body = skyBodyAt(state.cycleT);
  if (!body.kind || body.rise <= 0.01) return;
  const cloudy = state.weather !== 'clear';
  const dim = cloudy ? 0.32 : 1;
  const { x: ax, y: ay } = SKY_ANCHOR;
  const y = ay + (1 - body.rise) * 46; // rises into / sinks out of the badge
  const scale = 0.8 + body.rise * 0.2;
  ctx.save();
  // Badge socket behind the body so it reads as part of the HUD.
  ctx.fillStyle = 'rgba(16,28,22,0.55)';
  ctx.beginPath(); ctx.arc(ax, ay, 47, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = body.kind === 'sun' ? 'rgba(255,190,64,0.65)' : 'rgba(200,220,255,0.6)';
  ctx.lineWidth = 2; ctx.stroke();
  ctx.beginPath(); ctx.arc(ax, ay, 47, 0, Math.PI * 2); ctx.clip();
  ctx.globalAlpha = Math.min(1, body.rise * 1.6) * dim;
  if (body.kind === 'sun') {
    const halo = ctx.createRadialGradient(ax, y, 4, ax, y, 86);
    halo.addColorStop(0, body.warm > 0.45 ? 'rgba(255,140,70,0.85)' : 'rgba(255,216,115,0.8)');
    halo.addColorStop(1, 'rgba(255,190,90,0)');
    ctx.fillStyle = halo; ctx.beginPath(); ctx.arc(ax, y, 86, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = body.warm > 0.45 ? 'rgba(255,150,80,0.9)' : 'rgba(255,220,130,0.9)';
    ctx.lineWidth = 3.6; ctx.lineCap = 'round';
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + time * 0.1;
      const r1 = (34 + Math.sin(time * 2.4 + i) * 2.6) * scale, r2 = r1 + 14 * scale;
      ctx.beginPath();
      ctx.moveTo(ax + Math.cos(a) * r1, y + Math.sin(a) * r1);
      ctx.lineTo(ax + Math.cos(a) * r2, y + Math.sin(a) * r2);
      ctx.stroke();
    }
    ctx.fillStyle = body.warm > 0.45 ? '#ff8a4a' : '#ffd873';
    ctx.beginPath(); ctx.arc(ax, y, 26 * scale, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fff3c4';
    ctx.beginPath(); ctx.arc(ax - 6, y - 7, 14 * scale, 0, Math.PI * 2); ctx.fill();
  } else {
    const halo = ctx.createRadialGradient(ax, y, 4, ax, y, 78);
    halo.addColorStop(0, 'rgba(220,232,255,0.65)');
    halo.addColorStop(1, 'rgba(200,220,255,0)');
    ctx.fillStyle = halo; ctx.beginPath(); ctx.arc(ax, y, 78, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#f6efce';
    ctx.beginPath(); ctx.arc(ax, y, 23 * scale, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(205,200,175,0.85)';
    for (const [ox, oy, r] of [[-7, -5, 4.8], [6, 4, 3.8], [-2, 10, 3], [10, -9, 2.7]]) {
      ctx.beginPath(); ctx.arc(ax + ox * scale, y + oy * scale, r * scale, 0, Math.PI * 2); ctx.fill();
    }
    // Soft crescent shading on the trailing edge.
    ctx.fillStyle = 'rgba(90,105,150,0.28)';
    ctx.beginPath(); ctx.arc(ax + 13 * scale, y - 6 * scale, 19 * scale, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
  if (cloudy) { // cloud puffs veil the corner body in rain/storm
    ctx.fillStyle = state.weather === 'storm' ? 'rgba(74,84,104,0.78)' : 'rgba(150,164,178,0.72)';
    const drift = Math.sin(time * 0.35) * 9;
    for (const [ox, oy, rx, ry] of [[-16 + drift, 16, 40, 15], [20 + drift, 22, 34, 13], [2 - drift, 6, 30, 12]]) {
      ctx.beginPath(); ctx.ellipse(ax + ox, ay + oy, rx, ry, 0, 0, Math.PI * 2); ctx.fill();
    }
  }
  void w; void h;
}

export function drawAtmosphere(ctx, state, w, h, time) {
  // Smooth darkness from the cycle clock (dawn 0-25, day 25-105,
  // dusk 105-150, night 150-240): tints and stars fade, never pop.
  const ct = state.cycleT;
  const smooth = (a, b, x) => { const f = Math.max(0, Math.min(1, (x - a) / (b - a))); return f * f * (3 - 2 * f); };
  let darkness = 0;
  if (ct < 25) darkness = 1 - smooth(0, 25, ct);
  else if (ct > 105) darkness = smooth(105, 158, ct);
  const body = skyBodyAt(ct);
  const cloudy = state.weather !== 'clear';
  const clearMul = cloudy ? 0.3 : 1;
  if (darkness > 0.01) {
    ctx.fillStyle = `rgba(24,30,78,${0.44 * darkness})`;
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 90; i++) { // stars fade in with the dark
      const sx = hash(i, 31) * w, sy = hash(31, i) * h * 0.55;
      ctx.fillStyle = `rgba(255,255,240,${darkness * (0.35 + 0.6 * Math.abs(Math.sin(time * 1.4 + i)))})`;
      ctx.beginPath(); ctx.arc(sx, sy, hash(i, i) * 1.7 + 0.7, 0, Math.PI * 2); ctx.fill();
    }
    // Warm lantern pool around the player grows as night deepens.
    const pool = ctx.createRadialGradient(w / 2, h / 2, 30, w / 2, h / 2, 330);
    pool.addColorStop(0, `rgba(255,190,90,${0.24 * darkness})`); pool.addColorStop(1, 'rgba(255,190,90,0)');
    ctx.fillStyle = pool; ctx.fillRect(0, 0, w, h);
  }
  // Ambient glow answering the corner body: warm sunlight by day,
  // cool moonlight at night, orange wash at dawn/dusk.
  if (body.kind === 'sun' && body.rise > 0.02) {
    const glow = ctx.createRadialGradient(SKY_ANCHOR.x, SKY_ANCHOR.y, 10, SKY_ANCHOR.x, SKY_ANCHOR.y, Math.max(w, h) * 0.95);
    const a = (0.16 + body.warm * 0.2) * body.rise * clearMul;
    glow.addColorStop(0, body.warm > 0.45 ? `rgba(255,150,80,${a + 0.12})` : `rgba(255,222,140,${a + 0.1})`);
    glow.addColorStop(0.45, `rgba(255,200,110,${a * 0.45})`);
    glow.addColorStop(1, 'rgba(255,200,110,0)');
    ctx.fillStyle = glow; ctx.fillRect(0, 0, w, h);
    if (body.warm > 0.25) { // dawn/dusk colour wash
      ctx.fillStyle = `rgba(240,140,70,${0.12 * body.warm * body.rise * clearMul})`;
      ctx.fillRect(0, 0, w, h);
    }
    // Drifting sunlit motes / light dapples by day.
    if (body.warm < 0.6) {
      for (let i = 0; i < 12; i++) {
        const lx = (hash(i, 71) * w + Math.sin(time * 0.3 + i * 2) * 30 + w) % w;
        const ly = (hash(71, i) * h + Math.cos(time * 0.24 + i) * 20 + h) % h;
        const spot = ctx.createRadialGradient(lx, ly, 2, lx, ly, 62);
        spot.addColorStop(0, `rgba(255,244,190,${0.13 * clearMul * body.rise})`);
        spot.addColorStop(1, 'rgba(255,244,190,0)');
        ctx.fillStyle = spot; ctx.beginPath(); ctx.arc(lx, ly, 62, 0, Math.PI * 2); ctx.fill();
      }
    }
  }
  if (body.kind === 'moon' && body.rise > 0.02) {
    const glow = ctx.createRadialGradient(SKY_ANCHOR.x, SKY_ANCHOR.y, 10, SKY_ANCHOR.x, SKY_ANCHOR.y, Math.max(w, h) * 0.9);
    glow.addColorStop(0, `rgba(190,212,255,${0.2 * body.rise * clearMul})`);
    glow.addColorStop(0.5, `rgba(150,180,240,${0.07 * body.rise * clearMul})`);
    glow.addColorStop(1, 'rgba(150,180,240,0)');
    ctx.fillStyle = glow; ctx.fillRect(0, 0, w, h);
  }
  // Morning Tyndall effect: god-rays slanting from the top-left sun
  // through the trees, mist bands and dust drifting in the beams.
  const tyndall = (ct < 46 ? Math.sin(Math.min(1, ct / 46) * Math.PI) : 0) * clearMul
    * (body.kind === 'sun' ? body.rise : 0);
  if (tyndall > 0.03) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 6; i++) {
      const spread = 0.32 + i * 0.17; // beam angle fan from the corner
      const width = 46 + hash(i, 81) * 70;
      const len = Math.max(w, h) * 1.15;
      const flicker = 0.75 + 0.25 * Math.sin(time * 0.6 + i * 1.9);
      const grad = ctx.createLinearGradient(SKY_ANCHOR.x, SKY_ANCHOR.y,
        SKY_ANCHOR.x + Math.cos(spread) * len, SKY_ANCHOR.y + Math.sin(spread) * len);
      grad.addColorStop(0, `rgba(255,226,160,${0.34 * tyndall * flicker})`);
      grad.addColorStop(0.55, `rgba(255,214,140,${0.13 * tyndall * flicker})`);
      grad.addColorStop(1, 'rgba(255,214,140,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(SKY_ANCHOR.x, SKY_ANCHOR.y);
      ctx.lineTo(SKY_ANCHOR.x + Math.cos(spread) * len - Math.sin(spread) * width,
                 SKY_ANCHOR.y + Math.sin(spread) * len + Math.cos(spread) * width);
      ctx.lineTo(SKY_ANCHOR.x + Math.cos(spread) * len + Math.sin(spread) * width,
                 SKY_ANCHOR.y + Math.sin(spread) * len - Math.cos(spread) * width);
      ctx.closePath(); ctx.fill();
    }
    // Dust motes sparkling inside the light.
    for (let i = 0; i < 46; i++) {
      const f = hash(i, 83);
      const ang = 0.35 + hash(83, i) * 0.95;
      const dist = 90 + f * Math.max(w, h) * 0.85;
      const mx = SKY_ANCHOR.x + Math.cos(ang) * dist + Math.sin(time * 0.5 + i * 2.4) * 14;
      const my = SKY_ANCHOR.y + Math.sin(ang) * dist + Math.cos(time * 0.4 + i * 1.7) * 10;
      if (mx > w || my > h) continue;
      ctx.fillStyle = `rgba(255,240,200,${0.55 * tyndall * (0.4 + 0.6 * Math.abs(Math.sin(time * 1.6 + i)))})`;
      ctx.beginPath(); ctx.arc(mx, my, 1.4 + hash(i, 87) * 1.8, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
    // Low morning mist bands.
    for (let i = 0; i < 4; i++) {
      const my = h * (0.34 + i * 0.17) + Math.sin(time * 0.22 + i * 2) * 12;
      const mist = ctx.createLinearGradient(0, my - 34, 0, my + 34);
      mist.addColorStop(0, 'rgba(240,246,240,0)');
      mist.addColorStop(0.5, `rgba(240,246,240,${0.13 * tyndall})`);
      mist.addColorStop(1, 'rgba(240,246,240,0)');
      ctx.fillStyle = mist; ctx.fillRect(0, my - 34, w, 68);
    }
  }
  // Inside the forest: canopy shade + drifting light spots.
  if (state.inForestNow) {
    ctx.fillStyle = 'rgba(18,42,26,0.22)';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 14; i++) {
      const lx = (hash(i, 51) * w + Math.sin(time * 0.4 + i * 2) * 26 + w) % w;
      const ly = (hash(51, i) * h + Math.cos(time * 0.33 + i) * 18 + h) % h;
      const spot = ctx.createRadialGradient(lx, ly, 2, lx, ly, 54);
      spot.addColorStop(0, `rgba(255,240,180,${0.16 + 0.1 * Math.sin(time * 1.3 + i * 2.7)})`);
      spot.addColorStop(1, 'rgba(255,240,180,0)');
      ctx.fillStyle = spot; ctx.beginPath(); ctx.arc(lx, ly, 54, 0, Math.PI * 2); ctx.fill();
    }
  }
  if (cloudy) { // drifting cloud banks veil the sky
    for (let i = 0; i < 7; i++) {
      const cx = ((hash(i, 61) * (w + 420) + time * (26 + i * 5)) % (w + 420)) - 210;
      const cy = 52 + hash(61, i) * h * 0.3;
      ctx.fillStyle = state.weather === 'storm' ? 'rgba(74,84,104,0.62)' : 'rgba(150,164,178,0.52)';
      for (const [ox, oy, rx, ry] of [[0, 0, 105, 30], [-62, 10, 70, 23], [66, 9, 78, 25], [8, -17, 66, 24]]) {
        ctx.beginPath(); ctx.ellipse(cx + ox, cy + oy, rx, ry, 0, 0, Math.PI * 2); ctx.fill();
      }
    }
  }
  // Rain / storm, faded in and out via rainFade.
  const fade = state.rainFade !== undefined ? state.rainFade : (state.weather === 'clear' ? 0 : 1);
  if (fade > 0.02) {
    ctx.fillStyle = state.weather === 'storm' || fade > 0.5 && state.weather === 'storm'
      ? `rgba(40,52,78,${0.24 * fade})` : `rgba(70,95,120,${0.16 * fade})`;
    ctx.fillRect(0, 0, w, h);
    const drops = Math.floor((state.weather === 'storm' ? 240 : 150) * fade);
    ctx.strokeStyle = `rgba(205,228,245,${0.65 * fade})`; ctx.lineWidth = 2; ctx.lineCap = 'round';
    ctx.beginPath();
    for (let i = 0; i < drops; i++) {
      const speed = 620 + hash(i, 3) * 320;
      const x = (hash(i, 7) * (w + 240) + time * 130) % (w + 240) - 120;
      const y = (hash(7, i) * (h + 120) + time * speed) % (h + 120) - 60;
      ctx.moveTo(x, y); ctx.lineTo(x - 7, y + 21);
    }
    ctx.stroke();
    if (state.lightning > 0) { // full-screen flash, thunder follows in main.js
      ctx.fillStyle = `rgba(240,246,255,${Math.min(0.78, state.lightning * 1.7)})`;
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = 'rgba(255,250,200,0.95)'; ctx.lineWidth = 4;
      const bx = w * (0.2 + hash(Math.floor(time * 2), 9) * 0.6);
      ctx.beginPath(); ctx.moveTo(bx, 0);
      let cx = bx;
      for (let i = 1; i <= 6; i++) { cx += (hash(i, Math.floor(time * 2)) - 0.5) * 70; ctx.lineTo(cx, (h * 0.52 * i) / 6); }
      ctx.stroke();
    }
  }
  // --- event overlays ---
  const fx = state.fxT > 0 ? Math.min(1, state.fxT / 1.2) : 0;
  if (state.wolf || (state.fxKind === 'beast' && fx > 0)) {
    // Pulsing red edge while a wolf warns / chases.
    const pulse = 0.34 + 0.3 * Math.abs(Math.sin(time * 5.2));
    const edge = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.34, w / 2, h / 2, Math.max(w, h) * 0.72);
    edge.addColorStop(0, 'rgba(180,30,20,0)');
    edge.addColorStop(1, `rgba(180,30,20,${pulse * Math.max(fx, state.wolf ? 0.85 : 0)})`);
    ctx.fillStyle = edge; ctx.fillRect(0, 0, w, h);
  }
  if (state.bandit || state.modal?.type === 'robber' || (state.fxKind === 'robber' && fx > 0)) {
    // Dark corners close in around the robber confrontation.
    const dark = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.3, w / 2, h / 2, Math.max(w, h) * 0.68);
    dark.addColorStop(0, 'rgba(8,8,14,0)');
    dark.addColorStop(1, `rgba(8,8,14,${0.62 * Math.max(fx, 0.8)})`);
    ctx.fillStyle = dark; ctx.fillRect(0, 0, w, h);
  }
  if (state.dragon || (state.fxKind === 'dragon' && fx > 0)) {
    // Sky turns violet-gold while the dragon is overhead.
    const sky = ctx.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, `rgba(96,64,160,${0.3 * Math.max(fx, 0.75)})`);
    sky.addColorStop(0.55, `rgba(240,190,110,${0.14 * Math.max(fx, 0.75)})`);
    sky.addColorStop(1, 'rgba(240,190,110,0)');
    ctx.fillStyle = sky; ctx.fillRect(0, 0, w, h);
  }
  // Vignette.
  const vig = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.42, w / 2, h / 2, Math.max(w, h) * 0.78);
  vig.addColorStop(0, 'rgba(0,0,0,0)'); vig.addColorStop(1, 'rgba(12,22,16,0.34)');
  ctx.fillStyle = vig; ctx.fillRect(0, 0, w, h);
}

// ---------- modals ----------
export function modalButtons(state, w, h) {
  // Returns clickable button rects for the open modal (shared by draw + input).
  const m = state.modal;
  if (!m) return [];
  const cx = w / 2, cy = h / 2;
  if (m.type === 'night') {
    return [
      { id: 'go', x: cx - 330, y: cy + 44, w: 660, h: 56 },
      { id: 'camp', x: cx - 330, y: cy + 114, w: 660, h: 56 },
    ];
  }
  if (m.type === 'robber') {
    const btns = [0, 1, 2].map((i) => ({ id: `rps${i}`, x: cx - 330 + i * 226, y: cy + 58, w: 208, h: 92 }));
    if (state.itemsOwned.sword) btns.push({ id: 'sword', x: cx - 330, y: cy + 166, w: 660, h: 54 });
    return btns;
  }
  if (m.type === 'riddle') {
    return [0, 1, 2].map((i) => ({ id: `ans${i}`, x: cx - 330, y: cy + 30 + i * 70, w: 660, h: 58 }));
  }
  if (m.type === 'upgrade') {
    return [0, 1, 2].map((i) => ({ id: `up${i}`, x: cx - 330, y: cy - 26 + i * 72, w: 660, h: 60 }));
  }
  return [];
}

function drawButton(ctx, b, text, accent = false) {
  ctx.fillStyle = accent ? 'rgba(255,190,64,0.92)' : 'rgba(38,58,44,0.95)';
  roundRect(ctx, b.x, b.y, b.w, b.h, 16); ctx.fill();
  ctx.strokeStyle = accent ? '#fff3c4' : 'rgba(255,190,64,0.8)'; ctx.lineWidth = 2.4; ctx.stroke();
  label(ctx, text, b.x + b.w / 2, b.y + b.h / 2 + 1, b.h > 70 ? 27 : 20.5, accent ? INK : '#fff8e2');
}

export function drawModal(ctx, state, w, h, time) {
  const m = state.modal;
  if (!m) return;
  ctx.fillStyle = 'rgba(12,20,15,0.58)';
  ctx.fillRect(0, 0, w, h);
  const cx = w / 2, cy = h / 2;
  const boxH = m.type === 'robber' && state.itemsOwned.sword ? 500 : m.type === 'night' ? 420 : m.type === 'riddle' ? 545 : 460;
  panel(ctx, cx - 380, cy - boxH / 2, 760, boxH, 24);
  const btns = modalButtons(state, w, h);
  if (m.type === 'night') {
    label(ctx, t('nightTitle'), cx, cy - 150, 40, '#ffe9a8');
    wrapText(ctx, t('nightBody'), cx - 320, cy - 84, 640, 30, '#f2ecd8');
    drawButton(ctx, btns[0], t('nightGo'), true);
    drawButton(ctx, btns[1], t('nightCamp'));
  } else if (m.type === 'robber') {
    label(ctx, t('robberTitle'), cx, cy - boxH / 2 + 52, 38, '#ffb3a0');
    label(ctx, t('robberBody'), cx, cy - boxH / 2 + 104, 21, '#f2ecd8');
    if (m.message) label(ctx, m.message, cx, cy - 6, 21, '#ffe9a8');
    const names = [t('rock'), t('paper'), t('scissors')];
    btns.slice(0, 3).forEach((b, i) => drawButton(ctx, b, `${i + 1} · ${names[i]}`));
    if (btns[3]) drawButton(ctx, btns[3], t('robberSword'), true);
  } else if (m.type === 'riddle') {
    const riddle = m.riddles[m.idx];
    label(ctx, t('eggTitle'), cx, cy - 186, 27, '#e8d8ff');
    // Progress pips + explicit "question X / 2" so players know the deal.
    for (let i = 0; i < 2; i++) {
      ctx.fillStyle = i < m.correct ? '#8fd46a' : 'rgba(255,248,226,0.25)';
      ctx.beginPath(); ctx.arc(cx - 26 + i * 52, cy - 146, 13, 0, Math.PI * 2); ctx.fill();
      label(ctx, i < m.correct ? '✓' : `${i + 1}`, cx - 26 + i * 52, cy - 145, 15, i < m.correct ? INK : '#fff8e2');
    }
    label(ctx, t('eggProgress', { a: m.idx + 1 }), cx, cy - 114, 19, '#ffe9a8');
    wrapText(ctx, ZH ? riddle.q[1] : riddle.q[0], cx - 320, cy - 70, 640, 32, '#fff8e2');
    if (m.message) label(ctx, m.message, cx, cy + 252, 18.5, '#bfe8a8');
    btns.forEach((b, i) => drawButton(ctx, b, `${i + 1} · ${riddle.opts[i][ZH ? 1 : 0]}`));
  } else if (m.type === 'upgrade') {
    label(ctx, t('upgradeTitle'), cx, cy - 128, 27, '#ffe9a8');
    label(ctx, `◆ ${state.shards}`, cx, cy - 82, 24, '#ffb35c');
    [t('upWick'), t('upSpeed'), t('upCharm')].forEach((s, i) => drawButton(ctx, btns[i], s));
  }
  void time;
}

export function struggleButton(w, h) {
  return { x: w / 2 - 190, y: h / 2 + 86, w: 380, h: 104 };
}
export function drawStruggle(ctx, state, w, h, time) {
  const st = state.struggle;
  if (!st) return;
  ctx.fillStyle = 'rgba(60,8,8,0.34)';
  ctx.fillRect(0, 0, w, h);
  const cx = w / 2, cy = h / 2;
  const pulse = 1 + Math.sin(time * 10) * 0.025;
  label(ctx, t('beastBite'), cx, cy - 74, 34, '#ffb3a0');
  // progress + timer bars
  bar(ctx, cx - 220, cy - 34, 440, 20, st.clicks / st.need, '#ff8a5a');
  bar(ctx, cx - 220, cy + 2, 440, 14, Math.max(0, st.t / st.total), '#ff5a4a');
  label(ctx, t('beastStruggleHint', { a: st.clicks, b: st.need, c: Math.max(0, st.t).toFixed(1) }), cx, cy + 44, 21, '#fff8e2');
  const b = struggleButton(w, h);
  ctx.save(); ctx.translate(cx, b.y + b.h / 2); ctx.scale(pulse, pulse); ctx.translate(-cx, -(b.y + b.h / 2));
  ctx.fillStyle = '#c93a26'; roundRect(ctx, b.x, b.y, b.w, b.h, 26); ctx.fill();
  ctx.strokeStyle = '#ffe9a8'; ctx.lineWidth = 5; ctx.stroke();
  label(ctx, t('beastStruggleBtn'), cx, b.y + b.h / 2 + 2, 52, '#fff8e2');
  ctx.restore();
}

// ---------- screens ----------

// ---------- beginner tutorial overlay ----------
// Panel sits bottom-centre above the controls strip; the target gets a
// pulsing ring + bouncing arrow (world target converted via camera/zoom,
// or a screen target for the mini-map step). Buttons are shared with
// main.js hit-testing via tutorialButtons().
export function tutorialButtons(state, w, h) {
  const btns = [];
  if (state.mode === 'playing' && !(state.tutorial && state.tutorial.hideGuide)) {
    btns.push({ id: 'guide', x: w - 142, y: 276, w: 126, h: 38 });
  }
  const tut = state.tutorial;
  if (tut && tut.active) {
    const px = w / 2 - 330, py = h - 202;
    btns.push({ id: 'tutSkip', x: px + 660 - 118, y: py + 14, w: 104, h: 36 });
    if (tut.step >= 6) btns.push({ id: 'tutNext', x: px + 660 - 252, y: py + 14, w: 122, h: 36 });
  }
  return btns;
}
export function drawTutorial(ctx, state, w, h, time) {
  const tut = state.tutorial;
  // ? Guide button (replay any time), below the mini-map.
  for (const b of tutorialButtons(state, w, h)) {
    if (b.id !== 'guide') continue;
    ctx.fillStyle = 'rgba(22,36,27,0.88)'; roundRect(ctx, b.x, b.y, b.w, b.h, 19); ctx.fill();
    ctx.strokeStyle = 'rgba(255,190,64,0.85)'; ctx.lineWidth = 2; ctx.stroke();
    label(ctx, t('tutGuide'), b.x + b.w / 2, b.y + b.h / 2 + 1, 16.5, '#ffe9a8');
  }
  if (!tut || !tut.active || state.mode !== 'playing') return;
  // Highlight ring + arrow on the current target.
  let tx = null, ty = null, tr = 54;
  if (tut.targetScreen) { tx = tut.targetScreen.x; ty = tut.targetScreen.y; tr = tut.targetScreen.r || 60; }
  else if (tut.target) {
    tx = w / 2 + (tut.target.x - state.camera.x) * state.zoom;
    ty = h / 2 + (tut.target.y - state.camera.y) * state.zoom;
    tr = (tut.target.r || 60) * state.zoom;
  }
  if (tx !== null && tx > -80 && tx < w + 80 && ty > -80 && ty < h + 80) {
    const pulse = 1 + Math.sin(time * 4.2) * 0.09;
    ctx.strokeStyle = 'rgba(255,190,64,0.95)'; ctx.lineWidth = 4;
    ctx.setLineDash([12, 8]); ctx.lineDashOffset = -time * 36;
    ctx.beginPath(); ctx.arc(tx, ty, tr * pulse, 0, Math.PI * 2); ctx.stroke();
    ctx.setLineDash([]);
    const bob = Math.sin(time * 4.2) * 7;
    ctx.fillStyle = '#ffbe40';
    ctx.beginPath();
    ctx.moveTo(tx, ty - tr * pulse - 14 + bob);
    ctx.lineTo(tx - 15, ty - tr * pulse - 40 + bob);
    ctx.lineTo(tx + 15, ty - tr * pulse - 40 + bob);
    ctx.closePath(); ctx.fill();
  } else if (tx !== null) {
    // Target off-screen: edge arrow pointing toward it.
    const ex = Math.max(56, Math.min(w - 56, tx)), ey = Math.max(150, Math.min(h - 240, ty));
    const a = Math.atan2(ty - ey, tx - ex);
    ctx.save(); ctx.translate(ex, ey); ctx.rotate(a);
    ctx.fillStyle = '#ffbe40';
    ctx.beginPath(); ctx.moveTo(30, 0); ctx.lineTo(-14, -15); ctx.lineTo(-6, 0); ctx.lineTo(-14, 15); ctx.closePath(); ctx.fill();
    ctx.restore();
  }
  // Step panel.
  const px = w / 2 - 330, py = h - 202, pw = 660, ph = 132;
  panel(ctx, px, py, pw, ph, 18);
  ctx.strokeStyle = 'rgba(255,190,64,0.9)'; ctx.lineWidth = 2.4;
  roundRect(ctx, px, py, pw, ph, 18); ctx.stroke();
  label(ctx, `${t('tutTitle')}  ${tut.step + 1} / 7`, px + 24, py + 32, 20, '#ffbe40', 'left');
  // progress dots
  for (let i = 0; i < 7; i++) {
    ctx.fillStyle = i < tut.step ? '#8fd46a' : i === tut.step ? '#ffbe40' : 'rgba(255,248,226,0.3)';
    ctx.beginPath(); ctx.arc(px + 30 + i * 26, py + 60, 7, 0, Math.PI * 2); ctx.fill();
  }
  wrapText(ctx, t(`tutStep${tut.step}`), px + 24, py + 88, pw - 48, 23, '#fff8e2');
  label(ctx, t('tutPaused'), px + pw - 24, py + ph - 18, 14.5, '#bfe8a8', 'right', 600);
  for (const b of tutorialButtons(state, w, h)) {
    if (b.id === 'guide') continue;
    ctx.fillStyle = b.id === 'tutNext' ? '#e8a13a' : 'rgba(255,248,226,0.14)';
    roundRect(ctx, b.x, b.y, b.w, b.h, 18); ctx.fill();
    ctx.strokeStyle = 'rgba(255,190,64,0.8)'; ctx.lineWidth = 1.8; ctx.stroke();
    label(ctx, t(b.id === 'tutNext' ? 'tutNext' : 'tutSkip'), b.x + b.w / 2, b.y + b.h / 2 + 1, 16,
      b.id === 'tutNext' ? INK : '#ffe9a8');
  }
}

export function drawTitle(ctx, w, h, time) {
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, 'rgba(18,32,26,0.3)');
  grad.addColorStop(1, 'rgba(18,32,26,0.82)');
  ctx.fillStyle = grad; ctx.fillRect(0, 0, w, h);
  label(ctx, t('title'), w / 2, h * 0.2, 78, '#ffe9a8');
  label(ctx, t('subtitle'), w / 2, h * 0.2 + 60, 28, '#fff8e2');
  label(ctx, t('sellLine'), w / 2, h * 0.2 + 104, 22, '#ffbe40');
  const lines = tLines('titleLines');
  lines.forEach((line, i) => label(ctx, line, w / 2, h * 0.47 + i * 36, 21.5, '#f2ecd8', 'center', 500));
  const pulse = 1 + Math.sin(time * 3.2) * 0.03;
  ctx.save(); ctx.translate(w / 2, h * 0.84); ctx.scale(pulse, pulse);
  ctx.fillStyle = '#e8a13a'; roundRect(ctx, -210, -35, 420, 70, 35); ctx.fill();
  ctx.strokeStyle = '#fff8e2'; ctx.lineWidth = 3; ctx.stroke();
  label(ctx, t('startBtn'), 0, 2, 25, INK);
  ctx.restore();
}

export function drawEnd(ctx, state, w, h) {
  ctx.fillStyle = state.mode === 'won' ? 'rgba(22,36,27,0.58)' : 'rgba(32,26,44,0.74)';
  ctx.fillRect(0, 0, w, h);
  const won = state.mode === 'won';
  label(ctx, won ? t('winTitle') : state.deathCause === 'beast' ? t('beastDeath') : t('loseTitle'), w / 2, h * 0.27, 66, won ? '#ffe9a8' : '#cfc4e8');
  label(ctx, won ? t('winBody') : state.deathCause === 'beast' ? t('beastDeathBody') : t('loseBody', { a: state.lit.size, b: LANDMARKS.length }),
    w / 2, h * 0.27 + 60, 24, '#fff8e2', 'center', 500);
  const used = Math.floor(state.elapsed);
  const stats = [
    `${t('statBeacons')}: ${state.lit.size} / ${LANDMARKS.length}`,
    `${t('statShards')}: ${state.shardsTotal} / 12`,
    `${t('statEvents')}: ${state.stats.wolves} / ${state.stats.robbers}`,
    `${t('statTime')}: ${Math.floor(used / 60)}:${String(used % 60).padStart(2, '0')}`,
    `${t('statScore')}: ${state.score}`,
  ];
  panel(ctx, w / 2 - 250, h * 0.44, 500, 226, 20);
  stats.forEach((line, i) => label(ctx, line, w / 2, h * 0.44 + 38 + i * 40, 24, '#f2ecd8'));
  ctx.fillStyle = '#e8a13a'; roundRect(ctx, w / 2 - 180, h * 0.82 - 33, 360, 66, 33); ctx.fill();
  ctx.strokeStyle = '#fff8e2'; ctx.lineWidth = 3; ctx.stroke();
  label(ctx, t('again'), w / 2, h * 0.82 + 2, 24, INK);
}
