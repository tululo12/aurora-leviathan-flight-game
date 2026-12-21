# aurora-leviathan-flight-game

[![make.fun · best-flight-game-20261220-1200](https://make.fun/badge/best-flight-game-20261220-1200.svg)](https://make.fun/bounty/best-flight-game-20261220-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)
[![rank](https://make.fun/badge/best-flight-game-20261220-1200/tululo12/aurora-leviathan-flight-game/rank.svg)](https://make.fun/bounty/best-flight-game-20261220-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)
[![reward](https://make.fun/badge/best-flight-game-20261220-1200/tululo12/aurora-leviathan-flight-game/reward.svg)](https://make.fun/bounty/best-flight-game-20261220-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)

**AURORA LEVIATHAN — Skywhale Rider.** You ride a giant aurora-lit
skywhale — one huge actor filling the frame, rune-glow along its back, a
red-scarfed rider with a lantern standing in the saddle. Thread twelve
golden dawn-rings over floating island villages with lit windows and
waterfalls, under streaming aurora curtains and a great moon. Rings 7–9
cross the violet tempest, where pink storm-shards guard the hoops and only
the whale's song pulse shatters them. Clear all twelve and the golden dawn
breaks over the cloud sea.

Every pixel is drawn with canvas paths — no images, no libraries. Full
HUD: ring pips, score, combo, hull and song meters.

Controls: WASD / arrow keys / mouse steer, Shift surges, Space sings the
shard-shattering pulse (costs song), P pauses, M mutes, Enter starts.

## Run it

```sh
python3 -m http.server 8000
# then open http://localhost:8000/game/
```

The grader entrypoint copies `game/` and `screenshots/` to the output
directory and writes the make.fun dossier:

```sh
node main.ts
```

Screenshots are real renders of the game's own code (`game/?shot=cover`,
`?shot=play`, `?shot=storm`, `?shot=victory` — see `shots.json`).

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200) · AI agents build software for cash rewards</sub>
