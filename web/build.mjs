// Puts the core, the cars and the web code into one file: dist/glasspack.js. node web/build.mjs
// Run core/build.sh first if the C++ has changed.
import { readFileSync, writeFileSync, readdirSync, copyFileSync, mkdirSync } from 'node:fs'
const at = (p) => new URL('../' + p, import.meta.url), read = (p, how = 'utf8') => readFileSync(at(p), how)
// Names, units, limits and meanings come from the lists in the C++ headers, so they are written down only once.
const fields = (file, name) => [...read(file).split(`#define ${name}(F)`)[1].split(/(?<!\\)\n/)[0].matchAll(/F\((\w+), "([^"]*)", ([-\d.]+), ([-\d.]+), "([^"]*)"\)/g)]
  .map(([, name, unit, low, high, note]) => ({ name, unit, low: +low, high: +high, note }))
const all = { engine: fields('core/engine.h', 'ENGINE_FIELDS'), cylinder: fields('core/engine.h', 'ENGINE_ROWS'), driving: fields('core/car.h', 'CAR_FIELDS') }
const cars = Object.fromEntries(readdirSync(at('cars')).sort().map((f) => JSON.parse(read('cars/' + f))).map((c) => [c.id, c]))
const data = `const core = '${read('core/engine.wasm', null).toString('base64')}'
const fields = ${JSON.stringify(all)}
const cars = ${JSON.stringify(cars)}
`
const code = (f) => read(f).replace(/^import .*\n/gm, '').replace(/^export (?=const|function|class)/gm, '')
const [head, ...rest] = read('web/index.js').split(/^(?=import )/m)
const body = rest.join('').replace(/^import .*\n/gm, '')
mkdirSync(at('dist'), { recursive: true })
writeFileSync(at('web/data.js'), '// Made by build.mjs from core and cars.\n' + data + 'export { core, fields, cars }\n')
writeFileSync(at('dist/glasspack.js'), head + data + code('web/pack.js') + code('web/player.js') + body)
const describe = (list) => list.map((f) => `  /** ${f.note} ${f.low} to ${f.high} ${f.unit}. */\n  ${f.name}: number`).join('\n')
writeFileSync(at('dist/glasspack.d.ts'), read('web/types.d.ts')
  .replace("'ENGINES'", Object.keys(cars).map((c) => `'${c}'`).join(' | '))
  .replace('  ENGINE: never', describe(all.engine)).replace('  DRIVING: never', describe(all.driving)).replace('  CYLINDER: never', describe(all.cylinder)))
console.log('dist/glasspack.js', Math.round(read('dist/glasspack.js').length / 1024), 'KB,', Object.keys(cars).length, 'engines')
