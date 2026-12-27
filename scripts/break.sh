#!/usr/bin/env bash
# Breaks one line of a kernel at a time and expects the named check to fail.
# Works on the real files and puts them back, so do not run it beside other work on the same kernels.
set -uo pipefail
cd "$(dirname "$0")/.."
bad=0
only="${1:-}"
try() { # skip others when one check number is given
  [ -z "$only" ] || [ "$only" = "$2" ] || return 0
  local f="kernels/$1.almd"; cp "$f" "/tmp/atlas-$1.almd"
  python3 -I - "$f" "$3" "$4" <<'P' || { echo "?? $1: text not found: $3"; bad=1; return; }
import sys
f,a,b=sys.argv[1:]; s=open(f).read()
if s.count(a)<1: sys.exit(1)
open(f,'w').write(s.replace(a,b,1))
P
  touch "$f"
  if almide build "$f" --target wasm --host js -o "build/$1.wasm" >/dev/null 2>&1; then
    cp "evidence/$(printf %03d "$2").json" /tmp/atlas-evidence.json
    if node scripts/atlas.mjs run "$2" >/dev/null 2>&1; then echo "NOT CAUGHT  $2  $3 → $4"; bad=1; else echo "caught      $2  $3 → $4"; fi
    cp /tmp/atlas-evidence.json "evidence/$(printf %03d "$2").json"
  else echo "?? $1 does not build: $4"; bad=1; fi
  cp "/tmp/atlas-$1.almd" "$f"; touch "$f"; bash scripts/build.sh "$1" >/dev/null 2>&1
}
try graphics 7 '(sum + n / 2) / n)' '(sum + n / 2) / n + 2)'
try graphics 8 '(x - cx) * zoom' '(x - cx) * zoom + 4.0'
try graphics 11 'let oab = owns(ax, ay, bx, by)' 'let oab = true'
try graphics 13 'turn * 2.0 * math.pi()' 'turn * 1.98 * math.pi()'
try graphics 14 'float.max(d1, d2) * scale' 'float.max(d1, d2) * 0.05'
try graphics 15 'px in int.max(x, 0)' 'px in int.max(x + 1, 0)'
try inference 16 '?? 0))' '?? 0) * -1.0)'
try inference 20 'if not r.allowed' 'if false'
try signal 21 '* by)' '* by * by)'
try signal 22 'let tr = br * c - bi * s' 'let tr = br * c + bi * s'
try signal 23 '(r.read + i) % r.size' '(r.read + i + 1) % r.size'
try signal 25 'gx) + int.abs(gy) >= limit' 'gx) >= limit'
try tables 26 'tax: net / 10' 'tax: net / 8'
try tables 27 '?? 0) } else ()' '?? 1) + 1 } else ()'
try tables 28 'if v > hi then { hi = v }' 'if v > hi and v < 1.0 then { hi = v }'
try tables 29 'list.contains(b, x)))' 'true))'
try runs 88 'ms >= limit' 'ms > limit'
try runs 87 'r.state}\t${r.ms}' 'r.state}'
try runs 89 '/ float.from(n), n: n' '/ float.from(n + 1), n: n'
try runs 90 '* 100.0' '* 90.0'
try inference 18 'x - top) / total' 'top - x) / total'
try xr 47 'if t < near' 'if t > near or near > 1000.0'
try xr 48 'list.is_empty(room.placed)' 'true'
try xr 49 'math.sqrt(dot(d, d))' 'math.sqrt(dot(d, d)) * 1.1'
try xr 50 'gap >= 0.035' 'gap >= 0.35'
exit $bad
