;; One row range of a Mandelbrot picture into shared memory. Several workers
;; instantiate this module on the same memory and take rows from a counter at
;; address 0 until none are left. Almide has no shared memory, hence WAT.
(module
  (import "env" "memory" (memory 64 1024 shared))
  (func (export "work") (param $w i32) (param $h i32) (param $limit i32) (result i32)
    (local $y i32) (local $x i32) (local $i i32) (local $rows i32)
    (local $cr f64) (local $ci f64) (local $zr f64) (local $zi f64) (local $t f64)
    (block $done
      (loop $next
        (local.set $y (i32.atomic.rmw.add (i32.const 0) (i32.const 1)))
        (br_if $done (i32.ge_s (local.get $y) (local.get $h)))
        (local.set $rows (i32.add (local.get $rows) (i32.const 1)))
        (local.set $ci (f64.sub (f64.div (f64.mul (f64.convert_i32_s (local.get $y)) (f64.const 2.4)) (f64.convert_i32_s (local.get $h))) (f64.const 1.2)))
        (local.set $x (i32.const 0))
        (loop $col
          (local.set $cr (f64.sub (f64.div (f64.mul (f64.convert_i32_s (local.get $x)) (f64.const 3.2)) (f64.convert_i32_s (local.get $w))) (f64.const 2.2)))
          (local.set $zr (f64.const 0)) (local.set $zi (f64.const 0)) (local.set $i (i32.const 0))
          (block $out
            (loop $iter
              (br_if $out (i32.ge_s (local.get $i) (local.get $limit)))
              (br_if $out (f64.gt (f64.add (f64.mul (local.get $zr) (local.get $zr)) (f64.mul (local.get $zi) (local.get $zi))) (f64.const 4)))
              (local.set $t (f64.add (f64.sub (f64.mul (local.get $zr) (local.get $zr)) (f64.mul (local.get $zi) (local.get $zi))) (local.get $cr)))
              (local.set $zi (f64.add (f64.mul (f64.mul (f64.const 2) (local.get $zr)) (local.get $zi)) (local.get $ci)))
              (local.set $zr (local.get $t))
              (local.set $i (i32.add (local.get $i) (i32.const 1)))
              (br $iter)))
          (i32.store
            (i32.add (i32.const 64) (i32.mul (i32.add (i32.mul (local.get $y) (local.get $w)) (local.get $x)) (i32.const 4)))
            (i32.or (i32.const 0xff000000)
              (select (i32.const 0) (i32.mul (local.get $i) (i32.const 0x050301)) (i32.eq (local.get $i) (local.get $limit)))))
          (local.set $x (i32.add (local.get $x) (i32.const 1)))
          (br_if $col (i32.lt_s (local.get $x) (local.get $w))))
        (br $next)))
    (local.get $rows)))
