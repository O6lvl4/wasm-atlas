import { item } from '../lib/browser.mjs'
export default async c => {
  const { r } = await item(c, 28); c.equal('10万点を 800 列に縮小', [r.points, r.columns], [100000, 800])
  c.equal('最大値が、ある列の最上段に残る', r.top_row, [r.expect_top]); c.equal('最小値が、ある列の最下段に残る', r.bottom_row, [r.expect_bottom])
}
