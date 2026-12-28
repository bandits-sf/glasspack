# Glasspack, for AI coding tools

## Adding engine sound to a game

1. Copy `dist/glasspack.js` and `dist/glasspack.d.ts` into the game. Import `createEngine`.
2. Create one `AudioContext({ sampleRate: 48000 })` in the first click or key handler. Browsers keep it silent before that.
3. Create one engine for each car while loading: `await createEngine(audio, 'v8')`. Names are the files in `cars`.
4. Connect `engine.output` to a `PannerNode` for a car in the world, or to a `GainNode` for the player's car. Then call `engine.start()`.
5. If the game has rpm, call `follow({ rpm, throttle, speed, gear })` once a frame. If it has only pedals, call `drive({ throttle, brake })` and read `engine.state`. Never use both for one car.
6. Call `destroy()` when the car goes away.

Units: rpm in turns per minute, speed in m/s, throttle and brake 0 to 1, gear 0 for neutral.

Common mistakes:
- Sending `throttle: 1` all the time. The sound depends on lifting off, so send the real pedal.
- Smoothing rpm before sending it. `follow` already smooths between frames.
- Making up rpm from speed alone. Use `speed * ratio` in gear, held above idle, or let `drive` do it.
- Adding pitch shift, a limiter sound or backfire samples on top. They are already in the sound.

You cannot listen, so call `await check('v8')`, which also works in Node. `ok` must be true. Then ask the person to listen to idle, a pull, a shift and lifting off. Do not claim that it sounds good.

## Changing this repository

- `web`, `cars` or `demo`: run `npm run build`, then `npm run check`. After page changes, also `node check/page.mjs` and `node check/tune.mjs`. After changes to `demo/tuning.js`, `node check/tuning.mjs`, best in parts such as `1/8`.
- `core`: run `core/build.sh` first. It needs clang, wasm-ld and wasm-opt.
- After changes to `core` or `web/player.js`, also `node check/boost.mjs`, best in parts such as `1/8`. Turbos and superchargers reach into most of it.
- After changes to `core`, `web` or a rotary in `cars`, also `node check/rotary.mjs`.
- `check/core.mjs` compares every engine with stored results. If you meant to change the sound, let a person listen, then accept it with `--write`.
- Changing a dimension in `cars` makes its stored `levels` wrong. Delete `levels` and it is measured on creation.
- `dist` and `core/engine.wasm` are kept in source control. Do not edit them by hand.
- No names of car makers or models, and no recordings, anywhere.
