// native/edge/component-host with one of the components of build/edge (items 98-100).
import { writeFileSync } from 'node:fs'
import { at, sh } from './tools.mjs'
export const host = at('build/edge/component-host')
// Runs every document through one component in one process: { name: [[line, message], …] }
export function check(dir, component, docs) {
  const files = Object.entries(docs).map(([name, text]) => { writeFileSync(`${dir}/${name}`, text); return `${dir}/${name}` })
  const r = sh(host, [at('build/edge', component), ...files])
  if (r.code) throw new Error(`${component}: exit ${r.code}\n${r.err}`)
  const rows = r.text.split('\n').slice(0, -1).map(l => l.split('\t')), out = {}
  while (rows.length) { const [file, n] = rows.shift(); out[file.split('/').pop()] = rows.splice(0, Number(n)).map(([line, message]) => [Number(line), message]) }
  return out
}
