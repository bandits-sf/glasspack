// Glasspack: live engine sound for games. https://github.com/bandits-sf/glasspack
// Copyright (c) 2026 Nathan Spady. MIT License: https://github.com/bandits-sf/glasspack/blob/main/LICENSE
//   const engine = await createEngine(audioContext, 'v8')
//   engine.output.connect(audioContext.destination)
//   engine.start()
//   engine.drive({ throttle: 0.8 })                      the library moves the car, or
//   engine.follow({ rpm, throttle, speed, gear })         your game does
// Numbers: throttle and brake 0..1, rpm in turns per minute, speed in m/s, gear 0 for neutral.
import { core, cars, fields } from './data.js'
import { describe, pack } from './pack.js'
import { Player } from './player.js'
export { cars, fields }

let compiled
const module = () => (compiled ??= WebAssembly.compile(Uint8Array.from(atob(core), (c) => c.charCodeAt(0))))
const RATES = [44100, 48000], PLACES = ['outside', 'inside', 'tunnel'], PARTS = ['exhaust', 'intake', 'block', 'air']
const PROCESSOR = `const __name = (f) => f
const Player = ${Player}
registerProcessor('glasspack', class extends AudioWorkletProcessor {
  constructor({ processorOptions: o }) {
    super()
    this.player = new Player(o.module, sampleRate, o.plan, o.seed); this.blocks = 0
    this.port.onmessage = ({ data }) => { if (data[0] === 'end') this.end = true; else this.player.command(...data) }
  }
  process(_, [out]) {
    if (this.end) return false
    const [left, right] = out, n = left.length, from = this.player.render(n)
    for (let i = 0; i < n; i++) { left[i] = from[2 * i]; right[i] = from[2 * i + 1] }
    if (++this.blocks % 8 === 0) this.port.postMessage(this.player.state())
    return true
  }
})`
const ready = new WeakMap() // one worklet per audio context
function worklet(context) {
  if (!ready.has(context)) {
    const url = URL.createObjectURL(new Blob([PROCESSOR], { type: 'text/javascript' }))
    ready.set(context, context.audioWorklet.addModule(url).finally(() => URL.revokeObjectURL(url)))
  }
  return ready.get(context)
}
async function prepare(car, rate) {
  if (!RATES.includes(rate)) throw new RangeError(`This audio context runs at ${rate} Hz. Make it with new AudioContext({ sampleRate: 48000 }). 44100 works too.`)
  const plan = pack(describe(car), rate)
  if (!plan.levels) plan.levels = new Player(await module(), rate).measure(plan)
  return plan
}
const share = (name, v) => { if (!(v >= 0 && v <= 1)) throw new RangeError(`${name} is ${v}. It must be from 0 to 1.`); return v }
const number = (name, v) => { if (!Number.isFinite(v)) throw new RangeError(`${name} is ${v}. It must be a number.`); return v }
const random = () => (Math.random() * 2 ** 31) | 0

export async function createEngine(context, car = 'v8', { seed = random() } = {}) {
  if (!context?.audioWorklet) throw new Error('This needs an AudioContext with audio worklets. Browsers only offer them on https and localhost.')
  const [plan] = await Promise.all([prepare(car, context.sampleRate), worklet(context)])
  const output = new AudioWorkletNode(context, 'glasspack', { numberOfInputs: 0, outputChannelCount: [2], processorOptions: { module: await module(), plan, seed } })
  const send = (...m) => output.port.postMessage(m)
  let place = 'outside', parts = PARTS, pedals = { throttle: 0, brake: 0 }, turn = 0
  const listen = () => send('place', PLACES.indexOf(place), parts.reduce((m, p) => m | (1 << PARTS.indexOf(p)), 0))
  const engine = {
    output,
    state: { rpm: 0, speed: 0, gear: 0, throttle: 0, brake: 0, load: 0, firing: false, running: 'off', limiter: false, cam: false, angle: 0, pop: 0, boost: 0, automatic: true, redline: plan.redline },
    onstate: null,
    start() { send('start') },
    stop() { send('stop') },
    drive({ throttle = pedals.throttle, brake = pedals.brake, gear } = {}) {
      if (gear !== undefined && gear !== 'auto' && !(Number.isInteger(gear) && gear >= 0 && gear <= 8)) throw new RangeError(`gear is ${gear}. It must be 0 for neutral, 1 to 8, or "auto".`)
      pedals = { throttle: share('throttle', throttle), brake: share('brake', brake) }
      send('drive', { ...pedals, gear })
    },
    shift(by) { send('shift', by > 0 ? 1 : -1) },
    follow({ rpm, throttle, speed = 0, gear = speed > 1 ? 1 : 0 }) {
      send('follow', { rpm: number('rpm', rpm), throttle: share('throttle', throttle), speed: number('speed', speed), gear: number('gear', gear) })
    },
    // Another engine in the same place, with a short fade. It starts switched off, or with keep it takes over the moving car.
    async change(next, { seed = random(), keep = false } = {}) {
      const mine = ++turn, plan = await prepare(next, context.sampleRate)
      if (mine !== turn) return false // a later change has overtaken this one
      if (!keep) pedals = { throttle: 0, brake: 0 }
      send('load', plan, seed, keep)
      return true
    },
    get place() { return place },
    set place(v) { if (!PLACES.includes(v)) throw new RangeError(`place is "${v}". It must be one of ${PLACES.join(', ')}.`); place = v; listen() },
    get parts() { return parts },
    set parts(v) { for (const p of v) if (!PARTS.includes(p)) throw new RangeError(`There is no part "${p}". There are ${PARTS.join(', ')}.`); parts = [...v]; listen() },
    destroy() { send('end'); output.disconnect() },
  }
  output.port.onmessage = ({ data }) => { engine.state = data; engine.onstate?.(data) }
  return engine
}

// Runs an engine without playing it: start, idle, full throttle, lift. For tests, and for tools that cannot listen.
export async function check(car = 'v8', rate = 48000) {
  const plan = await prepare(car, rate), player = new Player(await module(), rate, plan, 1), parts = { idle: [2, 0], pull: [4, 1], lift: [2, 0] }, result = {}
  const block = () => player.render(128), blocks = (s) => Math.round((s * rate) / 128)
  player.command('start')
  for (let i = blocks(1); i--;) block()
  const began = performance.now()
  let peak = 0, top = 0, broken = false
  for (const [name, [seconds, throttle]] of Object.entries(parts)) {
    let sum = 0
    player.command('drive', { throttle, brake: 0 })
    for (let i = blocks(seconds); i--;) { for (const v of block()) { sum += v * v; peak = Math.max(peak, Math.abs(v)); broken ||= !Number.isFinite(v) } top = Math.max(top, player.state().rpm) }
    result[name] = +(10 * Math.log10(sum / (blocks(seconds) * 256) + 1e-12)).toFixed(1)
  }
  const cost = (performance.now() - began) / 8000, running = player.state().running
  return { ok: !broken && running === 'running' && result.pull > -40 && peak <= 1, loudness: result, peak: +peak.toFixed(3), topRpm: Math.round(top), running, cost: +cost.toFixed(4) }
}
