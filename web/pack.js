// Turns the description of an engine into the number lists that the core takes, and says plainly what is wrong with it.
import { cars, fields } from './data.js'
const VERSIONS = { spec: 4, data: 1 } // of the lists in core/engine.h and core/car.h
const LEVELS = ['exhaust', 'intake', 'block', 'air', 'torque', 'unboosted']
const close = (name, names) => {
  const far = (a, b) => { // letters to change
    let row = [...b].map((_, i) => i + 1)
    row.unshift(0)
    for (let i = 1; i <= a.length; i++) { let was = row[0]; row[0] = i; for (let j = 1; j <= b.length; j++) { const up = row[j]; row[j] = Math.min(up + 1, row[j - 1] + 1, was + (a[i - 1] !== b[j - 1])); was = up } }
    return row[b.length]
  }
  const best = names.map((n) => [far(name.toLowerCase(), n.toLowerCase()), n]).sort((a, b) => a[0] - b[0])[0]
  return best && best[0] <= 3 ? ` Did you mean "${best[1]}"?` : ''
}
function list(part, of, where) {
  return of.map(({ name, unit, low, high, note }) => {
    const value = part[name]
    if (typeof value !== 'number' || !(value >= low && value <= high)) throw new RangeError(`${where}${name} is ${value}. It must be a number from ${low} to ${high} (${unit}). ${note}`)
    return value
  })
}
// 'v8', a whole record, or { base: 'v8', litres: 6.2 } with any field changed.
export function describe(car) {
  if (typeof car === 'string') car = { base: car }
  if (!car || typeof car !== 'object') throw new TypeError('Name an engine, such as "v8", or pass { base: "v8", litres: 6.2 }.')
  // A whole record. One saved before version 2 has no backfire, one before version 3 no turbo or supercharger, one before version 4 pistons.
  if (car.engine && car.cylinders && car.driving) return { ...car, engine: { afterfire: 0, afterfireMs: 4, afterfireHz: 3000, afterfireRing: 1, charger: 0, boostBar: 0.8, wheelMm: 60, chargeL: 5, reliefMm: 30, reliefVent: 1, whistle: 1, boostNoise: 1, rotary: 0, bridge: 0, ...car.engine } }
  const { base = 'v8', cylinders, ...changes } = car, from = cars[base]
  if (!from) throw new RangeError(`There is no engine "${base}".${close(base, Object.keys(cars))} There are: ${Object.keys(cars).join(', ')}.`)
  const record = { ...from, engine: { ...from.engine }, driving: { ...from.driving }, cylinders: cylinders ?? from.cylinders }
  const names = [...fields.engine, ...fields.driving].map((f) => f.name)
  let same = !cylinders
  for (const [name, value] of Object.entries(changes)) {
    const part = fields.engine.some((f) => f.name === name) ? 'engine' : fields.driving.some((f) => f.name === name) ? 'driving' : null
    if (!part) throw new RangeError(`There is no field "${name}".${close(name, names)}`)
    if (part === 'engine' && record.engine[name] !== value) same = false
    record[part][name] = value
  }
  if (!same) delete record.levels // another engine, so another loudness
  return record
}
export function pack(record, rate) {
  const { engine, cylinders, levels } = record
  // Asking for backfire is enough. Without a crackle of its own the engine gets one that feeds it.
  const driving = engine.afterfire > 0 && !record.driving.crackleSeconds ? { ...record.driving, crackleThrottle: 0.2, crackleShare: 1, crackleSpark: 0.7, crackleSeconds: 1.8 } : record.driving
  const [parts, most] = engine.rotary >= 0.5 ? ['rotors', 4] : ['cylinders', 12]
  if (!(cylinders.length >= 1 && cylinders.length <= most)) throw new RangeError(`There are ${cylinders.length} ${parts}. An engine has 1 to ${most}.`)
  if (!Number.isInteger(driving.gears)) throw new RangeError(`gears is ${driving.gears}. It must be a whole number from 1 to 8.`)
  for (let i = 1; i <= driving.gears; i++) {
    const ratio = driving[`gear${i}`], most = i > 1 ? driving[`gear${i - 1}`] : Infinity
    if (!(ratio > 0 && ratio < most)) throw new RangeError(`gear${i} is ${ratio}. It must be above 0 and below the gear before it, ${most}.`)
  }
  return {
    spec: Float32Array.from([VERSIONS.spec, cylinders.length, ...list(engine, fields.engine, ''), ...cylinders.flatMap((c, i) => list(c, fields.cylinder, `cylinders[${i}].`))]),
    data: Float64Array.from([VERSIONS.data, ...list(driving, fields.driving, '')]),
    levels: levels?.[rate] ? Float32Array.from(LEVELS, (n) => levels[rate][n] ?? levels[rate].torque) : null,
    idle: engine.idleRpm, redline: engine.redlineRpm, feel: driving, charged: engine.charger >= 0.5,
  }
}
