// aircraft-render.js — drawing the things that fly and wait below: the
// red-and-cream bush plane in chase view, stranded camps with their drop
// rings, aurora gates, and supply pods under parachutes.

import { CAMPS, GATES } from './missions.js';
import { wrapDz } from './flight-model.js';

// Camps and gates ahead of the camera, far ones first so near ones overlap.
export function drawWorldProps(ctx, W, H, cam, proj, time, state) {
  const items = [];
  for (const camp of CAMPS) {
    const dz = wrapDz(camp.z - cam.z);
    if (dz > 10 && dz < 2300) items.push({ dz, draw: () => drawCamp(ctx, camp, cam, proj, time) });
  }
  for (const gate of GATES) {
    const dz = wrapDz(gate.z - cam.z);
    if (dz > 10 && dz < 2300) items.push({ dz, draw: () => drawGate(ctx, gate, cam, proj, time) });
  }
  for (const pod of state.pods) {
    const dz = wrapDz(pod.z - cam.z);
    if (dz > -30 && dz < 1600) items.push({ dz, draw: () => drawPod(ctx, pod, cam, proj) });
  }
  items.sort((a, b) => b.dz - a.dz);
  for (const item of items) item.draw();
}

function drawCamp(ctx, camp, cam, proj, time) {
  const wz = cam.z + wrapDz(camp.z - cam.z);
  const base = proj.project(camp.x, camp.y, wz);
  if (!base) return;
  const s = base.s;
  // Glowing drop ring on the snow, pulsing until the camp is served.
  const ringR = 58 * s;
  ctx.save();
  ctx.translate(base.x, base.y);
  ctx.scale(1, 0.30);
  ctx.beginPath(); ctx.arc(0, 0, ringR, 0, 7);
  ctx.strokeStyle = camp.served ? 'rgba(110,255,170,0.85)' : camp.colour;
  ctx.lineWidth = Math.max(1.5, 3.2 * s);
  ctx.globalAlpha = camp.served ? 0.8 : 0.72 + Math.sin(time * 3.4) * 0.28;
  ctx.stroke();
  ctx.beginPath(); ctx.arc(0, 0, ringR * 0.62, 0, 7);
  ctx.globalAlpha *= 0.55; ctx.stroke();
  ctx.restore();
  ctx.globalAlpha = 1;
  // Beacon light column so the camp can be found from altitude.
  const beam = ctx.createLinearGradient(0, base.y - 190 * s, 0, base.y);
  beam.addColorStop(0, 'rgba(255,190,90,0)');
  beam.addColorStop(1, camp.served ? 'rgba(110,255,170,0.35)' : 'rgba(255,190,90,0.5)');
  ctx.fillStyle = beam;
  const beamW = Math.min(14, Math.max(2, 9 * s)), beamH = Math.min(230, 190 * s);
  ctx.fillRect(base.x - beamW / 2, base.y - beamH, beamW, beamH);
  // Three tents with lit doorways and a campfire.
  const tents = [[-26, 0], [4, 10], [30, -4]];
  for (const [tx, tz] of tents) {
    const p = proj.project(camp.x + tx, camp.y, wz + tz);
    if (!p) continue;
    const w = 17 * p.s, h = 11 * p.s;
    ctx.fillStyle = '#8a4b2f';
    ctx.beginPath();
    ctx.moveTo(p.x - w / 2, p.y); ctx.lineTo(p.x + w / 2, p.y); ctx.lineTo(p.x, p.y - h);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#e8eef7';
    ctx.beginPath();
    ctx.moveTo(p.x - w * 0.22, p.y - h * 0.62); ctx.lineTo(p.x + w * 0.22, p.y - h * 0.62);
    ctx.lineTo(p.x, p.y - h); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ffd98a';
    ctx.beginPath();
    ctx.moveTo(p.x - w * 0.13, p.y); ctx.lineTo(p.x + w * 0.13, p.y); ctx.lineTo(p.x, p.y - h * 0.5);
    ctx.closePath(); ctx.fill();
  }
  const fire = proj.project(camp.x + 2, camp.y + 1, wz - 16);
  if (fire) {
    const fr = Math.max(2, 15 * fire.s) * (1 + Math.sin(time * 11) * 0.16);
    const glow = ctx.createRadialGradient(fire.x, fire.y, 0, fire.x, fire.y, fr * 2.4);
    glow.addColorStop(0, 'rgba(255,214,140,0.95)');
    glow.addColorStop(0.4, 'rgba(255,140,60,0.55)');
    glow.addColorStop(1, 'rgba(255,120,40,0)');
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(fire.x, fire.y, fr * 2.4, 0, 7); ctx.fill();
  }
  if (base.dz < 1150) {
    ctx.font = `600 ${Math.max(11, Math.min(17, 15 * s + 6))}px Georgia, serif`;
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(8,14,34,0.55)';
    const label = camp.served ? camp.name + ' ✓ supplied' : camp.name;
    const tw = ctx.measureText(label).width;
    ctx.fillRect(base.x - tw / 2 - 7, base.y - 128 * s - 20, tw + 14, 22);
    ctx.fillStyle = '#ffe9c4';
    ctx.fillText(label, base.x, base.y - 128 * s - 4);
  }
}

function drawGate(ctx, gate, cam, proj, time) {
  const wz = cam.z + wrapDz(gate.z - cam.z);
  const c = proj.project(gate.x, gate.y, wz);
  if (!c) return;
  const r = gate.radius * c.s;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 3; i >= 0; i--) {
    ctx.beginPath(); ctx.arc(c.x, c.y, r + i * Math.max(1.5, 4 * c.s), 0, 7);
    ctx.strokeStyle = gate.flown
      ? `rgba(120,255,190,${0.10 + (3 - i) * 0.10})`
      : `rgba(80,255,190,${0.08 + (3 - i) * 0.13})`;
    ctx.lineWidth = Math.max(1.5, (5 - i) * c.s * 1.6);
    ctx.stroke();
  }
  // Sparkles travelling around the ring.
  ctx.fillStyle = 'rgba(200,255,230,0.95)';
  for (let i = 0; i < 10; i++) {
    const a = time * 1.4 + i * Math.PI / 5;
    ctx.beginPath();
    ctx.arc(c.x + Math.cos(a) * r, c.y + Math.sin(a) * r, Math.max(1.2, 2.6 * c.s), 0, 7);
    ctx.fill();
  }
  ctx.restore();
  if (c.dz < 680 && !gate.flown) {
    ctx.font = '600 13px Georgia, serif'; ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(190,255,225,0.95)';
    ctx.fillText('AURORA GATE · +FUEL', c.x, c.y - r - 12);
  }
}

function drawPod(ctx, pod, cam, proj) {
  const wz = cam.z + wrapDz(pod.z - cam.z);
  const p = proj.project(pod.x, pod.y, wz);
  if (!p) return;
  const s = p.s;
  if (pod.chute > 0.15 && !pod.landed) {
    const cw = 8.5 * s * pod.chute, cy = p.y - 11 * s;
    ctx.fillStyle = '#e8573a';
    ctx.beginPath();
    ctx.arc(p.x, cy, cw, Math.PI, 0);
    ctx.quadraticCurveTo(p.x, cy + cw * 0.42, p.x - cw, cy);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#f4ead8';
    ctx.beginPath();
    ctx.arc(p.x, cy, cw * 0.55, Math.PI, 0);
    ctx.quadraticCurveTo(p.x, cy + cw * 0.3, p.x - cw * 0.55, cy);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(240,240,240,0.85)'; ctx.lineWidth = Math.max(1, 1.4 * s);
    for (const fx of [-0.9, -0.3, 0.3, 0.9]) {
      ctx.beginPath(); ctx.moveTo(p.x + cw * fx, cy + 1); ctx.lineTo(p.x, p.y - 4 * s); ctx.stroke();
    }
  }
  const bw = 5.5 * s, bh = 4.6 * s;
  ctx.fillStyle = pod.good ? '#3fae6a' : '#c96a2e';
  ctx.fillRect(p.x - bw / 2, p.y - bh, bw, bh);
  ctx.fillStyle = '#f4ead8';
  ctx.fillRect(p.x - bw / 2, p.y - bh * 0.62, bw, bh * 0.2);
  ctx.fillStyle = '#7a3c18';
  ctx.fillRect(p.x - 1.2 * s, p.y - bh, 2.4 * s, bh);
}

// The bush plane from behind and slightly above: high wing, cream fuselage
// with a red cheatline, tail feathers, skis, and a blurred prop disc.
export function drawBushPlane(ctx, cx, cy, scale, plane, time) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(-plane.roll * 0.72);
  ctx.scale(scale, scale);
  const bob = Math.sin(time * 7.3) * 1.6;
  ctx.translate(0, bob);
  // Soft shadow-glow under the airframe keeps it readable over snow.
  ctx.fillStyle = 'rgba(6,10,28,0.30)';
  ctx.beginPath(); ctx.ellipse(0, 52, 150, 20, 0, 0, 7); ctx.fill();

  // Tailplane and fin first, behind the fuselage.
  ctx.fillStyle = '#b8352a';
  poly(ctx, [[-44, 28], [44, 28], [34, 40], [-34, 40]]);
  poly(ctx, [[-7, 30], [7, 30], [5, -34], [-3, -40]]);
  ctx.fillStyle = '#f2e7d3';
  poly(ctx, [[-4, -6], [5, -6], [5, -34], [-3, -40]]);

  // High wing with red tips and struts.
  const wingY = -26 - plane.pitch * 14;
  ctx.strokeStyle = 'rgba(40,36,34,0.9)'; ctx.lineWidth = 4;
  for (const side of [-1, 1]) {
    ctx.beginPath(); ctx.moveTo(side * 16, 16); ctx.lineTo(side * 104, wingY + 8); ctx.stroke();
  }
  const wingGrad = ctx.createLinearGradient(-168, 0, 168, 0);
  wingGrad.addColorStop(0, '#a02c22'); wingGrad.addColorStop(0.16, '#f2e7d3');
  wingGrad.addColorStop(0.5, '#fbf4e2'); wingGrad.addColorStop(0.84, '#f2e7d3');
  wingGrad.addColorStop(1, '#a02c22');
  ctx.fillStyle = wingGrad;
  roundedWing(ctx, -170, wingY - 8, 340, 19, 9);
  ctx.fillStyle = 'rgba(90,70,50,0.35)';
  ctx.fillRect(-170, wingY + 6, 340, 4);
  // Navigation lights: red left, green right, strobing white tail.
  navLight(ctx, -168, wingY + 1, '#ff4444', 1);
  navLight(ctx, 168, wingY + 1, '#37e08b', 1);
  if (Math.sin(time * 6) > 0.86) navLight(ctx, 0, 34, '#ffffff', 1.5);

  // Fuselage: tapered body seen from astern, cabin glass, cheatline.
  const body = ctx.createLinearGradient(-34, 0, 34, 0);
  body.addColorStop(0, '#d9c9a8'); body.addColorStop(0.5, '#fbf4e2'); body.addColorStop(1, '#d9c9a8');
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.moveTo(-15, -34);
  ctx.quadraticCurveTo(-30, -6, -27, 26);
  ctx.quadraticCurveTo(-24, 46, 0, 48);
  ctx.quadraticCurveTo(24, 46, 27, 26);
  ctx.quadraticCurveTo(30, -6, 15, -34);
  ctx.quadraticCurveTo(0, -42, -15, -34);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(120,90,60,0.20)';
  ctx.beginPath(); ctx.ellipse(-17, 8, 9, 34, 0.1, 0, 7); ctx.fill();
  ctx.beginPath(); ctx.ellipse(17, 8, 9, 34, -0.1, 0, 7); ctx.fill();
  ctx.fillStyle = '#b8352a';
  ctx.fillRect(-25, 20, 50, 7);
  // Cabin windows glowing warm from inside.
  const glass = ctx.createLinearGradient(0, -36, 0, -8);
  glass.addColorStop(0, '#ffe2a8'); glass.addColorStop(1, '#c97e3f');
  ctx.fillStyle = glass;
  ctx.beginPath();
  ctx.moveTo(-14, -32); ctx.quadraticCurveTo(0, -39, 14, -32);
  ctx.lineTo(16, -12); ctx.quadraticCurveTo(0, -6, -16, -12);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(60,44,30,0.8)'; ctx.lineWidth = 2.4; ctx.stroke();
  ctx.beginPath(); ctx.moveTo(0, -37); ctx.lineTo(0, -9); ctx.stroke();
  // Registration stripe on the tail.
  ctx.fillStyle = '#22304f';
  ctx.font = '700 11px Georgia, serif'; ctx.textAlign = 'center';
  ctx.fillText('ARR·07', 0, 16);

  // Ski landing gear.
  ctx.strokeStyle = '#3a3f4a'; ctx.lineWidth = 4.5;
  for (const side of [-1, 1]) {
    ctx.beginPath(); ctx.moveTo(side * 13, 40); ctx.lineTo(side * 34, 66); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(side * 4, 44); ctx.lineTo(side * 34, 66); ctx.stroke();
    ctx.fillStyle = '#8c2f24';
    ctx.beginPath();
    ctx.moveTo(side * 34 - 30, 70); ctx.lineTo(side * 34 + 34, 70);
    ctx.quadraticCurveTo(side * 34 + 46, 68, side * 34 + 44, 60);
    ctx.lineTo(side * 34 + 30, 64); ctx.lineTo(side * 34 - 26, 64);
    ctx.closePath(); ctx.fill();
  }

  // Propeller blur disc ahead of the nose, visible past the cabin top.
  const propY = -44 - plane.pitch * 10;
  ctx.save();
  ctx.translate(0, propY);
  ctx.scale(1, 0.30);
  ctx.fillStyle = `rgba(230,238,250,${0.10 + plane.throttle * 0.13})`;
  ctx.beginPath(); ctx.arc(0, 0, 62, 0, 7); ctx.fill();
  ctx.strokeStyle = 'rgba(240,246,255,0.35)'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(0, 0, 62, plane.propAngle, plane.propAngle + 4.4); ctx.stroke();
  ctx.restore();

  // Exhaust puffs in the cold air.
  ctx.fillStyle = 'rgba(235,242,252,0.30)';
  for (let i = 0; i < 4; i++) {
    const t = ((time * 2.2 + i * 0.25) % 1);
    ctx.beginPath();
    ctx.arc(20 + t * 26, 34 + t * 30, 3 + t * 9, 0, 7);
    ctx.fill();
  }
  ctx.restore();
}
function poly(ctx, pts) {
  ctx.beginPath();
  pts.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
  ctx.closePath(); ctx.fill();
}
function roundedWing(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + h / 2);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h / 2);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath(); ctx.fill();
}
function navLight(ctx, x, y, colour, k) {
  const glow = ctx.createRadialGradient(x, y, 0, x, y, 15 * k);
  glow.addColorStop(0, colour); glow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(x, y, 15 * k, 0, 7); ctx.fill();
}
