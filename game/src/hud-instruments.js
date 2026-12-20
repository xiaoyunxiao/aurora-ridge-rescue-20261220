// hud-instruments.js — the lit cockpit panel and heads-up readouts:
// artificial horizon, altimeter, airspeed, heading compass tape, fuel and
// hull gauges, throttle quadrant, valley minimap, and target marker.

import { CAMPS, GATES, missionProgress } from './missions.js';
import { valleyCentre, LAKE, WORLD_LENGTH } from './world-terrain.js';
import { wrapDz } from './flight-model.js';

const PANEL_H = 132;

export function drawHud(ctx, W, H, state, target, proj) {
  drawCompassTape(ctx, W, state);
  drawObjectiveBanner(ctx, W, state);
  drawTargetMarker(ctx, W, H, state, target, proj);
  drawMinimap(ctx, W, state);
  drawInstrumentPanel(ctx, W, H, state);
  drawWarnings(ctx, W, H, state);
}

// Heading tape across the top: cardinal letters and degree ticks scrolling.
function drawCompassTape(ctx, W, state) {
  const hdg = state.plane.heading;
  const w = 430, x0 = W / 2 - w / 2, y = 14;
  panelBox(ctx, x0, y, w, 40, 10);
  ctx.save();
  ctx.beginPath(); ctx.rect(x0 + 4, y + 2, w - 8, 36); ctx.clip();
  ctx.textAlign = 'center';
  for (let d = -70; d <= 70; d += 5) {
    const deg = ((Math.round(hdg / 5) * 5 + d) % 360 + 360) % 360;
    const x = W / 2 + (deg - hdg + (deg - hdg > 180 ? -360 : deg - hdg < -180 ? 360 : 0)) * 3.1;
    if (x < x0 + 8 || x > x0 + w - 8) continue;
    const major = deg % 30 === 0;
    ctx.fillStyle = major ? '#ffe9c4' : 'rgba(207,227,255,0.55)';
    ctx.fillRect(x - 1, y + (major ? 22 : 27), 2, major ? 11 : 6);
    if (major) {
      ctx.font = '700 14px Georgia, serif';
      const label = { 0: 'N', 90: 'E', 180: 'S', 270: 'W' }[deg] ?? String(deg / 10).padStart(2, '0');
      ctx.fillStyle = deg === 0 ? '#ffb454' : '#eaf2ff';
      ctx.fillText(label, x, y + 19);
    }
  }
  ctx.restore();
  ctx.fillStyle = '#ffb454';
  ctx.beginPath();
  ctx.moveTo(W / 2 - 7, y + 40); ctx.lineTo(W / 2 + 7, y + 40); ctx.lineTo(W / 2, y + 50);
  ctx.closePath(); ctx.fill();
  ctx.font = '700 15px Georgia, serif'; ctx.textAlign = 'center';
  ctx.fillStyle = '#0d1730';
  roundRect(ctx, W / 2 - 52, y + 44, 104, 24, 6); ctx.fill();
  ctx.fillStyle = '#ffe9c4';
  ctx.fillText(`HDG ${String(Math.round(hdg)).padStart(3, '0')}°`, W / 2, y + 61);
}

function drawObjectiveBanner(ctx, W, state) {
  const p = missionProgress(state);
  panelBox(ctx, 16, 14, 318, 74, 12);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffb454';
  ctx.font = '700 15px Georgia, serif';
  ctx.fillText(state.mission.title.toUpperCase(), 30, 38);
  ctx.fillStyle = '#eaf2ff';
  ctx.font = '600 17px Georgia, serif';
  ctx.fillText(p.label, 30, 62);
  ctx.fillStyle = 'rgba(207,227,255,0.75)';
  ctx.font = '13px Georgia, serif';
  ctx.fillText(`Score ${state.score} · Pods ${state.plane.pods} · ${formatTime(state.time)}`, 30, 80);
  // Progress pips.
  for (let i = 0; i < p.goal; i++) {
    ctx.beginPath(); ctx.arc(292 - (p.goal - 1 - i) * 22, 52, 7, 0, 7);
    ctx.fillStyle = i < p.done ? '#6effa8' : 'rgba(207,227,255,0.25)';
    ctx.fill();
  }
}

function drawTargetMarker(ctx, W, H, state, target, proj) {
  if (!target) return;
  const p = state.plane;
  const wz = p.z + wrapDz(target.z - p.z);
  const s = proj.project(target.x, target.y, wz);
  const dist = Math.round(Math.hypot(target.x - p.x, wrapDz(target.z - p.z)));
  let mx, my;
  if (s && s.x > 30 && s.x < W - 30 && s.y > 60 && s.y < H - PANEL_H - 20) { mx = s.x; my = Math.min(s.y, H - PANEL_H - 118); }
  else {
    const ang = Math.atan2(target.x - p.x, Math.max(40, wrapDz(target.z - p.z)));
    mx = W / 2 + Math.sin(ang) * W * 0.36;
    my = H * 0.34;
  }
  ctx.save();
  ctx.translate(mx, my);
  ctx.rotate(Math.PI / 4);
  ctx.strokeStyle = '#ffb454'; ctx.lineWidth = 3;
  ctx.strokeRect(-13, -13, 26, 26);
  ctx.restore();
  ctx.font = '700 14px Georgia, serif'; ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(8,14,34,0.6)';
  const label = `${target.name} · ${dist} m`;
  const tw = ctx.measureText(label).width;
  ctx.fillRect(mx - tw / 2 - 7, my - 46, tw + 14, 21);
  ctx.fillStyle = '#ffe9c4';
  ctx.fillText(label, mx, my - 31);
}

// Valley minimap: lake, camps, gates and the plane, north up the valley.
function drawMinimap(ctx, W, state) {
  const mw = 148, mh = 196, x0 = W - mw - 16, y0 = 14;
  panelBox(ctx, x0, y0, mw, mh, 12);
  ctx.fillStyle = '#ffb454'; ctx.font = '700 12px Georgia, serif'; ctx.textAlign = 'left';
  ctx.fillText('AURORA RIDGE', x0 + 12, y0 + 20);
  const mapX = wx => x0 + mw / 2 + wx * 0.085;
  const mapY = wz => y0 + mh - 14 - (wz / WORLD_LENGTH) * (mh - 46);
  // Valley floor and lake.
  ctx.strokeStyle = 'rgba(140,190,160,0.5)'; ctx.lineWidth = 17; ctx.lineCap = 'round';
  ctx.beginPath();
  for (let z = 0; z <= WORLD_LENGTH; z += 280) {
    const x = mapX(valleyCentre(z)), y = mapY(z);
    z === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
  }
  ctx.stroke();
  ctx.fillStyle = 'rgba(150,205,240,0.85)';
  const lakeY1 = mapY(LAKE.z1), lakeY0 = mapY(LAKE.z0);
  roundRect(ctx, mapX(valleyCentre(3100)) - 15, lakeY1, 30, lakeY0 - lakeY1, 9); ctx.fill();
  for (const g of GATES) {
    ctx.beginPath(); ctx.arc(mapX(g.x), mapY(g.z), 4.5, 0, 7);
    ctx.strokeStyle = g.flown ? 'rgba(110,255,170,0.4)' : '#4dffc3'; ctx.lineWidth = 2; ctx.stroke();
  }
  for (const c of CAMPS) {
    ctx.beginPath(); ctx.arc(mapX(c.x), mapY(c.z), 5, 0, 7);
    ctx.fillStyle = c.served ? '#6effa8' : c.colour; ctx.fill();
  }
  const p = state.plane;
  ctx.save();
  ctx.translate(mapX(p.x), mapY(p.z));
  ctx.rotate(Math.atan2(p.vx, Math.max(24, p.speed)) * 0.8);
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(0, -9); ctx.lineTo(6, 7); ctx.lineTo(0, 3); ctx.lineTo(-6, 7);
  ctx.closePath(); ctx.fill();
  ctx.restore();
}

// The bottom panel: six lit instruments over dark leather and brass trim.
function drawInstrumentPanel(ctx, W, H, state) {
  const y0 = H - PANEL_H;
  const grad = ctx.createLinearGradient(0, y0, 0, H);
  grad.addColorStop(0, 'rgba(24,20,26,0.94)');
  grad.addColorStop(0.12, 'rgba(38,30,34,0.96)');
  grad.addColorStop(1, 'rgba(16,13,18,0.98)');
  ctx.fillStyle = grad; ctx.fillRect(0, y0, W, PANEL_H);
  ctx.fillStyle = '#c9973f'; ctx.fillRect(0, y0, W, 3);
  ctx.fillStyle = 'rgba(255,220,150,0.20)'; ctx.fillRect(0, y0 + 3, W, 1.5);
  const p = state.plane;
  const cy = y0 + 64;
  drawAttitudeGauge(ctx, 172, cy, 46, p);
  drawDialGauge(ctx, 312, cy, 46, {
    label: 'ALTITUDE', unit: 'm', value: Math.max(0, Math.round(p.y)),
    frac: Math.min(1, p.y / 700), ticks: ['0', '175', '350', '525', '700'],
    colour: '#8fd0ff',
  });
  drawDialGauge(ctx, 452, cy, 46, {
    label: 'AIRSPEED', unit: 'm/s', value: Math.round(p.speed),
    frac: Math.min(1, p.speed / 115), ticks: ['0', '30', '60', '90', '115'],
    colour: p.speed < 32 ? '#ff7a59' : '#6effa8',
  });
  drawDialGauge(ctx, 592, cy, 46, {
    label: 'VERT SPEED', unit: 'm/s', value: (p.vy >= 0 ? '+' : '') + p.vy.toFixed(0),
    frac: 0.5 + Math.max(-0.5, Math.min(0.5, p.vy / 44)), ticks: ['-22', '-11', '0', '+11', '+22'],
    colour: '#ffd166',
  });
  drawBarGauge(ctx, 700, y0 + 34, 200, 'FUEL', p.fuel, p.fuel < 22 ? '#ff7a59' : '#ffb454');
  drawBarGauge(ctx, 700, y0 + 76, 200, 'HULL', p.hull, p.hull < 35 ? '#ff5a4e' : '#6effa8');
  drawThrottleQuadrant(ctx, 942, y0, p);
  drawPodRack(ctx, 1046, y0, p);
  ctx.fillStyle = 'rgba(255,233,196,0.85)';
  ctx.font = 'italic 700 17px Georgia, serif'; ctx.textAlign = 'left';
  ctx.fillText('Aurora', 22, y0 + 44);
  ctx.fillStyle = 'rgba(207,227,255,0.55)';
  ctx.font = '12px Georgia, serif';
  ctx.fillText('Ridge Rescue', 22, y0 + 64);
  ctx.fillText('ARR·07 skiplane', 22, y0 + 84);
}

function drawAttitudeGauge(ctx, cx, cy, r, p) {
  gaugeBezel(ctx, cx, cy, r);
  ctx.save();
  ctx.beginPath(); ctx.arc(cx, cy, r - 5, 0, 7); ctx.clip();
  ctx.translate(cx, cy);
  ctx.rotate(-p.roll * 0.85);
  const pitchPx = p.pitch * r * 0.85;
  const sky = ctx.createLinearGradient(0, -r, 0, pitchPx);
  sky.addColorStop(0, '#2c4f9e'); sky.addColorStop(1, '#7fb2e8');
  ctx.fillStyle = sky; ctx.fillRect(-r - 8, -r - 8, (r + 8) * 2, r + 8 + pitchPx);
  const gnd = ctx.createLinearGradient(0, pitchPx, 0, r);
  gnd.addColorStop(0, '#8a5c33'); gnd.addColorStop(1, '#5c3c20');
  ctx.fillStyle = gnd; ctx.fillRect(-r - 8, pitchPx, (r + 8) * 2, r + 8);
  ctx.fillStyle = '#ffffff'; ctx.fillRect(-r, pitchPx - 1.2, r * 2, 2.4);
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  for (const off of [-24, -12, 12, 24]) ctx.fillRect(-13, pitchPx + off, 26, 1.8);
  ctx.restore();
  // Fixed aircraft symbol.
  ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 3.4; ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx - 30, cy); ctx.lineTo(cx - 10, cy); ctx.lineTo(cx - 10, cy + 7);
  ctx.moveTo(cx + 30, cy); ctx.lineTo(cx + 10, cy); ctx.lineTo(cx + 10, cy + 7);
  ctx.stroke();
  ctx.fillStyle = '#ffd166';
  ctx.beginPath(); ctx.arc(cx, cy, 3.4, 0, 7); ctx.fill();
  gaugeLabel(ctx, cx, cy + r + 17, 'ATTITUDE');
}

function drawDialGauge(ctx, cx, cy, r, spec) {
  gaugeBezel(ctx, cx, cy, r);
  ctx.fillStyle = '#101623';
  ctx.beginPath(); ctx.arc(cx, cy, r - 5, 0, 7); ctx.fill();
  const a0 = Math.PI * 0.78, a1 = Math.PI * 2.22;
  ctx.textAlign = 'center';
  spec.ticks.forEach((t, i) => {
    const a = a0 + (a1 - a0) * (i / (spec.ticks.length - 1));
    const x1 = cx + Math.cos(a) * (r - 12), y1 = cy + Math.sin(a) * (r - 12);
    const x2 = cx + Math.cos(a) * (r - 19), y2 = cy + Math.sin(a) * (r - 19);
    ctx.strokeStyle = '#cfe3ff'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
    ctx.fillStyle = 'rgba(207,227,255,0.85)';
    ctx.font = '600 10.5px Georgia, serif';
    ctx.fillText(t, cx + Math.cos(a) * (r - 29), cy + Math.sin(a) * (r - 29) + 3.5);
  });
  // Lit arc up to the needle.
  ctx.strokeStyle = spec.colour; ctx.lineWidth = 4.5; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.arc(cx, cy, r - 10, a0, a0 + (a1 - a0) * spec.frac); ctx.stroke();
  const na = a0 + (a1 - a0) * spec.frac;
  ctx.strokeStyle = '#ffe9c4'; ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(cx - Math.cos(na) * 8, cy - Math.sin(na) * 8);
  ctx.lineTo(cx + Math.cos(na) * (r - 15), cy + Math.sin(na) * (r - 15));
  ctx.stroke();
  ctx.fillStyle = '#c9973f';
  ctx.beginPath(); ctx.arc(cx, cy, 5, 0, 7); ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = '700 19px Georgia, serif';
  ctx.fillText(String(spec.value), cx, cy + 30);
  ctx.fillStyle = 'rgba(207,227,255,0.7)';
  ctx.font = '10.5px Georgia, serif';
  ctx.fillText(spec.unit, cx, cy + 42);
  gaugeLabel(ctx, cx, cy + r + 17, spec.label);
}

function gaugeBezel(ctx, cx, cy, r) {
  const grad = ctx.createRadialGradient(cx - r * 0.4, cy - r * 0.5, r * 0.2, cx, cy, r + 4);
  grad.addColorStop(0, '#5a5148'); grad.addColorStop(0.75, '#2c2723'); grad.addColorStop(1, '#171310');
  ctx.fillStyle = grad;
  ctx.beginPath(); ctx.arc(cx, cy, r + 3, 0, 7); ctx.fill();
  ctx.strokeStyle = '#c9973f'; ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.arc(cx, cy, r + 3, 0, 7); ctx.stroke();
  // Warm backlight spill.
  const glow = ctx.createRadialGradient(cx, cy, r * 0.4, cx, cy, r + 16);
  glow.addColorStop(0, 'rgba(255,190,100,0.13)'); glow.addColorStop(1, 'rgba(255,190,100,0)');
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(cx, cy, r + 16, 0, 7); ctx.fill();
}
function gaugeLabel(ctx, cx, y, text) {
  ctx.fillStyle = 'rgba(255,233,196,0.9)';
  ctx.font = '700 11.5px Georgia, serif'; ctx.textAlign = 'center';
  ctx.fillText(text, cx, y);
}

function drawBarGauge(ctx, x, y, w, label, value, colour) {
  ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(255,233,196,0.9)';
  ctx.font = '700 12px Georgia, serif';
  ctx.fillText(label, x, y - 6);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#ffffff';
  ctx.font = '700 14px Georgia, serif';
  ctx.fillText(Math.round(value) + '%', x + w, y - 6);
  ctx.fillStyle = 'rgba(255,255,255,0.13)';
  roundRect(ctx, x, y, w, 13, 6); ctx.fill();
  ctx.fillStyle = colour;
  if (value > 1) { roundRect(ctx, x, y, Math.max(12, w * value / 100), 13, 6); ctx.fill(); }
  ctx.strokeStyle = 'rgba(201,151,63,0.7)'; ctx.lineWidth = 1.2;
  roundRect(ctx, x, y, w, 13, 6); ctx.stroke();
}

function drawThrottleQuadrant(ctx, x, y0, p) {
  ctx.fillStyle = 'rgba(255,233,196,0.9)';
  ctx.font = '700 12px Georgia, serif'; ctx.textAlign = 'center';
  ctx.fillText('THROTTLE', x + 26, y0 + 28);
  ctx.fillStyle = 'rgba(255,255,255,0.12)';
  roundRect(ctx, x + 18, y0 + 38, 16, 72, 8); ctx.fill();
  const ly = y0 + 38 + (1 - p.throttle) * 72;
  ctx.fillStyle = '#8a5c33';
  ctx.fillRect(x + 23, ly, 6, y0 + 110 - ly);
  const knob = ctx.createRadialGradient(x + 22, ly - 3, 2, x + 26, ly, 13);
  knob.addColorStop(0, '#e8573a'); knob.addColorStop(1, '#8c2f24');
  ctx.fillStyle = knob;
  ctx.beginPath(); ctx.arc(x + 26, ly, 12, 0, 7); ctx.fill();
  ctx.fillStyle = '#ffffff'; ctx.font = '700 13px Georgia, serif';
  ctx.fillText(Math.round(p.throttle * 100) + '%', x + 26, y0 + 126);
}

function drawPodRack(ctx, x, y0, p) {
  ctx.fillStyle = 'rgba(255,233,196,0.9)';
  ctx.font = '700 12px Georgia, serif'; ctx.textAlign = 'left';
  ctx.fillText('SUPPLY PODS · SPACE', x, y0 + 28);
  for (let i = 0; i < 8; i++) {
    const px = x + i * 21, py = y0 + 42;
    ctx.fillStyle = i < p.pods ? '#c96a2e' : 'rgba(255,255,255,0.10)';
    roundRect(ctx, px, py, 16, 20, 3); ctx.fill();
    if (i < p.pods) {
      ctx.fillStyle = '#f4ead8'; ctx.fillRect(px, py + 7, 16, 4);
      ctx.fillStyle = '#7a3c18'; ctx.fillRect(px + 6.5, py, 3, 20);
    }
  }
  ctx.fillStyle = 'rgba(207,227,255,0.6)';
  ctx.font = '12px Georgia, serif';
  ctx.fillText('Shift/Ctrl throttle · P pause · M mute', x, y0 + 92);
  ctx.fillText('Mouse steers · click drops a pod', x, y0 + 110);
}

function drawWarnings(ctx, W, H, state) {
  const msgs = [];
  if (state.stalled) msgs.push(['STALL — nose down, add throttle', '#ff5a4e']);
  else if (state.clearance !== undefined && state.clearance < 42 && !state.plane.landed)
    msgs.push(['TERRAIN — climb!', '#ffb454']);
  if (state.gust > 0.45) msgs.push(['RIDGE GUSTS', '#ffd166']);
  if (state.plane.fuel < 18 && state.plane.fuel > 0) msgs.push(['LOW FUEL — thread a gate or land', '#ffb454']);
  if (state.plane.fuel <= 0) msgs.push(['FUEL EMPTY — glide to the lake', '#ff5a4e']);
  ctx.textAlign = 'center';
  msgs.slice(0, 2).forEach(([text, colour], i) => {
    const y = H - PANEL_H - 64 + i * 30;
    if (Math.sin(state.time * 7) > -0.55 || i > 0) {
      ctx.font = '700 19px Georgia, serif';
      const tw = ctx.measureText(text).width;
      ctx.fillStyle = 'rgba(40,8,8,0.62)';
      roundRect(ctx, W / 2 - tw / 2 - 14, y - 21, tw + 28, 29, 8); ctx.fill();
      ctx.fillStyle = colour;
      ctx.fillText(text, W / 2, y);
    }
  });
  if (state.message && state.time < state.messageUntil) {
    ctx.font = '700 23px Georgia, serif';
    const tw = ctx.measureText(state.message).width;
    ctx.fillStyle = 'rgba(8,20,16,0.66)';
    roundRect(ctx, W / 2 - tw / 2 - 18, 118, tw + 36, 38, 10); ctx.fill();
    ctx.fillStyle = '#a8ffc9';
    ctx.fillText(state.message, W / 2, 144);
  }
}

export function panelBox(ctx, x, y, w, h, r) {
  ctx.fillStyle = 'rgba(9,16,38,0.78)';
  roundRect(ctx, x, y, w, h, r); ctx.fill();
  ctx.strokeStyle = 'rgba(150,190,255,0.35)'; ctx.lineWidth = 1.2;
  roundRect(ctx, x, y, w, h, r); ctx.stroke();
}
export function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y); ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r); ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h); ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r); ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}
export function formatTime(t) {
  const m = Math.floor(t / 60), s = Math.floor(t % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}
