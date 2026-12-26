// Puts the page in out/site, ready for any static host. node demo/build.mjs
import { cpSync, mkdirSync, writeFileSync } from 'node:fs'
const at = (p) => new URL('../' + p, import.meta.url)
mkdirSync(at('out/site/dist'), { recursive: true })
for (const f of ['index.html', 'page.js', 'cars.js', 'facts.js', 'view.js', 'style.css', 'preview.png']) cpSync(at('demo/' + f), at('out/site/' + f))
cpSync(at('dist/glasspack.js'), at('out/site/dist/glasspack.js')) // the page asks for ../dist, which from the root is dist
// Search engines stay away until the name and patents have been checked. Remove the header then.
writeFileSync(at('out/site/vercel.json'), JSON.stringify({ headers: [{ source: '/(.*)', headers: [{ key: 'X-Robots-Tag', value: 'noindex' }] }] }))
console.log('out/site')
