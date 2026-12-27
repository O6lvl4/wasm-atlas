//! The v128 kernels. Almide's wasm output has no SIMD, so these two are Rust;
//! each comes with the scalar loop it is compared against.
use core::arch::wasm32::*;

#[no_mangle]
pub extern "C" fn alloc(n: usize) -> *mut u8 {
    let mut v = Vec::<u128>::with_capacity(n.div_ceil(16));
    let p = v.as_mut_ptr() as *mut u8;
    core::mem::forget(v);
    p
}

/// Adds `by` to every grey pixel, saturating.
#[no_mangle]
pub unsafe extern "C" fn brighten_scalar(p: *mut u8, n: usize, by: u32) {
    for i in 0..n {
        // read_volatile keeps the compiler from vectorizing the reference.
        let v = p.add(i).read_volatile() as u32 + by;
        *p.add(i) = if v > 255 { 255 } else { v as u8 };
    }
}

#[no_mangle]
pub unsafe extern "C" fn brighten_simd(p: *mut u8, n: usize, by: u32) {
    let add = u8x16_splat(by as u8);
    let whole = n / 16 * 16;
    let mut i = 0;
    while i < whole {
        let q = p.add(i) as *mut v128;
        v128_store(q, u8x16_add_sat(v128_load(q), add));
        i += 16;
    }
    brighten_scalar(p.add(whole), n - whole, by);
}

/// RGBA bytes to planar RGB f32, (v/255 - mean) / std per channel.
#[no_mangle]
pub unsafe extern "C" fn normalize_simd(src: *const u8, pixels: usize, dst: *mut f32, mean: *const f32, std: *const f32) {
    let whole = pixels / 4 * 4;
    for c in 0..3 {
        let m = f32x4_splat(*mean.add(c));
        let s = f32x4_splat(*std.add(c));
        let k = f32x4_splat(255.0);
        let out = dst.add(c * pixels);
        let mut i = 0;
        while i < whole {
            let px = v128_load(src.add(i * 4) as *const v128);
            let lane = v128_and(u32x4_shr(px, 8 * c as u32), u32x4_splat(255));
            let f = f32x4_div(f32x4_sub(f32x4_div(f32x4_convert_u32x4(lane), k), m), s);
            v128_store(out.add(i) as *mut v128, f);
            i += 4;
        }
        for i in whole..pixels {
            *out.add(i) = (*src.add(i * 4 + c) as f32 / 255.0 - *mean.add(c)) / *std.add(c);
        }
    }
}
