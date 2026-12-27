import { containerd } from '../infra/containerd.mjs'
export default async c => {
  const d = await containerd(c)
  const ref = d.fromDocker('atlas-echo:1')
  const files = d.manifest(ref)
  c.ok('Linux のファイルを持つ通常のイメージ', files.layers.length >= 2 && files.layers.every(l => /tar/.test(l.mediaType)), files.layers.map(l => l.mediaType))
  for (const args of [['hello'], ['two  words', '日本語', '$HOME "quoted"']]) {
    const r = d.run('wasmtime', ref, ['/wasm/echoargs.wasm', ...args])
    c.equal(`標準出力に ${JSON.stringify(args.join(' '))}`, [r.text, r.code], [args.join(' ') + '\n', 0])
  }
  c.ok('ないモジュールのパスでは失敗する', d.run('wasmtime', ref, ['/wasm/missing.wasm', 'hello']).code !== 0)
}
