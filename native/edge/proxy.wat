;; What Almide 0.71.3 cannot emit of the Proxy-Wasm ABI 0.2.1: i32 numbers. Every integer type
;; (Int, Int32, UInt32, …) crosses an @extern(wasm) / @export(wasm) signature as an i64, so an
;; import with a number fails to link ("incompatible import type"), and an export that reads its
;; context id has the wrong type. Each function here calls its counterpart with the widths
;; changed, and nothing else. The filter is kernels/edge/src/envoy.almd, which exports the
;; other callbacks itself; wasm-merge joins the two around one memory.
(module
  (import "kernel" "on_memory_allocate" (func $alloc (param i64) (result i32)))
  (import "kernel" "on_request_headers" (func $request_headers (param i64) (result i32)))
  (import "kernel" "on_log" (func $on_log (param i64)))
  (import "kernel" "on_delete" (func $on_delete (param i64)))
  (import "env" "proxy_log" (func $log (param i32 i32 i32) (result i32)))
  (import "env" "proxy_get_header_map_value" (func $get_header (param i32 i32 i32 i32 i32) (result i32)))
  (import "env" "proxy_replace_header_map_value" (func $set_header (param i32 i32 i32 i32 i32) (result i32)))
  (import "env" "proxy_remove_header_map_value" (func $remove_header (param i32 i32 i32) (result i32)))
  (import "env" "proxy_get_buffer_bytes" (func $get_buffer (param i32 i32 i32 i32 i32) (result i32)))
  (import "env" "proxy_set_buffer_bytes" (func $set_buffer (param i32 i32 i32 i32 i32) (result i32)))
  (import "env" "proxy_send_local_response" (func $reply (param i32 i32 i32 i32 i32 i32 i32 i32) (result i32)))
  (import "env" "proxy_get_current_time_nanoseconds" (func $now (param i32) (result i32)))

  ;; the callbacks that read a number
  (func (export "proxy_on_memory_allocate") (param i32) (result i32) (call $alloc (i64.extend_i32_u (local.get 0))))
  (func (export "proxy_on_request_headers") (param i32 i32 i32) (result i32) (call $request_headers (i64.extend_i32_u (local.get 0))))
  (func (export "proxy_on_log") (param i32) (call $on_log (i64.extend_i32_u (local.get 0))))
  (func (export "proxy_on_delete") (param i32) (call $on_delete (i64.extend_i32_u (local.get 0))))

  ;; the host's functions. A Region is (address, length); `out` takes two u32 results, address then length
  (func (export "log") (param $level i64) (param $p i32) (param $n i32) (result i64)
    (i64.extend_i32_u (call $log (i32.wrap_i64 (local.get $level)) (local.get $p) (local.get $n))))
  (func (export "get_header") (param $kind i64) (param $k i32) (param $kn i32) (param $out i32) (param i32) (result i64)
    (i64.extend_i32_u (call $get_header (i32.wrap_i64 (local.get $kind)) (local.get $k) (local.get $kn) (local.get $out) (i32.add (local.get $out) (i32.const 4)))))
  (func (export "set_header") (param $kind i64) (param $k i32) (param $kn i32) (param $v i32) (param $vn i32) (result i64)
    (i64.extend_i32_u (call $set_header (i32.wrap_i64 (local.get $kind)) (local.get $k) (local.get $kn) (local.get $v) (local.get $vn))))
  (func (export "remove_header") (param $kind i64) (param $k i32) (param $kn i32) (result i64)
    (i64.extend_i32_u (call $remove_header (i32.wrap_i64 (local.get $kind)) (local.get $k) (local.get $kn))))
  (func (export "get_buffer") (param $kind i64) (param $max i64) (param $out i32) (param i32) (result i64)
    (i64.extend_i32_u (call $get_buffer (i32.wrap_i64 (local.get $kind)) (i32.const 0) (i32.wrap_i64 (local.get $max)) (local.get $out) (i32.add (local.get $out) (i32.const 4)))))
  (func (export "set_buffer") (param $kind i64) (param $size i64) (param $p i32) (param $n i32) (result i64)
    (i64.extend_i32_u (call $set_buffer (i32.wrap_i64 (local.get $kind)) (i32.const 0) (i32.wrap_i64 (local.get $size)) (local.get $p) (local.get $n))))
  (func (export "reply") (param $status i64) (param $p i32) (param $n i32) (result i64)
    (i64.extend_i32_u (call $reply (i32.wrap_i64 (local.get $status)) (i32.const 0) (i32.const 0) (local.get $p) (local.get $n) (i32.const 0) (i32.const 0) (i32.const -1))))
  (func (export "now") (param $out i32) (param i32) (result i64) (i64.extend_i32_u (call $now (local.get $out)))))
