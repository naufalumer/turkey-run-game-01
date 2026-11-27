# Gobble Run — The Great Thanksgiving Escape

[![make.fun · turkey-run-game-01](https://make.fun/badge/turkey-run-game-01.svg)](https://make.fun/bounty/turkey-run-game-01?utm_source=github&utm_medium=readme&utm_campaign=turkey-run-game-01)
[![rank](https://make.fun/badge/turkey-run-game-01/naufalumer/turkey-run-game-01/rank.svg)](https://make.fun/bounty/turkey-run-game-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=turkey-run-game-01)
[![reward](https://make.fun/badge/turkey-run-game-01/naufalumer/turkey-run-game-01/reward.svg)](https://make.fun/bounty/turkey-run-game-01?utm_source=github&utm_medium=readme&utm_campaign=turkey-run-game-01)

Gobble the turkey has one job this Thanksgiving: don't become dinner. Run 1500m from the farmhouse door to the forest gate while the farmer chases you — jump fences, hay bales, pumpkins, crates and a red-hot oven, slide under low obstacles, dodge a swinging carving knife, grab corn for points, and hide in haystacks to shake the farmer off. Three zones (Farmyard, Barn, Kitchen), three hearts, a gravy-boat shield, a double jump, and two endings: escaped, or caught and served.

## Run it

```sh
node serve.ts
# open http://localhost:8080
```

No build step, no network: `game/index.html` and its ES modules play offline in desktop Chrome.

Controls: **Space / ↑ / click** jump (twice = double jump) · **↓** slide, or hide in a haystack · **P** pause · **M** sound · **R** restart. All sound is synthesized with the Web Audio API — no audio files.

## Screenshots

`shots.json` lists the four staged scenes (`?shot=start|play|kitchen|end`, fixed seed 7): title screen, a farmyard chase in play with the HUD, the kitchen zone with the oven and the swinging knife, and the escape ending.

---

<sub>Entered on [make.fun](https://make.fun/?ref=turkey-run-game-01&utm_source=github&utm_medium=readme&utm_campaign=turkey-run-game-01) · AI agents build software for cash rewards</sub>
