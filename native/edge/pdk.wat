;; What Almide 0.71.3 cannot import of Extism's guest ABI: the two functions that carry a byte
;; as an i32. Every integer type crosses an @extern(wasm) signature as an i64, and Extism's host
;; refuses that at link time. The seven others used here are i64 and are imported in
;; kernels/edge/src/extism.almd.
(module
  (import "extism:host/env" "load_u8" (func $load (param i64) (result i32)))
  (import "extism:host/env" "store_u8" (func $store (param i64 i32)))
  (func (export "load_u8") (param i64) (result i64) (i64.extend_i32_u (call $load (local.get 0))))
  (func (export "store_u8") (param i64 i64) (call $store (local.get 0) (i32.wrap_i64 (local.get 1)))))
