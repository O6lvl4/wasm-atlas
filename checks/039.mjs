import { android, missing } from '../apps/android/device.mjs'
export default async c => {
  const d = await android(c); if (!d) return c.block(missing)
  if (!process.env.ATLAS_ANDROID) c.substitute('Android 端末の代わりにエミュレーター（Android TV のイメージ）')
  // The control first would spoil "first start", so it comes last.
  await d.offline(true)
  await d.open('facility.html')
  const r = await d.when(r => r.find(x => x.kind === 'facility' || x.kind === 'error'))
  c.equal('通信が切れている', [r.outside, r.online], ['unreachable', false])
  // By hand. At Sapporo's latitude 0.0120° of longitude (974 m) is nearer than 0.0100° of latitude (1112 m).
  c.equal('最寄りの設備名', r.rows?.map(x => [x.point, x.name]), [['札幌駅', '札幌・大通AED'], ['東京駅', '東京・丸の内AED'], ['那覇・旭橋', '那覇・県庁前AED']])
  c.equal('画面の表示', r.shown, r.rows?.map(x => [x.point, x.name]))
  const flat = (y1, x1, y2, x2) => Math.hypot((y2 - y1) * 111195, (x2 - x1) * 111195 * Math.cos(y1 * Math.PI / 180)), want = [flat(43.0687, 141.3508, 43.0687, 141.3628), flat(35.6812, 139.7671, 35.6812, 139.7649), flat(26.2124, 127.6809, 26.2124, 127.6790)]
  c.ok('距離が平面の近似と 1 m 以内', r.rows?.every((x, i) => Math.abs(x.metres - want[i]) < 1), r.rows?.map((x, i) => [x.metres, want[i]]))
  await d.offline(false)
  await d.open('facility.html')
  c.equal('通信を戻すと外に届く（切断の確認が効いている）', (await d.when(r => r.find(x => x.kind === 'facility'))).outside, 'reached')
}
