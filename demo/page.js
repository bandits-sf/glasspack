// The demo. Everything about the sound goes through the public functions of ../dist/glasspack.js.
import { createEngine } from '../dist/glasspack.js'
import { engines, groups, specs } from './cars.js'
import { compare, facts } from './facts.js'
import { createEngineView, drawEngineIcon } from './view.js'
import * as tuner from './tune.js'
import { changed, fromLink, plain, presetOf, presets, toCar, toCode, toHash, value, withPreset } from './tuning.js'
for (const e of engines) e.facts = facts(e.id, specs[e.id])
const $ = (id) => document.getElementById(id)
const calm = matchMedia('(prefers-reduced-motion:reduce)')
const byId = (id) => engines.find((e) => e.id === id)
// engine: what the page shows. sound: what plays, once someone has asked for sound.
// design: the engine with what the tuning panel changed. The address holds it: a bare id, or a whole design.
const read = (hash) => (byId(hash) ? plain(hash) : hash.includes('=') ? fromLink(hash) : null)
let design = read(location.hash.slice(1)) ?? plain('v8'), engine = byId(design.base), group, sound, ctx, volume
const redline = () => value(design, 'redlineRpm'), idle = () => value(design, 'idleRpm')
let now = { rpm: 0, speed: 0, gear: 0, gas: 0, brake: 0, load: 0, boost: 0, fire: 1, state: 'off', box: true, auto: false }
const view = createEngineView($('view'))
let dirty = true, moving = false, then = 0, place = 'outside', parts = ['Exhaust', 'Intake', 'Block', 'Air']

const text = (id, v) => { if ($(id).textContent !== v) $(id).textContent = v }
function frame(time) {
  requestAnimationFrame(frame) // first, so an error in one picture never stops the readouts
  const seconds = Math.min(0.1, (time - then) / 1000 || 0)
  then = time
  if (!calm.matches && (dirty || moving)) moving = view.update(now, seconds)
  if (dirty) {
    dirty = false
    text('rpm', String(Math.round(now.rpm / 10) * 10))
    text('state', now.limiter ? 'limiter' : now.state === 'crank' ? 'starting' : 'rpm')
    $('cam').hidden = !(engine.camRpm > 0 && now.cam)
    text('gear', now.gear ? String(now.gear) : 'N')
    text('kmh', String(Math.round(now.speed * 3.6)))
    $('revs').firstChild.style.transform = `scaleX(${Math.min(1, now.rpm / redline() * 0.94).toFixed(3)})`
    // The gauge ends at the next whole bar above the boost that is set, so a gentle charger moves it as far as a strong one.
    const full = Math.ceil(value(design, 'boostBar') * 1.1), bar = Math.abs(now.boost) < 0.05 ? 0 : now.boost
    text('bar', bar.toFixed(1).replace('-', '−'))
    $('press').style.strokeDashoffset = 1 - Math.min(1, Math.max(0, bar / full)); $('vacuum').style.strokeDashoffset = 1 - Math.min(1, Math.max(0, -bar))
    text('power', now.state === 'off' ? 'Start' : 'Stop')
    for (const k of ['gas', 'brake']) $(k).style.setProperty('--p', now[k].toFixed(3))
    $('box').setAttribute('aria-pressed', now.box); $('up').hidden = $('down').hidden = now.box; $('lap').setAttribute('aria-pressed', lap?.kind === 'lap'); $('pull').setAttribute('aria-pressed', lap?.kind === 'lift')
    tuner.follow(now)
  }
}
const panels = { 'boost-open': 'boosts', 'sound-open': 'side', 'keys-open': 'keys' }
const opened = () => Object.keys(panels).find((b) => !$(panels[b]).hidden)
function panel(button) {
  for (const b in panels) { const show = b === button && $(panels[b]).hidden; $(panels[b]).hidden = !show; $(b).setAttribute('aria-expanded', show) }
}
for (const b in panels) $(b).onclick = () => panel(b)
addEventListener('pointerdown', (e) => { if (e.target.closest?.('#stage') && !e.target.closest('button,.panel')) panel() })
function receive(s) {
  now = { rpm: s.rpm, speed: s.speed, gear: s.gear, gas: s.throttle, brake: s.brake, load: s.load, fire: +s.firing, pop: s.pop, boost: s.boost, cam: s.cam, limiter: s.limiter,
    state: { off: 'off', starting: 'crank', running: 'run' }[s.running], box: s.automatic || !!lap, auto: !!lap }
  if (now.state !== 'off') { starting = false; $('power').classList.remove('new') }
  if (lap) step(s)
  dirty = true; tell()
}
// One fact at a time, matched to what the engine is doing. Each stays long enough to read.
let since = -1e9, topic = 'any', hold = 0
const seen = new Set()
function moment() {
  if (now.state === 'off') return 'any'
  if (now.state === 'crank') return 'start'
  if (now.limiter || now.rpm > redline() * 0.9) return 'high'
  if (now.gas > 0.4) return 'pull'
  if (now.rpm > idle() * 2 && now.gas < 0.05) return 'lift'
  return now.rpm < idle() * 1.4 ? 'idle' : topic
}
function tell(next) {
  const m = moment(), t = performance.now()
  if (!next && (m === topic || t - since < hold)) return
  const fresh = (f) => !seen.has(f[1]), all = changed(design) ? facts('', specs[engine.id]) : engine.facts // the rest tells about the engine as it was
  let pick = all.find((f) => f[0] === (seen.size ? m : 'open') && fresh(f))
  if (!pick && next) {
    pick = all.find((f) => f[0] === 'any' && fresh(f)) || all.find(fresh)
    if (!pick) { for (const f of all) seen.delete(f[1]); pick = all.find((f) => f[1] !== $('fact-text').textContent) }
  }
  topic = m
  if (!pick) return
  seen.add(pick[1]); since = t; hold = Math.max(9000, pick[1].length * 65)
  text('fact-text', pick[1])
}
// Keep the form in the free space between the readouts and the controls.
function arrange() {
  const stage = $('stage').getBoundingClientRect(), at = (id) => $(id).getBoundingClientRect(), narrow = stage.width < 1024
  const low = narrow ? at('go').top - 6 : at('fact').top, flat = engine.layout === 'Flat'
  $('stage').style.setProperty('--view', low - stage.top + 'px')
  document.documentElement.style.setProperty('--low', Math.min(at('gas').top, at('brake').top) + scrollY - 10 + 'px')
  const side = stage.width * (narrow ? 0.1 : flat ? 0.24 : 0.2)
  view.place({ top: Math.max(at('dial').bottom, narrow ? 0 : at('name').bottom - (flat ? 0 : 40)) - stage.top + (narrow ? 26 : 34) + (flat ? 22 : 0), bottom: (narrow ? 0 : stage.bottom - low) + (flat ? 40 : 22), left: side, right: side })
}

// Sound
const level = () => $('volume').value ** 2
const listen = () => { if (sound) { sound.place = place; sound.parts = parts.map((p) => p.toLowerCase()) } }
async function boot() {
  const C = window.AudioContext || window.webkitAudioContext
  if (!C) throw new Error('no Web Audio')
  ctx = new C({ sampleRate: 48000, latencyHint: 'interactive' })
  const awake = ctx.resume(), first = JSON.stringify(toCar(design))
  volume = ctx.createGain(); volume.gain.value = level()
  volume.connect(ctx.destination)
  const made = await createEngine(ctx, toCar(design))
  made.output.connect(volume); made.onstate = receive
  sound = made; playing = first
  if (JSON.stringify(toCar(design)) !== first) { playing = JSON.stringify(toCar(design)); await sound.change(toCar(design)) }
  listen()
  await awake
}
let booting
async function ready() {
  try {
    await (booting ??= boot())
    if (ctx.state !== 'running') await ctx.resume()
    text('fail', '')
    return true
  } catch (error) {
    booting = null
    if (/^(These dimensions|gear\d)/.test(error?.message)) { refuse(error); return false }
    console.error(error)
    text('fail', 'Sound could not start in this browser. Try a current version of Chrome, Safari or Firefox.')
    return false
  }
}
// Opens a layout at the car last chosen in it, at first the general one.
const last = Object.fromEntries(groups.map((g) => [g.id, g.cars[0]]))
// starting: a switch has asked for a start that no report shows yet. Quick switches must not lose it.
let starting = false
const running = () => starting || now.state !== 'off'
const held = { gas: 0, brake: 0 }
const push = () => sound?.drive({ throttle: held.gas, brake: held.brake })
const press = async (id, v) => {
  held[id] = v
  if (v && lap) endLap()
  if (v && id === 'gas' && !running()) { if (!(await ready())) return; if (!running()) { starting = true; sound.start() } } // the gas also starts it
  if (!lap) push()
}
// Two ways to drive by itself. lift: full gas in second gear, then off it, over and over, to hear a change or a backfire.
// lap: idle, two blips, away through the gears, a lift, a kickdown, and brakes to a stop.
let lap = null
const begin = (kind = 'lap') => { lap = { kind, at: kind === 'lap' && now.speed > 1 ? 7 : 0, since: ctx.currentTime }; if (lap.at === 0) sound.drive({ throttle: 0, brake: 0.5, gear: 0 }) }
function endLap() { lap = null; now.auto = false; sound?.drive({ throttle: held.gas, brake: held.brake, gear: 'auto' }); dirty = true }
function step(s) {
  const t = ctx.currentTime - lap.since, next = (gear) => { lap.at++; lap.since = ctx.currentTime; if (gear !== undefined) sound.drive({ gear }) }
  if (s.running !== 'running') { lap.since = ctx.currentTime; return }
  let gas = 0, brake = 0
  if (lap.kind === 'lift') {
    const second = Math.min(2, value(design, 'gears').length)
    let gear = second
    if (lap.at === 0) { gas = 0.6; gear = 'auto'; if (s.gear >= second && s.rpm > idle() * 1.6) next() }
    else if (lap.at === 1) { gas = 1; if (s.rpm > s.redline * 0.93 || t > 14) next() }
    else { brake = t > 2.2 ? 0.35 : 0; if (t > 1.2 && (s.rpm < s.redline * 0.42 || t > 6)) { lap.at = 1; lap.since = ctx.currentTime } }
    return sound.drive({ throttle: gas, brake, gear })
  }
  if (lap.at === 0) { brake = 0.5; if (t > 1.2) next() }
  else if (lap.at === 1) { gas = t < 0.17 ? 0.6 : 0; if (t > 1) next() }
  else if (lap.at === 2) { gas = t < 0.32 ? 1 : 0; if (t > 1.5) next('auto') }
  else if (lap.at === 3) { gas = 0.35; if (t > 1.4) next() }
  else if (lap.at === 4) { gas = 1; if (t > 22 || (s.gear >= Math.min(4, value(design, 'gears').length) && s.rpm > s.redline * 0.93)) next() }
  else if (lap.at === 5) { if (t > 1.3) next() }
  else if (lap.at === 6) { gas = t < 1.8 ? 0.3 : 1; if (t > 3.4) next() }
  else { brake = 0.65; if (s.speed < 0.4) { lap = { kind: 'lap', at: 0, since: ctx.currentTime }; sound.drive({ gear: 0 }) } }
  sound.drive({ throttle: gas, brake })
}
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => `&#${c.charCodeAt()};`)
const fill = (id, list, f) => { $(id).innerHTML = list.map(f).join('') }
// A number gets its unit. A word such as "none" stands alone.
const amount = (r, i) => {
  const t = r.text?.[i] ?? r.values[i].toLocaleString('en-US')
  if (t === '1' && r.unit === 'degrees') return '1 degree'
  return /\d$/.test(t) && r.unit && r.unit !== 'ratio' ? t + (r.unit === '%' ? '' : ' ') + r.unit : t
}
function showGroup(g) {
  group = g
  const cars = g.cars.map(byId), words = { shared: [], cars: {}, rows: [], ...compare[g.id] }
  const say = (e, k) => esc(words.cars[e.id]?.[k] ?? '')
  const equal = (r) => cars.every((_, i) => amount(r, i) === amount(r, 0))
  fill('cars', cars, (e) => `<button data-id="${e.id}"><i style="--c:${e.ground}"></i><span>${esc(e.name.replace('-', '\u2011'))}</span></button>`)
  text('same', `What all three ${g.id === 'rotary' ? 'rotaries' : /six$/.test(g.name) ? g.name.toLowerCase() + 'es' : /four$/.test(g.name) ? g.name.toLowerCase() + 's' : g.name + 's'} share`)
  fill('shared', [...words.shared.map(esc), ...words.rows.filter(equal).map((r) => `${esc(r.label)}: ${esc(amount(r, 0))}`)], (s) => `<li>${s}</li>`)
  $('same').hidden = !$('shared').childElementCount
  const line = (head, cells) => `<div role="row"><span role="rowheader">${head}</span>${cells}</div>`
  const said = (k) => cars.map((e) => `<span role="cell" class="say" data-id="${e.id}" data-name="${esc(e.name)}">${say(e, k)}</span>`).join('')
  $('table').innerHTML = `<div role="row"><span role="columnheader"></span>${cars.map((e) => `<span role="columnheader" data-id="${e.id}"><button>${esc(e.name)}</button></span>`).join('')}</div>`
    + line('What you hear', said('heard')) + line('Why', said('why'))
    + words.rows.filter((r) => !equal(r)).map((r) => line(esc(r.label), cars.map((e, i) => `<span role="cell" class="num" data-id="${e.id}">${esc(amount(r, i))}<i style="--w:${Math.max(0, (100 * r.values[i]) / Math.max(...r.values)).toFixed(1)}%"></i></span>`).join(''))).join('')
  for (const b of $('stage').parentNode.querySelectorAll('#cars button, #table button')) b.onclick = () => choose(byId(b.closest('[data-id]').dataset.id))
}
async function choose(e, next) {
  if (e === engine && group && !next) return
  const on = running(), manual = !now.box, gear = now.gear
  // Another car keeps the boost that was picked, in the size that fits it. Every other change belongs to the car before.
  engine = e; design = next ?? { ...plain(e.id), set: withPreset(plain(e.id), presets[Math.max(0, presetOf(design))]) }; last[e.group] = e.id
  if (group?.id !== e.group) showGroup(groups.find((g) => g.id === e.group))
  document.documentElement.style.setProperty('--bg', e.ground)
  document.documentElement.style.setProperty('--ink', e.ink)
  title(); boosted(); tuner.show(design)
  for (const b of $('pick').children) b.setAttribute('aria-pressed', b.dataset.id === e.group)
  for (const b of $('cars').children) b.setAttribute('aria-pressed', b.dataset.id === e.id)
  for (const b of $('table').querySelectorAll('[data-id]')) b.classList.toggle('on', b.dataset.id === e.id)
  for (const b of $('table').querySelectorAll('button')) b.setAttribute('aria-pressed', b.parentNode.dataset.id === e.id)
  // On a narrow screen the row of layouts scrolls. Keep the chosen one in sight.
  const row = $('pick'), b = row.querySelector('[aria-pressed=true]')
  row.scrollLeft = b.offsetLeft - row.offsetLeft - (row.clientWidth - b.offsetWidth) / 2
  thumbs(); draw()
  now = { ...now, rpm: 0, speed: 0, gear: 0, boost: 0, state: 'off', fire: 1, limiter: false, cam: 0 }; dirty = true
  topic = ''; since = -1e9; tell(true); arrange()
  example()
  address(); text('fail', '')
  if (!sound) return
  starting = on
  clearTimeout(timer); playing = JSON.stringify(toCar(design)); switching++
  let mine = false
  try { mine = await sound.change(toCar(design)) } catch (error) { if (e === engine) { starting = false; refuse(error) } }
  switching--
  if (!mine || !on) return
  sound.start()
  if (lap) begin(lap.kind)
  else sound.drive({ throttle: held.gas, brake: held.brake, gear: manual ? gear : 'auto' })
}
// What the page says and draws about a tuned engine.
function title() {
  text('title', (design.name || engine.name).replace('-', '\u2011'))
  text('heard', changed(design) ? `Your version of the ${engine.name.replace('-', '\u2011')}.` : compare[engine.group]?.cars?.[engine.id]?.heard ?? '')
}
function boosted() {
  const at = presetOf(design)
  $('boost').hidden = !value(design, 'charger')
  ;[...$('boosts').children].forEach((b, i) => b.setAttribute('aria-pressed', i === at))
}
function draw() {
  const own = toCar(design).cylinders, rotary = engine.layout === 'Rotary'
  // A tuned rotary may have more or fewer rotors than the one it began as.
  const cylinders = !own ? engine.cylinders : own.map((c, i) => (rotary ? [c.angle, 0, i + 1, c.headerM] : [...engine.cylinders[i].slice(0, 3), c.headerM])), n = cylinders.length
  view.setEngine({ ...engine, redline: redline(), idle: idle(), count: n, cylinders })
  $('view').setAttribute('aria-label', rotary ? `A rotary engine with ${n} rotor${n > 1 ? 's' : ''}, seen from the front. The first turns in its housing, and each side lights up as it fires. One exhaust pipe per rotor.` : `An abstract ${group.name}. One bar per cylinder, ${n} in all, moving in firing order.`)
  view.still(); dirty = moving = true
}
function address() {
  clearTimeout(writing)
  const to = toHash(design)
  if (location.hash.slice(1) !== to && (location.hash || to !== 'v8')) try { history.replaceState(null, '', '#' + to) } catch { writing = setTimeout(address, 5000) } // too often for this browser
}
function refuse(error) { console.error(error); text('fail', `This engine does not run.${sound ? ' You still hear the one before it.' : ''}`) }
// A change in the panel. The new engine takes over the moving car. Its loudness has to be measured first, which takes a
// moment, so wait for a pause.
let timer, writing, busy = false, switching = 0, playing = ''
function edit(next, wait = 0) {
  design = next
  title(); boosted(); draw(); example(); arrange()
  clearTimeout(writing); writing = setTimeout(address, 250) // browsers limit how often the address may change
  clearTimeout(timer); timer = setTimeout(swap, wait)
}
async function swap() {
  const car = toCar(design), now_ = JSON.stringify(car)
  if (!sound) text('fail', '')
  if (!sound || now_ === playing) return
  if (busy || switching) { timer = setTimeout(swap, 80); return }
  busy = true; playing = now_
  try { await sound.change(car, { keep: true }); text('fail', '') }
  catch (error) { refuse(error) }
  busy = false
}
function panelTune(show = $('tune').hidden) {
  $('tune').hidden = !show; $('tune-open').setAttribute('aria-expanded', show)
  document.documentElement.classList.toggle('tuning', show)
  if (show) { scrollTo(0, 0); panel() }
  arrange()
  if (show) $('tabs').querySelector('[aria-selected=true]').focus({ preventScroll: true }); else $('tune-open').focus({ preventScroll: true })
}
function thumbs() {
  const d = Math.min(2, devicePixelRatio || 1)
  for (const b of $('pick').children) {
    const mine = b.dataset.id === engine.group, e = mine ? engine : byId(last[b.dataset.id]), canvas = b.firstChild
    canvas.width = canvas.height = 52 * d
    const c = canvas.getContext('2d')
    c.scale(d, d); c.translate(4, 4)
    drawEngineIcon(c, e, 44, mine ? engine.ground : engine.ink)
  }
}

// Controls
$('power').onclick = async () => {
  const on = running()
  if (!(await ready())) return
  if (on) { lap = null; starting = false; sound.stop() } else { starting = true; sound.start() }
}
const drive = async (kind = 'lap') => {
  if (lap?.kind === kind) return endLap()
  const on = running()
  if (!(await ready())) return
  if (!on) { starting = true; sound.start() }
  begin(kind)
}
const shift = (d) => { if (lap) endLap(); sound?.shift(d) }
const box = () => { if (lap) endLap(); else sound?.drive({ gear: now.box ? now.gear : 'auto' }) }
$('fact').onclick = () => tell(true)
$('lap').onclick = () => drive(); $('pull').onclick = () => drive('lift'); $('tune-open').onclick = () => panelTune(); $('tune-close').onclick = () => panelTune(false); $('box').onclick = box
$('up').onclick = () => shift(1); $('down').onclick = () => shift(-1)
$('volume').oninput = () => volume && volume.gain.setTargetAtTime(level(), ctx.currentTime, 0.02)
for (const id of ['gas', 'brake']) {
  const p = $(id)
  // Pressing nearer the top pushes the pedal further.
  const depth = (e) => { const r = p.getBoundingClientRect(); return Math.min(1, Math.max(0.15, ((r.bottom - e.clientY) / r.height) * 1.5)) }
  p.onpointerdown = (e) => { p.setPointerCapture(e.pointerId); press(id, depth(e)) }
  p.onpointermove = (e) => { if (p.hasPointerCapture(e.pointerId)) press(id, depth(e)) }
  p.onlostpointercapture = () => press(id, 0)
  p.oncontextmenu = (e) => e.preventDefault()
  p.onkeydown = (e) => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) press(id, 1) }
  p.onkeyup = (e) => { if (e.key === ' ' || e.key === 'Enter') press(id, 0) }
  p.onblur = () => press(id, 0)
}
const pedals = { KeyW: 'gas', ArrowUp: 'gas', KeyS: 'brake', ArrowDown: 'brake' }
const taps = { KeyX: () => shift(1), KeyZ: () => shift(-1), KeyG: box, KeyD: () => drive(), KeyC: () => from(places[(places.findIndex((b) => b.dataset.place === place) + 1) % 3].dataset.place) }
addEventListener('keydown', (e) => {
  if (e.key === 'Escape') { const b = opened(); if (b) { panel(); $(b).focus() } else if (!$('tune').hidden) panelTune(false) }
  const slider = e.target.type === 'range'
  if (e.metaKey || e.ctrlKey || e.altKey || (e.target.tagName === 'INPUT' && !slider) || (slider && e.code.startsWith('Arrow'))) return
  const foot = pedals[e.code]
  const car = /^(?:Digit|Numpad)([123])$/.exec(e.code)
  if (car) { if (!e.repeat) choose(byId(group.cars[car[1] - 1])) }
  else if (foot) { e.preventDefault(); if (!e.repeat) press(foot, 1) }
  else if (taps[e.code] && !e.repeat) taps[e.code]()
})
addEventListener('keyup', (e) => { if (pedals[e.code] && held[pedals[e.code]]) press(pedals[e.code], 0) })
const release = () => { held.gas = held.brake = 0; if (!lap) push() }
addEventListener('blur', release)
document.addEventListener('visibilitychange', () => { if (ctx) { release(); document.hidden ? ctx.suspend() : ctx.resume() } })

function toggles(id, items, on, press) {
  $(id).innerHTML = items.map((t) => `<button>${t}</button>`).join('')
  const show = () => [...$(id).children].forEach((b, i) => b.setAttribute('aria-pressed', on(i)))
  ;[...$(id).children].forEach((b, i) => (b.onclick = () => { press(i); show() }))
  show()
}
const places = [...document.querySelectorAll('[data-place]')]
function from(where) {
  place = where; listen()
  for (const b of places) b.setAttribute('aria-pressed', b.dataset.place === place)
}
for (const b of places) b.onclick = () => from(b.dataset.place)
from(place)
const all = [...parts]
toggles('parts', all, (i) => parts.includes(all[i]), (i) => { parts = all.filter((p) => parts.includes(p) !== (p === all[i])); listen() })
fill('boosts', presets, (p) => `<button>${p.name}</button>`)
;[...$('boosts').children].forEach((b, i) => (b.onclick = () => { const next = { ...design, set: withPreset(design, presets[i]) }; tuner.show(next); edit(next); panel() }))
fill('pick', groups, (g) => `<button data-id="${g.id}"><canvas></canvas><span>${g.name}</span></button>`)
;[...$('pick').children].forEach((b) => (b.onclick = () => choose(byId(last[b.dataset.id]))))

const resize = new ResizeObserver(() => { arrange(); dirty = true })
for (const id of ['stage', 'fact', 'name']) resize.observe($(id))
calm.addEventListener('change', () => { view.still(); dirty = moving = true })

// The example follows the chosen engine.
let way = 'follow'
function example() {
  text('use-title', `Put ${changed(design) ? 'your' : 'the'} ${engine.name.replace('-', '\u2011').replace(' ', '\u00a0')} in your game`)
  text('example', `import { createEngine } from './glasspack.js'

const audio = new AudioContext({ sampleRate: 48000 })
${changed(design) ? toCode(design) : `const engine = await createEngine(audio, '${engine.id}')`}
engine.output.connect(audio.destination)
engine.start()

${way === 'follow' ? '// every frame, from your own physics\nengine.follow({ rpm, throttle, speed, gear })' : '// whenever the pedals move\nengine.drive({ throttle: 0.8, brake: 0 })\n\n// what the car is doing now\nconst { rpm, speed, gear } = engine.state'}`)
}
const ways = [...document.querySelectorAll('[data-way]')]
for (const b of ways) b.onclick = () => { way = b.dataset.way; for (const o of ways) o.setAttribute('aria-pressed', o === b); example() }
$('copy').onclick = async () => {
  await navigator.clipboard.writeText($('example').textContent).then(() => text('copy', 'Copied'), () => text('copy', 'Select it to copy'))
  setTimeout(() => text('copy', 'Copy'), 1600)
}
addEventListener('hashchange', () => { const next = read(location.hash.slice(1)); if (next && toHash(next) !== toHash(design)) choose(byId(next.base), next) })
// The address belongs to the design, so the way down the page leaves it alone.
document.querySelector('a[href="#use"]').onclick = (e) => { e.preventDefault(); $('use').scrollIntoView({ behavior: calm.matches ? 'auto' : 'smooth' }); $('use').focus({ preventScroll: true }) }
tuner.connect(edit, (id) => byId(id).name)
choose(engine, design); requestAnimationFrame(frame)
