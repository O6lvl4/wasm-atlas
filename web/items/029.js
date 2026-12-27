export default () => new Promise((ok, no) => { const w = new Worker('/web/index-worker.js', { type: 'module' }); w.onmessage = e => ok(e.data); w.onerror = e => no(new Error(e.message)) })
