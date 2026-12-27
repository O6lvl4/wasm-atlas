import { writeFileSync, readFileSync, mkdirSync, cpSync, existsSync } from 'node:fs'
import { generateKeyPairSync, randomBytes, sign as ed25519, verify, createPublicKey } from 'node:crypto'
import { sh, must, until, tmp, nautra, sha, at } from '../lib/tools.mjs'
import { container, network } from '../host/containers.mjs'

// Image (removed after the runs of this repo): docker pull ghcr.io/sigstore/cosign/cosign:v2.6.1
const cosignImage = 'ghcr.io/sigstore/cosign/cosign:v2.6.1'
// The launcher is host/launch, Almide built for this machine; these are its exit codes.
const EXIT = { unsigned: 10, unknown_signer: 11, revoked: 12, other_image: 13, revocations_unreadable: 15 }

const teastia = at('../../Aid-On/teastia/teastia')
export default async c => {
  const dir = tmp(c, '109')
  const net = network(c, 'atlas-109')
  const reg = container(c, 'atlas-registry-109', ['-m', '128m', '--network', net, '--network-alias', 'atlas-registry.local', '-p', '127.0.0.1::5000'], 'registry:2')
  const host = `localhost:${reg.port(5000)}`, app = `${host}/atlas/aggregate`
  await until(async () => (await fetch(`http://${host}/v2/`)).ok)
  const MANIFEST = 'application/vnd.oci.image.manifest.v1+json', manifests = `http://${host}/v2/atlas/aggregate/manifests`
  const manifest = async ref => { const r = await fetch(`${manifests}/${ref}`, { headers: { Accept: MANIFEST } }); if (!r.ok) throw new Error(`${ref}: ${r.status}`); return Buffer.from(await r.arrayBuffer()) }
  const retag = async (ref, raw) => { const r = await fetch(`${manifests}/${ref}`, { method: 'PUT', headers: { 'Content-Type': MANIFEST }, body: raw }); if (r.status !== 201) throw new Error(`${ref}: ${r.status}`) }
  const env = { ...process.env, NAUTRA_HOME: `${dir}/home` }

  // Keys made here and thrown away with the directory.
  const key = () => generateKeyPairSync('ed25519'), pem = k => k.publicKey.export({ type: 'spki', format: 'pem' })
  const [release, stranger, admin] = [key(), key(), key()]

  // The launcher's own Ed25519 against Node's (OpenSSL): right ones, and the same with one bit changed.
  const cases = Array.from({ length: 60 }, (_, i) => {
    const k = key(), message = randomBytes(i * 7), signature = ed25519(null, message, k.privateKey), raw = k.publicKey.export({ type: 'spki', format: 'der' }).subarray(-32), part = [null, raw, message, signature][i % 4]
    if (part?.length) part[(i * 31) % part.length] ^= 1 << (i % 8)
    let right = false; try { right = verify(null, message, createPublicKey({ key: Buffer.concat([Buffer.from('302a300506032b6570032100', 'hex'), raw]), type: 'spki', format: 'der' }), signature) } catch {}
    return { line: JSON.stringify({ key: raw.toString('base64'), message: message.toString('base64'), signature: signature.toString('base64') }), right }
  })
  c.equal('Almide で書いた Ed25519 の検証が、OpenSSL と 60 件すべて一致する', sh('build/launch', ['--verify'], { input: cases.map(x => x.line).join('\n') }).text.trim().split('\n'), cases.map(x => String(x.right)))
  c.ok('その 60 件には、正しい署名と壊した署名の両方がある', cases.filter(x => x.right).length >= 15 && cases.filter(x => !x.right).length >= 40, cases.filter(x => x.right).length)

  // Four versions of one program, each with a digest of its own.
  const digests = {}
  for (const [v, window] of [['v1', 60], ['v2', 30], ['v3', 20], ['v4', 10], ['v5', 15]]) {
    mkdirSync(`${dir}/${v}`); cpSync(at('build/iot_aggregate.wasm'), `${dir}/${v}/app.wasm`)
    writeFileSync(`${dir}/${v}/Nautrafile`, `wasm = "app.wasm"\ndescription = "aggregate ${v}"\n\n[run.env]\nWINDOW = "${window}"\n`)
    must(nautra, ['build', '-t', `${app}:${v}`, `${dir}/${v}`], { env }); must(nautra, ['push', `${app}:${v}`], { env })
    digests[v] = 'sha256:' + sha(await manifest(v))
  }
  c.equal('版ごとにダイジェストが違う', new Set(Object.values(digests)).size, 5)

  // What Teastia says about the source, as it says it, bound to the digest by the signature.
  let review = { tool: '(なし)', overall: '(なし)', stops: 0, report_sha256: sha('') }
  if (existsSync(teastia)) {
    mkdirSync(`${dir}/src`); cpSync(at('kernels/iot_aggregate.almd'), `${dir}/src/iot_aggregate.almd`)
    const r = must(teastia, ['verdict', `${dir}/src`, '--date', '2026-12-27']), v = JSON.parse(r.text)
    review = { tool: v.generated_by, overall: v.overall, stops: v.stops.filter(s => s.verdict === '該当').length, report_sha256: sha(r.out) }
  } else c.substitute('Teastia の審査結果の代わりに空の審査票を使った（teastia が手元にない）')
  c.measure('Teastia の判定（署名に含めた）', `${review.overall}、STOP 該当 ${review.stops} 件`)
  // Signing is cosign's, with those keys; the launcher only ever verifies.
  mkdirSync(`${dir}/keys`)
  const remote = v => `atlas-registry.local:5000/atlas/aggregate@${digests[v]}`
  const cosign = (...args) => sh('docker', ['run', '--rm', '--name', 'atlas-cosign-109', '--user', '0', '--network', net, '-e', 'COSIGN_PASSWORD=atlas', '-v', `${dir}/keys:/keys`, '-w', '/keys', cosignImage, ...args])
  const works = r => { if (r.code) throw new Error(`cosign: ${r.err}`); return r }
  for (const [name, k] of Object.entries({ release })) {
    writeFileSync(`${dir}/keys/${name}.pem`, k.privateKey.export({ type: 'pkcs8', format: 'pem' })); writeFileSync(`${dir}/keys/${name}.pub`, pem(k))
    works(cosign('import-key-pair', '--key', `${name}.pem`, '--output-key-prefix', `${name}-cosign`))
  }
  const notes = v => Object.entries({ version: v, ...Object.fromEntries(Object.entries(review).map(([k, x]) => [`review.${k}`, x])) }).flatMap(([k, x]) => ['-a', `${k}=${x}`])
  // v1 the short way. The others as with a key kept elsewhere: cosign writes the
  // payload, the key signs it, cosign attaches it. (cosign 2.6.1 signs with
  // Ed25519ph and verifies Ed25519 only, so it does not accept its own v1.)
  works(cosign('sign', '--yes', '--key', 'release-cosign.key', '--tlog-upload=false', '--allow-http-registry', ...notes('v1'), remote('v1')))
  const approve = (v, k = release) => {
    const payload = works(cosign('generate', '--allow-http-registry', ...notes(v), remote(v))).out
    writeFileSync(`${dir}/keys/payload`, payload); writeFileSync(`${dir}/keys/signature`, ed25519(null, payload, k.privateKey).toString('base64'))
    works(cosign('attach', 'signature', '--payload', 'payload', '--signature', 'signature', '--allow-http-registry', remote(v)))
  }
  approve('v2'); approve('v4', stranger)
  const sigTag = v => digests[v].replace(':', '-') + '.sig'
  await retag(sigTag('v5'), await manifest(sigTag('v2'))) // v2's approval, hung on v5

  const trust = `${dir}/trust.json`, revoked = `${dir}/revoked.json`
  writeFileSync(trust, JSON.stringify({ signers: { release: pem(release) }, administrator: pem(admin), review: true }))
  const revoke = (digests, k = admin) => { const list = JSON.stringify({ digests }); writeFileSync(revoked, JSON.stringify({ list, signature: ed25519(null, Buffer.from(list), k.privateKey).toString('base64') })) }
  const input = '1 1 0 1000\n1 2 40 3000\n'
  const windows = s => { try { return JSON.parse(s).windows.map(w => [w.window_start, w.mean_milli, w.count]) } catch { return s } }
  const launch = v => {
    const r = sh('build/launch', ['--trust', trust, '--revoked', revoked, '--nautra', nautra, `${app}:${v}`, '-i'], { env, input })
    return { code: r.code, out: windows(r.text), said: JSON.parse(r.err.split('\n')[0]) }
  }
  const refused = (what, r, why) => c.ok(what, r.code === EXIT[why] && r.said.verdict === why && r.out === '', { code: r.code, ...r.said })

  revoke({})
  c.equal('失効の前は v1 も起動する', launch('v1').out, [[0, 2000, 2]])
  revoke({ [digests.v1]: '集計窓の誤り' })
  const good = launch('v2')
  c.equal('承認済みの版は起動する', [good.code, good.said.verdict, good.said.signer, good.said.digest, good.out], [0, 'approved', 'release', digests.v2, [[0, 1000, 1], [30, 3000, 1]]])
  c.equal('審査結果が起動した版のダイジェストに結びついている', Object.fromEntries(Object.keys(review).map(k => [k, good.said.notes[`review.${k}`]])), Object.fromEntries(Object.entries(review).map(([k, x]) => [k, String(x)])))
  refused('署名のない版は拒否', launch('v3'), 'unsigned')
  const other = launch('v4')
  refused('別の署名者の版は拒否', other, 'unknown_signer')
  const old = launch('v1')
  refused('失効した旧版は拒否', old, 'revoked')
  c.equal('3 つの拒否は互いに区別できる', new Set([EXIT.unsigned, other.code, old.code]).size, 3)
  refused('ほかの版の署名を付け替えたものは拒否', launch('v5'), 'other_image')

  // cosign's own verification draws the same line.
  const cs = Object.fromEntries(['v2', 'v3', 'v4', 'v5'].map(v => [v, cosign('verify', '--key', 'release.pub', '--insecure-ignore-tlog=true', '--allow-http-registry', remote(v))]))
  c.equal('cosign の検証も同じ結論（v2 だけ通る）', Object.values(cs).map(r => r.code === 0), [true, false, false, false])
  c.env.cosign_refusals = Object.fromEntries(['v3', 'v4', 'v5'].map(v => [v, cs[v].err.trim().split('\n').at(-1).slice(0, 200)]))

  // Moving a tag moves nothing that was approved, and a list nobody vouches for stops the launch.
  await retag('v2', await manifest('v3'))
  refused('タグ v2 を署名のない版に付け替えると拒否', launch('v2'), 'unsigned')
  await retag('v2', await manifest(digests.v2))
  c.equal('タグを戻せば同じダイジェストが起動する', launch('v2').said.digest, digests.v2)
  revoke({}, stranger)
  refused('失効一覧の署名が違えば、何も起動しない', launch('v2'), 'revocations_unreadable')
  c.env.nautra = sh(nautra, ['version']).text.trim()
}
