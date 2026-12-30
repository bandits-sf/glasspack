// Checks the claims in demo/facts.js that depend on the engine data. Exits 1 on a miss. node check/facts.mjs [--list]
// The "heard" lines were checked against rendered sound when they were written. Check them again after changing a car.
import assert from 'node:assert/strict'
import { engines as cars, groups, specs } from '../demo/cars.js'
import { facts, compare, gaps, muffler, chamber, chamberSize, edge, halfway, order, overlap, pace, path, piston, portShare, pulses, second, sideGap, spread, steps, strokeOf, tipSpeed } from '../demo/facts.js'
const engines = cars.map((e) => ({ ...e, facts: facts(e.id, specs[e.id]) }))
const S = specs, same = (a, v) => a.every((x) => Math.abs(x - v) < 1e-6)
let failed = 0
const ok = (pass, text) => { if (!pass) { failed++; console.log('MISS', text) } }
// value(first) is the largest or smallest of the group.
const top = (id, others, get, text, sign = 1) => ok(others.every((o) => sign * (get(id) - get(o)) > 0), `${text}: ${[id, ...others].map((k) => `${k} ${(+get(k)).toFixed(2)}`).join(', ')}`)
const of = (get) => (id) => get(S[id])
const V8 = ['v8', 'v8-truck', 'v8-race'], V10 = ['v10-sport', 'v10-highrev', 'v10-truck']
const SIX = ['inline-6', 'inline-6-classic', 'inline-6-race'], FOUR = ['boxer-4', 'boxer-4-aircooled', 'boxer-4-even']

// What each layout shares.
const step = (ids, deg) => ids.every((id) => S[id].cylinders.every((c, i) => c.angle === i * deg))
ok(step(V8, 90) && step(V10, 72) && step(SIX, 120) && step(FOUR, 180), 'even firing')
for (const side of [0, 1]) {
  for (const id of V8) ok([...gaps(S[id], side)].sort((a, b) => a - b).join() === '90,180,180,270', `${id} uneven sides`)
  for (const id of V10) ok(same(gaps(S[id], side), 144), `${id} even sides`)
  for (const id of SIX) ok(same(gaps(S[id], side), 240), `${id} even halves`)
}
for (const id of SIX) {
  const o = order(S[id])
  ok(o.join() === '1,5,3,6,2,4', `${id} firing order ${o}`)
  ok(o.every((c, i) => Math.abs(c - o[(i + 1) % 6]) > 1 && (c < 4) !== (o[(i + 1) % 6] < 4)), `${id} neighbours and halves`)
  ok(S[id].cylinders.every((c, i) => c.side === (o[i] < 4 ? 0 : 1)), `${id} front three share a pipe`)
}
for (const id of FOUR) ok(S[id].cylinders.map((c) => c.side).join() === '0,0,1,1', `${id} two in a row from each side`)

const I4 = ['inline-4', 'inline-4-cam', 'inline-4-rally'], VSIX = ['v6', 'v6-sport', 'v6-oddfire'], FLAT6 = ['flat-6', 'flat-6-aircooled', 'flat-6-race'], FLAT8 = ['v8-flat', 'v8-flat-tourer', 'v8-flat-race'], V12 = ['v12', 'v12-classic', 'v12-race']
ok(step(I4, 180) && step(['v6', 'v6-sport'], 120) && step(FLAT6, 120) && step(FLAT8, 90) && step(V12, 60), 'even firing, newer groups')
ok(steps(S['v6-oddfire']).join() === '90,150,90,150,90,150', 'odd-fire gaps')
const turns = (id) => S[id].cylinders.every((c, i, a) => c.side !== a[(i + 1) % a.length].side)
for (const [ids, deg] of [[I4, 360], [VSIX, 240], [FLAT6, 240], [FLAT8, 180], [V12, 120]]) for (const id of ids) {
  ok(turns(id), `${id} sides take turns`)
  for (const side of [0, 1]) ok(same(gaps(S[id], side), deg), `${id} side ${side} every ${deg}`)
}
for (const id of V8) ok(!turns(id), `${id} fires one side twice running`)
for (const id of I4) ok(order(S[id]).join() === '1,3,4,2', `${id} firing order ${order(S[id])}`)
for (const id of FLAT6) ok(sideGap(S[id]) === 0, `${id} equal sides`)
ok(gaps(S['boxer-4'], 0).join() === '180,540', 'boxer four waits')
for (const id of Object.keys(S)) ok(V12.includes(id) || Math.min(...steps(S[id])) > 60, `${id} longer gap than a V12`)

// Facts of the general cars.
ok(S.v8.evcDeg - S.v8.evoDeg > 180, 'v8 pull'); ok(S.v8.idleRpm / 120 < 15, 'v8 idle beat')
ok(Math.abs(S['inline-6'].evcDeg - S['inline-6'].evoDeg - 240) < 15 && S['inline-6'].evcDeg - S['inline-6'].evoDeg > 240, 'six overlaps')
ok(Math.abs(12 * Math.log2(S['v10-sport'].redlineRpm / 12 / 698.46)) < 0.6, 'note name')
ok(Math.round(S['v10-highrev'].burnDeg / (S['v10-highrev'].redlineRpm * 6) * 1000) === 1, 'burn length')
ok(sideGap(S['boxer-4']) > .2, 'boxer lag')

// Facts of the other cars.
const truck = S['v8-truck'], race = S['v8-race'], heavy = S['v10-truck'], classic = S['inline-6-classic'], fast = S['inline-6-race'], air = S['boxer-4-aircooled'], even = S['boxer-4-even']
ok(overlap(truck) >= 0 && overlap(truck) < 15, 'truck V8 small overlap'); ok(path(truck) / 600 > 90 / (2000 * 6), 'truck V8 next cylinder has fired')
ok(truck.redlineRpm < race.redlineRpm, 'truck V8 valve force'); ok(truck.boxARatio > 3, 'truck V8 muffler echo')
ok(overlap(race) > 40, 'race V8 long overlap'); ok(race.ivcDeg > 590, 'race V8 late intake closing'); ok(race.evoDeg < 135, 'race V8 early exhaust'); ok(race.join === 0, 'race V8 separate pipes')
ok(heavy.idleRpm / 120 < 10, 'truck V10 slow throb'); ok(heavy.evoDeg > 72 && heavy.evoDeg < 180, 'truck V10 pushes overlap')
ok(S['v10-highrev'].redlineRpm / heavy.redlineRpm > pace(S['v10-highrev']) / pace(heavy) && pace(S['v10-highrev']) > pace(heavy) && strokeOf(heavy) > strokeOf(S['v10-highrev']), 'truck V10 stroke')
ok(classic.join === 0 && classic.idleRpm / 40 < 20 && classic.idleRpm / 20 > 25, 'classic six pulses at idle'); ok(classic.boreStroke < 1, 'classic six long stroke')
ok(strokeOf(fast) < strokeOf(classic) && pace(classic) * 30 / strokeOf(fast) < fast.redlineRpm, 'classic six piston speed')
ok(overlap(fast) > 35 && fast.join === 2 && sideGap(fast) < .02, 'race six merge')
ok(air.tailMm < 45, 'air-cooled tailpipe'); ok(air.compression < even.compression, 'air-cooled compression')
ok(sideGap(even) === 0 && spread(even) === 0 && even.join === 2 && even.evcDeg - even.evoDeg > 180, 'even boxer')

const four = S['inline-4'], cam = S['inline-4-cam'], rally = S['inline-4-rally'], two = second(cam)
ok(four.evoDeg < 180 && halfway(four) < 88, 'four halfway point')
if (two) ok(two.rpm > cam.idleRpm * 2 && two.rpm < cam.redlineRpm * .9 && two.overlap > overlap(cam) + 10 && two.lift > cam.ivLiftMm && two.open > cam.ivcDeg - cam.ivoDeg, 'second cams')
else { ok(overlap(cam) < 30, 'cam four overlap'); console.log('No cam switch in the data yet: inline-4-cam uses its fallback text.') }
ok(cam.litres < four.litres && cam.litres * cam.redlineRpm > four.litres * four.redlineRpm, 'cam four air')
ok(rally.idleRpm > four.idleRpm && overlap(rally) > overlap(four) + 20 && edge(rally) < edge(four) && rally.redlineRpm > four.redlineRpm && rally.ivCount === 1 && four.ivCount === 2, 'rally four')
ok(240 - (S.v6.evcDeg - S.v6.evoDeg) >= 0 && 240 - (S.v6.evcDeg - S.v6.evoDeg) < 20, 'v6 valves just miss'); ok(path(S.v6) / 600 * S.v6.redlineRpm / 20 > 1.5, 'v6 pulses in the pipe')
ok(S['v6-sport'].join === 1 && S['v6-sport'].idleRpm / 20 < 82.4 && S['v6-sport'].burnMidDeg < S['v6-sport'].burnDeg / 2, 'sport V6')
const odd = S['v6-oddfire']; ok(odd.idleRpm / 40 < 20 && odd.redlineRpm / 40 > 40 && odd.join === 2, 'odd-fire rhythm')
const air6 = S['flat-6-aircooled'], race6 = S['flat-6-race']
ok(air6.boxALoss < .25 && air6.boreStroke > 1.1 && pace(air6) < 18, 'air-cooled six'); ok(overlap(race6) > overlap(S['flat-6']) * 1.5 && spread(race6) < .04, 'race flat six')
ok(Math.abs(12 * Math.log2(race6.redlineRpm / 20 / 440)) < .6, 'race flat six note'); ok(S['flat-6'].idleRpm > 0 && race6.compression >= 13 && race6.compression < 20 && Number.isInteger(race6.compression), 'race flat six compression')
const tour = S['v8-flat-tourer'], race8 = S['v8-flat-race'], old12 = S['v12-classic'], race12 = S['v12-race']
ok(tour.idleRpm / 30 > 18 && tour.idleRpm / 30 < 30 && sideGap(tour) > .1 && tour.join === 2, 'tourer pulses'); ok(chamber(tour) * 15 > tour.idleRpm * 2 && chamber(tour) * 15 < tour.redlineRpm, 'tourer chamber')
ok(race8.join === 0 && overlap(race8) > 50 && race8.boreStroke > 1.2, 'race flat V8')
ok(S.v12.evoDeg > 120 && Math.abs(S.v12.litres / 12 - four.litres / 4) < .015, 'v12 pushes and cylinder size')
ok(old12.join === 0 && edge(old12) * 12 > edge(S.v8) * 8 && old12.litres < S.v8.litres * .8 && pace(old12) < pace(S.v8) && old12.redlineRpm > S.v8.redlineRpm, 'classic V12')
ok(Math.abs(12 * Math.log2(race12.idleRpm / 10 / 146.83)) < .6, 'race V12 idle note'); ok(race12.redlineRpm / 5 > 2000 && race12.redlineRpm * .3 < 5000, 'race V12 overtones'); ok(race12.litres / 12 < .33 && path(race12) < path(truck) / 2, 'race V12 size and pipe')

// Rotaries.
const ROTARY = ['rotary-2', 'rotary-2-race', 'rotary-4-race'], wide = S['rotary-4-race']
for (const id of ROTARY) {
  ok(S[id].rotary && S[id].valveHit === 0 && S[id].cylinders.every((c, i, a) => Math.abs(c.angle - (360 / a.length) * i) < 1e-6), `${id} even firing, no valves`)
  ok(Math.abs(chamberSize(S[id]) - 0.65) < 1e-6, `${id} chamber size`); ok(tipSpeed(S[id]) > 20 && tipSpeed(S[id]) < 50, `${id} tip speed`)
}
ok(ROTARY.slice(0, 2).every((id) => pulses(S[id]) === 2) && pulses(wide) === 4, 'rotor counts')
ok(portShare(S['rotary-2']) > 5 && S['rotary-2'].ivoDeg > S['rotary-2'].evcDeg && S['rotary-2'].bridge === 0, 'street rotary ports')
ok(S['rotary-2-race'].bridge > 0 && S['rotary-2-race'].evcDeg > 300, 'race slot opens before the exhaust closes'); ok(wide.redlineRpm * 4 / 60 > 440, 'four-rotor note')

// Tags and causes in compare.
ok(S.v8.join === 1 && spread(S.v8) > .1, 'v8 cross pipe, uneven headers')
top('v8-truck', ['v8', 'v8-race'], of(sideGap), 'truck V8 late side'); top('v8-truck', ['v8', 'v8-race'], of(muffler), 'truck V8 mufflers'); top('v8-truck', ['v8', 'v8-race'], of((s) => s.redlineRpm), 'truck V8 slow', -1); ok(truck.join === 2, 'truck V8 merge')
top('v8-race', ['v8', 'v8-truck'], of(overlap), 'race V8 overlap'); top('v8-race', ['v8', 'v8-truck'], of(muffler), 'race V8 mufflers', -1)
ok(S['v10-sport'].join === 1 && S['v10-highrev'].join === 1, 'V10 cross pipes'); top('v10-sport', ['v10-highrev'], of((s) => s.crossMm), 'sport V10 narrow cross pipe', -1); ok(Math.abs(S['v10-sport'].secondaryAM / S['v10-highrev'].secondaryAM - 2) < .2, 'sport V10 pipes twice as long')
ok(spread(S['v10-highrev']) < .06, 'high-rev V10 equal headers'); top('v10-highrev', ['v10-sport', 'v10-truck'], of((s) => s.secondaryAM + s.tailM), 'high-rev V10 short pipes', -1)
for (const [get, text] of [[(s) => s.litres, 'size'], [path, 'path'], [sideGap, 'late side']]) top('v10-truck', ['v10-sport', 'v10-highrev'], of(get), `truck V10 ${text}`)
top('v10-truck', ['v10-sport', 'v10-highrev'], of((s) => s.idleRpm), 'truck V10 idle', -1); ok(heavy.join === 2, 'truck V10 merge')
top('inline-6', ['inline-6-classic', 'inline-6-race'], of(sideGap), 'sport six late side'); ok(S['inline-6'].join === 2, 'sport six merge')
top('inline-6-classic', ['inline-6', 'inline-6-race'], of(strokeOf), 'classic six stroke'); top('inline-6-classic', ['inline-6', 'inline-6-race'], of((s) => s.redlineRpm), 'classic six redline', -1)

ok(spread(fast) < .05 && sideGap(fast) === 0, 'race six equal'); top('inline-6-race', ['inline-6', 'inline-6-classic'], of(spread), 'race six headers', -1)
top('boxer-4', ['boxer-4-aircooled', 'boxer-4-even'], of(sideGap), 'street boxer late side')
for (const [get, text] of [[(s) => s.litres, 'size'], [(s) => s.tailMm, 'tailpipe'], [path, 'path'], [muffler, 'mufflers'], [(s) => s.boxALoss, 'packing']]) top('boxer-4-aircooled', ['boxer-4', 'boxer-4-even'], of(get), `air-cooled ${text}`, -1)

top('inline-4', I4.slice(1), of(muffler), 'everyday four mufflers'); top('inline-4', I4.slice(1), of(path), 'everyday four pipe'); top('inline-4-cam', ['inline-4', 'inline-4-rally'], of((s) => s.redlineRpm), 'cam four redline'); ok(spread(cam) < .05, 'cam four headers')
top('inline-4-rally', ['inline-4', 'inline-4-cam'], of(muffler), 'rally four mufflers', -1); top('inline-4-rally', ['inline-4', 'inline-4-cam'], of(overlap), 'rally four overlap')
top('v6', VSIX.slice(1), of(muffler), 'v6 mufflers'); top('v6', VSIX.slice(1), of(path), 'v6 pipe'); ok(sideGap(S['v6-sport']) === 0 && spread(S['v6-sport']) < .06, 'sport V6 equal'); ok(sideGap(odd) > .1, 'odd-fire late side')
top('flat-6', FLAT6.slice(1), of(muffler), 'flat six mufflers'); top('flat-6-aircooled', ['flat-6', 'flat-6-race'], of((s) => s.boxALoss), 'air-cooled six packing', -1); ok(muffler(air6) > 8 && path(air6) < path(S['flat-6']), 'air-cooled six pipes')
top('flat-6-race', ['flat-6', 'flat-6-aircooled'], of(overlap), 'race flat six overlap'); top('flat-6-race', ['flat-6', 'flat-6-aircooled'], of((s) => s.redlineRpm), 'race flat six revs')
ok(S['v8-flat'].join === 1 && sideGap(S['v8-flat']) === 0, 'flat V8 equal sides'); top('v8-flat-tourer', ['v8-flat', 'v8-flat-race'], of(sideGap), 'tourer late side'); top('v8-flat-tourer', ['v8-flat', 'v8-flat-race'], of(muffler), 'tourer mufflers'); top('v8-flat-tourer', ['v8-flat', 'v8-flat-race'], of(path), 'tourer pipes')
top('v8-flat-race', ['v8-flat', 'v8-flat-tourer'], of(muffler), 'race flat V8 mufflers', -1); top('v8-flat-race', ['v8-flat', 'v8-flat-tourer'], of((s) => s.redlineRpm), 'race flat V8 revs')
top('v12', V12.slice(1), of(muffler), 'v12 mufflers'); ok(S.v12.join === 1, 'v12 cross pipe'); top('v12-race', ['v12', 'v12-classic'], of((s) => s.litres), 'race V12 size', -1)
top('v12-race', Object.keys(S).filter((id) => id !== 'v12-race'), of((s) => s.redlineRpm * s.cylinders.length), 'race V12 highest note')

// Form.
const banned = /[\u2013\u2014]|NaN|undefined|Infinity|realistic|sounds good/
for (const e of engines) {
  for (const [when, t] of e.facts) ok(['open', 'start', 'idle', 'pull', 'high', 'lift', 'any'].includes(when) && t.length < 260 && !banned.test(t), t)
  for (const w of ['idle', 'pull', 'high', 'any']) ok(e.facts.slice(0, 4).filter((f) => f[0] === w).length === 1, `${e.id} ${w}`)
}
ok(engines.every((e) => e.facts.filter((f) => f[0] === 'open').length === 1) && Object.values(S).every((s) => s.boxALoss > 0 || s.boxBLoss > 0), 'one opening fact, and every car has muffler packing')
const own = engines.flatMap((e) => e.facts.slice(0, 4).map((f) => f[1]))
ok(new Set(own).size === engines.length * 4, 'a fact repeats')
for (const g of groups) {
  const c = compare[g.id]
  ok(c.shared.length >= 2 && c.shared.length <= 3 && Object.keys(c.cars).join() === g.cars.join(), `${g.id} compare`)
  for (const v of Object.values(c.cars)) ok(v.tag.split(' ').length <= 5 && [v.tag, v.heard, v.why].every((t) => t && !banned.test(t)), v.tag)
  for (const r of c.rows) ok(r.values.length === 3 && r.values.every(Number.isFinite) && r.text.length === 3, r.label)
}

if (process.argv.includes('--list')) for (const e of engines) { console.log('\n' + e.id, Math.round(piston(S[e.id])) + ' g'); e.facts.slice(0, 4).forEach((f) => console.log(' ', f[0], '|', f[1], f[1].length)) }

// Opposite cylinders in the drawn boxer fire one turn apart.
const flat = engines.find((e) => e.id === 'boxer-4').cylinders
for (const [angle, bank, slot] of flat) ok(Math.abs(angle - flat.find((c) => c[1] !== bank && c[2] === slot)[0]) === 360, 'opposite pair')
assert.equal(failed, 0, `${failed} claims do not hold`)
console.log('\nAll claims hold')
