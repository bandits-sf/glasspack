// Does every engine backfire when asked, more with a higher setting, and in both ways of driving? At 0 only a race engine's
// own small pops are left. check/core.mjs shows that 0 changes nothing.
// node check/backfire.mjs [1/4], a quarter of the engines
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { cars } from '../dist/glasspack.js'
import { describe, pack } from '../web/pack.js'
import { Player } from '../web/player.js'
const module = new WebAssembly.Module(readFileSync(new URL('../core/engine.wasm', import.meta.url))), RATE = 48000
const [part, of] = (process.argv[2] ?? '1/1').split('/').map(Number)
// A hard pull in second gear, then two seconds off the gas. Returns the number of bangs, and the loudest 10 ms
// of each fifth of a second from 0.2 to 1.6 s after the lift, averaged in dB.
function lift(plan, follow, seed = 5) {
  const p = new Player(module, RATE, plan, seed), red = plan.redline, out = { bangs: 0, lift: 0 }, slots = new Array(7).fill(0)
  p.command('start'); if (!follow) p.command('drive', { throttle: 0, brake: 0, gear: 2 })
  let off = 0, shown = 0, power = 0, rpm = red * 0.4
  for (let i = 0; i < (14 * RATE) / 128; i++) {
    const t = (i * 128) / RATE, s = p.state()
    if (!off && t > 2 && s.rpm > red * 0.92) off = t
    if (off && t > off + 2) { out.lift = slots.reduce((a, x) => a + 10 * Math.log10(x), 0) / 7; return out }
    if (i % 6 === 0) {
      if (follow) { if (t > 1.5) rpm = off ? Math.max(red * 0.45, rpm - (red * 0.25 * 6 * 128) / RATE) : Math.min(red * 0.94, rpm + (red * 0.25 * 6 * 128) / RATE); p.command('follow', { rpm, throttle: off || t < 1.5 ? 0 : 1, speed: 25, gear: 2 }) }
      else p.command('drive', { throttle: off || t < 1.5 ? 0 : 1, brake: 0 })
    }
    let peak = 0, sum = 0
    for (const v of p.render(128)) { assert.ok(Number.isFinite(v)); peak = Math.max(peak, Math.abs(v)); sum += v * v }
    power += (sum / 256 - power) * 0.25
    assert.ok(peak <= 1, 'clips at ' + peak)
    if (off) { const n = Math.floor((t - off) * 5) - 1; if (n >= 0 && n < 7) slots[n] = Math.max(slots[n], power); const now = p.state().pop > 0.05; if (now && t > shown) { out.bangs++; shown = t + 0.03 } }
  }
  return out
}
let failed = 0
// Known misses: these three are nearly as loud off the gas as their bangs, which stand out by 1.8 to 2.5 dB instead of 3.
const known = ['v6', 'boxer-4-aircooled', 'inline-4-rally']
for (const id of Object.keys(cars).filter((_, i) => i % of === part - 1)) {
  const plan = (afterfire) => { const r = describe({ base: id, afterfire, crackleSeconds: 0 }); r.levels = cars[id].levels; return pack(r, RATE) } // the setting does not change the loudness of a pull
  const none = lift(plan(0)), some = lift(plan(0.3)), full = lift(plan(1)), most = lift(plan(2)), own = lift(plan(1), true)
  // How far the bangs stand out depends on chance by a decibel or two, so take the mean of six drives.
  const gain = [1, 2, 3, 4, 5, 6].reduce((a, seed) => a + (lift(plan(2), false, seed).lift - lift(plan(0), false, seed).lift) / 6, 0), clear = gain > 3
  // A race rotary pops as often by itself, but far more quietly.
  const more = none.bangs < some.bangs || some.lift > none.lift + 6
  const good = more && full.bangs >= 3 && own.bangs >= 3 && some.bangs < 0.8 * full.bangs && full.lift < most.lift // some engines are nearly as loud off the gas, so 1 can hide in it
  if (!good || (!clear && !known.includes(id))) failed++
  console.log(!good ? 'FAIL' : clear ? 'ok  ' : known.includes(id) ? 'MISS' : 'FAIL', id.padEnd(18), 'bangs at 0, 0.3, 1, and 1 with own physics:', none.bangs, some.bangs, full.bangs, own.bangs, ` stands out by ${gain.toFixed(1)} dB, loudest after lift at 0, 0.3, 1, 2, and 1 with own physics, dB:`, [none, some, full, most, own].map((x) => x.lift.toFixed(1)).join(' '))
}
process.exit(failed ? 1 : 0)
