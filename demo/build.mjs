// Puts the page in out/site, ready for any static host. node demo/build.mjs
import { cpSync, mkdirSync } from 'node:fs'
const at = (p) => new URL('../' + p, import.meta.url)
mkdirSync(at('out/site/dist'), { recursive: true })
for (const f of ['index.html', 'page.js', 'tune.js', 'tune.css', 'tuning.js', 'cars.js', 'facts.js', 'view.js', 'style.css', 'preview.png']) cpSync(at('demo/' + f), at('out/site/' + f))
cpSync(at('dist/glasspack.js'), at('out/site/dist/glasspack.js')) // the page asks for ../dist, which from the root is dist
console.log('out/site')
