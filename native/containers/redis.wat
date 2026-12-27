;; Spin's export fermyon:spin/inbound-redis around kernels/containers/convert/src/convert.almd, joined to it by wasm-merge.
;; WAT and not Almide: Almide 0.71 passes every integer of an export as an i64 where the component ABI wants i32,
;; and does not show a program its addresses. Nothing is decided here.
(module
  (import "kernel" "memory" (memory 1))
  (import "kernel" "main" (func $init))
  (import "kernel" "input" (func $input (param i64) (result i32)))
  (import "kernel" "handle" (func $handle (param i64) (result i64)))
  (func (export "_initialize") (call $init))
  (func (export "cabi_realloc") (param i32 i32 i32 i32) (result i32)
    (if (local.get 0) (then unreachable))
    (call $input (i64.extend_i32_u (local.get 3))))
  ;; result<_, error>: which case in the first byte, then the enum, where 1 is `error`.
  (func (export "fermyon:spin/inbound-redis#handle-message") (param $p i32) (param $n i32) (result i32) (local $bad i32) (local $at i32)
    (local.set $bad (i32.wrap_i64 (call $handle (i64.extend_i32_u (local.get $n)))))
    (local.set $at (call $input (i64.const 2)))
    (i32.store8 (local.get $at) (local.get $bad))
    (i32.store8 offset=1 (local.get $at) (local.get $bad))
    (local.get $at)))
