// Does the web package do what the README says? Runs without a browser. node check/web.mjs [1/4], a quarter of the engines
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { cars, check } from '../dist/glasspack.js'
import { describe, pack } from '../web/pack.js'
import { Player } from '../web/player.js'
const module = new WebAssembly.Module(readFileSync(new URL('../core/engine.wasm', import.meta.url))), RATE = 48000
const make = (id) => new Player(module, RATE, pack(describe(id), RATE), 1)
// Runs for some seconds. each(t) may send commands, once a frame of 1/60 s, as a game would.
const run = (p, seconds, each = () => {}) => {
  let sum = 0, peak = 0, jump = 0, last = 0, frame = -1, n = Math.round((seconds * RATE) / 128)
  for (let i = 0; i < n; i++) {
    const t = (i * 128) / RATE
    if (Math.floor(t * 60) > frame) { frame = Math.floor(t * 60); each(t) }
    const out = p.render(128)
    for (let k = 0; k < 256; k += 2) { const v = out[k]; assert.ok(Number.isFinite(v)); sum += v * v; peak = Math.max(peak, Math.abs(v)); jump = Math.max(jump, Math.abs(v - last)); last = v }
  }
  return { level: 10 * Math.log10(sum / (n * 128) + 1e-12), peak, jump }
}
const [part, of] = (process.argv[2] ?? '1/1').split('/').map(Number)
for (const id of Object.keys(cars).filter((_, i) => i % of === part - 1)) {
  const r = await check(id)
  assert.ok(r.ok, id + ' ' + JSON.stringify(r))
  // The game moves the car.
  const p = make(id), { idleRpm: idle, redlineRpm: red } = cars[id].engine, game = (rpm, throttle, speed, gear) => p.command('follow', { rpm, throttle, speed, gear })
  assert.ok(run(p, 0.2).level < -100, id + ' is not silent when off')
  p.command('start'); game(idle, 0, 0, 0)
  run(p, 1, () => game(idle, 0, 0, 0))
  const still = run(p, 1.5, () => game(idle, 0, 0, 0)), load = p.state().load, car = make(id)
  car.command('start'); run(car, 1.5)
  const alone = run(car, 1.5).level // the same engine idling in the built-in car
  assert.ok(Math.abs(still.level - alone) < 5, `${id} idles at ${still.level} dB, in the car at ${alone}, load ${load}`); assert.ok(Math.abs(p.state().rpm / idle - 1) < 0.02)
  const pull = run(p, 2, (t) => game(idle + ((red * 0.95 - idle) * t) / 2, 1, 10 + 10 * t, 2))
  assert.ok(pull.level > -26 && pull.peak <= 1, `${id} pull ${pull.level} ${pull.peak}`)
  let cut = false; run(p, 0.5, () => { game(red, 1, 30, 2); cut ||= p.state().limiter }); assert.ok(cut, id + ' has no limiter')
  const lift = run(p, 1.5, (t) => game(red * (0.9 - 0.3 * t), 0, 25, 2))
  assert.ok(lift.level > -45 && lift.level < pull.level + 6, `${id} lift ${lift.level}`); assert.equal(p.state().firing, false, id + ' burns fuel while it slows the car')
  p.command('stop'); run(p, 2.5); const rest = run(p, 0.5).level; assert.ok(rest < -60, `${id} does not stop, ${rest}`)
}
// Commands sent right after a change belong to the new engine.
// For a gauge: vacuum at idle and off the gas, boost on it, whoever moves the car, and nothing before the first start.
for (const how of ['drive', 'follow']) {
  const plan = pack(describe({ base: 'v8', charger: 1, boostBar: 1.2 }), RATE); plan.levels ??= new Player(module, RATE).measure(plan)
  const p = new Player(module, RATE, plan, 1), at = (throttle) => (how === 'drive' ? p.command('drive', { throttle, brake: 0 }) : p.command('follow', { rpm: throttle ? 5000 : 900, throttle, speed: 20, gear: 2 }))
  assert.equal(p.state().boost, 0); p.command('start'); const read = (throttle, s) => { at(throttle); run(p, s); return p.state().boost }
  const all = [read(0, 2), read(1, 3), read(0, 1)]; assert.ok(all[0] < -0.4 && all[1] > 0.6 && all[1] < 1.6 && all[2] < -0.4, `${how}: boost reads ${all}`)
}
const p = make('v8'); p.command('start'); run(p, 1)
p.command('load', pack(describe('v12'), RATE), 2); p.command('start'); p.command('drive', { throttle: 0.5, brake: 0 }); run(p, 2)
assert.equal(p.state().redline, cars.v12.engine.redlineRpm); assert.equal(p.state().running, 'running'); assert.ok(p.state().rpm > 1500)
// A gear asked for by number is reached and kept, and shift takes over from it.
const g = make('inline-4'); g.command('start'); run(g, 1)
g.command('drive', { throttle: 0.6, brake: 0, gear: 2 }); run(g, 3); assert.equal(g.state().gear, 2); assert.equal(g.state().automatic, false)
g.command('shift', 1); run(g, 1); assert.equal(g.state().gear, 3)
g.command('drive', { throttle: 0.2, brake: 0, gear: 'auto' }); assert.equal(g.state().automatic, true)
// A changed engine takes over the moving car, whatever the car was doing.
const swap = (p, id = 'v8') => p.command('load', pack(describe(id), RATE), 3, true)
const soft = make('v8'); soft.command('start'); run(soft, 1.5); soft.command('drive', { throttle: 0.3, brake: 0, gear: 1 })
for (let i = 0; i < 400 && soft.state().speed < 0.9; i++) run(soft, 0.01)
swap(soft); run(soft, 1.5); assert.equal(soft.state().gear, 1, 'a change while pulling away drops the gear'); assert.ok(soft.state().speed > 3, 'and the drive')
const early = make('v8'); early.command('start'); early.command('drive', { throttle: 1, brake: 0, gear: 0 }); run(early, 0.2); swap(early); run(early, 3)
assert.equal(early.state().throttle, 1, 'a change during the start forgets the pedal'); assert.equal(early.state().automatic, false, 'and the gearbox')
const twice = make('v8'); twice.command('start'); run(twice, 1.5); twice.command('drive', { throttle: 1, brake: 0 }); run(twice, 1)
swap(twice); twice.render(128); twice.command('drive', { throttle: 0, brake: 0 }); swap(twice); run(twice, 1); assert.equal(twice.state().throttle, 0, 'two quick changes lose the pedal between them')
// Backfire belongs to lifting off, so an idling race engine is as quiet as without it.
for (const id of ['v8-race', 'v8-flat-race', 'v12-race']) {
  const [without, with_] = [0, 1].map((afterfire) => { const r = describe({ base: id, afterfire }); r.levels = cars[id].levels; const p = new Player(module, RATE, pack(r, RATE), 1); p.command('start'); run(p, 3); return run(p, 10).peak })
  assert.ok(with_ < 1.3 * without, `${id} bangs at idle, ${with_} against ${without}`)
}
// A whole record saved before backfire and turbos existed still works, and sounds the same: only sizes of the turbo it lacks differ.
const old = structuredClone(cars.v8); for (const n of Object.keys(old.engine)) if (/^(afterfire|charger|boost|wheelMm|chargeL|relief|whistle)/.test(n)) delete old.engine[n]
assert.equal(describe(old).engine.charger, 0)
const [now, then] = [cars.v8, old].map((car) => { const p = new Player(module, RATE, pack(describe(car), RATE), 1); p.command('start'); run(p, 2); return [...p.render(128)] })
assert.deepEqual(then, now)
// An engine without any torque is refused before it reaches the audio thread.
await assert.rejects(check({ base: 'inline-6-race', valveNoise: 2 }), /do not make an engine that runs/)
// Own dimensions, and mistakes answered with a fix.
assert.ok((await check({ base: 'v8', litres: 6.2, midMm: 70 })).ok)
for (const [car, words] of [['v88', /Did you mean "v8"/], [{ liters: 3 }, /Did you mean "litres"/], [{ litres: 99 }, /from 0.2 to 12/], [{ base: 'v8', gear2: 9 }, /below the gear before/]]) await assert.rejects(check(car), words)
console.log('The web package works')
