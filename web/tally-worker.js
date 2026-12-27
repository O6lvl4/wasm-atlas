import * as t from '/build/tables.js'
let stop = false
const breathe = () => new Promise(ok => setTimeout(ok))
await t.init(); postMessage({ ready: true })
onmessage = async e => {
  if (e.data === 'stop') { stop = true; return }
  stop = false; const { csv, keys } = e.data, rows = csv.split('\n'); let sums = Array(keys).fill(0)
  for (let i = 0; i < rows.length; i += 1000) { if (stop) return postMessage({ stopped: i }); sums = t.tally(sums, rows.slice(i, i + 1000).join('\n')); postMessage({ done: Math.min(i + 1000, rows.length) }); await breathe() }
  postMessage({ sums })
}
