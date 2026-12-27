import { serve } from '../lib/browser.mjs'
const s = await serve(+(process.argv[2] ?? 8110)); console.log(`http://127.0.0.1:${s.address().port}/web/item.html?id=7`)
