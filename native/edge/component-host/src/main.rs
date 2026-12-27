// The application of items 98-100: runs any component that exports atlas:doc/checker.
//   component-host COMPONENT DOCUMENT...
// Prints, per document, its name and one line per finding: the line number and the message,
// each taken from its own field. Rust because the typed calls below (`bindings`) are generated
// from native/edge/wit by wasmtime's bindgen!, which is what item 98 is about. It knows no
// component by name, so switching one for another needs no rebuild.
use wasmtime::component::{Component, Linker, ResourceTable};
use wasmtime::{Engine, Result, Store};
use wasmtime_wasi::{WasiCtx, WasiCtxView, WasiView};

mod bindings {
    wasmtime::component::bindgen!({ path: "../wit", world: "checker-plugin" });
}
use bindings::CheckerPlugin;
use bindings::exports::atlas::doc::checker::Finding;

// Go's runtime imports WASI even when nothing uses it; it gets an empty one.
struct Host {
    wasi: WasiCtx,
    table: ResourceTable,
}
impl WasiView for Host {
    fn ctx(&mut self) -> WasiCtxView<'_> {
        WasiCtxView { ctx: &mut self.wasi, table: &mut self.table }
    }
}

fn main() -> Result<()> {
    let mut args = std::env::args().skip(1);
    let file = args.next().expect("component-host COMPONENT DOCUMENT...");
    let engine = Engine::default();
    let component = Component::from_file(&engine, &file)?;
    let mut linker = Linker::new(&engine);
    wasmtime_wasi::p2::add_to_linker_sync(&mut linker)?;
    let mut store = Store::new(&engine, Host { wasi: WasiCtx::builder().build(), table: ResourceTable::new() });
    let plugin = CheckerPlugin::instantiate(&mut store, &component, &linker)?;
    for document in args {
        let text = std::fs::read_to_string(&document)?;
        let found: Vec<Finding> = plugin.atlas_doc_checker().call_check(&mut store, &text)?;
        println!("{document}\t{}", found.len());
        for Finding { line, message } in found {
            println!("{line}\t{message}");
        }
    }
    Ok(())
}
