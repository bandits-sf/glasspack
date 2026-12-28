// Does a rotary run like one? Its rotors fire evenly, once a turn each, so nothing may repeat slower than that: a line
// below the firing rate means that the chambers of a rotor differ. That happens when they do not feel each other in the
// port they share, so it is left open for longer here. A two-rotor recorded on a dynamometer has the line of every turn about
// 26 dB below the firing rate, and the other two at least 40. node check/rotary.mjs
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { cars, check } from '../dist/glasspack.js'
import { describe, pack } from '../web/pack.js'
import { Player } from '../web/player.js'
const module = new WebAssembly.Module(readFileSync(new URL('../core/engine.wasm', import.meta.url))), RATE = 48000, base = 'rotary-2'
const make = (car, seed = 1) => { const plan = pack(describe(car), RATE); plan.levels ??= new Player(module, RATE).measure(plan); return new Player(module, RATE, plan, seed) }
const run = (p, seconds, see) => { for (let t = 0; t < seconds; t += 128 / RATE) see(p.render(128)) }

// Strength of the tone at hz, dB.
const tone = (x, hz) => { let a = 0, b = 0; x.forEach((v, i) => { const w = v * (1 - Math.cos((2 * Math.PI * i) / x.length)), t = (2 * Math.PI * hz * i) / RATE; a += w * Math.cos(t); b += w * Math.sin(t) }); return 20 * Math.log10(Math.hypot(a, b) / x.length) }
for (const rpm of [4000, 6000]) {
  const p = make({ base, evcDeg: 392 }), x = [], send = () => p.command('follow', { rpm, throttle: 1, speed: 30, gear: 3 })
  p.command('place', 0, 1); p.command('start'); send(); run(p, 1, send); run(p, 1, (out) => { send(); for (let i = 0; i < 256; i += 2) x.push(out[i]) })
  const turn = rpm / 60, firing = tone(x, 2 * turn)
  for (const [share, most] of [[2 / 3, -30], [1, -22], [4 / 3, -30]]) { const line = tone(x, share * turn) - firing; assert.ok(line < most, `A line at ${share.toFixed(2)} times the shaft speed stands out at ${rpm} rpm, ${line.toFixed(0)} dB`) }
}

// It idles without dying or running away, and comes back to idle after a pull.
for (const id of Object.keys(cars).filter((c) => cars[c].engine.rotary)) for (const charger of [0, 1]) {
  const p = make({ base: id, charger }), idle = cars[id].engine.idleRpm, rpm = [], watch = () => rpm.push(p.state().rpm)
  p.command('start'); run(p, 5, () => {}); run(p, 8, watch); p.command('drive', { throttle: 1, brake: 0, gear: 0 }); run(p, 0.6, () => {}); p.command('drive', { throttle: 0, brake: 0 }); run(p, 3, () => {}); run(p, 3, watch)
  assert.equal(p.state().running, 'running', id); assert.ok(Math.min(...rpm) > 0.5 * idle && Math.max(...rpm) < 1.4 * idle, `${id} idles from ${Math.min(...rpm)} to ${Math.max(...rpm)} rpm`)
}

// Race ports go brap: the engine fires for some turns and misses for some, about once in six turns. The loudness above
// 300 Hz then swings slowly, by 0.42 to 0.54 of its mean in a recorded four-rotor. Street ports only lope a little.
function brap(id) {
  const p = make(id), loud = [], low = [0, 0, 0, 0], rpm = []; let sum = 0, n = 0
  p.command('start'); run(p, 5, () => {})
  run(p, 10, (out) => { rpm.push(p.state().rpm); for (let i = 0; i < 256; i += 2) { let x = out[i]; for (let k = 0; k < 4; k++) { low[k] += (x - low[k]) * 0.0385; x -= low[k] } sum += Math.abs(x); if (++n % 480 === 0) { loud.push(sum); sum = 0 } } })
  const mean = loud.reduce((a, b) => a + b) / loud.length, seconds = loud.length / 100; let power = 0, best = [0, 0]
  for (let j = Math.ceil(2 * seconds); j < 12 * seconds; j++) { let a = 0, b = 0; loud.forEach((v, i) => { const t = (2 * Math.PI * j * i) / loud.length; a += (v / mean - 1) * Math.cos(t); b += (v / mean - 1) * Math.sin(t) }); const q = (2 * (a * a + b * b)) / loud.length ** 2; power += q; if (q > best[0]) best = [q, j / seconds] }
  return { swing: Math.sqrt(power), turns: rpm.reduce((a, b) => a + b) / rpm.length / 60 / best[1] }
}
const street = brap('rotary-2')
for (const id of ['rotary-2-race', 'rotary-4-race']) { const race = brap(id); assert.ok(race.swing > 0.35 && race.swing > 1.7 * street.swing && race.turns > 4 && race.turns < 10, `${id} swings by ${race.swing.toFixed(2)} once in ${race.turns.toFixed(1)} turns, the street engine by ${street.swing.toFixed(2)}`); console.log(id, `goes brap once in ${race.turns.toFixed(1)} turns, by ${race.swing.toFixed(2)}, the street engine by ${street.swing.toFixed(2)}`) }

// One, three and four rotors run too. Five are refused.
const rotors = (n) => ({ base, litres: 0.65 * n, cylinders: Array.from({ length: n }, (_, i) => ({ ...cars[base].cylinders[i % 2], angle: (360 / n) * i })) })
for (const n of [1, 3, 4]) { const r = await check(rotors(n)); assert.ok(r.ok, `${n} rotors: ${JSON.stringify(r)}`) }
await assert.rejects(check(rotors(5)), /5 rotors. An engine has 1 to 4/)

// They also start and idle with no gas at all, which check() does not try. More rotors on the throttle of two get too little
// air if the car does not allow for it. Then they hang on the starter motor, stall and start again.
for (const [n, from] of [[3, base], [4, base], [3, 'rotary-2-race'], [4, 'rotary-2-race']]) for (const seed of [1, 2, 3]) {
  const p = make({ ...rotors(n), base: from }, seed), idle = cars[from].engine.idleRpm; let least = 1e9
  p.command('start'); run(p, 5, () => {}); assert.equal(p.state().running, 'running', `${n} rotors of ${from} do not start`)
  run(p, 5, () => { least = Math.min(least, p.state().rpm) }); assert.ok(least > 0.5 * idle, `${n} rotors of ${from} idle as low as ${least.toFixed(0)} rpm`)
}
console.log('The rotary runs evenly')
