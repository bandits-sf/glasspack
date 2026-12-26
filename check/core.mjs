// Does the core still make the same sound? Every engine is driven for a few seconds and compared with check/sound.json.
// node check/core.mjs          exits 1 on a difference
// node check/core.mjs --write  accepts the present sound, after a change you meant
import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import { cars } from '../dist/glasspack.js'
import { pack } from '../web/pack.js'
import { Player } from '../web/player.js'
const module = new WebAssembly.Module(readFileSync(new URL('../core/engine.wasm', import.meta.url))), store = new URL('sound.json', import.meta.url)
const SCRIPT = [[0, 'start'], [1.2, 'drive', { throttle: 1, brake: 0 }], [3.2, 'drive', { throttle: 0, brake: 0 }], [3.8, 'drive', { throttle: 0.5, brake: 0 }], [4.6, 'drive', { throttle: 0, brake: 1 }], [5.4, 'stop']]
const run = (id, rate, size) => {
  const player = new Player(module, rate, pack(cars[id], rate), 1), hash = createHash('sha256'), script = [...SCRIPT]
  for (let i = 0, n = 6 * rate - (6 * rate) % 128; i < n; i += size) {
    while (script.length && i % 128 === 0 && i >= script[0][0] * rate) player.command(...script.shift().slice(1))
    hash.update(Buffer.from(player.render(size).slice(0, 2 * size).buffer))
  }
  return hash.digest('hex').slice(0, 16)
}
const now = {}
for (const id in cars) now[id] = [run(id, 44100, 128), run(id, 48000, 128)]
if (process.argv.includes('--write')) writeFileSync(store, JSON.stringify(now, null, 1) + '\n')
const then = JSON.parse(readFileSync(store)), wrong = Object.keys(now).filter((id) => String(now[id]) !== String(then[id]))
for (const id of ['inline-4', 'v8', 'v12']) if (run(id, 48000, 32) !== now[id][1]) wrong.push(id + ' in blocks of 32')
console.log(wrong.length ? 'Different: ' + wrong.join(', ') : `${Object.keys(now).length} engines sound the same as before`)
process.exit(wrong.length ? 1 : 0)
