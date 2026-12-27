// What one check records. A check that never calls ok() has shown nothing and fails.
export class Check {
  constructor(item) { this.item = item; this.checks = []; this.measures = []; this.substitutes = []; this.env = {}; this.blocked = null; this.error = null; this.cleanups = [] }
  // One statement of the item's condition, with what was observed.
  ok(what, cond, detail) { this.checks.push({ what, ok: !!cond, detail }); return !!cond }
  equal(what, got, want) { const a = JSON.stringify(got), b = JSON.stringify(want); return this.ok(what, a === b, a === b ? got : { got, want }) }
  measure(what, value) { this.measures.push({ what, value }) }
  // The condition names a device or a service and something else stood in for it.
  substitute(what) { this.substitutes.push(what) }
  // Nothing here can stand in for what the condition names.
  block(what) { this.blocked = what }
  cleanup(f) { this.cleanups.push(f) }
  get status() {
    if (this.error || this.checks.some(c => !c.ok)) return 'failed'
    if (this.blocked) return this.checks.length ? 'partial' : 'blocked'
    if (!this.checks.length) return 'failed'
    return this.substitutes.length ? 'partial' : 'met'
  }
  result(ms) {
    return { id: this.item.id, name: this.item.name, status: this.status, condition: this.item.done, checks: this.checks, measures: this.measures,
      substitutes: this.substitutes, blocked: this.blocked, env: this.env, error: this.error, at: new Date().toISOString(), took_ms: ms }
  }
}
export const median = xs => { const s = [...xs].sort((a, b) => a - b), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2 }
export const ms = x => `${x.toFixed(2)} ms`
