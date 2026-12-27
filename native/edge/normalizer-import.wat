;; The one import of kernels/edge/src/normalizing_checker.almd that Almide 0.71.3 cannot emit:
;; `normalize: func(string) -> string` takes three i32s, the third a lone result pointer, and a
;; Region always crosses as two (address, length).
(module
  (import "atlas:doc/normalizer@0.1.0" "normalize" (func $normalize (param i32 i32 i32)))
  (func (export "normalize") (param $p i32) (param $n i32) (param $out i32) (param i32)
    (call $normalize (local.get $p) (local.get $n) (local.get $out))))
