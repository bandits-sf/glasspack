// An abstract engine for the demo page: one bar per cylinder, laid out as the real banks are.
// Bars slide with the crank, a burn fills the bar to its full width, then a slug leaves outward.
// A rotary shows its housings instead, with the rotors turning in them.
// Only the ground, the ink and mixes of the two are used.

// The rotary is drawn to scale. E: how far the middle of a rotor is off that of the shaft. A tip is 7 times as far from the
// middle of its rotor, as in the core. The shaft turns three times while a rotor turns once.
//
//   pipe | |  ______
//        | |/   /\   \     The rotor turns to the left. Each of its sides burns on the right, where the plugs are, pushes at
//         \   /    \  \    the top, empties through the port at the upper left, breathes in at the lower left and squeezes
//          ) /______\ (    at the bottom.
//         /           /
//         \__________/
const E = 0.1, TIP = 7 * E, WALL = 0.1, FLANK = 4.8 * E, APART = 1.6, PORT = [35, 47], PIPE = -0.543
const HALF = TIP * Math.sin(Math.PI / 3), RISE = FLANK - TIP / 2, ROUND = (HALF ** 2 + RISE ** 2) / (2 * RISE), LEAN = Math.asin(HALF / ROUND)
const rad = (deg) => (deg * Math.PI) / 180
// Angles run from the top to the left, as the rotor turns.
const along = (deg) => -rad(deg) - Math.PI / 2 // for the canvas
const housing = (c, x, y, u, from, to) => {
  for (let i = 0, n = Math.ceil((to - from) / 3); i <= n; i++) {
    const a = rad(from + ((to - from) * i) / n)
    c.lineTo(x - (E * Math.sin(3 * a) + TIP * Math.sin(a)) * u, y - (E * Math.cos(3 * a) + TIP * Math.cos(a)) * u)
  }
}
// The middle of a rotor whose first tip points to deg.
const middle = (x, y, u, deg) => [x - E * Math.sin(rad(3 * deg)) * u, y - E * Math.cos(rad(3 * deg)) * u]
// One side of it, between two tips. at: where that side faces. The curve just clears the waist of the housing.
const flank = (c, x, y, u, at) => c.arc(x + (ROUND - FLANK) * Math.sin(rad(at)) * u, y + (ROUND - FLANK) * Math.cos(rad(at)) * u, ROUND * u, along(at) + LEAN, along(at) - LEAN, true)
function rotorPath(c, x, y, u, deg, hole) {
  const [mx, my] = middle(x, y, u, deg)
  c.beginPath()
  for (const k of [0, 1, 2]) flank(c, mx, my, u, deg + 60 + 120 * k)
  c.closePath()
  hole(mx, my)
}
// The gear inside a rotor has 18 teeth and rolls around a fixed one with 12, which makes the shaft turn three times as fast.
const gear = (c, x, y, r, tooth, n, deg) => {
  for (let i = 0; i < 4 * n; i++) {
    const a = rad(deg + (360 / n) * ((i >> 2) + [-0.32, -0.16, 0.16, 0.32][i & 3])), at = r + (i & 3 && (i & 3) < 3 ? tooth : -tooth)
    c[i ? 'lineTo' : 'moveTo'](x - at * Math.sin(a), y - at * Math.cos(a))
  }
  c.closePath()
}
// First tip of a rotor when its shaft is deg past the firing of its first side.
const tipAt = (deg) => 210 + deg / 3
const rotaryShape = (spec) => {
  const n = spec.cylinders.length, runs = spec.cylinders.map((c) => c[3]), mean = runs.reduce((a, b) => a + b) / n
  const rotors = spec.cylinders.map(([angle, , slot, run]) => ({ angle, x: (slot - (n + 1) / 2) * APART, tail: 0.06 + 0.26 * run, lag: run / mean }))
  // What burns: three sides on each rotor, one for each turn of the shaft. x, y and a are where its exhaust gets out.
  const bars = rotors.flatMap((r) => [0, 1, 2].map((side) => ({ rotor: r, turn: side, angle: r.angle + 360 * side, side: 0, a: 0, x: r.x + PIPE, y: -0.2, tail: r.tail, lag: r.lag })))
  const top = 1 + Math.max(...rotors.map((r) => r.tail)), low = E + TIP + WALL
  return { bars, rotors, cycle: 1080, rest: 130, wide: 0, cut: 0, x: 0, y: (low - top) / 2, w: (n - 1) * APART + 2 * (TIP - E + WALL), h: top + low }
}
const engineShape = (spec) => {
  if (spec.layout === 'Rotary') return rotaryShape(spec)
  const n = Math.max(...spec.cylinders.map((c) => c[2]))
  const flat = spec.layout === 'Flat', line = spec.layout === 'Inline'
  // Half the angle between banks. An even-fire V8, V10 or V12 has its banks one firing interval apart.
  // A V6 with split crankpins fires evenly at 60 degrees. The odd-fire kind shares pins between banks at 90.
  const odd = spec.cylinders.some((c) => c[0] % (720 / spec.count))
  const lean = line ? 0 : flat ? Math.PI / 2 : (spec.count === 6 ? (odd ? 45 : 30) : 360 / spec.count) * (Math.PI / 180)
  const pitch = line ? (n < 5 ? 0.34 : 0.27) : flat ? (n < 3 ? 0.78 : 0.56) : spec.count > 10 ? 0.27 : spec.count > 8 ? 0.3 : spec.count > 6 ? 0.35 : odd ? 0.42 : 0.5
  const runs = spec.cylinders.map((c) => c[3]), mean = runs.reduce((a, b) => a + b) / runs.length
  // x, y: inner end. a: direction, 0 is up. tail: visible exhaust length, from the runner length.
  const bars = spec.cylinders.map(([angle, bank, slot, run]) => {
    const row = (slot - (n + 1) / 2) * pitch, side = line ? 0 : bank ? 1 : -1
    return { angle, row, side, a: side * lean, x: line ? row : side * 0.022, y: line ? 0 : row, tail: 0.06 + 0.26 * run, lag: run / mean }
  })
  // Pitch measured across the bars, and the slope of the cut where two banks meet.
  const wide = line || flat ? pitch : pitch * Math.sin(lean), cut = line || flat ? 0 : 1 / Math.tan(lean)
  let x0 = 9, x1 = -9, y0 = 9, y1 = -9
  for (const b of bars)
    for (const e of [-0.3, 0.3]) for (const s of [e * wide * -Math.sign(b.a) * cut, 1 + b.tail]) {
      const x = b.x + e * wide * Math.cos(b.a) + s * Math.sin(b.a), y = b.y + e * wide * Math.sin(b.a) - s * Math.cos(b.a)
      x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y)
    }
  return { bars, line, wide, cut, cycle: 720, rest: REST, x: (x0 + x1) / 2, y: (y0 + y1) / 2, w: x1 - x0, h: y1 - y0 }
}
// Outer end of a sliding bar, highest at top dead centre.
const barEnd = (phase) => 0.72 + 0.2 * Math.cos((phase * Math.PI) / 180)
const REST = 215
// One bar from s0 to s1 along its axis. The inner end of a V bar is cut on the centre line.
function barPath(c, b, cut, x, y, half, s0, s1) {
  const dx = Math.sin(b.a), dy = -Math.cos(b.a), k = s0 ? 0 : -b.side * cut * half
  c.beginPath()
  c.moveTo(x + dy * half + dx * (s0 - k), y - dx * half + dy * (s0 - k))
  c.lineTo(x + dy * half + dx * s1, y - dx * half + dy * s1)
  c.lineTo(x - dy * half + dx * s1, y + dx * half + dy * s1)
  c.lineTo(x - dy * half + dx * (s0 + k), y + dx * half + dy * (s0 + k))
  c.fill()
}

// Draws the resting engine in a size by size square from 0,0. Transparent background.
export function drawEngineIcon(ctx, spec, size, color) {
  // A rotary shows one rotor here. More would be too small to tell.
  const one = spec.layout === 'Rotary' && spec.cylinders[0], g = engineShape(one ? { ...spec, cylinders: [[one[0], 0, 1, one[3]]] } : spec), u = (size * 0.94) / Math.max(g.w, g.h)
  ctx.save()
  ctx.translate(size / 2 - g.x * u, size / 2 - g.y * u)
  ctx.fillStyle = ctx.strokeStyle = color
  for (const r of g.rotors ?? []) {
    ctx.globalAlpha = 0.3; barPath(ctx, { a: 0, side: 0 }, 0, (r.x + PIPE) * u, 0, 0.07 * u, 0.72 * u, (1 + r.tail) * u)
    ctx.beginPath(); housing(ctx, r.x * u, 0, u, 0, 360); ctx.closePath(); ctx.lineWidth = WALL * u; ctx.stroke()
    ctx.globalAlpha = 1; rotorPath(ctx, r.x * u, 0, u, tipAt(g.rest - r.angle), (x, y) => { ctx.moveTo(x + 2.4 * E * u, y); ctx.arc(x, y, 2.4 * E * u, 0, 6.2832) }); ctx.fill('evenodd')
  }
  for (const b of g.rotors ? [] : g.bars) {
    ctx.globalAlpha = 0.3; barPath(ctx, b, g.cut, b.x * u, b.y * u, g.wide * 0.33 * u, 0, (1 + b.tail) * u)
    ctx.globalAlpha = 1; barPath(ctx, b, g.cut, b.x * u, b.y * u, g.wide * 0.33 * u, 0, barEnd(REST - b.angle) * u)
  }
  ctx.restore()
}

export function createEngineView(canvas) {
  const c = canvas.getContext('2d', { alpha: false })
  const SHADES = 40, shade = new Array(SHADES + 1).fill('#000')
  const clamp = (x, a, b) => (x < a ? a : x > b ? b : x)
  const calm = { x: 0, y: 0, w: 0, h: 0 }, box = { x: 0, y: 0, w: 0, h: 0 }
  // Bursts for pops: age in seconds, or -1 when free.
  const burst = Array.from({ length: 6 }, () => ({ age: -1, bar: 0, size: 0 }))
  let spec, g, amp, inset = null, w = 0, h = 0, u = 1, far = 1, slowdown = 1, next = 0, last = 0
  let turn = REST, rpm = 0, soft = 0, slow = 0, pull = 0, coast = 0, energy = 0, beam = 0, on = 0
  let chop = 0, wasCut = false, wasPop = 0, popWait = 0, tilt = 0, tiltV = 0, lurch = 0, grow = 1

  function measure() {
    const d = Math.min(2, window.devicePixelRatio || 1), W = Math.round(canvas.clientWidth * d), H = Math.round(canvas.clientHeight * d)
    if (!W || !H) return
    if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H }
    w = W / d; h = H / d
    c.setTransform(d, 0, 0, d, 0, 0)
    // The form fills this box when at rest. Exhaust leaves it on purpose.
    const tall = w < h * 1.1, m = inset || { top: h * (tall ? 0.3 : 0.23), right: w * (tall ? 0.07 : 0.25), bottom: h * (tall ? 0.34 : 0.17), left: w * (tall ? 0.07 : 0.25) }
    box.x = m.left; box.y = m.top; box.w = Math.max(20, w - m.left - m.right); box.h = Math.max(20, h - m.top - m.bottom)
    // The rpm number goes in the empty band above the form, level with the engine name.
    calm.w = Math.min(box.w, 320); calm.x = box.x + (box.w - calm.w) / 2
    calm.h = Math.min(box.y * 0.8, tall ? 96 : 150); calm.y = box.y * 0.92 - calm.h
    far = Math.hypot(w, h)
    if (g) u = Math.min(box.w / g.w, box.h / g.h)
  }
  const ink = (mix) => { c.fillStyle = c.strokeStyle = shade[(clamp(mix, 0, 1) * SHADES + 0.5) | 0] }
  // Burnt gas on its way out, go 0..1. a: strength of the burn it comes from.
  function slug(b, px, py, half, from, go, a) {
    if (go <= 0 || go >= 1 || a <= 0.02) return
    const reach = 0.03 * u + (0.25 + 0.75 * beam) * (0.1 + 0.9 * a) * 1.5 * u, at = from * u + go * reach
    const tip = at + (0.1 + 0.38 * a) * u * (1 - 0.4 * go), size = half * (1 - 0.45 * go)
    // Faint once it leaves the visible pipe, so it never hides text.
    const past = clamp((tip / u - 1 - b.tail) / 0.12, 0, 1), dark = 1 - 0.6 * go
    ink(dark + (Math.min(dark, 0.27 - 0.1 * go) - dark) * past); barPath(c, b, g.cut, px, py, size, at, tip)
  }
  function paintRotors(live, shake) {
    const size = u * (0.8 + 0.2 * grow), wall = WALL * size * (0.65 + 0.35 * live)
    const phase = (b) => (((turn - b.angle) % 1080) + 1080) % 1080
    for (const [i, r] of g.rotors.entries()) {
      // The oldest first, so that the newest puff goes on top.
      const mine = g.bars.slice(3 * i, 3 * i + 3).sort((a, b) => phase(b) - phase(a)), pipe = { a: 0, side: 0, tail: r.tail }
      const x = r.x * u + shake * Math.sin(turn * 0.37 + i * 2.4), out = x + PIPE * size, end = (1 + r.tail) * size
      if (beam > 0.02) { ink(0.12); barPath(c, pipe, 0, out, 0, 0.07 * size, end, end + beam * far) }
      ink(0.27); barPath(c, pipe, 0, out, 0, 0.07 * size, 0.4 * size, end)
      for (const b of mine) slug(pipe, out, 0, 0.07 * size, 0.5, (phase(b) - 200) / (640 * (0.6 + 0.4 * b.lag)), amp[3 * i + b.turn] * energy)
      // The housing, with a gap where the exhaust port is. The pipe behind it ends there.
      ink(0.45); c.lineWidth = 2 * wall; c.beginPath(); housing(c, x, 0, size, PORT[1], 360 + PORT[0]); c.stroke()
      const deg = tipAt(turn - r.angle), [mx, my] = middle(x, 0, size, deg)
      for (const b of mine) {
        const f = phase(b), a = amp[3 * i + b.turn] * energy, at = deg + 60 - 120 * b.turn
        // It burns and pushes, empties through the port, breathes in, and squeezes what it got.
        const full = f < 300 ? a * (1 - (f / 300) ** 2) * 1.5 : f < 600 ? 0.12 * a * (1 - (f - 300) / 300) : 0.2 * pull * energy * ((f - 600) / 480) ** 2
        // Never as strong as the rotor, or the two would run together. It reaches under the rotor, so no seam shows.
        ink(0.1 + 0.6 * Math.min(1, full))
        c.beginPath(); housing(c, x, 0, size, at - 60, at + 60); c.lineTo(mx, my); c.closePath(); c.fill()
      }
      // Its teeth let the color of the housing through, so clear the middle first.
      c.fillStyle = shade[0]; c.beginPath(); c.arc(mx, my, 3.4 * E * size, 0, 6.2832); c.fill()
      ink(1); rotorPath(c, x, 0, size, deg, (gx, gy) => gear(c, gx, gy, 3 * E * size, 0.03 * size, 18, deg)); c.fill('evenodd')
      // The fixed gear, with a hole for the shaft.
      ink(0.6); c.beginPath(); gear(c, x, 0, 1.9 * E * size, 0.03 * size, 12, 0); c.moveTo(x + E * size, 0); c.arc(x, 0, E * size, 0, 6.2832); c.fill('evenodd')
    }
  }

  function paint() {
    if (!g || !w) return
    c.fillStyle = shade[0]; c.fillRect(0, 0, w, h)
    const x = soft / spec.redline, bars = g.bars, live = pull * energy
    const over = clamp((x - 0.86) / 0.14, 0, 1) * live
    // The bars breathe: slim when coasting, nearly touching at full load.
    const half = (g.wide * u * clamp(0.6 - 0.24 * coast + 0.26 * live - 0.12 * on * (1 - energy) + 0.08 * over, 0.3, 0.95)) / 2
    const stretch = 1 + 0.1 * lurch, shake = over * u * 0.008
    c.save()
    // It rocks about the foot of the form, as an engine does on its mounts.
    const cx = box.x + box.w / 2, foot = box.y + box.h * 0.85
    c.translate(cx, foot); c.rotate(tilt); c.translate(-g.x * u, box.y + box.h / 2 - foot - g.y * u)
    if (g.rotors) paintRotors(live, shake)
    else for (let pass = 0; pass < 3; pass++)
      for (let i = 0; i < bars.length; i++) {
        const b = bars[i], f = (((turn - b.angle) % 720) + 720) % 720, a = amp[i] * energy
        const jolt = shake * Math.sin(turn * 0.37 + i * 2.4)
        const px = (g.line ? b.x * stretch : b.x) * u + jolt, py = (g.line ? b.y : b.y * stretch) * u
        const end = barEnd(f) * grow, tail = (1 + b.tail * (1 - 0.5 * coast)) * grow
        if (pass === 0) {
          if (beam > 0.02) { ink(0.12); barPath(c, b, g.cut, px, py, half, tail * u, tail * u + beam * far) }
        } else if (pass === 1) {
          ink(0.27); barPath(c, b, g.cut, px, py, half, 0, tail * u)
          slug(b, px, py, half, 0.9, (f - 130) / (430 * (0.6 + 0.4 * b.lag)), a)
        } else {
          let wide = half
          if (f < 200 && a > 0.02) {
            const t = f / 200, fire = a * (1 - t * t)
            wide += (Math.max(half, g.wide * u * 0.485) - half) * Math.min(1, fire * 1.5)
            ink(0.27 + 0.73 * Math.min(1, fire * 1.6)); barPath(c, b, g.cut, px, py, wide, 0, (0.93 + 0.27 * fire) * u)
          }
          ink(1); barPath(c, b, g.cut, px, py, wide, 0, end * u)
        }
      }
    for (let i = 0; i < burst.length; i++) {
      const p = burst[i]
      if (p.age < 0) continue
      const b = bars[p.bar], t = p.age / 0.34, r = u * (0.12 + 0.25 * p.size) * (1 - (1 - t) ** 3), s = 0.82 * u
      const X = b.x * u + Math.sin(b.a) * s, Y = b.y * u - Math.cos(b.a) * s, hole = r * clamp((t - 0.2) / 0.8, 0, 1)
      ink(1); c.beginPath(); c.arc(X, Y, r, 0, 6.2832); c.arc(X, Y, hole, 0, 6.2832, true); c.fill()
    }
    c.restore()
  }

  function setEngine(next) {
    spec = next; g = engineShape(spec); amp = new Float32Array(g.bars.length)
    const hex = (s) => [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16)), a = hex(spec.ground), b = hex(spec.ink)
    for (let i = 0; i <= SHADES; i++) shade[i] = `rgb(${a.map((v, k) => Math.round(v + ((b[k] - v) * i) / SHADES)).join()})`
    rest(); grow = 0.55
    measure()
  }
  function rest() {
    turn = g.rest; slowdown = 1; grow = 1; last = 0 // the next engine may have fewer bars
    rpm = soft = slow = pull = coast = energy = beam = on = chop = tilt = tiltV = lurch = wasPop = popWait = 0
    amp.fill(0)
    for (const p of burst) p.age = -1
  }

  // seconds is the time since the last call. Returns false once nothing moves any more.
  function update(state, seconds) {
    if (!spec) return false
    const dt = clamp(seconds || 0, 0, 0.1), near = (ms) => 1 - Math.exp((-1000 * dt) / ms), red = spec.redline
    const off = state.state === 'off', crank = state.state === 'crank'
    // Reports are 27 ms apart, so follow them through two short lags.
    rpm += (state.rpm - rpm) * near(22)
    const before = soft
    soft += (rpm - soft) * near(22)
    slow += (soft - slow) * near(300)
    on += ((off ? 0 : 1) - on) * near(90)
    grow += (1 - grow) * near(90)
    pull += (Math.max(0, state.load) - pull) * near(state.load > pull ? 45 : 80)
    coast += (clamp(-state.load / 0.3, 0, 1) - coast) * near(90)

    // Fuel. One cut empties the form. Fast repeated cuts are held to a shallow flutter, so the
    // limiter never becomes a full-screen strobe.
    const dead = off || !(state.fire > 0.5)
    if (dead && !wasCut) chop = Math.min(1.5, chop + 0.5)
    wasCut = dead
    chop *= Math.exp(-dt / 0.6)
    const guard = clamp((chop - 0.55) / 0.35, 0, 1), goal = dead ? (off ? 0 : 0.3 * guard) : 1 - 0.45 * guard
    energy += (goal - energy) * near(goal < energy ? 22 : 40)
    const vigour = pull * energy * (0.35 + 0.65 * Math.min(1, soft / red))
    beam += (vigour - beam) * near(vigour < beam ? 35 : 130)

    // Slow motion. Real time below about 70 rpm, then a gentler power of engine speed that keeps
    // each bar firing under three times a second at every redline here. So does each side of a rotor, but all three burn
    // in one small spot, which lights up to eight times a second. That is why the burn is paler than the rotor.
    // At real speed a screen shows a blur, or rotors that seem to turn backwards.
    const real = (soft * 6) / g.cycle, drawn = Math.min(real, 0.72 * real ** 0.33)
    slowdown = drawn > 0.01 ? real / drawn : 1
    // The crank drags into each compression and falls over the top. The mean rate is unchanged.
    const drag = crank ? 0.85 : 0.35 * clamp(1.6 - soft / spec.idle, 0, 1)
    const step = g.cycle / amp.length, to = turn + g.cycle * drawn * dt * (1 - drag * Math.cos((((turn + step * 0.12) % step) / step) * 6.2832))
    for (let i = 0; i < amp.length; i++) {
      const a = g.bars[i].angle, lap = Math.floor((to - a) / g.cycle)
      if (lap === Math.floor((turn - a) / g.cycle)) continue
      // This cylinder reaches its firing point now. Burns vary more at light load.
      last = i
      amp[i] = dead ? 0 : clamp((state.load < 0 ? 0.07 : 0.2 + 0.85 * pull) * (1 - 0.45 * Math.random() * (1 - pull)), 0, 1)
      tiltV += (g.bars[i].side || (i % 2 ? 1 : -1)) * (crank ? 0.12 : dead ? 0.03 : 0.1) * (1 - 0.75 * Math.min(1, soft / red))
    }
    turn = to % g.cycle

    // Lurch follows crank acceleration, in redlines per second. A wobble in rpm sways the form.
    const gain = dt ? (soft - before) / dt / red : 0
    lurch += (Math.tanh(gain / 1.4) - lurch) * near(18)
    const lean = 0.075 * lurch + (g.line || state.load < 0 ? 0.012 : 0.02) * pull * energy
    tiltV += ((lean - tilt) * 900 - tiltV * 34) * dt
    tilt = clamp(tilt + tiltV * dt, -0.12, 0.12)

    const pop = state.pop || 0
    popWait -= dt
    if (pop > wasPop + 0.06 && popWait < 0) {
      const p = burst[next = (next + 1) % burst.length]
      p.age = 0; p.size = Math.min(1, pop); p.bar = last; popWait = 0.09
    }
    wasPop = pop
    let busy = false
    for (let i = 0; i < burst.length; i++) if (burst[i].age >= 0) { busy = true; if ((burst[i].age += dt) > 0.34) burst[i].age = -1 }
    paint()
    return busy || !off || soft > 1 || energy > 0.01 || on > 0.01 || grow < 0.995 || Math.abs(tilt) > 0.0005 || Math.abs(tiltV) > 0.002
  }

  if (window.ResizeObserver) new ResizeObserver(() => { measure(); paint() }).observe(canvas)
  return {
    setEngine, update,
    // The resting pose, for reduced motion and an engine that has not been started.
    still() { if (spec) { rest(); measure(); paint() } },
    // Margins in CSS px that the resting form stays inside. null restores the defaults.
    place(margins) { inset = margins; measure(); paint() },
    // Real speed over drawn speed, 1 at rest.
    get slowdown() { return slowdown },
    // Empty rectangle for the rpm number, in CSS px of the canvas.
    get calm() { return calm },
  }
}
