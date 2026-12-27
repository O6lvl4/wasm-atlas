// The host side of two items, on the wasmtime-wasi crate.
//   wasi-host fs IN_DIR OUT_DIR GUEST.wasm ARGS…   IN_DIR is /in, to read only; OUT_DIR is /out, to read and write
//   wasi-host pipe FIRST.wasm SECOND.wasm          stdin → FIRST → a buffer in this process → SECOND → stdout
// Rust and not Almide: this is the side that loads and runs a module, and Almide 0.71 has nothing for that.
use wasmtime::{bail, Result};
use std::io::{Read, Write};
use wasmtime::{Engine, Linker, Module, Store};
use wasmtime_wasi::{p1::{self, WasiP1Ctx}, p2::pipe::{MemoryInputPipe, MemoryOutputPipe}, FsPerms, I32Exit, WasiCtxBuilder};

fn run(engine: &Engine, file: &str, ctx: WasiP1Ctx) -> Result<i32> {
    let mut linker: Linker<WasiP1Ctx> = Linker::new(engine);
    p1::add_to_linker_sync(&mut linker, |c| c)?;
    let mut store = Store::new(engine, ctx);
    let start = linker.instantiate(&mut store, &Module::from_file(engine, file)?)?.get_typed_func::<(), ()>(&mut store, "_start")?;
    match start.call(&mut store, ()) {
        Ok(()) => Ok(0),
        Err(e) => match e.downcast_ref::<I32Exit>() { Some(x) => Ok(x.0), None => Err(e) },
    }
}

fn main() -> Result<()> {
    let args: Vec<String> = std::env::args().skip(1).collect();
    let engine = Engine::default();
    let code = match args.iter().map(String::as_str).collect::<Vec<_>>().as_slice() {
        ["fs", input, output, guest, rest @ ..] => {
            let mut b = WasiCtxBuilder::new();
            b.arg("guest").args(rest).inherit_stdout().inherit_stderr();
            b.preopened_dir(input, "/in", FsPerms::ReadOnly)?;
            b.preopened_dir(output, "/out", FsPerms::ReadWrite)?;
            run(&engine, guest, b.build_p1())?
        }
        ["pipe", first, second] => {
            let mut input = Vec::new();
            std::io::stdin().read_to_end(&mut input)?;
            let middle = MemoryOutputPipe::new(16 << 20);
            // Neither guest is given a directory, so a file in between is not possible.
            let a = run(&engine, first, WasiCtxBuilder::new().stdin(MemoryInputPipe::new(input)).stdout(middle.clone()).inherit_stderr().build_p1())?;
            if a != 0 { std::process::exit(a) }
            let bytes = middle.contents();
            eprintln!("pipe: {} bytes", bytes.len());
            let end = MemoryOutputPipe::new(1 << 20);
            let b = run(&engine, second, WasiCtxBuilder::new().stdin(MemoryInputPipe::new(bytes)).stdout(end.clone()).inherit_stderr().build_p1())?;
            std::io::stdout().write_all(&end.contents())?;
            b
        }
        _ => bail!("usage: wasi-host fs IN OUT GUEST ARGS… | pipe FIRST SECOND"),
    };
    std::process::exit(code)
}
