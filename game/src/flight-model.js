// flight-model.js — how the bush plane flies: throttle and speed, pitch
// and bank, stall and gusts, fuel and hull, supply pods under parachutes,
// gate checks, and what counts as a landing versus a crash.

import { terrainHeight, isOnRunway, isOnLake, WORLD_LENGTH, VALLEY_HALF } from './world-terrain.js';
import { CAMPS, GATES } from './missions.js';

export const STALL_SPEED = 30;
export const MAX_SPEED = 98;

export function newPlane() {
  return {
    x: 0, y: 185, z: 120,          // metres: lateral, altitude, down-valley
    vx: 0, vy: 0, speed: 56,       // lateral / vertical velocity, airspeed m/s
    throttle: 0.62, pitch: 0, roll: 0, heading: 352,
    fuel: 100, hull: 100, pods: 6, landed: false, propAngle: 0,
  };
}

// Advance the plane one step. `controls` is {pitch, roll, throttleDelta}
// each in -1..1. Returns events the caller turns into sound and messages.
export function stepFlight(state, controls, dt) {
  const p = state.plane, events = [];
  state.time += dt;

  // Throttle spools toward the lever; speed chases throttle, trading
  // altitude for knots when climbing or diving.
  p.throttle = clamp(p.throttle + controls.throttleDelta * dt * 0.55, 0, 1);
  const targetSpeed = 24 + p.throttle * (MAX_SPEED - 24);
  p.speed += (targetSpeed - p.speed) * Math.min(1, dt * 0.55);
  p.speed -= p.vy * dt * 0.32;
  p.speed = clamp(p.speed, 16, MAX_SPEED + 14);

  // Pitch and bank answer faster with airspeed over the wings.
  const authority = clamp((p.speed - 18) / 55, 0.25, 1.15);
  p.pitch += (controls.pitch * 0.5 - p.pitch) * Math.min(1, dt * 3.2);
  p.roll += (controls.roll * 0.85 - p.roll) * Math.min(1, dt * 2.6);

  // Ridge gusts: deterministic turbulence near the high shoulders.
  const gust = gustStrength(p);
  state.gust = gust;
  const gustRoll = Math.sin(state.time * 2.7 + p.z * 0.01) * gust * 0.35;
  const gustLift = Math.sin(state.time * 3.9 + p.x * 0.02) * gust * 7;

  const stalled = p.speed < STALL_SPEED && !p.landed;
  state.stalled = stalled;
  const climb = p.pitch * 26 * authority - (stalled ? 15 : 0) + gustLift;
  p.vy += (climb - p.vy) * Math.min(1, dt * 1.9);
  const lateral = Math.sin(p.roll + gustRoll) * p.speed * 0.62;
  p.vx += (lateral - p.vx) * Math.min(1, dt * 2.2);
  p.heading = (352 + Math.atan2(p.vx, Math.max(20, p.speed)) * 180 / Math.PI + 360) % 360;

  if (p.landed) {
    // Rolling on the ice: steering is gentle, throttle lifts you off again.
    p.vy = 0; p.vx *= Math.max(0, 1 - dt * 2.4);
    p.y = terrainHeight(p.x, p.z) + 2.2;
    if (p.throttle > 0.72 && p.speed > 44) {
      p.landed = false; p.vy = 6;
      events.push({ type: 'takeoff' });
    }
  } else {
    p.y += p.vy * dt;
  }
  p.x = clamp(p.x + p.vx * dt, -VALLEY_HALF - 260, VALLEY_HALF + 260);
  p.z += p.speed * dt * (p.landed ? 0.85 : 1);
  if (p.z >= WORLD_LENGTH) { p.z -= WORLD_LENGTH; events.push({ type: 'lap' }); }
  p.propAngle += dt * (6 + p.throttle * 46);

  // Fuel burns with throttle; an empty tank means a glide and a forced landing.
  if (!p.landed) p.fuel = Math.max(0, p.fuel - dt * (0.55 + p.throttle * 1.5));
  if (p.fuel <= 0 && p.throttle > 0) { p.throttle = 0; events.push({ type: 'fuel-empty' }); }

  checkTerrainContact(state, events);
  checkGates(state, events);
  stepPods(state, dt, events);
  return events;
}

function gustStrength(p) {
  const shoulder = clamp((Math.abs(p.x) - 260) / 380, 0, 1);
  const lowOverRidge = clamp(1 - (p.y - terrainHeight(p.x, p.z)) / 190, 0, 1);
  return shoulder * lowOverRidge;
}

function checkTerrainContact(state, events) {
  const p = state.plane;
  if (p.landed) return;
  const ground = terrainHeight(p.x, p.z);
  const clearance = p.y - ground;
  state.clearance = clearance;
  if (clearance > 2.2) return;
  const gentle = p.vy > -7.5 && Math.abs(p.roll) < 0.42;
  if (isOnRunway(p.x, p.z) && gentle && p.speed < 62) {
    p.landed = true; p.y = ground + 2.2; p.vy = 0;
    const clean = p.speed < 58 && state.mission.kind === 'landing';
    if (clean && !state.landedClean) state.landedClean = true;
    p.fuel = Math.min(100, p.fuel + 55);
    p.hull = Math.min(100, p.hull + 30);
    p.pods = Math.min(8, p.pods + 3);
    events.push({ type: 'landed', clean });
    return;
  }
  if (isOnLake(p.x, p.z) && gentle && p.speed < 50) {
    p.landed = true; p.y = ground + 2.2; p.vy = 0;
    events.push({ type: 'landed-ice' });
    return;
  }
  // Scraping a slope or slamming the ice: hull damage and a bounce away.
  const impact = Math.abs(p.vy) + Math.max(0, p.speed - 55) * 0.5;
  const damage = 12 + impact * 1.6;
  p.hull = Math.max(0, p.hull - damage);
  p.y = ground + 9; p.vy = Math.max(p.vy, 7);
  p.speed = Math.max(30, p.speed - 14);
  events.push({ type: 'scrape', damage: Math.round(damage) });
  if (p.hull <= 0) events.push({ type: 'crashed' });
}

function checkGates(state, events) {
  const p = state.plane;
  for (const g of GATES) {
    if (g.flown) continue;
    const dz = p.z - g.z;
    if (Math.abs(dz) > p.speed * 0.05 + 3) continue;
    const dx = p.x - g.x, dy = p.y - g.y;
    if (dx * dx + dy * dy < g.radius * g.radius) {
      g.flown = true;
      state.gatesFlown++;
      p.fuel = Math.min(100, p.fuel + 34);
      state.score += 250;
      events.push({ type: 'gate', gate: g });
    }
  }
}

// Supply pods: released with the plane's velocity, drag opens the chute,
// and the ring around a camp decides whether the drop counts.
export function dropPod(state) {
  const p = state.plane;
  if (p.pods <= 0 || p.landed) return null;
  p.pods--;
  const pod = {
    x: p.x, y: p.y - 3, z: p.z + 6,
    vx: p.vx * 0.8, vy: Math.min(0, p.vy), vz: p.speed * 0.92,
    chute: 0, landed: false, good: false,
  };
  state.pods.push(pod);
  return pod;
}

function stepPods(state, dt, events) {
  for (const pod of state.pods) {
    if (pod.landed) continue;
    pod.chute = Math.min(1, pod.chute + dt * 1.6);
    pod.vy -= 26 * dt * (1 - pod.chute * 0.86);
    pod.vy = Math.max(pod.vy, -7.5);
    pod.vz *= Math.max(0, 1 - dt * (0.25 + pod.chute * 1.1));
    pod.vx *= Math.max(0, 1 - dt * 0.7);
    pod.x += pod.vx * dt; pod.y += pod.vy * dt; pod.z += pod.vz * dt;
    if (pod.z >= WORLD_LENGTH) pod.z -= WORLD_LENGTH;
    const ground = terrainHeight(pod.x, pod.z);
    if (pod.y <= ground + 1) {
      pod.y = ground + 1; pod.landed = true;
      const camp = CAMPS.find(c => !c.served &&
        Math.hypot(c.x - pod.x, wrapDz(c.z - pod.z)) < 58);
      if (camp) {
        camp.served = true; pod.good = true;
        state.campsServed++; state.score += 400;
        events.push({ type: 'pod-delivered', camp });
      } else {
        events.push({ type: 'pod-missed', pod });
      }
    }
  }
  state.pods = state.pods.filter(pod => !pod.landed || state.time - (pod.doneAt ??= state.time) < 9);
}

export function wrapDz(dz) {
  while (dz > WORLD_LENGTH / 2) dz -= WORLD_LENGTH;
  while (dz < -WORLD_LENGTH / 2) dz += WORLD_LENGTH;
  return dz;
}
export function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
