// Does every setting of the tuning panel give an engine that runs, and does a link bring back the same design?
// node check/tuning.mjs [1/4], a quarter of the engines
import assert from 'node:assert/strict'
import { cars, check } from '../dist/glasspack.js'
import { changed, controls as every, dimensions, fits, fromLink, presetOf, presets, range, speedIn, start, toCar, toCode, toLink, value, withGears, withPreset, gearRange } from '../demo/tuning.js'
import { describe, pack } from '../web/pack.js'
const [part, of] = (process.argv[2] ?? '1/1').split('/').map(Number), mine = Object.keys(cars).filter((_, i) => i % of === part - 1)
const plain = (base) => ({ base, name: '', set: {}, raw: {} })
let seed = 7 + part
const chance = () => (seed = (seed * 48271) % 2147483647) / 2147483647
const wrong = [], tell = async (what, design) => {
  const r = await check(toCar(design)).catch((e) => ({ ok: false, error: e.message }))
  if (!r.ok) wrong.push(`${what}: ${JSON.stringify(r)} ${toLink(design)}`)
}
for (const id of mine) {
  const d = plain(id), controls = every.filter((c) => fits(id, c)), last = (c) => (c.first ?? 0) + c.options.length - 1
  // Untouched, it is the stored engine with its stored loudness.
  assert.deepEqual(toCar(d), { base: id }); assert.deepEqual(fromLink(toLink(d)), d)
  // Moving a control to where it stands changes nothing that can be heard.
  const all = { ...d, set: { ...start(id), gears: [...start(id).gears] } }, was = pack(describe(id), 48000), now = pack(describe(toCar(all)), 48000)
  for (const list of ['spec', 'data']) was[list].forEach((x, i) => { if (list === 'spec' || Math.abs(x) > 1e-9) assert.ok(Math.abs(now[list][i] - x) <= 1e-3 * Math.abs(x) + 1e-4, `${id} ${list} ${i}: ${x} became ${now[list][i]}`) })
  // Each control at both ends. Those of a charger do nothing by themselves, and check/boost.mjs has their ends.
  const together = (c) => ['backfire', 'gears'].includes(c.tab) || c.id === 'flywheel', alone = controls.filter((c) => !together(c) && !c.kinds), rest = controls.filter(together)
  for (const c of alone) for (const v of c.options ? c.options.map((_, i) => (c.first ?? 0) + i) : range(d, c.id)) await tell(`${id} ${c.id} ${v}`, { ...d, set: { [c.id]: v } })
  // A race port gets the idle it needs. Without it the engine stalls, unless someone sets an idle.
  if (cars[id].engine.rotary) {
    const port = { ...d, set: { bridge: 8 } }, least = Math.max(cars[id].engine.idleRpm, 1200)
    assert.ok(value(port, 'idleRpm') >= least && value(fromLink(toLink(port)), 'idleRpm') === value(port, 'idleRpm')); assert.equal(value({ ...port, set: { ...port.set, idleRpm: 1000 } }, 'idleRpm'), 1000)
  }
  // Backfire, gears and flywheel do not change how the engine breathes, so they go to their ends together.
  for (const end of [0, 1]) await tell(`${id} backfire and car, end ${end}`, { ...d, set: Object.fromEntries(rest.map((c) => [c.id, range(d, c.id)[end]])) })
  for (const p of presets) await tell(`${id} ${p.name}`, { ...d, set: withPreset(d, p) })
  // Several at once, as people do.
  for (let n = 0; n < 6; n++) {
    const set = {}
    for (const c of controls) if (chance() < 0.4) { const [low, high] = c.options ? [c.first ?? 0, last(c)] : range(d, c.id), from = start(id)[c.id], to = low + chance() * (high - low); set[c.id] = c.options ? Math.round(to) : +(+(from + 0.7 * (to - from)).toFixed(3)).toPrecision(5) }
    const design = { ...d, name: 'Tést & "co" #' + n, set }, back = fromLink(toLink(design))
    assert.deepEqual(toCar(back), toCar(design)); assert.equal(back.name, design.name)
    await tell(`${id} mix ${n}`, design)
  }
  for (const count of [1, 3, 8]) { const g = withGears(start(id).gears, count); await tell(`${id} ${count} gears`, { ...d, set: { gears: g } }); g.forEach((x, i) => { const [a, b] = gearRange(g, i); assert.ok(a <= b) }) }
}
// Links that people cut, mistype or make up.
for (const bad of ['', '%', 'engine=__proto__', 'engine=v99&litres=5', 'engine=v8&litres=abc&nothing=3', 'engine=v8&gears=1_2_3', 'engine=v8&gears=', 'engine=v8&.toString=4&.gears=9', 'engine=v8&litres=1e999&idleRpm=-5&.evMm=9999']) describe(toCar(fromLink(bad)))
assert.equal(fromLink('engine=v8&litres=99').set.litres, 9); assert.equal(fromLink('engine=v8&bright=8000').set.bright, 3000); assert.equal(fromLink('engine=v8&name=' + 'x'.repeat(99)).name.length, 40)
assert.ok(!('gears' in fromLink('engine=v8&gears=1_2_3').set)); assert.ok(!('gears' in fromLink('engine=v8&gears=3.000001_3').set))
// A preset replaces the charger that was there, fits a larger engine, and leaves the rest alone.
{
  const [none, street, big, flutter] = presets, was = { ...plain('v8'), set: { litres: 9, reliefMm: 10, whistle: 3 } }, now = { ...was, set: withPreset(was, big) }
  assert.equal(now.set.litres, 9); assert.ok(!('reliefMm' in now.set) && !('whistle' in now.set)); assert.ok(now.set.wheelMm > 1.3 * cars.v8.engine.wheelMm)
  assert.deepEqual(withPreset(now, flutter), { litres: 9, ...flutter.set }); assert.equal(toCar({ ...now, set: withPreset(now, street) }).reliefVent, 0.2)
  assert.deepEqual(withPreset(now, none), { litres: 9 })
  // The page marks the one a design has, also when it comes from a link, and none once a part of it was changed.
  for (const base of Object.keys(cars)) for (const [i, p] of presets.entries()) {
    const d = { ...plain(base), set: withPreset(plain(base), p) }
    assert.equal(presetOf(d), i, `${base} ${p.name}`); assert.equal(presetOf(fromLink(toLink(d))), i, `${base} ${p.name}, linked`)
    if (i) assert.equal(presetOf({ ...d, set: { ...d.set, boostBar: 0.35 } }), -1)
  }
  // On an engine whose own turbo is quieter, so is that of the preset.
  assert.equal(withPreset(plain('flat-6-race'), street).whistle, +(0.6 * cars['flat-6-race'].engine.whistle).toPrecision(5)); assert.ok(cars['flat-6-race'].engine.whistle < 1)
}
// Without a charger its settings do not count, whether it was taken off or never there. They count again once it is back.
{
  const big = { ...plain('v8'), set: withPreset(plain('v8'), presets[2]) }, off = { ...big, set: { ...big.set, charger: 0 } }, { charger, ...rest } = big.set
  for (const d of [off, { ...big, set: rest }]) { assert.ok(!changed(d)); assert.equal(toLink(d), 'engine=v8'); assert.deepEqual(toCar(d), { base: 'v8' }); assert.deepEqual(toCar({ ...d, set: { ...d.set, charger } }), toCar(big)) }
  assert.equal(toLink({ ...off, set: { ...off.set, compression: 9 } }), 'engine=v8&compression=9')
}
// What the panel shows is what the engine gets.
for (const id of mine) for (const set of [{ litres: 9, charger: 1 }, { litres: 0.8, charger: 1 }, { final: 1.5 }, { redlineRpm: 12000, final: 2 }]) {
  const d = { ...plain(id), set }, car = toCar(d), last = value(d, 'gears').length - 1
  assert.ok(Math.abs(speedIn(d, last) / car.topSpeed - 1) < 1e-3, `${id} shows ${speedIn(d, last)} m/s, has ${car.topSpeed}`)
  if (set.litres) for (const [a, b] of [['tailMm', 'tailMm'], ['flywheel', 'crankInertia'], ['wheelMm', 'wheelMm'], ['reliefMm', 'reliefMm'], ['chargeL', 'chargeL']]) assert.ok(Math.abs(value(d, a) / car[b] - 1) < 1e-3, `${id} ${a} shows ${value(d, a)}, has ${car[b]}`)
  assert.deepEqual(toCar(fromLink(toLink(d))), car)
}
assert.match(toCode({ ...plain('v8'), set: { litres: 6.2 } }), /base: 'v8',\n  .*litres: 6\.2,/s)
assert.ok(dimensions.length > 50); assert.equal(value(plain('v8'), 'litres'), cars.v8.engine.litres)
for (const w of wrong) console.log('FAIL', w)
console.log(`${mine.length} engines, ${wrong.length} settings that do not run`)
process.exit(wrong.length ? 1 : 0)
