// AudioWorkletGlobalScope has no URL and no text coders; the module's glue
// names them when it loads. The audio kernels pass no text.
globalThis.URL ??= class { constructor(p) { this.href = String(p) } }
globalThis.TextDecoder ??= class { decode() { return '' } }
globalThis.TextEncoder ??= class { encode() { return new Uint8Array(0) } }
