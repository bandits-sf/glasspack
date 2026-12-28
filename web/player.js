// One engine inside the compiled core. This class runs on the audio thread, so it is sent there as text: it may use
// nothing from outside itself.
export class Player {
  // plan: what pack() returns, plus levels for this rate.
  constructor(module, rate, plan, seed) {
    this.e = new WebAssembly.Instance(module, {}).exports
    this.rate = rate
    const { e } = this
    let top = e.__heap_base.value
    const take = (bytes) => { const at = (top + 15) & ~15; top = at + bytes; return at }
    this.carAt = take(e.car_size()); this.engineAt = take(e.engine_size())
    this.specAt = take(4096); this.dataAt = take(1024); this.levelsAt = take(64); this.outAt = take(128 * 8)
    const missing = top - e.memory.buffer.byteLength
    if (missing > 0) e.memory.grow(Math.ceil(missing / 65536))
    this.out = new Float32Array(e.memory.buffer, this.outAt, 256)
    this.place = 0; this.mask = 15; this.feet = [0, 0]
    if (plan) this.load(plan, seed)
  }
  put(plan) {
    const { buffer } = this.e.memory
    new Float32Array(buffer, this.specAt, plan.spec.length).set(plan.spec)
    new Float64Array(buffer, this.dataAt, plan.data.length).set(plan.data)
    if (plan.levels) new Float32Array(buffer, this.levelsAt, 6).set(plan.levels)
  }
  // How loud each part of a new engine is, and its peak torque. Slow, so never on the audio thread.
  measure(plan) {
    this.put(plan)
    if (!this.e.engine_measure(this.engineAt, this.rate, this.specAt, plan.spec.length, this.levelsAt)) throw new Error('These dimensions do not make an engine that runs.')
    const levels = new Float32Array(this.e.memory.buffer, this.levelsAt, 6).slice()
    if (!(levels[4] > 0)) throw new Error('These dimensions do not make an engine that runs. It has no torque.')
    return levels
  }
  load(plan, seed) {
    const { e } = this
    this.put(plan)
    this.plan = plan; this.seed = seed
    this.car = e.car_create(this.carAt, this.rate, seed, this.specAt, plan.spec.length, this.levelsAt, this.dataAt, plan.data.length)
    if (!this.car) throw new Error('The core refused this engine.')
    this.own = 0; this.mode = 'drive'; this.gear = null; this.auto = true; this.gain = 0
    this.game = { rpm: 0, throttle: 0, speed: 0, gear: 0 }
    this.listen()
  }
  listen() {
    this.e.car_place(this.car, this.place, this.mask)
    if (this.own) this.e.engine_place(this.own, this.place, this.mask)
  }
  command(name, a, b, c) {
    const { e, car } = this
    if (name === 'load') {
      // With keep it also replaces an engine that has not come yet, so it inherits what that one was told.
      this.next = [a, b, c && (this.next?.[2] ?? true)]
      if (!c) this.held = null
      return
    }
    if (name === 'place') { this.place = a; this.mask = b; this.listen(); return }
    if (this.next) { (this.held ??= []).push([name, a, b]); return } // for the engine that is about to come
    if (name === 'start') { this.on = true; this.age = 0; if (this.mode === 'drive') e.car_start(car) }
    if (name === 'stop') { this.on = false; e.car_stop(car) }
    if (name === 'shift') { this.gear = null; this.auto = false; e.car_automatic(car, 0); e.car_shift(car, a) }
    if (name === 'drive') {
      if (this.mode !== 'drive') { this.mode = 'drive'; this.gain = 0; if (this.on) e.car_start(car) }
      this.feet = [a.throttle, a.brake]; e.car_pedals(car, ...this.feet)
      if (a.gear !== undefined) { this.auto = a.gear === 'auto'; this.gear = this.auto ? null : a.gear; e.car_automatic(car, +this.auto) }
    }
    if (name === 'follow') {
      if (this.mode !== 'follow') this.takeOver()
      if (a.gear > this.game.gear && this.game.gear > 0) this.cut = 0.06 // an upshift
      Object.assign(this.game, a)
    }
  }
  // From here on the game moves the car. The engine runs alone, without the car around it.
  takeOver() {
    this.own ||= this.e.engine_create(this.engineAt, this.rate, this.seed, this.specAt, this.plan.spec.length, this.levelsAt)
    this.mode = 'follow'; this.gain = 0; this.rpm = 0; this.cut = -1; this.coast = 0; this.worked = 0; this.beat = 0; this.age = 0; this.air = 0.02
    this.listen()
  }
  // What physics code usually leaves out: smooth speed between frames, idle air, limiter, fuel cut, shift cut, crackle.
  follow(frames) {
    const { e, own, game, plan } = this, { idle, redline, feel } = plan, dt = frames / this.rate
    this.age += dt
    // A stopped engine runs down by itself. A started one comes up to the game's speed.
    if (!this.on) this.rpm = Math.max(0, this.rpm - (Math.max(idle, this.rpm) * dt) / 0.6)
    else this.rpm += (Math.min(Math.max(game.rpm, idle * 0.6), redline * 1.04) - this.rpm) * (1 - Math.exp(-dt / (this.age < 0.5 ? 0.12 : 0.018)))
    const { rpm } = this, x = rpm / redline
    let gas = game.throttle, spark = this.on ? 1 : 0, fuel = this.on ? 1 : 0, share = 0, wet = 0
    this.worked = gas > 0.6 && x > 0.55 ? Math.min(1, this.worked + dt * 2) : Math.max(0, this.worked - dt / 4)
    this.coast = gas < 0.03 && rpm > idle * 1.6 ? this.coast + dt : 0
    this.limiter = +(x > 0.985 && gas > 0.3)
    if (this.limiter && (this.beat = (this.beat + dt) % 0.09) < 0.055) { share = feel.limiterShare; spark *= feel.limiterSpark }
    if (this.coast > 0.12) {
      if (this.coast < feel.crackleSeconds * this.worked) { gas = Math.max(gas, feel.crackleThrottle); share = feel.crackleShare; wet = 1; spark *= feel.crackleSpark }
      else fuel = 0
    }
    // Idle air: as much as gives the engine a tenth of its torque, which is what turning itself over takes.
    if (rpm < idle * 1.4) {
      if (gas < 0.03 && this.age > 0.3) this.air = Math.min(0.15, Math.max(0.002, this.air + (0.1 - e.engine_torque(own) / e.engine_peak(own)) * dt * 0.06))
      gas = Math.max(gas, this.air)
    }
    if ((this.cut -= dt) > 0) spark = 0
    if (plan.charged && this.cut > -0.12) gas = 0 // a turbo or supercharger needs a longer lift to let go
    this.firing = +(spark > 0.5 && fuel > 0)
    e.engine_cut(own, share, wet)
    e.engine_road(own, Math.min(199, Math.abs(game.speed)), game.gear, gas > 0.05 ? gas * 0.8 : -0.3)
    e.engine_render(own, this.outAt, frames, 2, rpm, gas, spark, fuel)
  }
  // Interleaved stereo, at most 128 frames. The result is only valid until the next call.
  render(frames) {
    const { e, car, out } = this, rest = this.mode === 'follow' && !this.on && this.rpm < 80
    if (rest && this.gain === 0) out.fill(0)
    else if (this.mode === 'follow') this.follow(frames)
    else {
      if (this.gear !== null && this.on) { const at = new Float32Array(e.memory.buffer, e.car_state(car), 3)[2]; if (at === this.gear) this.gear = null; else e.car_shift(car, at < this.gear ? 1 : -1) }
      e.car_render(car, this.outAt, frames, 2)
    }
    // Fades hide the seam when an engine is replaced or the game takes over.
    const to = this.next || rest ? 0 : 1, step = 1 / (this.rate * 0.012)
    if (this.gain !== to) for (let i = 0; i < frames; i++) {
      this.gain = Math.min(1, Math.max(0, this.gain + (to ? step : -step)))
      out[2 * i] *= this.gain; out[2 * i + 1] *= this.gain
    }
    if (this.next && this.gain === 0) {
      const [plan, seed, keep] = this.next, held = this.held ?? [], was = this.mode === 'drive' && this.on && this.state(), { auto, gear } = this
      this.next = this.held = null; this.on = false
      this.load(plan, seed)
      // The new engine takes over the moving car, with the pedals and the gearbox as they were.
      if (keep && was && was.running !== 'off') {
        const running = was.running === 'running', want = gear ?? (auto || running ? null : was.gear)
        if (running) { this.on = true; e.car_roll(this.car, was.rpm, was.speed, was.gear) } else this.command('start')
        this.auto = auto; this.gear = want === null ? null : Math.min(want, plan.feel.gears)
        e.car_pedals(this.car, ...this.feet); e.car_automatic(this.car, +auto)
      }
      for (const c of held) this.command(...c)
    }
    return out
  }
  // Pressure behind the throttle in bar, 0 is the air outside. The engine reports none before it first runs.
  boost(engine) {
    const pascal = new Float32Array(this.e.memory.buffer, this.e.engine_probe(engine), 2)[1]
    return pascal ? pascal / 1e5 - 1.01325 : 0
  }
  state() {
    const { e, plan } = this
    if (this.mode === 'follow') {
      const { own, game } = this
      return { rpm: this.rpm, speed: game.speed, gear: game.gear, throttle: game.throttle, brake: 0, load: e.engine_torque(own) / e.engine_peak(own), firing: !!this.firing, running: this.on ? 'running' : 'off', limiter: !!this.limiter, cam: e.engine_cam(own) > 0.5, angle: e.engine_angle(own), pop: Math.min(1, e.engine_burst(own)), boost: this.boost(own), automatic: false, redline: plan.redline }
    }
    const s = new Float32Array(e.memory.buffer, e.car_state(this.car), 15)
    return { rpm: s[0], speed: s[1], gear: s[2], throttle: s[3], brake: s[4], load: s[5], firing: s[6] > 0.5, running: ['off', 'starting', 'running'][s[7]], limiter: s[8] > 0.5, cam: s[12] > 0.5, angle: s[13], pop: s[14], boost: this.boost(e.car_engine(this.car)), automatic: this.auto, redline: plan.redline }
  }
}
