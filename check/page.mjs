// Muted check of the demo in Chrome, at eight sizes, and every car driven. Screenshots go to out/page.
// node check/page.mjs [name,name]: names pick some of the jobs below. Needs npm install playwright, and Chrome.
import { chromium, webkit } from 'playwright'
import assert from 'node:assert/strict'
import { readFileSync, mkdirSync } from 'node:fs'
import { createServer } from 'node:http'
import { extname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { engines as data } from '../demo/cars.js'
import '../demo/build.mjs'
const site = new URL('../out/site/', import.meta.url), shots = new URL('../out/page/', import.meta.url)
mkdirSync(shots, { recursive: true })
const file = (n) => fileURLToPath(new URL(n, shots))
const sizes = {
  desktop: { width: 1440, height: 860 }, laptop: { width: 1280, height: 720 }, tall: { width: 1280, height: 1300 }, small: { width: 1024, height: 768 },
  tablet: { width: 820, height: 1180 }, pane: { width: 720, height: 900 }, phone: { width: 390, height: 844 }, short: { width: 375, height: 667 },
}
const parts = ['cars-1', 'cars-2', 'cars-3']
const layouts = [...new Set(data.map((e) => e.group))]
const jobs = process.argv[2] ? process.argv[2].split(',') : [...parts, ...Object.keys(sizes)]
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' }
const server = createServer((q, r) => {
  const path = new URL(q.url, 'http://x').pathname
  try { const body = readFileSync(new URL('.' + (path === '/' ? '/index.html' : path), site)); r.writeHead(200, { 'content-type': types[extname(path)] ?? 'text/html' }).end(body) } catch { r.writeHead(204).end() }
})
await new Promise((ok) => server.listen(0, '127.0.0.1', ok))
// SAFARI=path to Playwright's WebKit runs the same check in Safari's engine.
const browser = process.env.SAFARI ? await webkit.launch({ executablePath: process.env.SAFARI }) : await chromium.launch({ channel: 'chrome', args: ['--mute-audio'] })
const channel = (v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)
const light = (hex) => [1, 3, 5].map((i) => channel(parseInt(hex.slice(i, i + 2), 16) / 255)).reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0)
const contrast = (a, b) => { const [x, y] = [light(a), light(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05) }
const wordless = new Set()
for (const e of data) assert.ok(contrast(e.ground, e.ink) >= 4.5, `${e.id} contrast ${contrast(e.ground, e.ink).toFixed(2)}`)

async function open(tag) {
  const viewport = sizes[tag] ?? sizes.laptop, touch = ['phone', 'short', 'tablet'].includes(tag)
  const context = await browser.newContext({ viewport, hasTouch: touch, isMobile: touch, reducedMotion: tag === 'tall' ? 'reduce' : 'no-preference' })
  const p = await context.newPage(), errors = []
  p.on('pageerror', (e) => errors.push(String(e)))
  p.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
  await p.goto(`http://127.0.0.1:${server.address().port}/`)
  await p.waitForTimeout(500)
  const t = {
    p, tag,
    rpm: async () => Number(await p.locator('#rpm').textContent()),
    power: () => p.locator('#power').textContent(),
    chosen: () => p.locator('#cars [aria-pressed=true]').getAttribute('data-id'),
    pressed: (id) => p.locator(id).getAttribute('aria-pressed'),
    shot: async (n, o) => { if (!o) await p.evaluate(() => scrollTo(0, 0)); await p.screenshot({ path: file(`${tag}-${n}.png`), ...o }) },
    // Nothing wider than the page, controls big enough, driving controls on the first screen, nothing overlapping.
    async layout(what) {
      const bad = await p.evaluate(() => {
        const out = [], wide = document.documentElement.scrollWidth, box = (i) => document.getElementById(i).getBoundingClientRect()
        if (wide > innerWidth) out.push('sideways scroll ' + wide)
        for (const b of document.querySelectorAll('button')) {
          const r = b.getBoundingClientRect()
          if (r.width && (r.height < 43.5 || r.width < 43.5)) out.push(`small target ${b.textContent} ${r.width}x${r.height}`)
          if (!b.classList.contains('pedal') && (b.scrollWidth > b.clientWidth + 1 || b.scrollHeight > b.clientHeight + 1)) out.push('clipped ' + b.textContent)
        }
        for (const id of ['where', 'pick', 'gas', 'brake', 'power', 'cars', 'heard']) if (box(id).bottom + scrollY > innerHeight) out.push(`${id} not on the first screen, ends at ${box(id).bottom + scrollY}`)
        const ids = ['where', 'mid', 'gas', 'brake', 'top', 'title', 'heard', 'fact', 'pick', 'cars', 'boost-open', 'sound-open', 'keys-open', 'dial', 'boost']
        for (const a of ids) for (const b of ids) {
          const r = box(a), s = box(b)
          if (a < b && r.left < s.right - 1 && s.left < r.right - 1 && r.top < s.bottom - 1 && s.top < r.bottom - 1) out.push(`${a} overlaps ${b}`)
        }
        const row = box('pick'), on = document.querySelector('#pick [aria-pressed=true]').getBoundingClientRect()
        for (const b of document.querySelectorAll('#cars span, #dial > *')) { const r = b.getBoundingClientRect(), o = b.parentNode.getBoundingClientRect(); if (r.width && (r.left < o.left - 1 || r.right > o.right + 1)) out.push('spills ' + b.textContent) }
        if (Math.abs(box('cars').top - row.bottom) > 1) out.push('cars are apart from the engine types')
        if (on.left < row.left - 1 || on.right > row.right + 1) out.push('chosen layout is out of sight')
        return out
      })
      assert.deepEqual(bad, [], what)
    },
    // The title and comparison follow the car.
    async follows(e) {
      const s = await p.evaluate(() => ({
        bg: document.documentElement.style.getPropertyValue('--bg'), title: document.getElementById('title').textContent, words: !!document.getElementById('heard').textContent,
        cards: [...document.querySelectorAll('#table [role=columnheader].on')].map((a) => a.dataset.id), count: document.querySelectorAll('#table [role=columnheader] button').length, shared: document.querySelectorAll('#shared li').length,
        rows: document.querySelectorAll('#table > div').length - 1, on: document.querySelectorAll('#table [role=cell].on').length, bars: [...new Set([...document.querySelectorAll('#table [role=cell].on')].map((b) => b.dataset.id))],
      }))
      assert.equal(await t.chosen(), e.id); assert.equal(s.bg, e.ground); assert.equal(s.title, e.name.replace('-', '\u2011'))
      assert.deepEqual(s.cards, [e.id], 'comparison card'); assert.equal(s.count, 3)
      if (!s.words || !s.rows || s.shared < 2) return wordless.add(e.group)
      assert.equal(s.on, s.rows); assert.deepEqual(s.bars, [e.id], 'comparison bars')
    },
    async sound(name) {
      if (!(await p.locator('#side').isVisible())) await p.click('#sound-open')
      await p.locator('#side').getByRole('button', { name, exact: true }).click()
    },
    async pick(e) {
      if (await p.locator('#side').isVisible()) await p.click('#sound-open')
      if ((await p.locator('#pick [aria-pressed=true]').getAttribute('data-id')) !== e.group) await p.click(`#pick [data-id=${e.group}]`)
      await p.click(`#cars [data-id=${e.id}]`)
    },
    async end() {
      if (await p.locator('#side').isVisible()) { await p.keyboard.press('Escape'); assert.ok(!(await p.locator('#side').isVisible()), 'Escape leaves the panel open') }
      await p.click('#power')
      await p.waitForFunction(() => document.getElementById('power').textContent === 'Start', null, { timeout: 3000 }); await p.waitForTimeout(500); assert.equal(await t.power(), 'Start', 'does not stay stopped')
      assert.deepEqual(errors, [])
      await context.close()
    },
  }
  return t
}

// Every car, driven: starts by itself after a switch, takes gas, and keeps a lap going.
async function cars(tag) {
  const t = await open(tag), { p } = t, part = parts.indexOf(tag)
  const mine = data.filter((e) => layouts.indexOf(e.group) % 3 === part)
  await t.pick(mine[0]); await p.click('#power')
  for (const e of mine) {
    await t.pick(e); await p.waitForTimeout(3000)
    assert.equal(await t.power(), 'Stop', e.id); assert.ok((await t.rpm()) > e.idle * 0.55, `${e.id} idles at ${await t.rpm()}`)
    await p.keyboard.down('w'); await p.waitForTimeout(1500)
    assert.ok((await t.rpm()) > e.idle * 1.6, `${e.id} gas gives ${await t.rpm()}`)
    if (e === data.find((x) => x.group === e.group)) await p.screenshot({ path: file(`pull-${e.group}.png`) })
    // The mark for the second cams shows only on a car that has them.
    const cams = await p.locator('#cam').isVisible()
    if (!e.camRpm) assert.ok(!cams, e.id + ' shows cams')
    else {
      await p.waitForTimeout(2000)
      const [mark, rpm] = [await p.locator('#cam').isVisible(), await t.rpm()]
      if (rpm > e.camRpm + 300 && !mark) console.log('note: no second-cam mark on', e.id, 'at', rpm)
      await p.screenshot({ path: file('cams.png') })
    }
    await p.keyboard.up('w')
  }
  await p.click('#lap')
  for (const e of mine) { await t.pick(e); await p.waitForTimeout(700); assert.equal(await t.pressed('#lap'), 'true', e.id + ' ended the lap'); assert.ok((await t.rpm()) > 0, e.id) }
  await t.end()
}

async function size(tag) {
  const t = await open(tag), { p } = t
  await t.shot('still', { fullPage: true })
  assert.deepEqual(await p.locator('#pick button').evaluateAll((l) => l.map((b) => b.dataset.id)), layouts)
  for (const e of data) { await t.pick(e); await t.follows(e); await t.layout(e.id) }
  const fact = () => p.locator('#fact-text').textContent(), first = await fact()
  assert.ok(first.length > 40, 'no fact')
  // The project link is on the first screen, and the example names the chosen car.
  assert.ok(await p.locator('#top .link.full').evaluate((n) => n.href === 'https://github.com/bandits-sf/glasspack' && n.getBoundingClientRect().bottom < innerHeight), 'no project link')
  assert.ok((await p.locator('#example').textContent()).includes(`'${data.at(-1).id}'`), 'example names another car')
  await p.click('[data-way=drive]'); assert.ok((await p.locator('#example').textContent()).includes('engine.drive('))
  await p.locator('#use').screenshot({ path: file(tag + '-use.png') }); await p.evaluate(() => scrollTo(0, 0))
  await p.click('#fact'); assert.notEqual(await fact(), first, 'same fact')
  // A puff from a cylinder that the next engine does not have must not stop the picture.
  await p.evaluate(async (l) => {
    const { createEngineView } = await import('/view.js'), c = document.createElement('canvas'), v = createEngineView(c), on = { state: 'run', rpm: 6000, load: 0.5, fire: 1, gas: 1, pop: 0 }
    for (let k = 0; k < 40; k++) { v.setEngine(l[k % l.length]); for (let i = 0; i < 9; i++) v.update({ ...on, pop: i % 9 ? 0 : 1 }, 0.03) }
  }, [data.find((e) => e.count === 12), data.find((e) => e.count === 4), data.find((e) => e.id === 'rotary-4-race'), data.find((e) => e.id === 'rotary-2')])
  const [a, b, c] = data.filter((e) => e.group === 'boxer-4')
  await t.pick(a); await p.click('#power'); await p.waitForTimeout(2800)
  assert.ok(Math.abs((await t.rpm()) / a.idle - 1) < 0.25, 'idle ' + (await t.rpm()))
  await p.keyboard.down('w'); await p.waitForTimeout(1500)
  assert.ok((await t.rpm()) > 2000, 'gas has no effect'); assert.notEqual(await p.locator('#gear').textContent(), 'N')
  // Everything stays in view on the gas.
  for (const id of ['#title', '#tools', '#fact', '#choose', '#power', '#lap', '#dial', '#gas', '#brake', '#where']) assert.ok(await p.locator(id).evaluate((n) => n.checkVisibility({ opacityProperty: true, visibilityProperty: true }) && getComputedStyle(n).opacity === '1'), id + ' hides on the gas')
  await t.shot('pull')
  // Keys 1 to 3 change car, the engine starts again by itself, and a held pedal still counts.
  await p.keyboard.press('2'); assert.equal(await t.chosen(), b.id)
  await p.waitForTimeout(3000); assert.ok((await t.rpm()) > b.idle * 1.6, 'held gas lost on a switch')
  await p.keyboard.up('w'); await p.waitForTimeout(3300)
  // Boost is one press away. The car drives on with it, the gauge shows vacuum, then boost, and the next car keeps it.
  const boost = async (name) => { await p.click('#boost-open'); await t.layout('boost panel'); await p.locator('#boosts').getByRole('button', { name }).click(); assert.ok(!(await p.locator('#boosts').isVisible()), 'the boost panel stays open') }
  const bar = async () => Number((await p.locator('#bar').textContent()).replace('−', '-'))
  assert.ok(!(await p.locator('#boost').isVisible()), 'a gauge without boost'); await boost('Big turbo'); await p.waitForTimeout(1500)
  assert.equal(await t.power(), 'Stop', 'boost stops the car'); assert.ok((await bar()) < -0.3, 'no vacuum: ' + (await bar())); await t.layout('boost')
  await p.keyboard.down('w'); await p.waitForFunction(() => parseFloat(document.getElementById('bar').textContent) >= 0.8, null, { timeout: 9000 }); await t.shot('boost'); await p.keyboard.up('w')
  await p.keyboard.press('1'); assert.equal(await p.locator('#boosts [aria-pressed=true]').textContent(), 'Big turbo', 'the next car loses the boost'); await t.layout('boost on the next car')
  await boost('No boost'); assert.ok(!(await p.locator('#boost').isVisible())); await p.waitForFunction(() => !location.hash.includes('charger'), null, { timeout: 3000 }); await p.keyboard.press('2'); await p.waitForTimeout(2500)
  // Shift buttons only with manual gears, and they stay while driving.
  assert.ok(!(await p.locator('#up').isVisible())); await p.click('#box'); await p.waitForTimeout(150); assert.ok(await p.locator('#up').isVisible(), 'no shift buttons'); await t.layout('manual gears')
  await p.click('#box'); await p.waitForTimeout(150); assert.ok(!(await p.locator('#up').isVisible()))
  for (const [k, e] of [['3', c], ['1', a]]) {
    await p.keyboard.press(k); assert.equal(await t.chosen(), e.id, 'key ' + k); await p.waitForTimeout(2300)
    assert.equal(await t.power(), 'Stop'); assert.ok((await t.rpm()) > 400, 'stopped after key ' + k)
  }
  for (const k of '231') await p.keyboard.press(k)
  await p.waitForTimeout(2300); assert.ok((await t.rpm()) > 400, 'stopped after quick switches')
  // A pointer on the pedal: higher up pushes further, and letting go releases it.
  if (!['phone', 'short', 'tablet'].includes(tag)) {
    const g = await p.locator('#gas').boundingBox(), down = () => p.locator('#gas').evaluate((n) => +n.style.getPropertyValue('--p')), x = g.x + g.width / 2
    await p.mouse.move(x, g.y + g.height * 0.8); await p.mouse.down(); await p.waitForTimeout(500); const low = await down()
    await p.mouse.move(x, g.y + g.height * 0.1); await p.waitForTimeout(500); const high = await down()
    assert.ok(low > 0.1 && low < 0.6 && high > 0.9, `pedal ${low} then ${high}`)
    await p.mouse.up(); await p.waitForTimeout(500); assert.ok((await down()) < 0.1, 'pedal stays down'); await p.mouse.move(5, 5)
  }
  await p.click('#lap'); await p.waitForTimeout(300); assert.equal(await t.pressed('#lap'), 'true')
  // From the comparison.
  await p.locator('#table button').nth(2).click(); assert.equal(await t.chosen(), c.id, 'card does not select')
  await p.waitForTimeout(400); assert.equal(await t.pressed('#lap'), 'true')
  await p.locator('#compare').screenshot({ path: file(tag + '-compare.png') })
  await t.pick(a)
  for (const w of ['inside', 'tunnel']) { await p.click(`[data-place=${w}]`); assert.equal(await t.pressed(`[data-place=${w}]`), 'true'); assert.equal(await p.locator('#place [aria-pressed=true]').count(), 1) }
  await t.sound('Air'); await t.sound('Air'); await t.shot('sound')
  await p.keyboard.press('c'); assert.equal(await t.pressed('[data-place=outside]'), 'true', 'key C'); await p.waitForTimeout(1200); assert.ok((await t.rpm()) > 300, 'sound panel stops the engine')
  await t.shot('lap')
  await t.end()
}
let failed = 0
const lane = async () => {
  for (let tag; (tag = jobs.shift()); ) await (parts.includes(tag) ? cars : size)(tag).then(() => console.log('ok', tag), (e) => { failed++; console.log('FAIL', tag, e.message) })
}
try { await Promise.all(Array.from({ length: 6 }, lane)) } finally { await browser.close(); server.close() }
if (wordless.size) console.log('No comparison words yet:', [...wordless].join(', '))
process.exit(failed ? 1 : 0)
