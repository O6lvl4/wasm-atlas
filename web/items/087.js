export default () => new Promise((ok, no) => { const w = new Worker('/web/history-worker.js', { type: 'module' }); w.onmessage = e => ok(e.data); w.onerror = e => no(new Error(e.message)) })
