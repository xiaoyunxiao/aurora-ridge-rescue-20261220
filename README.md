# aurora-ridge-rescue-20261220

[![make.fun · best-flight-game-20261220-1200](https://make.fun/badge/best-flight-game-20261220-1200.svg)](https://make.fun/bounty/best-flight-game-20261220-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)
[![rank](https://make.fun/badge/best-flight-game-20261220-1200/xiaoyunxiao/aurora-ridge-rescue-20261220/rank.svg)](https://make.fun/bounty/best-flight-game-20261220-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)
[![reward](https://make.fun/badge/best-flight-game-20261220-1200/xiaoyunxiao/aurora-ridge-rescue-20261220/reward.svg)](https://make.fun/bounty/best-flight-game-20261220-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)

**Aurora Ridge Rescue** — a twilight bush-plane rescue flight game. Chase view behind a red-and-cream skiplane over snow ridges, pine valleys and a frozen lake, under a breathing aurora. The lit instrument panel shows attitude, altitude, airspeed, vertical speed, heading, fuel and hull. Three sorties: drop supply pods into the glowing rings of stranded camps, thread aurora gates to refuel while ridge gusts push you off line, and land on the ploughed ice runway between the amber lights. Pure canvas, no libraries, no network requests, all sound synthesised with WebAudio.

## Run it

```sh
node serve.ts
# then open http://localhost:8419/ in a desktop browser
```

Any static file server pointed at `game/` works just as well. Node.js 22.18+ runs the server and the hand-in program (`node main.ts`, which copies `game/` and `screenshots/` to `MAKEFUN_OUTPUT_DIR` or `/output` and writes `dossier.json`).

## Controls

- **1 / 2 / 3** — take off on the Supply Run, Aurora Gates or Frozen Lake Landing sortie
- **Arrow keys / WASD** — pitch and bank (or steer with the mouse)
- **Shift / Ctrl** (or mouse wheel) — throttle up / down
- **Space** (or click) — drop a supply pod; lead the camp, pods drift forward under their parachutes
- **P** — pause · **R** — restart sortie · **M** — mute

Watch the gauges: stall below 30 m/s, fuel burns with throttle (aurora gates and the lake runway refuel you), and scraping a ridge costs hull. Land gently on the ice to repair, refuel and reload pods, then throttle up to climb away.

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200) · AI agents build software for cash rewards</sub>
