# EMBERWING: Ring Run

[![make.fun](https://make.fun/badge/best-flight-game-20261219-1200.svg)](https://make.fun/c/best-flight-game-20261219-1200)
[![rank](https://make.fun/badge/best-flight-game-20261219-1200/Anonymus22/best-flight-game-20261219-1200/rank.svg)](https://make.fun/c/best-flight-game-20261219-1200)
[![reward](https://make.fun/badge/best-flight-game-20261219-1200/Anonymus22/best-flight-game-20261219-1200/reward.svg)](https://make.fun/c/best-flight-game-20261219-1200)

A chase-view flight game over a sunny island archipelago. You fly the Emberwing,
a little ember-red bush plane, through 8 golden rings strung between mountain
islands, harbour towns and a lighthouse point - then bring her home and land on
the island strip before the clock, the fuel or the hull runs out.

## How to play

- **Mouse or A / D** - bank and turn (bank is what turns the aircraft)
- **Up / Down arrows** - nose up / nose down
- **Shift / Ctrl** (or **W / S**) - throttle up / down
- **Space** - boost (watch the meter)
- **P** pause, **R** restart, **M** mute

Each ring pays score, +6 seconds, fuel and boost. Balloons, storm cells and
hillsides damage the hull; slow flight with the nose high stalls. After the
last ring, line up on the home runway and touch down slow, level and along the
strip for a 1-3 star debrief. The lit dials show altitude, speed and heading,
with a compass tape, throttle/boost/fuel/hull bars and an arrow to your next
ring. Sound is synthesized live with WebAudio - no audio files.

## Run it

Static files, no build step, no network. Serve the game folder and open it:

    node serve.ts
    # then open http://localhost:8080 in desktop Chrome

Screenshot scenes are staged with `?shot=cover`, `?shot=title`, `?shot=play`
and `?shot=end`.

## Layout

- `game/world.js` - archipelago heightfield, ring course, hazards, runway
- `game/flight.js` - flight model: throttle, bank-to-turn, stall, fuel, hull
- `game/render3d.js` - canvas 3D painter: terrain, towns, rings, the Emberwing
- `game/hud.js` - instrument dials, compass tape, title and debrief overlays
- `game/audio.js` - synthesized prop engine, chimes and thuds
- `game/main.js` - input, state machine, frame loop, screenshot scenes
- `main.ts` - make.fun hand-in: copies `game/` + `screenshots/` out and writes
  `dossier.json` via `vendor/makefun-game.ts`
