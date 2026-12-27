// The images the checks build themselves, made when one is missing. They can be deleted at any time:
//   docker rmi atlas-node:1 atlas-echo:1 kindest/node@sha256:099e049362a1526b2db71494e1947aae99bd16290d7c895f2b7ea312e3cbfaed
// atlas-node:1 is about 1.7 GB on disk with the kind node it starts from; atlas-echo:1 is 4 MB on alpine:3.
import { must, sh } from '../lib/tools.mjs'
const how = {
  'atlas-node:1': ['infra/node'],
  'atlas-echo:1': ['--provenance=false', '-f', 'infra/echo/Dockerfile', 'build'],
}
export function image(ref) {
  // The small one is always built again, so that it holds the present build/echoargs.wasm.
  if (ref !== 'atlas-echo:1' && sh('docker', ['image', 'inspect', ref]).code === 0) return
  must('docker', ['build', '-q', '-t', ref, ...how[ref]], { timeout: 900000 })
}
