// world-terrain.js — the Aurora Ridge valley: deterministic terrain heights,
// the frozen-lake runway, twilight sky with aurora, and the projected
// snow-ridge / pine-valley ground the chase camera flies over.

export const WORLD_LENGTH = 5600;          // metres of valley before it wraps
export const LAKE = { z0: 2700, z1: 3560, halfWidth: 175, runwayHalf: 34 };
export const VALLEY_HALF = 620;            // flyable width either side of centre

// Small deterministic hash so the valley is identical on every load.
export function hash2(a, b) {
  let h = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return h - Math.floor(h);
}
function smoothNoise(x, z, scale) {
  const gx = x / scale, gz = z / scale;
  const ix = Math.floor(gx), iz = Math.floor(gz);
  const fx = gx - ix, fz = gz - iz;
  const sx = fx * fx * (3 - 2 * fx), sz = fz * fz * (3 - 2 * fz);
  const a = hash2(ix, iz), b = hash2(ix + 1, iz);
  const c = hash2(ix, iz + 1), d = hash2(ix + 1, iz + 1);
  return a + (b - a) * sx + (c - a) * sz + (a - b - c + d) * sx * sz;
}

// The valley centreline meanders; camps and the lake sit near it.
export function valleyCentre(z) { return Math.sin(z * 0.00055) * 150 + Math.sin(z * 0.0017) * 45; }

export function isOnLake(x, z) {
  const zz = ((z % WORLD_LENGTH) + WORLD_LENGTH) % WORLD_LENGTH;
  return zz > LAKE.z0 && zz < LAKE.z1 && Math.abs(x - valleyCentre(zz)) < LAKE.halfWidth;
}
export function isOnRunway(x, z) {
  const zz = ((z % WORLD_LENGTH) + WORLD_LENGTH) % WORLD_LENGTH;
  return zz > LAKE.z0 + 60 && zz < LAKE.z1 - 60 &&
         Math.abs(x - valleyCentre(zz)) < LAKE.runwayHalf;
}

// Terrain height in metres. Flat ice on the lake, a pine floor in the
// valley, and steep snow ridges climbing away on both sides.
export function terrainHeight(x, z) {
  const zz = ((z % WORLD_LENGTH) + WORLD_LENGTH) % WORLD_LENGTH;
  if (isOnLake(x, zz)) return 0;
  const dx = Math.abs(x - valleyCentre(zz));
  const floor = 6 + smoothNoise(x, zz, 260) * 26 + smoothNoise(x, zz, 90) * 9;
  const ridgeT = Math.max(0, (dx - 390) / 760);
  const ridge = ridgeT * ridgeT * (215 + smoothNoise(x * 0.6, zz, 420) * 210);
  const shoulder = Math.max(0, (dx - 240) / 380) ** 2 * 46;
  // Blend the shore down to the ice so the lake reads as a frozen basin.
  const lakeBlend = lakeShoreBlend(x, zz);
  return (floor + shoulder + ridge) * (1 - lakeBlend);
}
function lakeShoreBlend(x, z) {
  const dz = Math.min(Math.abs(z - LAKE.z0), Math.abs(z - LAKE.z1));
  const dx = Math.abs(x - valleyCentre(z)) - LAKE.halfWidth;
  const d = Math.max(dx, (z < LAKE.z0 || z > LAKE.z1) ? dz : -60);
  if (d <= 0) return 1;
  if (d >= 190) return 0;
  const t = 1 - d / 190;
  return t * t * (3 - 2 * t);
}

// Ground colour by height and zone: ice, pine green, rock, then snow that
// catches the last twilight pink on high faces.
export function groundColour(x, z, h, shade) {
  if (isOnLake(x, z)) {
    const crack = hash2(Math.floor(x / 46), Math.floor(z / 46));
    const base = crack > 0.86 ? [164, 205, 230] : [182, 218, 240];
    return rgb(base, shade);
  }
  let c;
  if (h < 34) c = mix([52, 92, 72], [92, 130, 96], hash2(Math.floor(x / 60), Math.floor(z / 60)));
  else if (h < 95) c = mix([84, 96, 92], [150, 158, 160], (h - 34) / 61);
  else if (h < 210) c = mix([150, 158, 168], [222, 228, 240], (h - 95) / 115);
  else c = mix([228, 232, 246], [252, 240, 244], Math.min(1, (h - 210) / 260));
  return rgb(c, shade);
}
function mix(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; }
function rgb(c, s) { return `rgb(${Math.round(c[0] * s)},${Math.round(c[1] * s)},${Math.round(c[2] * s)})`; }

// Camera projection shared by terrain, props and markers.
export function makeProjector(cam, W, H) {
  const f = H * 0.96;
  const horizon = H * 0.46 - cam.pitch * H * 0.55;
  return {
    horizon,
    project(wx, wy, wz) {
      const dz = wz - cam.z;
      if (dz < 4) return null;
      const s = f / dz;
      return { x: W / 2 + (wx - cam.x) * s, y: horizon + (cam.y - wy) * s, s, dz };
    },
  };
}

// Twilight sky: gradient, stars, moon, and two breathing aurora curtains.
export function drawSky(ctx, W, H, time, camX) {
  const g = ctx.createLinearGradient(0, 0, 0, H * 0.62);
  g.addColorStop(0, '#070d2b'); g.addColorStop(0.42, '#14265c');
  g.addColorStop(0.72, '#3b3f7d'); g.addColorStop(0.92, '#b45a7a'); g.addColorStop(1, '#e8906f');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#ffffff';
  for (let i = 0; i < 190; i++) {
    const sx = (hash2(i, 7) * W * 1.3 - camX * 0.05 % W + W) % W;
    const sy = hash2(i, 13) * H * 0.44;
    ctx.globalAlpha = 0.25 + hash2(i, 21) * 0.75 * (1 - sy / (H * 0.5));
    const r = hash2(i, 31) > 0.92 ? 1.8 : 1;
    ctx.fillRect(sx, sy, r, r);
  }
  ctx.globalAlpha = 1;
  // Moon with a soft halo, upper right.
  const mx = W * 0.82 - (camX * 0.02 % 60), my = H * 0.13;
  const halo = ctx.createRadialGradient(mx, my, 4, mx, my, 90);
  halo.addColorStop(0, 'rgba(240,246,255,0.55)'); halo.addColorStop(1, 'rgba(240,246,255,0)');
  ctx.fillStyle = halo; ctx.beginPath(); ctx.arc(mx, my, 90, 0, 7); ctx.fill();
  ctx.fillStyle = '#eef3ff'; ctx.beginPath(); ctx.arc(mx, my, 21, 0, 7); ctx.fill();
  ctx.fillStyle = 'rgba(180,196,226,0.8)';
  ctx.beginPath(); ctx.arc(mx - 7, my - 4, 4.5, 0, 7); ctx.arc(mx + 6, my + 8, 3.4, 0, 7); ctx.fill();
  drawAuroraCurtain(ctx, W, H, time, 0.10, 'rgba(64,255,170,', 1);
  drawAuroraCurtain(ctx, W, H, time * 0.7 + 40, 0.20, 'rgba(120,90,255,', 0.55);
}
function drawAuroraCurtain(ctx, W, H, time, baseY, colour, strength) {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let layer = 0; layer < 3; layer++) {
    ctx.beginPath();
    const amp = H * (0.045 + layer * 0.02);
    for (let x = -40; x <= W + 40; x += 26) {
      const t = x / W;
      const y = H * baseY + Math.sin(t * 5.2 + time * 0.22 + layer) * amp
              + Math.sin(t * 11.7 - time * 0.13) * amp * 0.45;
      x === -40 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
    }
    for (let x = W + 40; x >= -40; x -= 26) {
      const t = x / W;
      const y = H * baseY + Math.sin(t * 5.2 + time * 0.22 + layer) * amp
              + Math.sin(t * 11.7 - time * 0.13) * amp * 0.45 + H * (0.16 + layer * 0.05);
      ctx.lineTo(x, y);
    }
    ctx.closePath();
    const grad = ctx.createLinearGradient(0, H * baseY, 0, H * (baseY + 0.34));
    grad.addColorStop(0, colour + (0.17 * strength) + ')');
    grad.addColorStop(0.55, colour + (0.07 * strength) + ')');
    grad.addColorStop(1, colour + '0)');
    ctx.fillStyle = grad; ctx.fill();
  }
  ctx.restore();
}

// Far ridge silhouettes for parallax depth behind the real terrain mesh.
export function drawFarRidges(ctx, W, horizon, camX, camZ) {
  const layers = [
    { par: 0.012, base: 0.16, amp: 120, col: '#2c3568', seed: 3 },
    { par: 0.03, base: 0.10, amp: 150, col: '#232c56', seed: 9 },
    { par: 0.07, base: 0.045, amp: 170, col: '#1a2347', seed: 17 },
  ];
  for (const L of layers) {
    ctx.fillStyle = L.col;
    ctx.beginPath(); ctx.moveTo(-20, horizon + 4);
    for (let x = -20; x <= W + 20; x += 14) {
      const wx = x + camX * L.par * 14 + camZ * L.par * 2;
      const peak = smoothNoise(wx, L.seed * 100, 190) * L.amp
                 + smoothNoise(wx, L.seed * 57, 70) * L.amp * 0.35;
      ctx.lineTo(x, horizon - L.base * 300 - peak + 60);
    }
    ctx.lineTo(W + 20, horizon + 4); ctx.closePath(); ctx.fill();
  }
}

// The ground itself: rows of terrain cross-sections, far to near, each
// strip shaded by height and slope so ridges and the pine floor read in 3D.
export function drawTerrain(ctx, W, H, cam, proj) {
  const rows = [];
  const near = 26, far = 2400;
  for (let i = 0; i <= 54; i++) {
    const t = i / 54;
    rows.push(near + (far - near) * t * t);
  }
  const cols = 58, span = 1900;
  let prev = null;
  for (let r = rows.length - 1; r >= 0; r--) {
    const wz = cam.z + rows[r];
    const pts = [];
    for (let c = 0; c <= cols; c++) {
      const wx = cam.x + (c / cols - 0.5) * span;
      const h = terrainHeight(wx, wz);
      const p = proj.project(wx, h, wz);
      pts.push({ x: p ? p.x : (c / cols - 0.5) * W * 4 + W / 2, y: p ? p.y : H + 200, wx, h });
    }
    if (prev) {
      for (let c = 0; c < cols; c++) {
        const a = pts[c], b = pts[c + 1], a2 = prev[c], b2 = prev[c + 1];
        const midH = (a.h + b.h + a2.h + b2.h) / 4;
        const slope = Math.abs(a2.h - a.h) / Math.max(8, rows[r] - rows[r + 1] || 8);
        const fog = Math.min(0.72, rows[r] / far * 0.85);
        let shade = 1.04 - Math.min(0.42, slope * 0.55) - fog * 0.34;
        shade *= 0.965 + hash2(c * 3, r * 7) * 0.06;
        ctx.fillStyle = groundColour((a.wx + b.wx) / 2, wz, midH, shade);
        ctx.beginPath();
        ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.lineTo(b2.x, b2.y); ctx.lineTo(a2.x, a2.y);
        ctx.closePath(); ctx.fill();
        if (fog > 0.06) {
          ctx.fillStyle = `rgba(88,92,150,${(fog * 0.55).toFixed(3)})`;
          ctx.fill();
        }
      }
    }
    prev = pts;
  }
  drawLakeRunway(ctx, cam, proj);
  drawPineForest(ctx, cam, proj);
}

// Ploughed ice runway on the frozen lake: dark strip, edge lights, threshold bars.
function drawLakeRunway(ctx, cam, proj) {
  const zStart = Math.max(LAKE.z0 + 60, Math.floor((cam.z - 200) / WORLD_LENGTH) * WORLD_LENGTH + LAKE.z0 + 60);
  for (let lap = 0; lap < 2; lap++) {
    const base = zStart + lap * WORLD_LENGTH - (zStart > cam.z + 2400 ? WORLD_LENGTH : 0);
    const strip = [];
    for (let z = LAKE.z0 + 60; z <= LAKE.z1 - 60; z += 90) {
      const wz = base - (LAKE.z0 + 60) + z;
      if (wz < cam.z + 18 || wz > cam.z + 2400) continue;
      const cx = valleyCentre(z);
      const l = proj.project(cx - LAKE.runwayHalf, 0.4, wz);
      const r = proj.project(cx + LAKE.runwayHalf, 0.4, wz);
      if (l && r) strip.push({ l, r, z });
    }
    for (let i = 0; i + 1 < strip.length; i++) {
      const a = strip[i], b = strip[i + 1];
      ctx.fillStyle = i % 2 ? '#42627e' : '#3a5872';
      ctx.beginPath();
      ctx.moveTo(a.l.x, a.l.y); ctx.lineTo(a.r.x, a.r.y);
      ctx.lineTo(b.r.x, b.r.y); ctx.lineTo(b.l.x, b.l.y);
      ctx.closePath(); ctx.fill();
    }
    // Centreline dashes and amber edge lights.
    for (const s of strip) {
      const c = proj.project(valleyCentre(s.z), 0.5, base - (LAKE.z0 + 60) + s.z);
      if (!c) continue;
      const w = Math.max(1, 2.2 * c.s);
      ctx.fillStyle = 'rgba(255,246,220,0.9)';
      ctx.fillRect(c.x - w / 2, c.y - Math.max(1, 7 * c.s), w, Math.max(2, 14 * c.s));
      for (const e of [s.l, s.r]) {
        const glow = ctx.createRadialGradient(e.x, e.y, 0, e.x, e.y, Math.max(3, 9 * c.s));
        glow.addColorStop(0, 'rgba(255,190,80,0.95)'); glow.addColorStop(1, 'rgba(255,190,80,0)');
        ctx.fillStyle = glow;
        ctx.beginPath(); ctx.arc(e.x, e.y, Math.max(3, 9 * c.s), 0, 7); ctx.fill();
      }
    }
  }
}

// Deterministic pine trees on the valley floor and lower slopes.
function drawPineForest(ctx, cam, proj) {
  const cell = 64;
  const zFrom = Math.floor((cam.z + 40) / cell), zTo = Math.floor((cam.z + 1500) / cell);
  const trees = [];
  for (let gz = zFrom; gz <= zTo; gz++) {
    for (let gx = -11; gx <= 11; gx++) {
      if (hash2(gx * 5 + 1, gz * 3) < 0.42) continue;
      const wx = cam.x + gx * cell + hash2(gx, gz) * 44 - 22;
      const wz = gz * cell + hash2(gz, gx) * 44;
      const h = terrainHeight(wx, wz);
      if (h > 95 || isOnLake(wx, wz)) continue;
      const p = proj.project(wx, h, wz);
      if (p && p.x > -60 && p.x < 1400) trees.push({ p, size: 16 + hash2(gx * 9, gz) * 10 });
    }
  }
  trees.sort((a, b) => b.p.dz - a.p.dz);
  for (const t of trees) {
    const hgt = t.size * t.p.s, wid = hgt * 0.36;
    if (hgt < 3) continue;
    ctx.fillStyle = 'rgba(16,44,40,0.92)';
    for (let tier = 0; tier < 3; tier++) {
      const ty = t.p.y - hgt * (0.28 + tier * 0.26);
      const tw = wid * (1 - tier * 0.26);
      ctx.beginPath();
      ctx.moveTo(t.p.x - tw / 2, ty); ctx.lineTo(t.p.x + tw / 2, ty);
      ctx.lineTo(t.p.x, ty - hgt * 0.42); ctx.closePath(); ctx.fill();
    }
    ctx.fillStyle = 'rgba(235,242,252,0.75)';
    ctx.beginPath();
    ctx.moveTo(t.p.x - wid * 0.16, t.p.y - hgt * 0.86);
    ctx.lineTo(t.p.x + wid * 0.16, t.p.y - hgt * 0.86);
    ctx.lineTo(t.p.x, t.p.y - hgt * 1.12); ctx.closePath(); ctx.fill();
  }
}
