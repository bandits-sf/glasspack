// Does a turbo do on every engine what a turbo does: spin up late, pull harder, let go through its valve, flutter without
// one, and survive the ends of every setting? Does the boost of a centrifugal supercharger grow with the revs, and is that
// of a Roots one there from the start? check/core.mjs shows that engines without any have not changed.
// node check/boost.mjs [1/4], a quarter of the engines
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { cars, fields } from '../dist/glasspack.js'
import { describe, pack } from '../web/pack.js'
import { Player } from '../web/player.js'
const module = new WebAssembly.Module(readFileSync(new URL('../core/engine.wasm', import.meta.url))), RATE = 48000
const [part, of] = (process.argv[2] ?? '1/1').split('/').map(Number)
const plan = (id, changes) => { const p = pack(describe({ base: id, ...changes }), RATE); p.levels ??= new Player(module, RATE).measure(p); return p }
// Runs for some seconds. see(now, t) gets the state with the pressures in bar, after every block. It returns true to stop.
function run(p, seconds, see = () => {}) {
  for (let t = 0; t < seconds; t += 128 / RATE) {
    for (const v of p.render(128)) assert.ok(Math.abs(v) <= 1, 'broken or clips: ' + v)
    const at = p.e.engine_probe(p.mode === 'follow' ? p.own : p.e.car_engine(p.car)), q = new Float32Array(p.e.memory.buffer, at, 24)
    if (see({ ...p.state(), spin: q[22], boost: q[23] / 1e5, plenum: q[1] / 1e5 - 1.01325, plate: q[15] }, t)) return t
  }
  return seconds
}
const swings = (list, size) => { // how often a value turns round by more than size
  let count = 0, way = 0, end = list[0]
  for (const x of list) { if ((x - end) * way > 0 || !way) { if (!way && Math.abs(x - end) > size) way = Math.sign(x - end); if (way) end = x } else if (Math.abs(x - end) > size) { way = -way; end = x; count++ } }
  return count
}
// A pull in second gear up to 90% of the redline, then off the gas. Without backfire: that keeps the throttle a little open
// to feed the bangs, and on an engine with large throttles this lets enough air through to end the flutter early.
function pull(id, changes) {
  const car = plan(id, { afterfire: 0, ...changes }), p = new Player(module, RATE, car, 1), out = { boost: 0, early: null }, after = []
  p.command('start'); run(p, 1.5); p.command('drive', { throttle: 1, brake: 0, gear: 2 })
  out.time = run(p, 15, (s, t) => { if (t > 1 && s.rpm > 0.4 * car.redline) out.early ??= s.boost; out.boost = Math.max(out.boost, s.boost); return t > 1 && s.gear === 2 && s.rpm > 0.9 * car.redline })
  p.command('drive', { throttle: 0, brake: 0 }); run(p, 0.1); run(p, 0.6, (s) => { after.push(s.boost) })
  return { ...out, left: after.at(-1), swings: swings(after, 0.04 * car.spec[2 + fields.engine.findIndex((f) => f.name === 'boostBar')]) }
}
// A shift cools the exhaust fast. If its pipes followed in steps, one for each 32 samples, that would ping at 1500 Hz.
function ping(id) {
  const p = new Player(module, RATE, plan(id, { charger: 1 }), 1), x = [], N = 960; let gear = 0, most = 0
  const tone = (at, hz) => { let a = 0, b = 0; for (let i = 0; i < N; i++) { const w = (x[at + i] * (1 - Math.cos((2 * Math.PI * i) / N))) / N, t = (2 * Math.PI * hz * i) / RATE; a += w * Math.cos(t); b += w * Math.sin(t) } return 2 * Math.hypot(a, b) }
  p.command('place', 0, 1); p.command('start'); run(p, 1.5); p.command('drive', { throttle: 1, brake: 0, gear: 'auto' })
  const shifts = []; for (let t = 0; t < 5; t += 128 / RATE) { const out = p.render(128), now = p.state().gear; for (let i = 0; i < 256; i += 2) x.push(out[i]); if (gear && now !== gear) shifts.push(x.length); gear = now }
  assert.ok(shifts.length >= 2, id + ' does not shift')
  for (const s of shifts) for (let at = s - 2880; at < s + 960; at += 240) most = Math.max(most, tone(at, 1500) - Math.max(tone(at, 1300), tone(at, 1700)))
  return most
}
let failed = 0
if (part === 1) { const loud = ping('inline-6'); if (loud > 0.1) { failed++; console.log('FAIL inline-6 pings at a shift, ' + loud.toFixed(2)) } }
for (const id of Object.keys(cars).filter((_, i) => i % of === part - 1)) {
  const none = pull(id, { charger: 0 }), valve = pull(id, { charger: 1 }), shut = pull(id, { charger: 1, reliefMm: 0 })
  const good = none.boost === 0 && valve.boost > 0.7 && valve.boost < 1.3 && valve.early < 0.75 * valve.boost && valve.time < 1.1 * none.time && valve.swings === 0 && valve.left < 0.3 && shut.swings >= 6
  // A belt follows the crank, so after the lift the pressure rocks along with the car a few times. Flutter is far more.
  // At 40% of the redline a wheel on a belt makes a sixth of its boost, and rotors nearly all of theirs.
  const belt = pull(id, { charger: 2 }), loose = pull(id, { charger: 2, reliefMm: 0 }), roots = pull(id, { charger: 3 })
  // Without a valve the flutter of a belt lasts while the revs are high, and is over at half of the redline.
  const slow = new Player(module, RATE, plan(id, { charger: 2, reliefMm: 0 }), 1), top = cars[id].engine.redlineRpm, late = []
  slow.command('start'); for (const [seconds, share, throttle] of [[1, 0.3, 0], [1, 0.9, 1], [1, 0.9, 0], [1, 0.5, 0]]) { const send = () => slow.command('follow', { rpm: share * top, throttle, speed: 30, gear: 2 }); send(); run(slow, seconds, send) }
  run(slow, 0.5, (s) => { late.push(s.boost) })
  const driven = Math.max(...late) - Math.min(...late) < 0.06 && belt.early < 0.4 * belt.boost && belt.boost > 0.45 && belt.boost < 1 && belt.swings <= 4 && loose.swings >= 12 && belt.time < none.time
    && roots.early > 0.55 * roots.boost && roots.boost > 0.6 && roots.boost < 1.3 && roots.swings <= 4 && roots.time < none.time

  // A large turbo comes in late, but at high revs it holds the boost it is set to, but for what the pipes cost.
  const large = new Player(module, RATE, plan(id, { charger: 1, boostBar: 1.4, wheelMm: Math.min(120, 1.3 * cars[id].engine.wheelMm) }), 1), hold = (share, seconds) => { const send = () => large.command('follow', { rpm: share * top, throttle: 1, speed: 30, gear: 3 }); let least = 9; send(); run(large, seconds, (s) => { send(); least = Math.min(least, s.boost) }); return least }
  large.command('start'); hold(0.3, 1.5); const lazy = hold(0.3, 0.5); hold(0.9, 2.5); const full = hold(0.9, 0.5)

  // The built-in gearbox lifts for each upshift, and so does an upshift that a game reports, for long enough to let go.
  const auto = new Player(module, RATE, plan(id, { charger: 1 }), 1); let shift = 1, follow = 1, lifted = 0
  auto.command('start'); run(auto, 1.5); auto.command('drive', { throttle: 1, brake: 0 })
  run(auto, 8, (s, t) => { if (t > 2) shift = Math.min(shift, s.plenum) })
  const game = new Player(module, RATE, plan(id, { charger: 1 }), 1), red = cars[id].engine.redlineRpm; let gear = 2
  game.command('start'); const send = () => game.command('follow', { rpm: 0.8 * red, throttle: 1, speed: 30, gear }); send(); run(game, 2.5, send)
  gear = 3; run(game, 0.3, (s) => { send(); follow = Math.min(follow, s.plenum); if (s.plate < 0.1) lifted += 128 / RATE })

  // Rotors too small to feed the engine cost torque, so the car must not get quicker. It would if its weight followed the
  // boost asked for.
  const starved = pull(id, { charger: 3, boostBar: 2.5, wheelMm: 30 })
  // Held on throttle and brake, the drag of a strong Roots one must not pull the engine down while the limiter cuts.
  const held = new Player(module, RATE, plan(id, { charger: 3, boostBar: 2.5 }), 1); let sag = 1
  held.command('start'); run(held, 1.5); held.command('drive', { throttle: 1, brake: 1, gear: 1 })
  run(held, 4, (s, t) => { if (t > 1) sag = Math.min(sag, s.rpm / top) })

  // Both ends of every setting, and a stop.
  for (const end of ['low', 'high']) for (const wheelMm of [30, 120]) for (const [charger, reliefMm] of [[1, 0], [1, 80], [2, 0], [2, 80], [3, 0]]) {
    const all = Object.fromEntries(fields.engine.filter((f) => ['boostBar', 'chargeL', 'reliefVent', 'whistle', 'boostNoise'].includes(f.name)).map((f) => [f.name, f[end]]))
    const p = new Player(module, RATE, plan(id, { charger, ...all, wheelMm, reliefMm }), 1)
    p.command('start'); run(p, 1.2); for (const throttle of [1, 0, 1, 0]) { p.command('drive', { throttle, brake: 0 }); run(p, 1) }
    assert.equal(p.state().running, 'running', `${id} stalls at ${JSON.stringify({ charger, ...all, wheelMm, reliefMm })}`); p.command('stop'); run(p, 0.5)
  }
  const ok = good && driven && lazy < 0.5 && full > 1.2 && full < 1.5 && shift < -0.1 && follow < -0.1 && lifted > 0.15 && starved.time > none.time && sag > 0.35
  if (!ok) failed++
  console.log(ok ? 'ok  ' : 'FAIL', id.padEnd(18), `Starved Roots ${starved.time.toFixed(1)} s, strong Roots at launch down to ${sag.toFixed(2)} of the redline. To 90% of redline ${none.time.toFixed(1)} s, with turbo ${valve.time.toFixed(1)} s. Boost at 40% ${valve.early.toFixed(2)}, most ${valve.boost.toFixed(2)}, 0.7 s after the lift ${valve.left.toFixed(2)} bar. Swings with valve ${valve.swings}, without ${shut.swings}. Plenum at an upshift ${shift.toFixed(2)}, in a game ${follow.toFixed(2)} for ${lifted.toFixed(2)} s. Centrifugal ${belt.time.toFixed(1)} s, boost ${belt.early.toFixed(2)} to ${belt.boost.toFixed(2)}, swings ${belt.swings} and ${loose.swings}, at half of the redline ${(Math.max(...late) - Math.min(...late)).toFixed(2)} bar. Large turbo at 1.4 bar holds ${lazy.toFixed(2)} at 30%, ${full.toFixed(2)} at 90%. Roots ${roots.time.toFixed(1)} s, boost ${roots.early.toFixed(2)} to ${roots.boost.toFixed(2)}, swings ${roots.swings}`)
}
process.exit(failed ? 1 : 0)
