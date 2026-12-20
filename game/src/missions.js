// missions.js — the three rescue sorties over Aurora Ridge, where the
// stranded camps and aurora gates sit in the valley, and how each
// objective is judged complete.

import { valleyCentre, terrainHeight, LAKE } from './world-terrain.js';

// Stranded camps: tents, a beacon and a glowing drop ring on the snow.
// x is an offset from the valley centreline at that z.
export const CAMPS = [
  { id: 'camp-ember', name: 'Ember Creek Camp', z: 980, xOff: -120, colour: '#ffb454' },
  { id: 'camp-larch', name: 'Larch Hollow Camp', z: 1880, xOff: 150, colour: '#ff7a59' },
  { id: 'camp-fox', name: 'Foxglove Camp', z: 4320, xOff: -170, colour: '#ffd166' },
  { id: 'camp-stone', name: 'Stonebridge Camp', z: 5150, xOff: 110, colour: '#ff9e6e' },
].map(c => ({ ...c, x: valleyCentre(c.z) + c.xOff, y: 0, served: false }));
for (const c of CAMPS) c.y = terrainHeight(c.x, c.z);

// Aurora gates: rings of light hanging over the valley. Threading one
// tops up fuel — the ridge thermals charge the tanks, in this valley.
export const GATES = [
  { z: 620, xOff: 0, y: 150 }, { z: 1320, xOff: -190, y: 205 },
  { z: 2050, xOff: 180, y: 165 }, { z: 2520, xOff: -60, y: 235 },
  { z: 3980, xOff: 150, y: 185 }, { z: 4720, xOff: -150, y: 225 },
  { z: 5350, xOff: 40, y: 155 },
].map((g, i) => ({ ...g, id: 'gate-' + i, x: valleyCentre(g.z) + g.xOff, radius: 34, flown: false }));

export const MISSIONS = [
  {
    id: 'supply', key: '1', title: 'Mission 1 — Supply Run',
    brief: 'Drop supply pods (SPACE) into the glowing rings of 3 stranded camps. Lead the target: pods drift forward under their parachutes.',
    goal: 3, kind: 'drops',
  },
  {
    id: 'gates', key: '2', title: 'Mission 2 — Aurora Gates',
    brief: 'Thread 5 aurora gates. Each gate refuels you; ridge gusts will try to push you off line between them.',
    goal: 5, kind: 'gates',
  },
  {
    id: 'landing', key: '3', title: 'Mission 3 — Frozen Lake Landing',
    brief: 'Land on the ploughed ice runway on the frozen lake: gentle sink, under 58 m/s, between the amber lights. Then throttle up and climb away.',
    goal: 1, kind: 'landing',
  },
];

export function missionProgress(state) {
  const m = state.mission;
  if (m.kind === 'drops') return { done: state.campsServed, goal: m.goal, label: `Pods delivered ${state.campsServed}/${m.goal}` };
  if (m.kind === 'gates') return { done: state.gatesFlown, goal: m.goal, label: `Aurora gates ${state.gatesFlown}/${m.goal}` };
  return { done: state.landedClean ? 1 : 0, goal: 1, label: state.landedClean ? 'Lake landing logged' : 'Land on the frozen lake' };
}

export function missionComplete(state) {
  const p = missionProgress(state);
  return p.done >= p.goal;
}

// The next thing worth steering toward, for the HUD marker and minimap.
export function currentTarget(state) {
  const m = state.mission;
  if (m.kind === 'drops') {
    const open = CAMPS.filter(c => !c.served);
    if (open.length) return nearestAhead(state, open, c => ({ x: c.x, y: c.y + 58, z: c.z, name: c.name }));
  }
  if (m.kind === 'gates') {
    const open = GATES.filter(g => !g.flown);
    if (open.length) return nearestAhead(state, open, g => ({ x: g.x, y: g.y, z: g.z, name: 'Aurora gate' }));
  }
  const z = (LAKE.z0 + LAKE.z1) / 2;
  return nearestAhead(state, [{ z }], () => ({ x: valleyCentre(z), y: 4, z, name: 'Frozen lake runway' }));
}

function nearestAhead(state, items, toPoint) {
  let best = null, bestScore = Infinity;
  for (const item of items) {
    const p = toPoint(item);
    let dz = p.z - state.plane.z;
    // Valley wraps: a target behind you is ahead again next lap.
    while (dz < -200) dz += 5600;
    const score = dz < 0 ? 9000 - dz : dz;
    if (score < bestScore) { bestScore = score; best = { ...p, dz }; }
  }
  return best;
}

export function resetMissionWorld() {
  for (const c of CAMPS) c.served = false;
  for (const g of GATES) g.flown = false;
}
