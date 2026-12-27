import * as t from '/build/tables.js'
export default async ({ stage }) => {
  await t.init(); const items = [{ name: 'ケーブル', price: 1280, count: 2 }, { name: '基板', price: 3450, count: 1 }, { name: '抵抗', price: 15, count: 100 }]
  stage.innerHTML = '<table><tbody>' + items.map((i, k) => `<tr><td>${i.name}<td>${i.price}<td><input data-k="${k}" inputmode="numeric" value="${i.count}"><td id="l${k}">`).join('') + '</table><p>小計 <b id="net"></b> 税 <b id="tax"></b> 合計 <b id="total"></b></p>'
  const update = () => { const b = t.bill(items); b.lines.forEach((v, k) => document.getElementById('l' + k).textContent = v); for (const k of ['net', 'tax', 'total']) document.getElementById(k).textContent = b[k] }
  stage.addEventListener('input', e => { items[e.target.dataset.k].count = Math.max(0, parseInt(e.target.value) || 0); update() }); update(); return { ready: true }
}
