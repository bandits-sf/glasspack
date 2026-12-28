// What the tuning panel can change, and how a design becomes an engine and a link. No page in here, so node can test it.
// A design is { base, name, set, raw }. set: controls of the panel that were moved. raw: single dimensions typed in by hand.
import { cars, fields } from '../dist/glasspack.js'

const limits = Object.fromEntries([...fields.engine, ...fields.driving, ...fields.cylinder].map((f) => [f.name, f]))
const clamp = (x, low, high) => Math.min(high, Math.max(low, x))
export const tidy = (x) => +x.toPrecision(5)
const TYRE = 2 // m the car rolls per turn of a wheel
const PER_SECOND = 60 / (2 * Math.PI) // rpm in one radian per second
const FRICTION = 0.83 // of the peak torque that reaches the wheels, as in core/car.cpp
export const MOST_GEARS = 8
const isRotary = (base) => cars[base].engine.rotary > 0

// step: of the slider. ends: what the two ends of the slider mean. A control without them has numbers that speak for themselves.
// first: value of the first option, 0 if there is none. rotary: only for rotaries if true, only for pistons if false.
export const controls = [
  { id: 'rotors', tab: 'engine', rotary: true, name: 'Rotors', options: ['1', '2', '3', '4'], first: 1, note: 'Each adds as many pulses as two cylinders.' },
  { id: 'litres', tab: 'engine', name: 'Size', unit: 'L', low: 0.8, high: 9, step: 0.05, note: 'Ports and pipes grow with it.' },
  { id: 'redlineRpm', tab: 'engine', name: 'Redline', unit: 'rpm', low: 3000, high: 12000, step: 100 },
  { id: 'idleRpm', tab: 'engine', name: 'Idle', unit: 'rpm', low: 500, high: 1800, step: 25 },
  { id: 'bridge', tab: 'engine', rotary: true, name: 'Race port', unit: '%', low: 0, high: 8, step: 1, ends: ['Smooth idle', 'Brap'], note: 'Idle rises with it.' },
  { id: 'overlap', tab: 'engine', rotary: false, name: 'Cam overlap', unit: '°', low: 0, high: 100, step: 1, ends: ['Smooth idle', 'Lumpy idle'] },
  { id: 'compression', tab: 'engine', name: 'Compression', unit: ': 1', low: 7, high: 15, step: 0.1 },
  { id: 'boreStroke', tab: 'engine', rotary: false, name: 'Bore over stroke', unit: '', low: 0.7, high: 1.6, step: 0.01, ends: ['Long stroke', 'Short stroke'] },
  { id: 'flywheel', tab: 'engine', name: 'Flywheel', unit: 'kg m²', low: 0.03, high: 0.8, step: 0.01, ends: ['Revs jump', 'Revs build'] },
  { id: 'muffler', tab: 'exhaust', name: 'Muffler', unit: '%', low: 0, high: 100, step: 1, ends: ['Open', 'Muffled'] },
  { id: 'steepening', tab: 'exhaust', name: 'Rasp', unit: '', low: 0, high: 2, step: 0.01, ends: ['Round', 'Raspy'] },
  { id: 'headers', tab: 'exhaust', name: 'Header length', unit: 'cm', low: 15, high: 150, step: 1 },
  { id: 'uneven', tab: 'exhaust', name: 'Header difference', unit: '%', low: 0, high: 60, step: 1, ends: ['Even note', 'Rumble'] },
  { id: 'tailM', tab: 'exhaust', name: 'Tailpipe length', unit: 'm', low: 0.1, high: 3, step: 0.05 },
  { id: 'tailMm', tab: 'exhaust', name: 'Tailpipe width', unit: 'mm', low: 30, high: 130, step: 1 },
  { id: 'join', tab: 'exhaust', name: 'Where the two sides meet', options: ['Never', 'Cross pipe', 'One pipe'] },
  { id: 'charger', tab: 'boost', name: 'Type', options: ['None', 'Turbo', 'Centrifugal', 'Roots'], note: 'A turbo comes in late, whistles and softens the exhaust. A centrifugal supercharger whistles with the revs and pulls hardest at the top. A Roots supercharger whines and pulls from low revs.' },
  { id: 'boostBar', tab: 'boost', kinds: [1, 2, 3], name: 'Boost', unit: 'bar', low: 0.1, high: 2.5, step: 0.05, note: 'More is stronger, and louder when it lets go.' },
  { id: 'wheelMm', tab: 'boost', kinds: [1, 2, 3], name: 'Wheel size', unit: 'mm', low: 30, high: 120, step: 1, ends: ['High note', 'Low note'], note: 'A larger turbo also takes longer to spin up.' },
  { id: 'reliefMm', tab: 'boost', kinds: [1, 2], name: 'Blowoff valve', unit: 'mm', low: 0, high: 80, step: 1, ends: ['Flutter', 'Clean release'], note: '0 is no valve.' },
  { id: 'reliefVent', tab: 'boost', kinds: [1, 2], name: 'Valve outlet', unit: '', low: 0, high: 1, step: 0.05, ends: ['Into the intake', 'Into the open'] },
  { id: 'chargeL', tab: 'boost', kinds: [1, 2, 3], name: 'Pipe volume', unit: 'L', low: 1, high: 40, step: 0.5, note: 'Between charger and throttle. Larger builds boost later and flutters slower.' },
  { id: 'whistle', tab: 'boost', kinds: [1, 2, 3], name: 'Whistle and whine', unit: '×', low: 0, high: 3, step: 0.05 },
  { id: 'boostNoise', tab: 'boost', kinds: [1, 2, 3], name: 'Air noise', unit: '×', low: 0, high: 3, step: 0.05, note: 'Rush, blowoff and flutter.' },
  { id: 'backfire', tab: 'backfire', name: 'Amount', unit: '%', low: 0, high: 200, step: 5, ends: ['None', 'Violent'], note: 'When you let go of the gas at high revs. Less is quieter and rarer.' },
  { id: 'crack', tab: 'backfire', name: 'Crack', unit: 'ms', low: 1.5, high: 12, step: 0.1, ends: ['Snap', 'Tear'], note: 'How long each explosion burns.' },
  { id: 'bright', tab: 'backfire', name: 'Spark', unit: 'Hz', low: 500, high: 3000, step: 50, ends: ['Dull', 'Bright'] },
  { id: 'ring', tab: 'backfire', name: 'Boom', unit: '%', low: 0, high: 200, step: 5, ends: ['Dry', 'Booming'], note: 'The exhaust hums after each explosion. Muffler and tailpipe set its note.' },
  { id: 'lasts', tab: 'backfire', name: 'Lasts', unit: 's', low: 0.3, high: 5, step: 0.1, note: 'How long it goes on after you let go.' },
  { id: 'final', tab: 'gears', name: 'Final drive', unit: ': 1', low: 1.5, high: 9, step: 0.05, ends: ['Long gears', 'Short gears'] },
  { id: 'weight', tab: 'gears', name: 'Car weight', unit: '%', low: 30, high: 300, step: 5, ends: ['Light', 'Heavy'], note: '100% is the car as it is.' },
]
export const fits = (base, c) => c.rotary === undefined || c.rotary === isRotary(base)
const byId = Object.fromEntries(controls.map((c) => [c.id, c])), boost = controls.filter((c) => c.tab === 'boost').map((c) => c.id)
// Ready-made chargers. size, whistle and boostNoise are against those that fit the engine. What they leave out stays as it is there.
export const presets = [
  { name: 'No boost', size: 1, set: {} },
  { name: 'Street turbo', size: 0.9, set: { charger: 1, boostBar: 0.6, reliefVent: 0.2, whistle: 0.6, boostNoise: 0.35 } },
  { name: 'Big turbo', size: 1.3, set: { charger: 1, boostBar: 1.4 } },
  { name: 'Flutter', size: 1, set: { charger: 1, boostBar: 1.2, reliefMm: 0 } },
  { name: 'Whistler', size: 1, set: { charger: 2, boostBar: 0.9, whistle: 1.5 } },
  { name: 'Street Roots', size: 1, set: { charger: 3, boostBar: 0.5 } },
  { name: 'Loud Roots', size: 1.2, set: { charger: 3, boostBar: 1.2, whistle: 1.5 } },
]
// Dimensions that a control above already sets by itself, or that only the gear list may set.
const taken = new Set([...boost, 'rotary', 'bridge', 'litres', 'redlineRpm', 'idleRpm', 'compression', 'boreStroke', 'crankInertia', 'steepening', 'tailM', 'tailMm', 'join', 'topSpeed', 'pull', 'gears', 'afterfire', 'afterfireMs', 'afterfireHz', 'afterfireRing', 'crackleSeconds'])
export const dimensions = [...fields.engine, ...fields.driving].filter((f) => !taken.has(f.name) && !/^gear\d$/.test(f.name))
// A rotary has no rods and cams, and ports instead of valves.
const swap = { valve: 'port', cylinder: 'chamber', piston: 'rotor' }
export const dimensionsOf = (base) => !isRotary(base) ? dimensions : dimensions.filter((f) => !/^(rodRatio|valveHit|camRpm|[ei]v([oc]2Deg|Lift2?Mm))$/.test(f.name)).map((f) => ({ ...f, note: f.note.replace(/valve|cylinder|piston/g, (w) => swap[w]) }))

const mean = (list) => list.reduce((a, b) => a + b, 0) / list.length
const gearsOf = (d) => Array.from({ length: d.gears }, (_, i) => d[`gear${i + 1}`])
const torque = (car) => car.levels[48000].torque
const kilos = (d, redline, peak) => (peak * ((redline / d.topSpeed) * (d.gear1 / d[`gear${d.gears}`]))) / PER_SECOND / d.pull / FRICTION

// Where every control stands for one of the engines.
const starts = new Map()
export function start(base) {
  if (starts.has(base)) return starts.get(base)
  const { engine: e, driving: d, cylinders } = cars[base], runs = cylinders.map((c) => c.headerM), middle = mean(runs)
  const v = {
    litres: e.litres, redlineRpm: e.redlineRpm, idleRpm: e.idleRpm, overlap: e.evcDeg - e.ivoDeg, compression: e.compression, boreStroke: e.boreStroke, flywheel: d.crankInertia,
    muffler: (100 * e.boxALoss) / 0.95, steepening: e.steepening, headers: 100 * middle, uneven: (100 * Math.max(...runs.map((r) => Math.abs(r - middle)))) / middle,
    tailM: e.tailM, tailMm: e.tailMm, join: e.join, backfire: 100 * e.afterfire, crack: e.afterfireMs, bright: e.afterfireHz, ring: 100 * e.afterfireRing, lasts: d.crackleSeconds || 1.8,
    final: (e.redlineRpm * TYRE) / 60 / d.topSpeed / d[`gear${d.gears}`], weight: 100, gears: gearsOf(d), ...Object.fromEntries(boost.map((id) => [id, e[id]])),
    ...(isRotary(base) && { rotors: cylinders.length, bridge: tidy(100 * e.bridge) }),
  }
  starts.set(base, v)
  return v
}
export const plain = (base) => ({ base, name: '', set: {}, raw: {} })
// Settings that count. Those of a charger do not while there is none, but the panel keeps them in case it comes back.
const live = (design) => (value(design, 'charger') ? design.set : Object.fromEntries(Object.entries(design.set).filter(([id]) => !boost.includes(id) || (id === 'charger' && start(design.base).charger))))
export const changed = (design) => Object.keys(live(design)).length + Object.keys(design.raw).length > 0
// How many times the rotors it began with. More rotors of the same size are a larger engine.
const many = (design) => (isRotary(design.base) ? value(design, 'rotors') / start(design.base).rotors : 1)
// A larger engine comes with a wider tailpipe, a heavier flywheel and a larger charger, unless those are set too. As in toCar().
const grown = { tailMm: ['tailMm', Math.sqrt], flywheel: ['crankInertia', (k) => k], wheelMm: ['wheelMm', Math.sqrt], reliefMm: ['reliefMm', Math.sqrt], chargeL: ['chargeL', (k) => k] }
// Where a control stands while nobody has moved it.
export function natural(design, id) {
  const v = start(design.base)[id]
  if (id === 'litres') return tidy(v * many(design))
  // A race port stalls the engine at the idle of a street one.
  if (id === 'idleRpm' && isRotary(design.base)) {
    const more = value(design, 'bridge') - start(design.base).bridge
    return more > 0 ? Math.max(v, Math.min(1700, v + 300 + 60 * more)) : v
  }
  if (!grown[id] || (!('litres' in design.set) && many(design) === 1)) return v
  const [name, by] = grown[id]
  return tidy(clamp(v * by(value(design, 'litres') / start(design.base).litres), limits[name].low, limits[name].high))
}
export const value = (design, id) => design.set[id] ?? natural(design, id)
// The settings of a design once it has this preset. It replaces all of the charger and nothing else.
export function withPreset(design, { size, set }) {
  const next = Object.fromEntries(Object.entries(design.set).filter(([id]) => !boost.includes(id)))
  if (size !== 1) next.wheelMm = Math.round(clamp(size * natural(design, 'wheelMm'), byId.wheelMm.low, byId.wheelMm.high))
  for (const id of ['whistle', 'boostNoise']) if (id in set) next[id] = tidy(set[id] * natural(design, id))
  return { ...set, ...next }
}
// The place in the list of the preset that a design has, or -1 once one of its settings was changed.
export const presetOf = (design) => (value(design, 'charger') ? presets.findIndex((p) => { const set = withPreset(design, p); return boost.every((id) => value({ ...design, set }, id) === value(design, id)) }) : 0)
// Range of a control. An engine outside the usual range widens it.
// The final drive stops where the car would pass the highest top speed there is.
export const range = (design, id) => {
  const c = byId[id], v = natural(design, id), low = id === 'final' ? clamp(revs(design) / limits.topSpeed.high / value(design, 'gears').at(-1), c.low, c.high) : c.low
  return [Math.min(low, v), Math.max(c.high, v)]
}
const revs = (design) => (value(design, 'redlineRpm') * TYRE) / 60 // m/s at the redline if the wheels turned with the crank
const fastest = (design) => clamp(revs(design) / (value(design, 'final') * value(design, 'gears').at(-1)), limits.topSpeed.low, limits.topSpeed.high)
export const speedIn = (design, i) => (fastest(design) * value(design, 'gears').at(-1)) / value(design, 'gears')[i] // m/s at the redline

// How header lengths differ from their mean, -1..1. An engine with nearly equal headers gets a pattern of its own.
function pattern(cylinders) {
  const runs = cylinders.map((c) => c.headerM), middle = mean(runs), most = Math.max(...runs.map((r) => Math.abs(r - middle)))
  if (most / middle > 0.001) return runs.map((r) => (r - middle) / most)
  const raw = runs.map((_, i) => Math.sin(2.4 * i + 0.7)), off = mean(raw), size = Math.max(...raw.map((x) => Math.abs(x - off))) || 1 // a single rotor differs from nothing
  return raw.map((x) => (x - off) / size)
}

// The changes to the base engine, in the form that createEngine() takes: { base, litres, ..., cylinders }.
export function toCar(design) {
  const { base, raw } = design, set = live(design), { engine: e, driving: d, cylinders } = cars[base], v = { ...start(base), litres: natural(design, 'litres'), idleRpm: natural(design, 'idleRpm'), ...set }, to = {}, moved = (id) => id in set
  // Openings and pipes of one rotor or cylinder follow its own size, what they share follows that of the engine.
  const more = many(design), k = v.litres / e.litres, each = k / more
  if (moved('litres') || more !== 1) {
    const grow = (names, by) => { for (const n of names) to[n] = (e[n] ?? d[n]) * by }
    grow(['evMm', 'ivMm', 'evLiftMm', 'ivLiftMm', 'evLift2Mm', 'ivLift2Mm'], Math.cbrt(each))
    grow(['headerMm', 'runnerMm'], Math.sqrt(each))
    grow(['secondaryMm', 'crossMm', 'midMm', 'tailMm', 'throttleMm', 'ductMm', 'snorkelMm', 'wheelMm', 'reliefMm'], Math.sqrt(k))
    grow(['litres', 'plenumL', 'airboxL', 'bypassMm2', 'crankInertia', 'chargeL'], k)
  }
  for (const id of ['redlineRpm', 'idleRpm', 'compression', 'boreStroke', 'steepening', 'tailM', 'tailMm', 'join', ...boost]) if (moved(id)) to[id] = v[id]
  if (v.idleRpm !== e.idleRpm) to.idleRpm = v.idleRpm
  if (moved('redlineRpm') && e.camRpm) to.camRpm = (e.camRpm * v.redlineRpm) / e.redlineRpm
  if (moved('flywheel')) to.crankInertia = v.flywheel
  if (moved('bridge')) to.bridge = v.bridge / 100
  if (moved('overlap')) { const by = (v.overlap - start(base).overlap) / 2; to.evcDeg = e.evcDeg + by; to.ivoDeg = e.ivoDeg - by }
  if (moved('muffler')) {
    const at = v.muffler / 100, was = start(base).muffler / 100, wall = (0.25 + at) / (0.25 + was)
    to.boxALoss = 0.95 * at; to.boxBLoss = e.boxBLoss + 0.95 * (at - was)
    to.boxARatio = 1 + (e.boxARatio - 1) * wall; to.boxBRatio = 1 + (e.boxBRatio - 1) * wall
  }
  if (moved('backfire') || moved('crack') || moved('bright') || moved('ring') || moved('lasts')) {
    to.afterfire = v.backfire / 100; to.afterfireMs = v.crack; to.afterfireHz = v.bright; to.afterfireRing = v.ring / 100
    if (v.backfire > 0) Object.assign(to, { crackleThrottle: 0.2, crackleShare: 1, crackleSpark: 0.7, crackleSeconds: v.lasts })
  }
  // Rotors fire evenly, one after the other within a turn of the shaft, and take turns between the two sides of the exhaust.
  const rows = more === 1 ? cylinders : Array.from({ length: v.rotors }, (_, i) => ({ ...cylinders[i % cylinders.length], angle: (360 / v.rotors) * i, side: i % 2 }))
  if (more !== 1) to.cylinders = rows
  if (moved('headers') || moved('uneven')) {
    const shape = pattern(rows)
    to.cylinders = rows.map((c, i) => ({ ...c, headerM: tidy(clamp((v.headers / 100) * (1 + (shape[i] * v.uneven) / 100), limits.headerM.low, limits.headerM.high)) }))
  }
  if (moved('gears')) {
    to.gears = v.gears.length
    for (let i = 0; i < MOST_GEARS; i++) to[`gear${i + 1}`] = v.gears[i] ?? 0
  }
  if (['gears', 'final', 'redlineRpm', 'weight', 'litres', 'rotors'].some(moved)) {
    const fast = fastest(design)
    const now = { gears: v.gears.length, gear1: v.gears[0], [`gear${v.gears.length}`]: v.gears.at(-1), topSpeed: fast, pull: 1 }
    to.topSpeed = fast; to.pull = kilos(now, v.redlineRpm, (torque(cars[base]) * v.litres) / e.litres) / kilos(d, e.redlineRpm, torque(cars[base])) / (v.weight / 100)
  }
  Object.assign(to, raw)
  for (const n in to) if (n !== 'cylinders') to[n] = tidy(clamp(to[n], limits[n].low, limits[n].high))
  return { base, ...to }
}
// The value a dimension has in this design, whoever set it.
export const dimension = (design, name) => { const c = cars[design.base]; return toCar(design)[name] ?? c.engine[name] ?? c.driving[name] }

// Gear ratios have to fall from each gear to the next.
const GAP = 1.03
export const gearRange = (list, i) => [i + 1 < list.length ? list[i + 1] * GAP : 0.3, i ? list[i - 1] / GAP : 6]
export function withGears(list, count) {
  const next = list.slice(0, count)
  while (next.length < count) next.push(tidy(Math.max(0.3, next.at(-1) * 0.82)))
  return next.every((g, i) => !i || g < next[i - 1]) ? next : list
}

// A link holds the base and what was changed, by name, after the #. So it never reaches a server.
export function toLink(design) {
  const { base, name, raw } = design, q = new URLSearchParams({ engine: base })
  if (name) q.set('name', name)
  for (const [id, v] of Object.entries(live(design))) q.set(id, Array.isArray(v) ? v.map(tidy).join('_') : tidy(v))
  for (const [id, v] of Object.entries(raw)) q.set('.' + id, tidy(v))
  return q.toString()
}
// What the address holds: a bare id, or a whole design.
export const toHash = (design) => (changed(design) || design.name ? toLink(design) : design.base)
// Anything in a link that does not exist is left out, and numbers are brought inside their limits.
export function fromLink(text) {
  const q = new URLSearchParams(text), base = Object.hasOwn(cars, q.get('engine') ?? '') ? q.get('engine') : 'v8', design = { base, name: (q.get('name') ?? '').slice(0, 40), set: {}, raw: {} }
  const late = (key) => (key === 'rotors' ? -1 : +(key in grown || key === 'final')) // their range follows from the others
  for (const [key, v] of [...q].sort((a, b) => late(a[0]) - late(b[0]))) {
    if (key === 'gears') {
      const list = v.split('_').map((g) => tidy(+g))
      if (list.length <= MOST_GEARS && list.every((g, i) => g >= 0.2 && g <= 20 && (!i || g < list[i - 1]))) design.set.gears = list
    } else if (v.trim() === '' || !Number.isFinite(+v)) continue
    else if (Object.hasOwn(byId, key)) {
      const c = byId[key], first = c.first ?? 0
      if (fits(base, c)) design.set[key] = c.options ? clamp(Math.round(+v), first, first + c.options.length - 1) : clamp(+v, ...range(design, key))
    } else if (key[0] === '.' && dimensions.some((f) => f.name === key.slice(1))) design.raw[key.slice(1)] = clamp(+v, limits[key.slice(1)].low, limits[key.slice(1)].high)
  }
  return design
}
// The same engine for a game.
export function toCode(design) {
  const { cylinders, ...car } = toCar(design), lines = Object.entries(car).map(([k, v]) => `  ${k}: ${typeof v === 'string' ? `'${v}'` : v},`)
  if (cylinders) lines.push('  cylinders: [', ...cylinders.map((c) => `    { ${Object.entries(c).map(([k, v]) => `${k}: ${v}`).join(', ')} },`), '  ],')
  return `const engine = await createEngine(audio, {\n${lines.join('\n')}\n})`
}
