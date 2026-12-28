# Glasspack

Live engine sound for games. Try it: **https://glasspack.vercel.app**

![The demo](demo/preview.png)

Glasspack computes the gas moving through an engine's cylinders, valves and pipes, and plays what leaves them. There are no recordings to license, loop or blend. It holds 30 engines, from an inline four to a V12 and a four-rotor, in one JavaScript file with no dependencies. The core is C++ with a plain C interface, for engines other than the web.

A glasspack is a muffler with a perforated tube wrapped in glass fibre. The mufflers here have packing too.

## Use it on the web

Copy [`dist/glasspack.js`](dist/glasspack.js) into your project. It is about 65 KB when compressed.

```js
import { createEngine } from './glasspack.js'

const audio = new AudioContext({ sampleRate: 48000 }) // after a click or key press
const engine = await createEngine(audio, 'v8')
engine.output.connect(audio.destination)
engine.start()
```

Then choose who moves the car.

```js
// Your physics does. Call this every frame.
engine.follow({ rpm, throttle, speed, gear })

// Or Glasspack does: clutch, gears, idle, rev limiter and weight.
engine.drive({ throttle: 0.8, brake: 0 })
const { rpm, speed, gear } = engine.state
```

`throttle` and `brake` run from 0 to 1, `speed` is in metres per second, and gear 0 is neutral. [`examples/game.html`](examples/game.html) is a complete small game loop. Run `npm start` and open http://localhost:4173/examples/game.html.

| | |
|---|---|
| `start()`, `stop()` | Ignition. |
| `follow({ rpm, throttle, speed, gear })` | Your game moves the car. Shifts, limiter, idle and fuel cut are worked out from these. |
| `drive({ throttle, brake, gear })` | The built-in car. `gear` is a number or `'auto'`. What you leave out stays as it was. |
| `shift(1)`, `shift(-1)` | One gear up or down in the built-in car. |
| `change(car, { keep })` | Another engine in the same place, with a short fade. With `keep: true` a running built-in car drives on. |
| `place` | `'outside'`, `'inside'` or `'tunnel'`. |
| `parts` | Which parts are heard: `['exhaust', 'intake', 'block', 'air']`. |
| `state`, `onstate` | Speed, load, gear, boost, limiter and more, about 45 times a second. |
| `output` | The audio node. Connect it to a panner to place the car in your world. |
| `destroy()` | Frees it. |

## Build your own engine

Start from one of the 30 and change its dimensions:

```js
const engine = await createEngine(audio, { base: 'v8', litres: 6.2, redlineRpm: 7000 })
```

Every engine can backfire when the driver lets go of the gas at high revs. The seven race engines do so from the start, and the other 23 do not. `afterfire` sets how much, from 0 for none to 2, and `afterfireRing` how much the exhaust booms after each bang. Mufflers and tailpipe set the note of the boom.

```js
const engine = await createEngine(audio, { base: 'v8-flat', afterfire: 0.6 })
```

Every engine can have a turbo or a supercharger. They are off in all 30, and each engine comes with a size that fits. They are computed like the rest: they press air into the engine, which raises the torque, and their sounds follow from that air.

```js
const engine = await createEngine(audio, { base: 'inline-6', charger: 1, boostBar: 1.2 })
```

| `charger` | |
|---|---|
| `1` turbo | Spun up by the exhaust, so it comes in late. Whistle, blowoff, flutter and a softer exhaust. |
| `2` centrifugal supercharger | The same wheel on a belt. The whistle follows the revs, and boost is there only at the top. |
| `3` Roots supercharger | Rotors on a belt. They whine, louder with boost, and pull from low revs. |

| | |
|---|---|
| `boostBar` | Boost at full load. A small wheel or small rotors may not reach it. |
| `wheelMm` | Size of the wheel or rotors. Larger is lower in tone. A larger turbo comes in later and flutters more easily. |
| `reliefMm` | Blowoff valve. A small one flutters as it blows, and with `0` there is none, only flutter. Not for Roots, which has its own. |
| `reliefVent` | `1` blows off into the open, `0` back into the intake, which is quieter. |
| `chargeL` | Volume before the throttle. Larger flutters slower. |
| `snorkelM` | Inlet pipe. Longer gives the rush a deeper note. |
| `whistle`, `boostNoise` | Loudness of whistle or whine, and of rush, blowoff and flutter. |

Blowoff and flutter come when the throttle shuts, so send the real pedal. All of it is heard as part of the intake.

Three of the engines are rotaries: `rotary-2`, `rotary-2-race` and `rotary-4-race`. In a rotary, each entry of `cylinders` is a rotor, from one to four, and `litres` counts one chamber of each. The rotors fire evenly when their angles divide 360:

```js
const [rotor] = cars['rotary-2'].cylinders // import { cars, createEngine } from './glasspack.js'
const engine = await createEngine(audio, { base: 'rotary-2', litres: 1.95, cylinders: [0, 120, 240].map((angle, i) => ({ ...rotor, angle, side: i % 2 })) })
```

`bridge` cuts a race port, as a share of the intake. From about 0.05 the idle goes brap. It should be faster then, 1200 rpm or more, or the engine may stall. Valve and burn angles are two thirds of the turn of the shaft, and lift, rod and valve noise do nothing.

The Tune panel on the [demo page](https://glasspack.vercel.app) sets all of this by ear, and copies the result as code or as a link.

`fields` lists every dimension with its unit, limits and effect. A mistake is answered with the name, the limits and a suggestion. A new engine takes up to a second to measure, so create it while loading. `check(car)` runs an engine silently and reports loudness, peak and cost, for tests and for tools that cannot listen.

## Use the core elsewhere

[`core/car.h`](core/car.h) is the engine with a car around it, and [`core/engine.h`](core/engine.h) the engine alone. You own the memory, nothing is allocated, and each car may run on its own thread. `core/build.sh --native` builds a library for your computer. Ready-made plugins for Unity and Godot do not exist yet.

## In this repository

| Folder | |
|---|---|
| `core` | The sound and the car, in C++17, and the compiled `engine.wasm`. |
| `cars` | The 30 engines, one JSON file each. |
| `web` | The web package. `npm run build` joins it with the core and cars into `dist`. |
| `demo` | The page at glasspack.vercel.app, made only with the public functions. |
| `check` | `npm run check`. `node check/page.mjs` and `node check/tune.mjs` also drive the demo and its tuning panel in Chrome. |

## Limits

- The audio context must run at 44,100 or 48,000 Hz.
- Each car takes a few percent of a processor core. There is no cheaper version for distant cars yet, so plan for a handful at once.
- The engines are estimates of kinds of engine. None is a model of a particular car.
- Audio worklets need https or localhost.
- The demo is checked in Chrome and in Safari's engine, WebKit. Firefox has not been tested.

## Licence

[MIT](LICENSE). Use it in any game, free or paid. Keep the licence note at the top of `glasspack.js`.
