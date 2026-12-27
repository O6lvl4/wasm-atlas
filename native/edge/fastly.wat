;; What Almide 0.71.3 cannot import of Fastly Compute's host calls: i32 handles, codes and
;; lone result pointers. Every integer type crosses an @extern(wasm) signature as an i64, and a
;; Region always as two i32s. Each function changes that for one host call and does nothing
;; else. `out` is where results go; 8-byte results want an address divisible by 8, and a
;; Region starts 4 bytes off one, so $up finds it (Almide does not show a program an address).
;; Everything else is in kernels/edge/src/fastly.almd.
;; ABI: https://github.com/fastly/Viceroy/tree/main/wasm_abi/compute-at-edge-abi
(module
  (import "kernel" "memory" (memory 1))
  (import "fastly_http_req" "body_downstream_get" (func $downstream (param i32 i32) (result i32)))
  (import "fastly_http_req" "uri_get" (func $uri (param i32 i32 i32 i32) (result i32)))
  (import "fastly_http_req" "method_get" (func $method (param i32 i32 i32 i32) (result i32)))
  (import "fastly_http_req" "header_value_get" (func $req_header (param i32 i32 i32 i32 i32 i32) (result i32)))
  (import "fastly_http_body" "new" (func $body_new (param i32) (result i32)))
  (import "fastly_http_body" "read" (func $body_read (param i32 i32 i32 i32) (result i32)))
  (import "fastly_http_body" "write" (func $body_write (param i32 i32 i32 i32 i32) (result i32)))
  (import "fastly_http_resp" "new" (func $resp_new (param i32) (result i32)))
  (import "fastly_http_resp" "status_set" (func $status (param i32 i32) (result i32)))
  (import "fastly_http_resp" "header_insert" (func $header (param i32 i32 i32 i32 i32) (result i32)))
  (import "fastly_http_resp" "send_downstream" (func $send (param i32 i32 i32) (result i32)))
  (import "fastly_kv_store" "open" (func $kv_open (param i32 i32 i32) (result i32)))
  (import "fastly_kv_store" "lookup" (func $kv_lookup (param i32 i32 i32 i32 i32 i32) (result i32)))
  (import "fastly_kv_store" "lookup_wait_v2" (func $kv_lookup_wait (param i32 i32 i32 i32 i32 i32 i32) (result i32)))
  (import "fastly_kv_store" "insert" (func $kv_insert (param i32 i32 i32 i32 i32 i32 i32) (result i32)))
  (import "fastly_kv_store" "insert_wait" (func $kv_insert_wait (param i32 i32) (result i32)))
  (func $up (param i32) (result i32) (i32.and (i32.add (local.get 0) (i32.const 7)) (i32.const -8)))

  (func (export "downstream") (param $out i32) (param i32) (result i64) ;; out: request, body
    (i64.extend_i32_u (call $downstream (local.get $out) (i32.add (local.get $out) (i32.const 4)))))
  (func (export "uri") (param $r i64) (param $b i32) (param $bn i32) (param $out i32) (param i32) (result i64)
    (i64.extend_i32_u (call $uri (i32.wrap_i64 (local.get $r)) (local.get $b) (local.get $bn) (local.get $out))))
  (func (export "method") (param $r i64) (param $b i32) (param $bn i32) (param $out i32) (param i32) (result i64)
    (i64.extend_i32_u (call $method (i32.wrap_i64 (local.get $r)) (local.get $b) (local.get $bn) (local.get $out))))
  (func (export "req_header") (param $r i64) (param $k i32) (param $kn i32) (param $b i32) (param $bn i32) (param $out i32) (param i32) (result i64)
    (i64.extend_i32_u (call $req_header (i32.wrap_i64 (local.get $r)) (local.get $k) (local.get $kn) (local.get $b) (local.get $bn) (local.get $out))))
  (func (export "body_new") (param $out i32) (param i32) (result i64) (i64.extend_i32_u (call $body_new (local.get $out))))
  (func (export "body_read") (param $h i64) (param $b i32) (param $bn i32) (param $out i32) (param i32) (result i64)
    (i64.extend_i32_u (call $body_read (i32.wrap_i64 (local.get $h)) (local.get $b) (local.get $bn) (local.get $out))))
  (func (export "body_write") (param $h i64) (param $b i32) (param $bn i32) (param $out i32) (param i32) (result i64)
    (i64.extend_i32_u (call $body_write (i32.wrap_i64 (local.get $h)) (local.get $b) (local.get $bn) (i32.const 0) (local.get $out))))
  (func (export "resp_new") (param $out i32) (param i32) (result i64) (i64.extend_i32_u (call $resp_new (local.get $out))))
  (func (export "resp_status") (param $h i64) (param $code i64) (result i64)
    (i64.extend_i32_u (call $status (i32.wrap_i64 (local.get $h)) (i32.wrap_i64 (local.get $code)))))
  (func (export "resp_header") (param $h i64) (param $k i32) (param $kn i32) (param $v i32) (param $vn i32) (result i64)
    (i64.extend_i32_u (call $header (i32.wrap_i64 (local.get $h)) (local.get $k) (local.get $kn) (local.get $v) (local.get $vn))))
  (func (export "resp_send") (param $h i64) (param $b i64) (result i64)
    (i64.extend_i32_u (call $send (i32.wrap_i64 (local.get $h)) (i32.wrap_i64 (local.get $b)) (i32.const 0))))
  (func (export "kv_open") (param $k i32) (param $kn i32) (param $out i32) (param i32) (result i64)
    (i64.extend_i32_u (call $kv_open (local.get $k) (local.get $kn) (local.get $out))))
  (func (export "kv_lookup") (param $s i64) (param $k i32) (param $kn i32) (param $out i32) (param i32) (result i64) ;; out: handle, configuration
    (i64.extend_i32_u (call $kv_lookup (i32.wrap_i64 (local.get $s)) (local.get $k) (local.get $kn) (i32.const 0) (i32.add (local.get $out) (i32.const 4)) (local.get $out))))
  (func (export "kv_lookup_wait") (param $h i64) (param $out i32) (param i32) (result i64) ;; out: body, KV error, metadata length, generation
    (i64.extend_i32_u (call $kv_lookup_wait (i32.wrap_i64 (local.get $h)) (local.get $out) (local.get $out) (i32.const 0)
      (i32.add (local.get $out) (i32.const 8)) (call $up (i32.add (local.get $out) (i32.const 12))) (i32.add (local.get $out) (i32.const 4)))))
  (func (export "kv_insert") (param $s i64) (param $k i32) (param $kn i32) (param $b i64) (param $out i32) (param i32) (result i64) ;; out: handle, configuration
    (i64.extend_i32_u (call $kv_insert (i32.wrap_i64 (local.get $s)) (local.get $k) (local.get $kn) (i32.wrap_i64 (local.get $b)) (i32.const 0)
      (call $up (i32.add (local.get $out) (i32.const 4))) (local.get $out))))
  (func (export "kv_insert_wait") (param $h i64) (param $out i32) (param i32) (result i64) (i64.extend_i32_u (call $kv_insert_wait (i32.wrap_i64 (local.get $h)) (local.get $out)))))
