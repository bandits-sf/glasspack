// The tuning panel beside the page. What the controls mean is in tuning.js. It knows nothing about the sound: every change
// goes to onedit(design, wait), wait in milliseconds, longer while a slider still moves.
import { changed, controls, dimension, dimensions, gearRange, MOST_GEARS, natural, presets, range, speedIn, tidy, toCode, toHash, value, withGears, withPreset } from './tuning.js'
const $ = (id) => document.getElementById(id)
const make = (html) => { const t = document.createElement('template'); t.innerHTML = html; return t.content.firstElementChild }
const tabs = [['engine', 'Engine'], ['exhaust', 'Exhaust'], ['boost', 'Boost'], ['backfire', 'Backfire'], ['gears', 'Gears'], ['exact', 'Every part']]
let design, tab = 'engine', dot = null, onedit = () => {}, names = (id) => id

const digits = (step) => (String(step).split('.')[1] ?? '').length
const shown = (c, v) => +v.toFixed(digits(c.step))
function edited(wait) {
  $('reset').hidden = !changed(design)
  $('called').placeholder = names(design.base) + (changed(design) ? ', tuned' : '')
  $('share').textContent = 'Copy link'
  onedit(design, wait)
}
function put(id, v) { if (v === undefined) delete design.set[id]; else design.set[id] = v }
function row(c) {
  let [low, high] = c.options ? [] : range(design, c.id)
  const ends = c.ends ? `<small class="ends" aria-hidden="true"><span>${c.ends[0]}</span><span>${c.ends[1]}</span></small>` : ''
  const undo = `<button class="undo" aria-label="Undo ${c.name.toLowerCase()}">↺</button>`
  const el = c.options
    ? make(`<div class="set"><span class="label">${c.name}</span><span></span>${undo}<div class="choice" role="group" aria-label="${c.name}">${c.options.map((o) => `<button>${o}</button>`).join('')}</div>${c.note ? `<small>${c.note}</small>` : ''}</div>`)
    : make(`<div class="set" data-id="${c.id}"><label for="n-${c.id}">${c.name}</label><span class="num"><input id="n-${c.id}" type="number" inputmode="decimal" min="${tidy(low)}" max="${tidy(high)}" step="any"><span>${c.unit}</span></span>${undo}<input type="range" min="${low}" max="${high}" step="${c.step}" aria-label="${c.name}">${ends}${c.note ? `<small>${c.note}</small>` : ''}</div>`)
  const show = (from) => {
    const v = value(design, c.id)
    el.hidden = !!c.kinds && !c.kinds.includes(value(design, 'charger')) // it does nothing on this type of charger
    el.querySelector('.undo').classList.toggle('off', !(c.id in design.set))
    if (c.options) return [...el.querySelectorAll('.choice button')].forEach((b, i) => b.setAttribute('aria-pressed', i === v))
    ;[low, high] = range(design, c.id)
    for (const i of el.querySelectorAll('input')) { i.min = i.type === 'range' ? low : tidy(low); i.max = i.type === 'range' ? high : tidy(high) }
    for (const i of el.querySelectorAll('input')) if (i !== from) i.value = i.type === 'range' ? v : shown(c, v)
  }
  if (c.options) [...el.querySelectorAll('.choice button')].forEach((b, i) => (b.onclick = () => { put(c.id, i === natural(design, c.id) ? undefined : i); show(); after(c); edited() }))
  else {
    const [num, slide] = el.querySelectorAll('input')
    slide.oninput = () => { put(c.id, tidy(+slide.value)); show(slide); after(c); edited(180) }
    num.oninput = () => { if (num.value !== '' && +num.value >= low && +num.value <= high) { put(c.id, tidy(+num.value)); show(num); after(c); edited(350) } }
    num.onblur = () => { if (num.value !== '') put(c.id, tidy(Math.min(high, Math.max(low, +num.value)))); if (design.set[c.id] === shown(c, natural(design, c.id))) put(c.id); show(); after(c); edited() }
  }
  el.querySelector('.undo').onclick = () => { put(c.id); show(); after(c); edited() }
  show(); shows[c.id] = show
  return el
}
// Controls that follow from others: a larger engine has a heavier flywheel, the gears limit the final drive, and each type
// of charger has its own controls.
let gearsShow = () => {}, shows = {}
const showAll = () => { for (const show of Object.values(shows)) show() }
const after = (c) => { if (c.id === 'final') gearsShow(); if (c.id === 'litres') shows.flywheel?.(); if (c.id === 'charger') showAll() }
function ready() {
  const el = make(`<div class="set"><span class="label">Ready-made</span><div class="choice many" role="group" aria-label="Ready-made">${presets.map((p) => `<button>${p.name}</button>`).join('')}</div></div>`)
  el.querySelectorAll('button').forEach((b, i) => (b.onclick = () => { design.set = withPreset(design, presets[i]); showAll(); edited() }))
  return el
}
function gearbox() {
  const el = make(`<div><svg id="chart" viewBox="0 0 100 60" preserveAspectRatio="none" role="img" aria-label="Revs against road speed in each gear"></svg><div class="axis"><span>0</span><span id="fastest"></span></div>
    <div class="set"><span class="label">Number of gears</span><span class="num"><button id="fewer" aria-label="One gear less">−</button><b id="count"></b><button id="more" aria-label="One gear more">+</button></span><button class="undo" aria-label="Undo gears">↺</button></div><div id="ratios"></div></div>`)
  const list = () => value(design, 'gears'), at = (id) => el.querySelector('#' + id)
  const lines = () => {
    shows.final?.(document.activeElement)
    const g = list(), top = speedIn(design, g.length - 1), x = (i) => (100 * speedIn(design, i)) / top
    let faint = '', way = 'M0 60'
    g.forEach((_, i) => { faint += `M0 60L${x(i)} 4`; if (i) way += `L${x(i - 1)} ${60 - (56 * x(i - 1)) / x(i)}`; way += `L${x(i)} 4` })
    at('chart').innerHTML = `<path class="faint" d="${faint}"/><path class="way" d="${way}"/><path class="dot" style="stroke-width:16;stroke-linecap:round"/>`
    dot = at('chart').lastElementChild; dot.style.visibility = 'hidden'
    at('fastest').textContent = `${Math.round(top * 3.6)} km/h`; at('count').textContent = g.length
    at('fewer').disabled = g.length < 2; at('more').disabled = g.length >= MOST_GEARS
    el.querySelector('.undo').classList.toggle('off', !('gears' in design.set))
    ;[...at('ratios').children].forEach((r, i) => {
      const [low, high] = gearRange(g, i), [slide, num] = r.querySelectorAll('input')
      slide.min = Math.log(0.3); slide.max = Math.log(6)
      if (document.activeElement !== slide) slide.value = Math.log(g[i])
      if (document.activeElement !== num) num.value = +g[i].toFixed(3)
      num.min = tidy(low); num.max = tidy(high)
      r.querySelector('output').textContent = `${Math.round(speedIn(design, i) * 3.6)} km/h`
    })
  }
  const set = (i, v, wait) => { const g = [...list()], [low, high] = gearRange(g, i); g[i] = tidy(Math.min(high, Math.max(low, v))); design.set.gears = g; lines(); edited(wait) }
  const rows = () => {
    at('ratios').replaceChildren(...list().map((_, i) => {
      const r = make(`<div class="gear"><b>${i + 1}</b><input type="range" step="0.005" aria-label="Ratio of gear ${i + 1}"><span class="num"><input type="number" inputmode="decimal" step="any" aria-label="Exact ratio of gear ${i + 1}"></span><output></output></div>`), [slide, num] = r.querySelectorAll('input')
      slide.oninput = () => { set(i, Math.exp(+slide.value), 120); slide.value = Math.log(list()[i]) }
      num.oninput = () => { const [low, high] = gearRange(list(), i); if (+num.value >= low && +num.value <= high) set(i, +num.value, 300) }
      num.onblur = () => { if (num.value !== '' && Math.abs(+num.value - list()[i]) > 6e-4) set(i, +num.value); num.value = +list()[i].toFixed(3) }
      return r
    })); lines()
  }
  const count = (d) => { design.set.gears = withGears(list(), list().length + d); rows(); edited() }
  at('fewer').onclick = () => count(-1); at('more').onclick = () => count(1)
  el.querySelector('.undo').onclick = () => { put('gears'); rows(); edited() }
  rows(); gearsShow = lines
  return el
}
const words = (name) => name.replace(/([A-Z]+[a-z]*|\d+)/g, ' $1').toLowerCase().replace(/ (mm2?|m|deg|bar|rpm|hz|l|ms)$/, '').trim()
function exact() {
  const el = make('<div><input id="find" type="search" placeholder="Find a part, such as valve or tail" aria-label="Find a part"><div></div><button id="code-copy">Copy as code for a game</button></div>'), box = el.children[1]
  for (const f of dimensions) {
    const r = make(`<div class="exact"><label for="x-${f.name}">${words(f.name)}</label><span class="num"><input id="x-${f.name}" type="number" inputmode="decimal" step="any" min="${f.low}" max="${f.high}"><span></span></span><button class="undo" aria-label="Undo ${words(f.name)}">↺</button><small></small></div>`), num = r.querySelector('input'), undo = r.querySelector('.undo')
    r.querySelector('.num span').textContent = f.unit === 'ratio' ? '' : f.unit
    r.querySelector('small').textContent = `${f.note} ${f.low} to ${f.high}.`
    const show = () => { undo.classList.toggle('off', !(f.name in design.raw)); if (document.activeElement !== num) num.value = tidy(dimension(design, f.name)) }
    num.oninput = () => { if (num.value !== '' && +num.value >= f.low && +num.value <= f.high) { design.raw[f.name] = tidy(+num.value); show(); edited(350) } }
    num.onblur = () => show()
    undo.onclick = () => { delete design.raw[f.name]; show(); edited() }
    r.dataset.words = `${words(f.name)} ${f.name} ${f.note}`.toLowerCase(); show(); box.append(r)
  }
  el.firstChild.oninput = (e) => { const q = e.target.value.trim().toLowerCase(); for (const r of box.children) r.hidden = !r.dataset.words.includes(q) }
  el.lastChild.onclick = (e) => copy(e.target, toCode(design), 'Copy as code for a game')
  return el
}
function open(id) {
  tab = id; dot = null; gearsShow = () => {}; shows = {}
  for (const b of $('tabs').children) { const on = b.dataset.id === id; b.setAttribute('aria-selected', on); b.tabIndex = on ? 0 : -1; if (on) b.scrollIntoView({ block: 'nearest', inline: 'nearest' }) }
  $('body').setAttribute('aria-label', tabs.find((t) => t[0] === id)[1])
  const list = controls.filter((c) => c.tab === id).map(row)
  $('body').replaceChildren(...(id === 'gears' ? [gearbox(), ...list] : id === 'boost' ? [ready(), ...list] : id === 'exact' ? [exact()] : list))
  $('body').scrollTop = 0
}
async function copy(button, what, label) {
  const done = await navigator.clipboard.writeText(what).then(() => true, () => false)
  button.textContent = done ? 'Copied' : 'Copy the address above'
  setTimeout(() => { button.textContent = label }, 1600)
}


$('tabs').innerHTML = tabs.map(([id, name]) => `<button role="tab" data-id="${id}" aria-controls="body">${name}</button>`).join('')
for (const b of $('tabs').children) b.onclick = () => open(b.dataset.id)
$('tabs').onkeydown = (e) => { const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (d) { const i = (tabs.findIndex((t) => t[0] === tab) + d + tabs.length) % tabs.length; open(tabs[i][0]); $('tabs').children[i].focus() } }
$('called').oninput = () => { design.name = $('called').value.trim(); edited() }
$('reset').onclick = () => { design.set = {}; design.raw = {}; open(tab); edited(); $('called').focus() }
$('share').onclick = () => copy($('share'), location.href.split('#')[0] + '#' + toHash(design), 'Copy link')

// Another engine or another link. This does not count as an edit.
export function show(next) {
  design = next
  $('called').value = design.name; $('called').placeholder = names(design.base) + (changed(design) ? ', tuned' : '')
  $('reset').hidden = !changed(design)
  open(tab)
}
export function connect(edit, name) { onedit = edit; names = name }
// The dot on the gear chart follows the car.
export function follow(now) {
  if (!dot) return
  const x = Math.min(1, now.speed / speedIn(design, value(design, 'gears').length - 1))
  dot.setAttribute('d', `M${x * 100} ${60 - 56 * Math.min(1.05, now.rpm / value(design, 'redlineRpm'))}h.01`); dot.style.visibility = now.gear ? 'visible' : 'hidden'
}
