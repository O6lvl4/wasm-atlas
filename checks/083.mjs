import { ros } from '../ros/run.mjs'
export default async c => {
  const { distances, cmd_vel, decisions, robot } = ros(c, 83)
  c.equal('LaserScan 1 つに Twist 1 つ', cmd_vel.length, distances.length)
  c.equal('指令の順番はスキャンの順番', decisions.map(d => d[0]), distances.map((_, i) => (i + 1) * 1e8))
  const i = distances.indexOf(0.4)
  c.ok('0.6 m では前進（速度が正）', distances.slice(0, i).every(d => d === 0.6) && cmd_vel.slice(0, i).every(v => v > 0), cmd_vel.slice(0, i))
  c.equal('0.4 m に変わった次の指令で前進速度が 0', cmd_vel[i], 0)
  c.equal('0.4 m の間は 0 のまま', cmd_vel.slice(i, i + 5), [0, 0, 0, 0, 0])
  c.ok('仮想ロボットが止まる（速度 0、位置が変わらない）', robot.slice(i, i + 5).every(r => r[0] === 0) && robot[i][1] === robot[i + 4][1], robot.slice(i - 1, i + 5))
  c.ok('0.6 m に戻ると、また進む', cmd_vel.slice(i + 5).every(v => v > 0) && robot.at(-1)[1] > robot[i][1], cmd_vel.slice(i + 5))
  c.measure('停止線', '0.5 m（kernels/brake_old.almd）')
}
