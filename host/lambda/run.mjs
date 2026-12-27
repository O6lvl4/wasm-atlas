// Function containers from AWS's own Lambda base image, whose entry point is the
// Runtime Interface Emulator, and the endpoint in front of them.
import { at, sh, must } from '../../lib/tools.mjs'
import { container } from '../containers.mjs'
export const image = 'public.ecr.aws/lambda/provided:al2023'
export const lambda = (c, name, handler, net) => container(c, name, ['-m', '256m', ...(net ? ['--network', net] : []), '-p', '127.0.0.1::8080',
  '-v', `${at('host/lambda/bootstrap')}:/var/runtime/bootstrap:ro`, '-v', `${at('build/lambda_fn.wasm')}:/var/task/function.wasm:ro`, '-v', `${at('.tools/wasmtime-v52.0.1-aarch64-linux/wasmtime')}:/opt/wasmtime:ro`], image, [handler])
export const endpoint = (c, name, options, port, functions, upstream) => container(c, name, ['-m', '200m', '--init', ...options, '-v', `${at('host')}:/atlas/host:ro`], 'node:24', ['node', '/atlas/host/lambda/endpoint.mjs', String(port), JSON.stringify(functions), ...(upstream ? [upstream] : [])])
// The same module on this machine, without Lambda around it.
export const local = (wasmtime, handler, event) => sh(wasmtime, ['run', '-S', 'http', 'build/lambda_fn.wasm', handler], { input: event })
// AWS's JSON protocol, with a signature of the right shape and no real account.
export async function aws(endpoint, service, target, body, version = '1.0') {
  const r = await fetch(endpoint, { method: 'POST', body: JSON.stringify(body), headers: { 'X-Amz-Target': target, 'Content-Type': `application/x-amz-json-${version}`, 'X-Amz-Date': '20260101T000000Z',
    Authorization: `AWS4-HMAC-SHA256 Credential=atlas/20260101/us-east-1/${service}/aws4_request, SignedHeaders=host, Signature=0` } })
  const text = await r.text(); if (!r.ok) throw new Error(`${target}: ${r.status} ${text.slice(0, 500)}`)
  return text ? JSON.parse(text) : {}
}
