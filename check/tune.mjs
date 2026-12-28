// Muted check of the tuning panel in Chrome: closed at first, layout beside and over the page, every tab, live changes while driving, and a link that comes back the same.
// node check/tune.mjs [name,name]. Screenshots go to out/page. Needs npm install playwright, and Chrome.
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { mkdirSync, readFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { extname } from 'node:path'
import { fileURLToPath } from 'node:url'
import '../demo/build.mjs'
const site = new URL('../out/site/', import.meta.url), shots = new URL('../out/page/', import.meta.url)
mkdirSync(shots, { recursive: true })
const sizes = { wide: [1920, 1080], desktop: [1440, 860], laptop: [1280, 720], small: [1024, 768], tablet: [820, 1180], phone: [390, 844], short: [375, 667], narrow: [360, 740] }
const types = { '.js': 'text/javascript', '.css': 'text/css' }
const server = createServer((q, r) => {
  const path = new URL(q.url, 'http://x').pathname
  try { const body = readFileSync(new URL('.' + (path === '/' ? '/index.html' : path), site)); r.writeHead(200, { 'content-type': types[extname(path)] ?? 'text/html' }).end(body) } catch { r.writeHead(204).end() }
})
await new Promise((ok) => server.listen(0, '127.0.0.1', ok))
const at = `http://127.0.0.1:${server.address().port}/`, browser = await chromium.launch({ channel: 'chrome', args: ['--mute-audio'] })
async function open(tag, hash = '') {
  const [width, height] = sizes[tag], touch = width < 1000
  const context = await browser.newContext({ viewport: { width, height }, hasTouch: touch, isMobile: touch, permissions: ['clipboard-read', 'clipboard-write'] }), p = await context.newPage(), errors = []
  p.on('pageerror', (e) => errors.push(String(e))); p.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
  await p.goto(at + hash); await p.waitForTimeout(400)
  assert.ok(!(await p.locator('#tune').isVisible()), 'the panel is open at first')
  await p.locator('#tune-open').click(); assert.ok(await p.locator('#tune').isVisible())
  return { p, errors, num: async (id) => Number(await p.locator(id).textContent()), shot: (n) => p.screenshot({ path: fileURLToPath(new URL(`tune-${tag}-${n}.png`, shots)) }) }
}
const until = async (what, f, ms = 15000) => { for (const end = Date.now() + ms; Date.now() < end; await new Promise((r) => setTimeout(r, 40))) if (await f()) return; assert.fail('waited in vain: ' + what) }
const jobs = {
  // Change every part of a running car. It has to keep running at about the same speed.
  async drive() {
    const { p, errors, num, shot } = await open('desktop', '#engine=v8-flat')
    const state = () => p.locator('#power').textContent()
    // A change while the starter still turns must not leave the engine off.
    await p.locator('#power').click(); await p.waitForTimeout(250); await p.locator('#n-idleRpm').fill('900'); await p.locator('#n-idleRpm').blur()
    await p.waitForTimeout(2500); assert.equal(await state(), 'Stop', 'a change during the start left it off'); assert.ok((await num('#rpm')) > 500)
    await p.locator('#pull').click(); await until('a pull', async () => (await num('#rpm')) > 5000)
    await p.locator('[data-id=backfire][role=tab]').click(); await p.locator('#n-backfire').fill('100'); await p.locator('#n-backfire').blur()
    await p.waitForTimeout(900); assert.equal(await state(), 'Stop'); assert.ok((await num('#kmh')) > 15, 'the car stopped at a change')
    await shot('backfire')
    await p.locator('[data-id=engine][role=tab]').click(); await p.locator('#n-litres').fill('6.2'); await p.locator('#n-litres').blur()
    await p.waitForTimeout(900); assert.equal(await state(), 'Stop'); assert.ok((await num('#kmh')) > 15, 'the car stopped at a change of size')
    // Ready-made boost is picked on the page. The panel then shows the controls of its charger, and only those. The car drives on.
    const pick = async (name) => { await p.locator('#boost-open').click(); await p.locator('#boosts').getByRole('button', { name }).click() }
    await p.locator('[data-id=boost][role=tab]').click(); assert.ok(!(await p.locator('#n-boostBar').isVisible()))
    await pick('Loud Roots'); assert.equal(await p.locator('#n-boostBar').inputValue(), '1.2'); assert.ok(!(await p.locator('#n-reliefMm').isVisible()))
    await pick('Big turbo'); assert.ok(await p.locator('#n-reliefMm').isVisible()); assert.equal(await p.locator('#n-whistle').inputValue(), '1')
    await p.waitForTimeout(900); assert.equal(await state(), 'Stop'); assert.ok((await num('#kmh')) > 15, 'the car stopped at a preset'); await shot('boost')
    // Without a charger its settings leave the link. They are back when it is.
    await p.getByRole('button', { name: 'None', exact: true }).click(); await until('a link without boost', async () => !/charger|boostBar|wheelMm/.test(p.url()), 3000); assert.ok(!(await p.locator('#example').textContent()).includes('boostBar'))
    await p.getByRole('button', { name: 'Turbo', exact: true }).click(); assert.equal(await p.locator('#n-boostBar').inputValue(), '1.4')
    // A change of its parts leaves no ready-made one marked.
    assert.equal(await p.locator('#boosts [aria-pressed=true]').textContent(), 'Big turbo'); await p.locator('#n-chargeL').fill('30'); await p.locator('#n-chargeL').blur(); assert.equal(await p.locator('#boosts [aria-pressed=true]').count(), 0)
    await p.locator('[data-id=gears][role=tab]').click()
    for (let i = 0; i < 2; i++) await p.locator('#fewer').click()
    await p.waitForTimeout(700); assert.equal(await p.locator('.gear').count(), 4); await shot('gears')
    await p.locator('[data-id=exact][role=tab]').click(); await p.locator('#find').fill('tail'); await shot('exact')
    const some = p.locator('.exact:not([hidden]) input').first(); assert.ok(await some.isVisible())
    await p.locator('#called').fill('Loud & <b>rude</b>'); await p.locator('#share').click()
    const link = await p.evaluate(() => navigator.clipboard.readText())
    await p.locator('#power').click(); await until('a stop', async () => (await state()) === 'Start')
    await p.keyboard.press('Escape'); assert.ok(!(await p.locator('#tune').isVisible()), 'Escape leaves it open'); await shot('closed')
    // Someone else opens the link.
    const b = await open('desktop', link.slice(link.indexOf('#')))
    assert.equal(await b.p.locator('#title').textContent(), 'Loud & <b>rude</b>'); assert.ok((await b.p.locator('#example').textContent()).includes('litres: 6.2'))
    assert.equal(await b.p.locator('#called').inputValue(), 'Loud & <b>rude</b>'); assert.equal(await b.p.locator('#n-litres').inputValue(), '6.2')
    await b.p.locator('[data-id=gears][role=tab]').click(); assert.equal(await b.p.locator('.gear').count(), 4)
    await b.p.locator('[data-id=backfire][role=tab]').click(); assert.equal(await b.p.locator('#n-backfire').inputValue(), '100')
    await b.p.locator('[data-id=boost][role=tab]').click(); assert.equal(await b.p.locator('#n-boostBar').inputValue(), '1.4')
    await b.p.keyboard.down('KeyW'); await until('the other to drive', async () => (await b.num('#rpm')) > 3000); await b.p.keyboard.up('KeyW')
    await b.p.locator('#reset').click(); assert.ok(!(await b.p.locator('#reset').isVisible())); await b.p.waitForTimeout(400); assert.ok(!b.p.url().includes('litres'))
    assert.deepEqual([...errors, ...b.errors], [])
  },
  // A rotary has a rotor count and a race port, and nothing about valves or cylinders. The drawing follows the count.
  async rotary() {
    const { p, errors, num, shot } = await open('desktop', '#engine=rotary-2'), rotors = (q, n) => q.getByRole('group', { name: 'Rotors' }).getByRole('button', { name: n, exact: true })
    assert.equal(await rotors(p, '2').getAttribute('aria-pressed'), 'true'); assert.equal(await p.locator('#n-overlap, #n-boreStroke').count(), 0)
    await p.locator('#power').click(); await until('idle', async () => (await num('#rpm')) > 500)
    for (const [n, litres] of [['1', '0.65'], ['3', '1.95'], ['4', '2.6']]) {
      await rotors(p, n).click(); assert.equal(await p.locator('#n-litres').inputValue(), litres); await p.waitForTimeout(1500)
      assert.match(await p.locator('#view').getAttribute('aria-label'), new RegExp(`with ${n} rotor`)); assert.equal(await p.locator('#fail').textContent(), ''); assert.ok((await num('#rpm')) > 500, `${n} rotors died`); await shot(`rotors-${n}`)
    }
    await rotors(p, '3').click(); await p.locator('#n-bridge').fill('8'); await p.locator('#n-bridge').blur(); await until('the link', async () => /rotors=3/.test(p.url()) && /bridge=8/.test(p.url()), 3000)
    await p.locator('[data-id=exact][role=tab]').click(); await p.locator('#find').fill('valve lift'); assert.equal(await p.locator('.exact:not([hidden])').count(), 0, 'valve lift on a rotary'); await p.locator('#find').fill('port diameter'); assert.equal(await p.locator('.exact:not([hidden])').count(), 2)
    const b = await open('narrow', new URL(p.url()).hash); assert.equal(await rotors(b.p, '3').getAttribute('aria-pressed'), 'true'); assert.equal(await b.p.locator('#n-bridge').inputValue(), '8'); await b.shot('rotors')
    // The second click takes the change back, and the pistons have their own controls again.
    await p.locator('[data-id=engine][role=tab]').click(); await rotors(p, '2').click(); await until('no rotors in the link', async () => !/rotors/.test(p.url()), 3000); await p.locator('#pick button').first().click(); await p.waitForTimeout(500)
    assert.equal(await p.locator('#n-bridge').count(), 0); assert.equal(await p.locator('#n-overlap').count(), 1); assert.deepEqual([...errors, ...b.errors], [])
  },
  // Drives through the gears, with quick changes of slider and engine on the way.
  async quick() {
    const { p, errors, num } = await open('laptop')
    await p.locator('#lap').click(); await until('third gear', async () => (await num('#gear')) >= 3, 25000)
    const slide = p.locator('[data-id=litres] input[type=range]'), r = await slide.boundingBox()
    await p.mouse.move(r.x + r.width * 0.5, r.y + r.height / 2); await p.mouse.down()
    for (let i = 0; i < 24; i++) { await p.mouse.move(r.x + r.width * (0.5 + 0.4 * Math.sin(i / 3)), r.y + r.height / 2); await p.waitForTimeout(30) }
    await p.mouse.up(); await p.waitForTimeout(1200)
    assert.ok((await num('#kmh')) > 20); assert.equal(await p.locator('#fail').textContent(), '')
    for (const g of ['v10', 'v12', 'inline-4']) { const b = p.locator('#pick button').filter({ hasText: g === 'inline-4' ? 'Inline four' : g.toUpperCase() }); await b.first().click(); await p.waitForTimeout(700) }
    assert.equal(await p.locator('#power').textContent(), 'Stop'); assert.ok((await num('#rpm')) > 400); assert.deepEqual(errors, [])
    // A long drag, more often than a browser lets the address change. The last value still has to arrive.
    await p.evaluate(() => { const real = history.replaceState.bind(history); let n = 0; history.replaceState = (...a) => { if (++n > 8) throw new DOMException('too often', 'SecurityError'); real(...a) } })
    await p.evaluate(async () => { const s = document.querySelector('[data-id=litres] input[type=range]'); for (let i = 0; i <= 120; i++) { s.value = 2 + i / 40; s.dispatchEvent(new Event('input', { bubbles: true })); await new Promise((r) => setTimeout(r, 8)) } })
    await p.waitForTimeout(700); assert.ok(p.url().includes('litres=5'), p.url()); assert.deepEqual(errors, [])
    // The way to the example keeps the design in the address and in the link, and the car driving.
    if ((await p.locator('#lap').getAttribute('aria-pressed')) !== 'true') await p.locator('#lap').click()
    await until('speed', async () => (await num('#kmh')) > 40, 25000)
    await p.locator('a[href="#use"]').click(); await p.waitForTimeout(300); assert.ok(p.url().includes('litres=5'), p.url())
    await p.evaluate(() => scrollTo(0, 0)); await p.locator('#share').click(); assert.ok((await p.evaluate(() => navigator.clipboard.readText())).includes('litres=5'))
    await p.evaluate(() => { const h = location.hash; history.replaceState(null, '', '#use'); location.hash = h }); await p.waitForTimeout(200); assert.ok((await num('#kmh')) > 5, 'the same address again stopped the car')
    // An engine that cannot run says so, and the one before it plays on.
    await p.evaluate(() => { location.hash = '#engine=inline-6-race&.valveNoise=2' }); await until('the message', async () => (await p.locator('#fail').textContent()).includes('does not run'))
    await p.waitForTimeout(500); assert.ok((await num('#rpm')) > 400, 'the sound died'); errors.length = 0 // the page logs why
    await p.evaluate(() => { location.hash = '#v8' }); await p.waitForTimeout(1200); assert.equal(await p.locator('#fail').textContent(), ''); assert.ok((await num('#rpm')) > 400)
    { const q = await open('laptop', '#engine=inline-6-race&.valveNoise=2'); await q.p.locator('#power').click(); await until('the reason', async () => (await q.p.locator('#fail').textContent()).includes('does not run')); await q.p.locator('#reset').click(); await q.p.locator('#power').click(); await until('a start', async () => (await q.num('#rpm')) > 400); await q.p.context().close() }
    for (const bad of ['#engine=zzz&litres=x', '#%', '#engine=v8&gears=1_2']) { const q = await open('laptop', bad); assert.equal(await q.p.locator('#cars [aria-pressed=true]').count(), 1); assert.deepEqual(q.errors, []); await q.p.context().close() }
  },
}
for (const tag in sizes) jobs[tag] = async () => {
  const { p, errors, shot } = await open(tag), bad = []
  for (const tab of ['engine', 'exhaust', 'boost', 'backfire', 'gears', 'exact']) {
    await p.locator(`[data-id=${tab}][role=tab]`).click()
    if (tab === 'boost') await p.getByRole('button', { name: 'Turbo', exact: true }).click()
    bad.push(...(await p.evaluate((tab) => {
      const out = [], box = (i) => document.getElementById(i).getBoundingClientRect(), say = (s) => out.push(`${tab}: ${s}`)
      if (document.documentElement.scrollWidth > innerWidth) say('sideways scroll ' + document.documentElement.scrollWidth)
      const body = document.getElementById('body'); if (body.scrollWidth > body.clientWidth + 1) say('settings scroll sideways')
      const tabs = document.getElementById('tabs'); if (tabs.scrollWidth > tabs.clientWidth + 1) say('tabs are cut off')
      for (const b of document.querySelectorAll('button')) {
        const r = b.getBoundingClientRect(); if (!r.width) continue
        if (r.height < 39.5 || r.width < 43.5) say(`small target ${b.textContent} ${r.width}x${r.height}`)
        if (!b.classList.contains('pedal') && (b.scrollWidth > b.clientWidth + 1 || b.scrollHeight > b.clientHeight + 1)) say('clipped ' + b.textContent + b.id)
      }
      for (const c of document.querySelectorAll('.choice')) { const all = [c, ...c.children].map((b) => b.getBoundingClientRect()); all.forEach((r, i) => { if (r.right > all[0].right + 1 || (i > 1 && r.top === all[i - 1].top && r.left < all[i - 1].right + 4)) say(`no room for ${c.children[i - 1].textContent}`) }) }
      for (const id of ['gas', 'brake']) if (box(id).bottom > innerHeight || box(id).top < 0) say(id + ' is off the screen')
      if (box('tune').height < 300) say('panel is only ' + box('tune').height + ' high')
      const wide = innerWidth >= 1024, ids = wide ? ['tune', 'gas', 'brake', 'mid', 'where', 'top', 'choose', 'name', 'dial', 'tools'] : ['tune', 'gas', 'brake']
      for (const a of ids) for (const b of ids) { const r = box(a), s = box(b); if (a < b && r.left < s.right - 1 && s.left < r.right - 1 && r.top < s.bottom - 1 && s.top < r.bottom - 1) say(`${a} overlaps ${b}`) }
      return out
    }, tab)))
    if (tab === 'engine' || tag === 'phone') await shot(tab + '-look')
  }
  assert.deepEqual([...new Set(bad)], [], tag); assert.deepEqual(errors, [])
}
let failed = 0
const names = process.argv[2]?.split(',') ?? Object.keys(jobs)
await Promise.all(names.map((n) => jobs[n]().then(() => console.log('ok', n), (e) => { failed++; console.log('FAIL', n, e.message) })))
await browser.close(); server.close(); process.exit(failed ? 1 : 0)
