import { must, nautra, sh, sha, tmp, until, at } from '../lib/tools.mjs'
// The other machine is Linux: its own kernel, its own nautra (the Linux build), an empty store.
// It shares the registry's network name space because nautra speaks plain HTTP to localhost only.
const other = 'ghcr.io/nautrahq/nautra:0.9.1'
export default async c => {
  const dir = tmp(c, '051')
  const env = { ...process.env, NAUTRA_HOME: `${dir}/home`, SOURCE_DATE_EPOCH: '0' }
  c.cleanup(() => sh('docker', ['rm', '-f', '-v', 'atlas-registry-51']))
  sh('docker', ['rm', '-f', '-v', 'atlas-registry-51'])
  must('docker', ['run', '-d', '--name', 'atlas-registry-51', '-p', '127.0.0.1::5000', '--tmpfs', '/var/lib/registry', 'registry:2'])
  const port = must('docker', ['port', 'atlas-registry-51', '5000/tcp']).text.trim().split(':').pop()
  await until(async () => (await fetch(`http://127.0.0.1:${port}/v2/`)).ok)
  const here = `localhost:${port}/csvjson`
  const build = file => { const r = must(nautra, ['build', '-q', '-t', `${here}:v1`, file], { env }); must(nautra, ['push', `${here}:v1`], { env }); return r.text.trim() }
  const digest = build(at('build/csvjson.wasm'))
  c.ok('レジストリのダイジェストがビルドしたものと同じ', (await fetch(`http://127.0.0.1:${port}/v2/csvjson/manifests/${digest}`, { headers: { accept: 'application/vnd.oci.image.manifest.v1+json' } })).ok, digest)

  const input = 'id,name,note\n1,"A, B","say ""hi"""\n2,日本,x\\y\n' + Array.from({ length: 500 }, (_, i) => `${i + 3},n${i},"${i},${i * i}"\n`).join('')
  const want = [['1', 'A, B', 'say "hi"'], ['2', '日本', 'x\\y'], ...Array.from({ length: 500 }, (_, i) => [`${i + 3}`, `n${i}`, `${i},${i * i}`])]
    .map(([id, name, note]) => JSON.stringify({ id, name, note }) + '\n').join('')
  const mac = must(nautra, ['run', '-i', `${here}@${digest}`], { env, input })
  c.equal('この端末の出力が期待した JSON', sha(mac.out), sha(want))

  const there = ref => sh('docker', ['run', '--rm', '-i', '--network', 'container:atlas-registry-51', other, 'run', '-i', ref], { input })
  const far = there(`localhost:5000/csvjson@${digest}`)
  c.ok('別の端末が空のストアから取得した', /pulling/.test(far.err), far.err.trim().split('\n')[0])
  c.equal('別の端末の出力がこの端末と同じ', sha(far.out), sha(mac.out))

  // The tag moves to another program; the digest still names the first one.
  build(at('build/total.wasm'))
  c.ok('タグは別のプログラムに変わった', sha(there('localhost:5000/csvjson:v1').out) !== sha(mac.out))
  c.equal('タグを動かした後もダイジェスト指定なら同じ出力', sha(there(`localhost:5000/csvjson@${digest}`).out), sha(mac.out))
  c.ok('ないダイジェストは拒否される', there(`localhost:5000/csvjson@sha256:${sha('no such')}`).code !== 0)
  c.measure('ダイジェスト', digest)
  c.substitute('別の端末の代わりに、同じ Mac の上の Linux VM（カーネル、nautra のビルド、ストアは別）を使った')
}
