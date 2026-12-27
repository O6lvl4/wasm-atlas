import { android, missing } from '../apps/android/device.mjs'
export default async c => {
  const d = await android(c); if (!d) return c.block(missing)
  await d.open('shelf.html')
  c.ok('WebView の版を記録', /^Android WebView \d+\.\d+/.test(c.env.webview), c.env.webview)
  const states = () => d.reports().filter(r => r.kind === 'focus')
  await d.when(() => states().length)
  let n = states().length
  const press = async code => { d.key(code); n++; await d.when(() => states().length >= n, 15000); return states()[n - 1] }
  // The shelves by hand: 8, 5, 7 and 3 cards. Walk each to its end and back with the remote's keys only.
  const shelves = [8, 5, 7, 3], want = shelves.flatMap((k, r) => Array.from({ length: k }, (_, i) => `棚${r + 1} 動画${i + 1}`)), seen = new Map(), hidden = []
  const see = s => { seen.set(s.card, (seen.get(s.card) ?? 0) + 1); if (!s.visible) hidden.push(s.card); return s }
  see(states()[0])
  let kept = 0, opened = 0, wrong = []
  for (const [r, k] of shelves.entries()) {
    if (r) { see(await press('DPAD_DOWN')) }
    for (let i = 1; i < k; i++) see(await press('DPAD_RIGHT'))
    // From the last card of every shelf: into the detail and back.
    const before = states().at(-1), open = await press('DPAD_CENTER'), after = await press('BACK')
    if (open.at.open && open.detail === before.card) opened++; else wrong.push(open)
    if (after.card === before.card && !after.at.open && after.detail === null) kept++; else wrong.push({ before, after })
    for (let i = 1; i < k; i++) await press('DPAD_LEFT')
  }
  c.equal('リモコンのキーだけで全カードに移動', want.filter(x => !seen.has(x)), [])
  c.equal('選んだカードが画面からはみ出た回数', hidden, [])
  c.ok('詳細が 4 回とも選んだカードのもの', opened === 4, wrong)
  c.ok('詳細から戻ると元の選択', kept === 4, wrong)
  c.measure('押したキー', n)
  if (!d.real) c.substitute('Android TV の実機とリモコンの代わりに、Android TV 16 のエミュレーターと adb の方向キー')
}
