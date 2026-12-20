// main.js — Aurora Ridge Rescue: game state, the render loop, menu and
// end-of-sortie screens, and deterministic screenshot scenes (?shot=...).
// Fly a skiplane over a twilight valley under the aurora: drop supply pods
// to stranded camps, thread aurora gates for fuel, and land on the ice.

import {
  drawSky, drawFarRidges, drawTerrain, makeProjector, valleyCentre, terrainHeight,
} from './world-terrain.js';
import { drawWorldProps, drawBushPlane } from './aircraft-render.js';
import { drawHud, panelBox, roundRect, formatTime } from './hud-instruments.js';
import { MISSIONS, CAMPS, GATES, currentTarget, missionComplete, resetMissionWorld } from './missions.js';
import { newPlane, stepFlight, dropPod, clamp } from './flight-model.js';
import { createInput } from './input-controls.js';
import { createAudio } from './audio-engine.js';

const W = 1280, H = 720;
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const audio = createAudio();
const params = new URLSearchParams(location.search);

function fitCanvas() {
  const scale = Math.min(innerWidth / W, innerHeight / H);
  canvas.style.width = Math.floor(W * scale) + 'px';
  canvas.style.height = Math.floor(H * scale) + 'px';
}
addEventListener('resize', fitCanvas);
fitCanvas();

function freshState(missionIndex) {
  resetMissionWorld();
  return {
    mode: 'menu',               // menu | flying | paused | won | lost
    mission: MISSIONS[missionIndex],
    missionIndex,
    plane: newPlane(),
    pods: [], time: 0, score: 0,
    campsServed: 0, gatesFlown: 0, landedClean: false,
    stalled: false, gust: 0, clearance: 999,
    message: '', messageUntil: -1, endReason: '',
    camZoom: 1, warnAt: 0,
  };
}
let state = freshState(0);
let selectedMission = 0;

function startMission(index) {
  state = freshState(index);
  state.mode = 'flying';
  say(state.mission.title + ' — good flying!', 3.2);
  audio.ensureStarted();
}
function say(text, seconds = 2.6) {
  state.message = text;
  state.messageUntil = state.time + seconds;
}

const input = createInput(canvas, {
  onKey(code) {
    audio.ensureStarted();
    if (state.mode === 'menu') {
      const idx = MISSIONS.findIndex(m => 'Digit' + m.key === code);
      if (idx >= 0) { selectedMission = idx; startMission(idx); }
      else if (code === 'Enter' || code === 'Space') startMission(selectedMission);
      return;
    }
    if (code === 'KeyM') { say(audio.toggleMute() ? 'Sound off' : 'Sound on', 1.4); return; }
    if (state.mode === 'flying') {
      if (code === 'Space') tryDropPod();
      else if (code === 'KeyP' || code === 'Escape') state.mode = 'paused';
      else if (code === 'KeyR') startMission(state.missionIndex);
    } else if (state.mode === 'paused') {
      if (code === 'KeyP' || code === 'Escape' || code === 'Enter') state.mode = 'flying';
      else if (code === 'KeyR') startMission(state.missionIndex);
    } else if (state.mode === 'won' || state.mode === 'lost') {
      if (code === 'KeyR' || code === 'Enter') startMission(state.missionIndex);
      else if (code === 'Escape') { state = freshState(selectedMission); }
    }
  },
  onClick() {
    audio.ensureStarted();
    if (state.mode === 'menu') startMission(selectedMission);
    else if (state.mode === 'flying') tryDropPod();
    else if (state.mode === 'paused') state.mode = 'flying';
  },
  onWheel(dir) {
    if (state.mode === 'flying') {
      state.plane.throttle = clamp(state.plane.throttle + dir * 0.06, 0, 1);
    }
  },
});

function tryDropPod() {
  const pod = dropPod(state);
  if (pod) { audio.podDropped(); say('Pod away!', 1.2); }
  else if (state.plane.pods <= 0) say('No pods left — land on the lake to reload', 2.4);
}

function handleEvents(events) {
  for (const e of events) {
    if (e.type === 'gate') { audio.gateChime(); say('Aurora gate threaded · +fuel', 2.2); }
    else if (e.type === 'pod-delivered') { audio.podDelivered(); say(`${e.camp.name} supplied!`, 2.8); }
    else if (e.type === 'pod-missed') { audio.podMissed(); say('Pod missed the ring', 2); }
    else if (e.type === 'scrape') { audio.scrape(); say(`Terrain strike! Hull -${e.damage}%`, 2.4); }
    else if (e.type === 'landed') {
      audio.landed();
      say(e.clean ? 'Touchdown on the ice — clean landing!' : 'Down on the runway · refuelled & reloaded', 3);
      state.score += e.clean ? 500 : 150;
    }
    else if (e.type === 'landed-ice') { audio.landed(); say('Down on the lake ice — taxi to the runway lights', 2.6); }
    else if (e.type === 'takeoff') say('Airborne again', 1.6);
    else if (e.type === 'fuel-empty') say('Fuel empty — glide for the frozen lake', 3);
    else if (e.type === 'crashed') endSortie(false, 'The skiplane came apart on the ridge. The camps still wait under the aurora.');
  }
  if (state.mode === 'flying' && missionComplete(state)) {
    const bonus = Math.round(state.plane.fuel + state.plane.hull);
    state.score += bonus;
    endSortie(true, `${state.mission.title} complete in ${formatTime(state.time)}. Fuel and hull bonus +${bonus}.`);
  }
}
function endSortie(won, reason) {
  state.mode = won ? 'won' : 'lost';
  state.endReason = reason;
  audio.fanfare(won);
  audio.updateEngine(0, 0, false);
}

// ---- rendering ----------------------------------------------------------

function cameraFor() {
  const p = state.plane;
  const dist = 58 / state.camZoom;
  return {
    x: p.x - p.vx * 0.16,
    y: p.y + 13.5 / state.camZoom,
    z: p.z - dist,
    pitch: p.pitch * 0.45,
  };
}

function render() {
  const cam = cameraFor();
  const proj = makeProjector(cam, W, H);
  drawSky(ctx, W, H, state.time, cam.x);
  drawFarRidges(ctx, W, proj.horizon, cam.x, cam.z);
  drawTerrain(ctx, W, H, cam, proj);
  drawWorldProps(ctx, W, H, cam, proj, state.time, state);
  // The plane itself, projected from the chase camera so bank and drift show.
  const pp = proj.project(state.plane.x, state.plane.y, state.plane.z);
  if (pp) drawBushPlane(ctx, pp.x, pp.y, 1.02 * state.camZoom, state.plane, state.time);
  drawHud(ctx, W, H, state, currentTarget(state), proj);
  if (state.mode === 'menu') drawMenu();
  else if (state.mode === 'paused') drawPaused();
  else if (state.mode === 'won' || state.mode === 'lost') drawEndScreen();
}

function drawMenu() {
  ctx.fillStyle = 'rgba(6,10,30,0.42)';
  ctx.fillRect(0, 0, W, H - 132);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffb454';
  ctx.font = '700 21px Georgia, serif';
  ctx.fillText('T W I L I G H T   R E S C U E   F L I G H T S', W / 2, 118);
  ctx.fillStyle = '#ffffff';
  ctx.font = '700 74px Georgia, serif';
  ctx.shadowColor = 'rgba(80,255,190,0.55)'; ctx.shadowBlur = 26;
  ctx.fillText('Aurora Ridge Rescue', W / 2, 186);
  ctx.shadowBlur = 0;
  ctx.fillStyle = '#dbe9ff';
  ctx.font = 'italic 20px Georgia, serif';
  ctx.fillText('Drop supplies to stranded camps, thread the aurora gates, land on the frozen lake.', W / 2, 222);
  MISSIONS.forEach((m, i) => {
    const x = W / 2 - 492 + i * 336, y = 258, w = 312, h = 168;
    panelBox(ctx, x, y, w, h, 14);
    if (i === selectedMission) {
      ctx.strokeStyle = '#ffb454'; ctx.lineWidth = 3;
      roundRect(ctx, x, y, w, h, 14); ctx.stroke();
    }
    ctx.textAlign = 'left';
    ctx.fillStyle = '#ffb454'; ctx.font = '700 15px Georgia, serif';
    ctx.fillText('PRESS ' + m.key, x + 20, y + 34);
    ctx.fillStyle = '#ffffff'; ctx.font = '700 21px Georgia, serif';
    wrapText(m.title.replace(/^Mission \d — /, ''), x + 20, y + 66, w - 40, 25);
    ctx.fillStyle = 'rgba(219,233,255,0.88)'; ctx.font = '15.5px Georgia, serif';
    wrapText(m.brief, x + 20, y + 104, w - 40, 20);
  });
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffe9c4'; ctx.font = '700 19px Georgia, serif';
  ctx.fillText('Arrows / WASD or mouse — fly · Shift/Ctrl — throttle · SPACE — drop pod · P — pause', W / 2, 478);
  ctx.fillStyle = 'rgba(219,233,255,0.8)'; ctx.font = '16px Georgia, serif';
  ctx.fillText('Press 1, 2 or 3 to take off. Watch fuel and hull: gates refuel, the lake runway repairs.', W / 2, 508);
}

function drawPaused() {
  ctx.fillStyle = 'rgba(6,10,30,0.55)';
  ctx.fillRect(0, 0, W, H - 132);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff'; ctx.font = '700 52px Georgia, serif';
  ctx.fillText('Paused', W / 2, 270);
  ctx.fillStyle = '#dbe9ff'; ctx.font = '19px Georgia, serif';
  ctx.fillText('P or click to resume · R to restart the sortie · M for sound', W / 2, 312);
  ctx.fillText('Arrows/WASD or mouse steer · Shift/Ctrl throttle · SPACE drops a pod', W / 2, 344);
}

function drawEndScreen() {
  const won = state.mode === 'won';
  ctx.fillStyle = won ? 'rgba(6,26,18,0.52)' : 'rgba(30,8,10,0.55)';
  ctx.fillRect(0, 0, W, H - 132);
  ctx.textAlign = 'center';
  ctx.fillStyle = won ? '#6effa8' : '#ff8a7a';
  ctx.font = '700 60px Georgia, serif';
  ctx.fillText(won ? 'Sortie Complete' : 'Sortie Lost', W / 2, 240);
  ctx.fillStyle = '#ffffff'; ctx.font = '20px Georgia, serif';
  wrapTextCentred(state.endReason, W / 2, 288, 760, 27);
  ctx.fillStyle = '#ffe9c4'; ctx.font = '700 24px Georgia, serif';
  ctx.fillText(`Score ${state.score} · Time ${formatTime(state.time)} · Fuel ${Math.round(state.plane.fuel)}% · Hull ${Math.round(state.plane.hull)}%`, W / 2, 372);
  ctx.fillStyle = '#dbe9ff'; ctx.font = '18px Georgia, serif';
  ctx.fillText('Press R to fly it again · Esc for the mission board', W / 2, 414);
}

function wrapText(text, x, y, maxW, lineH) {
  let line = '', cy = y;
  for (const word of text.split(' ')) {
    if (ctx.measureText(line + word).width > maxW && line) {
      ctx.fillText(line, x, cy); line = ''; cy += lineH;
    }
    line += word + ' ';
  }
  if (line) ctx.fillText(line, x, cy);
  return cy;
}
function wrapTextCentred(text, cx, y, maxW, lineH) {
  let line = '', cy = y;
  for (const word of text.split(' ')) {
    if (ctx.measureText(line + word).width > maxW && line) {
      ctx.fillText(line, cx, cy); line = ''; cy += lineH;
    }
    line += word + ' ';
  }
  if (line) ctx.fillText(line, cx, cy);
}

// ---- deterministic screenshot scenes ------------------------------------
// ?shot=cover|drop|landing|panel freezes a rich in-game moment: aircraft in
// frame over recognisable terrain, target ring or runway ahead, HUD lit.
function setupShot(name) {
  const p = () => state.plane;
  if (name === 'cover') {
    state = freshState(0); state.mode = 'flying'; state.time = 42;
    Object.assign(p(), { x: valleyCentre(240) - 30, y: 172, z: 240, speed: 63, throttle: 0.68, roll: 0.16, pitch: 0.08, vx: 7, fuel: 88, hull: 100, pods: 6 });
    say('Ember Creek Camp ahead — line up the drop', 99);
  } else if (name === 'drop') {
    state = freshState(0); state.mode = 'flying'; state.time = 97;
    Object.assign(p(), { x: CAMPS[0].x + 14, y: 152, z: 745, speed: 54, throttle: 0.55, roll: -0.10, pitch: 0.02, vx: -3, fuel: 76, hull: 94, pods: 4 });
    state.campsServed = 1; state.score = 400;
    CAMPS[3].served = true;
    state.pods.push({ x: CAMPS[0].x + 48, y: 120, z: 928, vx: 0, vy: -7, vz: 18, chute: 1, landed: false, good: false });
    say('Pod away — drifting to Ember Creek Camp', 99);
  } else if (name === 'landing') {
    state = freshState(2); state.mode = 'flying'; state.time = 151;
    Object.assign(p(), { x: valleyCentre(2740) + 62, y: 82, z: 2740, speed: 52, throttle: 0.34, roll: -0.07, pitch: -0.07, vy: -4, vx: -6, fuel: 58, hull: 88, pods: 3 });
    state.score = 250;
    say('Frozen lake runway ahead — gentle sink, under 58 m/s', 99);
  } else if (name === 'panel') {
    state = freshState(1); state.mode = 'flying'; state.time = 203;
    Object.assign(p(), { x: valleyCentre(1680) + 40, y: 196, z: 1680, speed: 74, throttle: 0.84, roll: -0.34, pitch: 0.14, vx: -16, vy: 5, fuel: 64, hull: 82, pods: 5 });
    state.gatesFlown = 2; state.score = 500; state.camZoom = 1.08;
    GATES[0].flown = true; GATES[1].flown = true;
    say('Banking for the next aurora gate', 99);
  }
  state.clearance = p().y - terrainHeight(p().x, p().z);
}

// Headless self-test: ?selftest=1 flies scripted inputs and reports in DOM.
function runSelfTest() {
  startMission(0);
  const script = [
    { pitch: 0.4, roll: 0.2, throttleDelta: 1 }, { pitch: 0, roll: -0.5, throttleDelta: 0 },
    { pitch: -0.3, roll: 0, throttleDelta: -0.5 }, { pitch: 0.2, roll: 0.6, throttleDelta: 0.5 },
  ];
  let dropped = false;
  for (let i = 0; i < 900; i++) {
    handleEvents(stepFlight(state, script[Math.floor(i / 225) % 4], 1 / 30));
    if (i === 300 && !dropped) { dropped = !!dropPod(state); }
    if (state.mode !== 'flying') break;
  }
  render();
  const p = state.plane;
  const report = `SELFTEST ok mode=${state.mode} z=${p.z.toFixed(0)} y=${p.y.toFixed(0)} ` +
    `speed=${p.speed.toFixed(0)} fuel=${p.fuel.toFixed(0)} hull=${p.hull.toFixed(0)} dropped=${dropped} pods=${p.pods}`;
  const el = document.getElementById('fallback');
  el.style.display = 'block'; el.textContent = report;
  document.title = report;
}

// ---- main loop ------------------------------------------------------------

const shot = params.get('shot');
if (shot) setupShot(shot);
if (params.get('selftest')) runSelfTest();

let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (shot || params.get('selftest')) { render(); return; }
  if (state.mode === 'menu') {
    // Gentle autopilot behind the mission board.
    state.time += dt;
    const p = state.plane;
    p.z += 42 * dt; if (p.z > 2400) p.z = 120;
    p.x += (valleyCentre(p.z) - p.x) * dt * 0.4;
    p.y = 185 + Math.sin(state.time * 0.4) * 16;
    p.roll = Math.sin(state.time * 0.35) * 0.14;
    p.pitch = Math.cos(state.time * 0.4) * 0.06;
    p.propAngle += dt * 30;
  } else if (state.mode === 'flying') {
    const controls = input.readControls(now / 1000);
    handleEvents(stepFlight(state, controls, dt));
    audio.updateEngine(state.plane.throttle, state.plane.speed, true);
    if ((state.stalled || state.plane.fuel < 12) && state.time - state.warnAt > 1.1) {
      state.warnAt = state.time; audio.warning();
    }
  }
  render();
}
requestAnimationFrame(frame);
window.__auroraRidgeRescue = { get state() { return state; }, startMission };
