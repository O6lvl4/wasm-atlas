// The one way a page talks to whatever app holds it: iOS, macOS, WebKitGTK, Android, WebView2, or none.
export function report(kind, data = {}) {
  const m = { kind, ...data }, text = JSON.stringify(m);
  (window.reports = window.reports ?? []).push(m)
  window.webkit?.messageHandlers?.atlas?.postMessage(text)
  window.AtlasHost?.report(text)
  window.chrome?.webview?.postMessage(text)
  // On a TV the page is opened from the machine that keeps the record (scripts/devices.mjs).
  const q = new URLSearchParams(location.search)
  if (q.has('record')) fetch(`/report?item=${q.get('item')}&name=${encodeURIComponent(q.get('record'))}`, { method: 'POST', body: text })
}
addEventListener('error', e => report('error', { why: String(e.message) }))
addEventListener('unhandledrejection', e => report('error', { why: String(e.reason?.stack ?? e.reason) }))
export const get = async (path, as = 'text') => (await fetch(new URL(path, import.meta.url)))[as]()
export const engine = navigator.userAgent
// What the device says it is. Only a TV app is told its model; a browser page has the user agent.
export function device() {
  try { const d = JSON.parse((window.webOSSystem ?? window.PalmSystem).deviceInfo); return { model: d.modelName, os: `webOS ${d.platformVersion}` } } catch {}
  try { return { model: webapis.productinfo.getRealModel(), os: `Tizen ${tizen.systeminfo.getCapability('http://tizen.org/feature/platform.version')}` } } catch {}
  return { model: null, os: (/(Tizen|Web0S|Android)[^;)]*/.exec(engine) ?? [null])[0] }
}
// A table on the page: rows of text as Wasm made them. Returns what the page then holds.
export function fill(table, rows) {
  while (table.rows.length) table.deleteRow(0)
  for (const cells of rows) { const r = table.insertRow(); for (const s of cells) r.insertCell().textContent = s }
  return [...table.rows].map(r => [...r.cells].map(c => c.textContent))
}
