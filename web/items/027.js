export default async ({ stage }) => {
  const N = 100000, K = 8, rows = [], want = Array(K).fill(0); for (let i = 0; i < N; i++) { const k = (i * 7919) % K, v = (i * 104729) % 1000; rows.push(`${k},${v}`); want[k] += v }
  stage.innerHTML = '<button id="run">集計</button> <button id="stop">中止</button> <progress max="100000"></progress> <span id="state"></span><pre id="sums"></pre>'
  const w = new Worker('/web/tally-worker.js', { type: 'module' }), $ = q => stage.querySelector(q), log = globalThis.log = []; let ticks = 0; setInterval(() => ticks++, 10)
  await new Promise(ok => w.onmessage = ok)
  w.onmessage = e => { const m = e.data; if (m.done) $('progress').value = m.done; if ('stopped' in m) { $('#state').textContent = `中止（${m.stopped} 行）`; log.push({ stopped: m.stopped }) } if (m.sums) { $('#state').textContent = '完了'; $('#sums').textContent = m.sums.join('\n'); log.push({ sums: m.sums, ticks }) } }
  $('#run').onclick = () => { ticks = 0; $('#state').textContent = '集計中'; w.postMessage({ csv: rows.join('\n'), keys: K }) }; $('#stop').onclick = () => w.postMessage('stop')
  return { rows: N, want }
}
