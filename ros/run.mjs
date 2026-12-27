// Runs one item's nodes in a container of the image devices.sh builds (atlas-ros:jazzy).
import { at, must, sh, tmp } from '../lib/tools.mjs'
export function ros(c, n) {
  const dir = tmp(c, `ros-${n}`), name = `atlas-ros-${n}`
  if (sh('docker', ['image', 'inspect', 'atlas-ros:jazzy']).code) throw new Error('run scripts/build.d/devices.sh first (Docker must be running)')
  sh('docker', ['rm', '-f', name])
  c.cleanup(() => sh('docker', ['rm', '-f', name]))
  const r = must('docker', ['run', '--rm', '--init', '--name', name, '--network', 'none', '--memory', '1g', '--shm-size', '256m',
    '-e', 'ROS_AUTOMATIC_DISCOVERY_RANGE=LOCALHOST', '-e', 'PYTHONDONTWRITEBYTECODE=1', '-e', 'ROS_LOG_DIR=/tmp/log',
    '-v', `${at('ros')}:/ros:ro`, '-v', `${at('build')}:/wasm:ro`, '-v', `${dir}:/out`, 'atlas-ros:jazzy', 'python3', '/ros/item.py', String(n)])
  c.env.ros = 'ROS 2 Jazzy（arm64 コンテナ）、ホストノードは rclpy + wasmtime-py'
  return JSON.parse(r.text.trim().split('\n').at(-1))
}
