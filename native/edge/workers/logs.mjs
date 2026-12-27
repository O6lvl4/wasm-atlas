// Item 73. JavaScript because Workers hand a body over as a ReadableStream. The lines are
// cut and shaped by kernels/edge/src/loglines.almd, one instance per request, since it
// keeps the unfinished end of the last piece. Almide's --host js glue does not give out the
// memory a Region points into, so the instance is made here.
import wasm from './loglines.wasm'
let last = []
function shaper() {
  const { exports: x } = new WebAssembly.Instance(wasm, { wasi_snapshot_preview1: {
    fd_write: () => 8, proc_exit(code) { throw new Error(`loglines: exit ${code}`) } } })
  x._start()
  const take = ([p, n]) => { const out = new Uint8Array(x.memory.buffer, p, n).slice(); if (n) x.__region_release(p); return out }
  return new TransformStream({
    transform(piece, out) {
      last.push([piece.length, new TextDecoder().decode(piece).endsWith('\ufffd')])
      const p = x.piece(BigInt(piece.length))
      new Uint8Array(x.memory.buffer, p, piece.length).set(piece)
      const lines = take(x.push())
      if (lines.length) out.enqueue(lines)
    },
    flush(out) { const lines = take(x.finish()); if (lines.length) out.enqueue(lines) },
  })
}
export default {
  fetch(request) {
    // What the last upload arrived as: the length of each piece, and whether it ended inside a character.
    if (new URL(request.url).pathname === '/pieces') return Response.json(last)
    last = []
    return new Response(request.body.pipeThrough(shaper()), { headers: { 'content-type': 'text/plain; charset=utf-8' } })
  },
}
