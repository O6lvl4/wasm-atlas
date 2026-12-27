import { ros } from '../ros/run.mjs'
export default async c => {
  const { bag, runs: [a, b] } = ros(c, 84)
  c.equal('rosbag2 の記録に LaserScan が 100 フレーム', bag.topics, [['/scan', 'sensor_msgs/msg/LaserScan', 100]])
  c.equal('1 回目も 2 回目も 100 フレームすべてに指令が出た', [a?.length, b?.length], [100, 100])
  const stamps = Array.from({ length: 100 }, (_, i) => 1000e9 + i * 5e7)
  c.equal('指令はフレームの時刻と順番どおり', [a.map(f => f[0]), b.map(f => f[0])].map(s => JSON.stringify(s) === JSON.stringify(stamps)), [true, true])
  const differ = a.flatMap((f, i) => Object.is(f[1], b[i][1]) && f[3] === b[i][3] ? [] : [i])
  c.equal('各フレームの速度指令がすべて一致（ビット単位。違ったフレームの番号）', differ, [])
  const speeds = a.map(f => f[1])
  c.ok('記録には、進む・減速する・止まる場面がすべてある', speeds.some(v => v === 0.5) && speeds.some(v => v > 0 && v < 0.5) && speeds.some(v => v === 0), { kinds: new Set(speeds).size })
  c.measure('記録の形式', `${bag.storage}、${bag.messages} メッセージ（5 % のビームは NaN、雑音 1 cm）`)
  c.measure('指令の種類', `${new Set(speeds).size} 通り、停止 ${speeds.filter(v => v === 0).length} フレーム`)
}
