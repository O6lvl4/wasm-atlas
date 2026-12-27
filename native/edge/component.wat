;; What Almide 0.71.3 cannot emit of the component model's canonical ABI. `--component` builds
;; for WASI only, not for a world of one's own, and in a core module:
;;   - every integer type crosses an export as an i64, and the ABI's sizes are i32;
;;   - a fn that takes a Region may not return one (E119), and `func(string) -> …` does both;
;;   - a program is not shown the address of a Region, and a list holds addresses.
;; EXPORT is replaced by scripts/build.d/edge.sh with the interface function's name, e.g.
;; atlas:doc/checker@0.1.0#check. The layout of the results is kernels/edge/src/component.almd.
(module
  (import "kernel" "main" (func $init))
  (import "kernel" "realloc" (func $realloc (param i64 i64 i64) (result i32)))
  (import "kernel" "call" (func $call (param i64) (result i32)))
  (func (export "_initialize") (call $init))
  (func (export "cabi_realloc") (param $old i32) (param $old_size i32) (param $align i32) (param $size i32) (result i32)
    (call $realloc (i64.extend_i32_u (local.get $old)) (i64.extend_i32_u (local.get $old_size)) (i64.extend_i32_u (local.get $size))))
  (func (export "EXPORT") (param $text i32) (param $n i32) (result i32) (call $call (i64.extend_i32_u (local.get $n))))
  (func (export "address") (param $p i32) (param i32) (result i64) (i64.extend_i32_u (local.get $p)))
  ;; The kernel's two WASI imports, used only by a panic, end here: the component asks for nothing.
  (func (export "fd_write") (param i32 i32 i32 i32) (result i32) (i32.const 8))
  (func (export "proc_exit") (param i32) unreachable))
