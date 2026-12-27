#!/usr/bin/env bash
# Every module the checks use, into build/. Tools: almide, cargo, wasm-tools.
# With names, only those kernels: scripts/build.sh graphics signal
set -euo pipefail
cd "$(dirname "$0")/.."
mkdir -p build
export PATH="$HOME/.cargo/bin:$PATH"
newer() { [ ! -e "$2" ] || [ "$1" -nt "$2" ]; }
bad=0
kernel() {
  local f=$1 n; n=$(basename "$f" .almd)
  newer "$f" "build/$n.wasm" || return 0
  if grep -q '^effect fn main' "$f" && ! grep -q '^// host: js' "$f"; then almide build "$f" --target wasm -o "build/$n.wasm"
  else almide build "$f" --target wasm --host js -o "build/$n.wasm"; fi || { echo "kernel $n does not build" >&2; bad=1; }
}
if [ $# -gt 0 ]; then for n in "$@"; do kernel "kernels/$n.almd"; done; exit $bad; fi
for f in kernels/*.almd; do kernel "$f"; done
if newer native/simd/src/lib.rs build/simd.wasm; then
  RUSTC="$(rustup which --toolchain stable rustc)" RUSTFLAGS="-C target-feature=+simd128" \
    "$(rustup which --toolchain stable cargo)" build -q --release --target wasm32-unknown-unknown --manifest-path native/simd/Cargo.toml --target-dir build/cargo
  cp build/cargo/wasm32-unknown-unknown/release/simd.wasm build/simd.wasm
fi
newer native/tiles.wat build/tiles.wasm && wasm-tools parse native/tiles.wat -o build/tiles.wasm
for part in scripts/build.d/*.sh; do [ -e "$part" ] && { bash "$part" || bad=1; }; done
exit $bad
