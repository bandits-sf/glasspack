// The demo. Everything about the sound goes through the public functions of ../dist/glasspack.js.
import { createEngine } from '../dist/glasspack.js'
import { engines, groups, specs } from './cars.js'
import { compare, facts } from './facts.js'
import { createEngineView, drawEngineIcon } from './view.js'
for (const e of engines) e.facts = facts(e.id, specs[e.id])
const $ = (id) => document.getElementById(id)
const calm = matchMedia('(prefers-reduced-motion:reduce)')
const byId = (id) => engines.find((e) => e.id === id)
// engine: what the page shows. sound: what plays, once someone has asked for sound.
let engine = byId(location.hash.slice(1)) ?? engines.find((e) => e.id === 'v8'), group, sound, ctx, volume
let now = { rpm: 0, speed: 0, gear: 0, gas: 0, brake: 0, load: 0, fire: 1, state: 'off', box: true, auto: false }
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
    $('revs').firstChild.style.transform = `scaleX(${Math.min(1, now.rpm / engine.redline * 0.94).toFixed(3)})`
    text('power', now.state === 'off' ? 'Start' : 'Stop')
    for (const k of ['gas', 'brake']) $(k).style.setProperty('--p', now[k].toFixed(3))
    $('box').setAttribute('aria-pressed', now.box); $('up').hidden = $('down').hidden = now.box; $('lap').setAttribute('aria-pressed', now.auto)
  }
}
const panels = { 'sound-open': 'side', 'keys-open': 'keys' }
const opened = () => Object.keys(panels).find((b) => !$(panels[b]).hidden)
function panel(button) {
  for (const b in panels) { const show = b === button && $(panels[b]).hidden; $(panels[b]).hidden = !show; $(b).setAttribute('aria-expanded', show) }
}
for (const b in panels) $(b).onclick = () => panel(b)
addEventListener('pointerdown', (e) => { if (e.target.closest?.('#stage') && !e.target.closest('button,.panel')) panel() })
function receive(s) {
  now = { rpm: s.rpm, speed: s.speed, gear: s.gear, gas: s.throttle, brake: s.brake, load: s.load, fire: +s.firing, pop: s.pop, cam: s.cam, limiter: s.limiter,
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
  if (now.limiter || now.rpm > engine.redline * 0.9) return 'high'
  if (now.gas > 0.4) return 'pull'
  if (now.rpm > engine.idle * 2 && now.gas < 0.05) return 'lift'
  return now.rpm < engine.idle * 1.4 ? 'idle' : topic
}
function tell(next) {
  const m = moment(), t = performance.now()
  if (!next && (m === topic || t - since < hold)) return
  const fresh = (f) => !seen.has(f[1]), all = engine.facts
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
  const stage = $('stage').getBoundingClientRect(), at = (id) => $(id).getBoundingClientRect(), narrow = innerWidth < 1024
  const low = narrow ? at('go').top - 6 : at('fact').top, flat = engine.layout === 'Flat'
  $('stage').style.setProperty('--view', low - stage.top + 'px')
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
  const awake = ctx.resume(), first = engine
  volume = ctx.createGain(); volume.gain.value = level()
  volume.connect(ctx.destination)
  const made = await createEngine(ctx, first.id)
  made.output.connect(volume); made.onstate = receive
  sound = made
  if (engine !== first) await sound.change(engine.id)
  listen()
  await awake
}
let booting
async function ready() {
  try {
    await (booting ??= boot())
    if (ctx.state !== 'running') await ctx.resume()
    return true
  } catch (error) {
    console.error(error); booting = null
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
// Drives by itself: idle, two blips, away through the gears, a lift, a kickdown, and brakes to a stop.
let lap = null
const begin = () => { lap = { at: now.speed > 1 ? 7 : 0, since: ctx.currentTime }; if (lap.at === 0) sound.drive({ throttle: 0, brake: 0.5, gear: 0 }) }
function endLap() { lap = null; now.auto = false; sound?.drive({ throttle: held.gas, brake: held.brake, gear: 'auto' }); dirty = true }
function step(s) {
  const t = ctx.currentTime - lap.since, next = (gear) => { lap.at++; lap.since = ctx.currentTime; if (gear !== undefined) sound.drive({ gear }) }
  if (s.running !== 'running') { lap.since = ctx.currentTime; return }
  let gas = 0, brake = 0
  if (lap.at === 0) { brake = 0.5; if (t > 1.2) next() }
  else if (lap.at === 1) { gas = t < 0.17 ? 0.6 : 0; if (t > 1) next() }
  else if (lap.at === 2) { gas = t < 0.32 ? 1 : 0; if (t > 1.5) next('auto') }
  else if (lap.at === 3) { gas = 0.35; if (t > 1.4) next() }
  else if (lap.at === 4) { gas = 1; if (t > 22 || (s.gear >= 4 && s.rpm > s.redline * 0.93)) next() }
  else if (lap.at === 5) { if (t > 1.3) next() }
  else if (lap.at === 6) { gas = t < 1.8 ? 0.3 : 1; if (t > 3.4) next() }
  else { brake = 0.65; if (s.speed < 0.4) { lap = { at: 0, since: ctx.currentTime }; sound.drive({ gear: 0 }) } }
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
  $('view').setAttribute('aria-label', `An abstract ${g.name}. One bar per cylinder, ${cars[0].count} in all, moving in firing order.`)
  fill('cars', cars, (e) => `<button data-id="${e.id}"><i style="--c:${e.ground}"></i><span>${esc(e.name.replace('-', '\u2011'))}</span></button>`)
  text('same', `What all three ${/six$/.test(g.name) ? g.name.toLowerCase() + 'es' : /four$/.test(g.name) ? g.name.toLowerCase() + 's' : g.name + 's'} share`)
  fill('shared', [...words.shared.map(esc), ...words.rows.filter(equal).map((r) => `${esc(r.label)}: ${esc(amount(r, 0))}`)], (s) => `<li>${s}</li>`)
  $('same').hidden = !$('shared').childElementCount
  const line = (head, cells) => `<div role="row"><span role="rowheader">${head}</span>${cells}</div>`
  const said = (k) => cars.map((e) => `<span role="cell" class="say" data-id="${e.id}" data-name="${esc(e.name)}">${say(e, k)}</span>`).join('')
  $('table').innerHTML = `<div role="row"><span role="columnheader"></span>${cars.map((e) => `<span role="columnheader" data-id="${e.id}"><button>${esc(e.name)}</button></span>`).join('')}</div>`
    + line('What you hear', said('heard')) + line('Why', said('why'))
    + words.rows.filter((r) => !equal(r)).map((r) => line(esc(r.label), cars.map((e, i) => `<span role="cell" class="num" data-id="${e.id}">${esc(amount(r, i))}<i style="--w:${Math.max(0, (100 * r.values[i]) / Math.max(...r.values)).toFixed(1)}%"></i></span>`).join(''))).join('')
  for (const b of $('stage').parentNode.querySelectorAll('#cars button, #table button')) b.onclick = () => choose(byId(b.closest('[data-id]').dataset.id))
}
async function choose(e) {
  if (e === engine && group) return
  const on = running(), manual = !now.box, gear = now.gear
  engine = e; last[e.group] = e.id
  if (group?.id !== e.group) showGroup(groups.find((g) => g.id === e.group))
  document.documentElement.style.setProperty('--bg', e.ground)
  document.documentElement.style.setProperty('--ink', e.ink)
  text('title', e.name.replace('-', '\u2011'))
  text('heard', compare[e.group]?.cars?.[e.id]?.heard ?? '')
  for (const b of $('pick').children) b.setAttribute('aria-pressed', b.dataset.id === e.group)
  for (const b of $('cars').children) b.setAttribute('aria-pressed', b.dataset.id === e.id)
  for (const b of $('table').querySelectorAll('[data-id]')) b.classList.toggle('on', b.dataset.id === e.id)
  for (const b of $('table').querySelectorAll('button')) b.setAttribute('aria-pressed', b.parentNode.dataset.id === e.id)
  // On a narrow screen the row of layouts scrolls. Keep the chosen one in sight.
  const row = $('pick'), b = row.querySelector('[aria-pressed=true]')
  row.scrollLeft = b.offsetLeft - row.offsetLeft - (row.clientWidth - b.offsetWidth) / 2
  thumbs(); view.setEngine(e); view.still()
  now = { ...now, rpm: 0, speed: 0, gear: 0, state: 'off', fire: 1, limiter: false, cam: 0 }; dirty = true
  topic = ''; since = -1e9; tell(true); arrange()
  example()
  if (group && location.hash.slice(1) !== e.id && (location.hash || e.id !== 'v8')) history.replaceState(null, '', '#' + e.id)
  if (!sound) return
  starting = on
  if (!(await sound.change(e.id)) || !on) return
  sound.start()
  if (lap) begin()
  else sound.drive({ throttle: held.gas, brake: held.brake, gear: manual ? gear : 'auto' })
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
const drive = async () => {
  if (lap) return endLap()
  const on = running()
  if (!(await ready())) return
  if (!on) { starting = true; sound.start() }
  begin()
}
const shift = (d) => { if (lap) endLap(); sound?.shift(d) }
const box = () => { if (lap) endLap(); else sound?.drive({ gear: now.box ? now.gear : 'auto' }) }
$('fact').onclick = () => tell(true)
$('lap').onclick = drive; $('box').onclick = box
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
const taps = { KeyX: () => shift(1), KeyZ: () => shift(-1), KeyG: box, KeyD: drive, KeyC: () => from(places[(places.findIndex((b) => b.dataset.place === place) + 1) % 3].dataset.place) }
addEventListener('keydown', (e) => {
  if (e.key === 'Escape') { const b = opened(); if (b) { panel(); $(b).focus() } }
  if (e.metaKey || e.ctrlKey || e.altKey || e.target.type === 'range') return
  const foot = pedals[e.code]
  const car = /^(?:Digit|Numpad)([123])$/.exec(e.code)
  if (car) { if (!e.repeat) choose(byId(group.cars[car[1] - 1])) }
  else if (foot) { e.preventDefault(); if (!e.repeat) press(foot, 1) }
  else if (taps[e.code] && !e.repeat) taps[e.code]()
})
addEventListener('keyup', (e) => { if (pedals[e.code]) press(pedals[e.code], 0) })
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
fill('pick', groups, (g) => `<button data-id="${g.id}"><canvas></canvas><span>${g.name}</span></button>`)
;[...$('pick').children].forEach((b) => (b.onclick = () => choose(byId(last[b.dataset.id]))))

const resize = new ResizeObserver(() => { arrange(); dirty = true })
for (const id of ['stage', 'fact', 'name']) resize.observe($(id))
calm.addEventListener('change', () => { view.still(); dirty = moving = true })

// The example follows the chosen engine.
let way = 'follow'
function example() {
  text('use-title', `Put the ${engine.name.replace('-', '\u2011').replace(' ', '\u00a0')} in your game`)
  text('example', `import { createEngine } from './glasspack.js'

const audio = new AudioContext({ sampleRate: 48000 })
const engine = await createEngine(audio, '${engine.id}')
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
addEventListener('hashchange', () => { const e = byId(location.hash.slice(1)); if (e) choose(e) })
choose(engine); requestAnimationFrame(frame)
