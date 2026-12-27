// OCI image archives made here, without an image builder.
import { createHash } from 'node:crypto'
import { writeFileSync } from 'node:fs'
const sha = b => createHash('sha256').update(b).digest('hex')
const json = v => Buffer.from(JSON.stringify(v))
function tarFile(name, body) {
  const h = Buffer.alloc(512)
  h.write(name, 0); h.write('0000644\0', 100); h.write('0000000\0', 108); h.write('0000000\0', 116)
  h.write(body.length.toString(8).padStart(11, '0') + '\0', 124); h.write('00000000000\0', 136); h.write('        ', 148)
  h.write('0', 156); h.write('ustar\0' + '00', 257)
  h.write(h.reduce((a, b) => a + b, 0).toString(8).padStart(6, '0') + '\0 ', 148)
  return Buffer.concat([h, body, Buffer.alloc((512 - body.length % 512) % 512)])
}
// An image whose one layer is the .wasm itself, not a tar of a file system.
function parts({ name, wasm }) {
  const digest = 'sha256:' + sha(wasm)
  const config = json({ created: '1970-01-01T00:00:00Z', architecture: 'wasm', os: 'wasip1', config: { Entrypoint: [name], Labels: { layer: digest } },
    // containerd counts only file-system layers here, and there is none.
    rootfs: { type: 'layers', diff_ids: [] } })
  const layer = { mediaType: 'application/wasm', digest, size: wasm.length, annotations: { 'org.opencontainers.image.title': name } }
  const manifest = json({ schemaVersion: 2, mediaType: 'application/vnd.oci.image.manifest.v1+json',
    config: { mediaType: 'application/vnd.oci.image.config.v1+json', digest: 'sha256:' + sha(config), size: config.length }, layers: [layer] })
  return { config, manifest, wasm, layer, digest: 'sha256:' + sha(manifest) }
}
// Written as an archive for `ctr images import`.
export function wasmImage(file, { ref, name, wasm }) {
  const { config, manifest, layer, digest } = parts({ name, wasm })
  const index = json({ schemaVersion: 2, mediaType: 'application/vnd.oci.image.index.v1+json', manifests: [{
    mediaType: 'application/vnd.oci.image.manifest.v1+json', digest, size: manifest.length,
    platform: { architecture: 'wasm', os: 'wasip1' }, annotations: { 'io.containerd.image.name': ref, 'org.opencontainers.image.ref.name': ref } }] })
  const files = [['oci-layout', json({ imageLayoutVersion: '1.0.0' })], ['index.json', index], ...[config, manifest, wasm].map(b => ['blobs/sha256/' + sha(b), b])]
  writeFileSync(file, Buffer.concat([...files.map(([n, b]) => tarFile(n, b)), Buffer.alloc(1024)]))
  return { digest, layers: [layer] }
}
// Sent to a registry with the OCI distribution API; answers the manifest's digest.
export async function push(registry, repo, tag, image) {
  const { config, manifest, wasm, digest } = parts(image)
  const ok = async (r, what) => { if (!r.ok) throw new Error(`${what}: ${r.status} ${await r.text()}`); return r }
  for (const blob of [config, wasm]) {
    const r = await ok(await fetch(`${registry}/v2/${repo}/blobs/uploads/`, { method: 'POST' }), 'upload')
    const to = new URL(r.headers.get('location'), registry); to.searchParams.set('digest', 'sha256:' + sha(blob))
    await ok(await fetch(to, { method: 'PUT', body: blob, headers: { 'content-type': 'application/octet-stream' } }), 'blob')
  }
  await ok(await fetch(`${registry}/v2/${repo}/manifests/${tag}`, { method: 'PUT', body: manifest, headers: { 'content-type': 'application/vnd.oci.image.manifest.v1+json' } }), 'manifest')
  return digest
}
if (process.argv[1]?.endsWith('infra/oci.mjs')) {
  const { readFileSync } = await import('node:fs')
  const [, , wasm, ref, name, out] = process.argv
  console.log(JSON.stringify(wasmImage(out, { ref, name, wasm: readFileSync(wasm) })))
}
