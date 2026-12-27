// One arm64 Linux image, run by Nautra on this Mac and by Linux itself in Docker's arm64 VM.
import { at, must, nautra, sh } from '../lib/tools.mjs'
export const python = 'mirror.gcr.io/library/python@sha256:8ecf205d1da0963036b80808e1d91b2a92c6eb305ecf9e663b5b4934e33d0f1f'
const env = { ...process.env, NAUTRA_HOME: at('.tools/nautra-home') }
export function ready(c) {
  if (sh(nautra, ['inspect', python], { env }).code) sh(nautra, ['pull', python], { env, timeout: 600000 })
  must(nautra, ['run', '--linux', python, 'true'], { env, timeout: 600000 })
  const kernel = must('docker', ['run', '--rm', python, 'uname', '-srm']).text.trim()
  c.env.nautra = must(nautra, ['version']).text.trim()
  c.measure('比較相手の arm64 Linux', `${kernel}（この Mac の Apple シリコン上の Docker Desktop の VM。CPU の命令は翻訳なしで実行）`)
  return kernel
}
export const underNautra = (args, { input = '', warm = false, dir } = {}) =>
  sh(nautra, ['run', '-i', '--linux', ...(warm ? ['--warm'] : []), ...(dir ? ['-v', `${dir}:/work:ro`] : []), python, ...args], { env, input })
export const underLinux = (args, { input = '', dir } = {}) =>
  sh('docker', ['run', '--rm', '-i', '--network', 'none', ...(dir ? ['-v', `${dir}:/work:ro`] : []), python, ...args], { input })
