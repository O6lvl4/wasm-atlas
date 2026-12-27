// build/tizen: the guide as a Tizen web app. A packaged app is opened from file:, where TVs load
// neither ES modules nor fetch() files, so everything goes into one classic script.
import { mkdirSync, readFileSync, writeFileSync, copyFileSync } from 'node:fs'
import { at } from '../../lib/tools.mjs'
const app = f => readFileSync(at('build/app', f), 'utf8')
const plain = s => s.replace(/^export (async function|function|class|const) /gm, '$1 ').replace(/^import .*$/gm, '').replaceAll('import.meta.url', 'location.href')
const names = [], tv = plain(app('tv.js')).replace(/^export \{([^}]*)\};?$/gm, (_, list) => { for (const x of list.split(',')) { const [a, b] = x.trim().split(/ as /); if (a) names.push(`${b ?? a}: ${a}`) } return '' })
if (/^export|^import/m.test(tv) || !names.length) throw new Error('the generated tv.js has changed its form')
const [, body, script] = /^([\s\S]*?)<script type="module">([\s\S]*?)<\/script>/.exec(app('guide.html'))
const js = `(() => {
const k = (() => {
${tv}
const wasm = Uint8Array.from(atob('${readFileSync(at('build/app/tv.wasm')).toString('base64')}'), c => c.charCodeAt(0))
return { ${names.join(', ')}, init: () => init(wasm) }
})()
${plain(app('host.js'))}
${plain(script)}
})()`
mkdirSync(at('build/tizen'), { recursive: true })
writeFileSync(at('build/tizen/index.html'), body.replace('<link', '<script src="$WEBAPIS/webapis/webapis.js"></script><link') + '<script src="app.js"></script></html>\n')
writeFileSync(at('build/tizen/app.js'), js)
for (const f of ['config.xml']) copyFileSync(at('apps/tizen', f), at('build/tizen', f))
copyFileSync(at('build/app/page.css'), at('build/tizen/page.css'))
