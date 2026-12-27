import * as t from '/build/tables.js'
await t.init()
const dir = await navigator.storage.getDirectory(), h = await (await dir.getFileHandle('atlas-029.idx', { create: true })).createSyncAccessHandle()
const DOCS = 2000, w = ['wasm', 'gpu', 'cache', 'worker', 'tide', 'moon', 'ring', 'edge', 'node', 'disk', 'frame'], docs = Array.from({ length: DOCS }, (_, i) => [w[i % 11], w[(i * 3 + 1) % 11], w[(i * i) % 11], 'n' + i % 50].join(' '))
let built = false, idx, ms = performance.now()
if (h.getSize() === 0) { built = true; const b = new TextEncoder().encode(t.index(docs)); h.write(b, { at: 0 }); h.flush() }
const b = new Uint8Array(h.getSize()); h.read(b, { at: 0 }); idx = new TextDecoder().decode(b); h.close(); ms = performance.now() - ms
const queries = ['wasm', 'moon tide', 'gpu n7', 'nothing'], hits = queries.map(q => t.search(idx, q)), truth = queries.map(q => docs.flatMap((d, i) => q.split(' ').every(x => d.split(' ').includes(x)) ? [i] : []))
postMessage({ built, bytes: b.length, ms, counts: hits.map(x => x.length), hits: JSON.stringify(hits), right: JSON.stringify(hits) === JSON.stringify(truth) })
