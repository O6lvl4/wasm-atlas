import { ros } from '../ros/run.mjs'
export default async c => {
  const got = ros(c, 82)
  // The ranges travel as float32, so 0.8 comes back as the nearest float32.
  const is = (what, key, want) => c.ok(what, Number(got[key]) === Math.fround(want), got[key])
  is('側面 0.2 m（±90°）、正面 0.8 m（5°）、正面 0° が NaN → 0.8 m', 'condition', 0.8)
  is('0〜360° で数える LiDAR でも同じ（正面 −5° は 355°）', 'full_circle', 0.8)
  is('15° の 0.9 m は数え、±16° の 0.3 m は数えない', 'edge_15_in_16_out', 0.9)
  is('0・−inf・測定範囲の外・+inf を飛ばして 1.5 m', 'other_invalid', 1.5)
  c.equal('正面に何もなければ inf（側面の 0.2 m は返さない）', got.nothing_there, 'inf')
  c.equal('正面がすべて無効なら nan（わからない）', got.front_blind, 'nan')
}
