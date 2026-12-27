//! 44: a desktop app whose file conversions are Wasm modules in a folder. Dropping another module into
//! the folder adds a conversion while the app runs. Rust because the item asks for a Rust host; all it does
//! is run a module and show what came out. The conversions are Almide (kernels/conv_*.almd).
//!
//!   atlas-converter MODULES INPUT             a window with one button per module
//!   atlas-converter MODULES INPUT --check N   converts with each module as it appears, prints what the
//!                                             window then shows as "name<TAB>hex", quits after N of them
use objc2::rc::Retained;
use objc2::{DefinedClass, MainThreadMarker, MainThreadOnly, define_class, msg_send, sel};
use objc2_app_kit::*;
use objc2_foundation::*;
use std::cell::{Cell, OnceCell, RefCell};
use std::path::{Path, PathBuf};
use wasmtime::{Config, Engine, Linker, Module, Store, StoreLimits, StoreLimitsBuilder};
use wasmtime_wasi::p1::WasiP1Ctx;
use wasmtime_wasi::{I32Exit, WasiCtxBuilder, p2::pipe::{MemoryInputPipe, MemoryOutputPipe}};

struct Guest { wasi: WasiP1Ctx, limits: StoreLimits }

/// A module gets the file on standard input and an output it can write to: no files, no network, no clock
/// that matters, 64 MiB, and an amount of work it cannot exceed.
fn convert(engine: &Engine, module: &Path, input: &[u8]) -> wasmtime::Result<Vec<u8>> {
    let mut linker: Linker<Guest> = Linker::new(engine);
    wasmtime_wasi::p1::add_to_linker_sync(&mut linker, |g| &mut g.wasi)?;
    let out = MemoryOutputPipe::new(16 << 20);
    let wasi = WasiCtxBuilder::new().stdin(MemoryInputPipe::new(input.to_vec())).stdout(out.clone()).build_p1();
    let mut store = Store::new(engine, Guest { wasi, limits: StoreLimitsBuilder::new().memory_size(64 << 20).build() });
    store.limiter(|g| &mut g.limits);
    store.set_fuel(5_000_000_000)?;
    let module = Module::from_file(engine, module)?;
    let start = linker.instantiate(&mut store, &module)?.get_typed_func::<(), ()>(&mut store, "_start")?;
    match start.call(&mut store, ()) {
        Ok(()) => {}
        Err(e) if matches!(e.downcast_ref::<I32Exit>(), Some(I32Exit(0))) => {}
        Err(e) => return Err(e),
    }
    Ok(out.contents().to_vec())
}

struct State {
    engine: Engine, folder: PathBuf, input: Vec<u8>, check: Option<usize>,
    names: RefCell<Vec<String>>, done: Cell<usize>,
    text: OnceCell<Retained<NSTextView>>, bar: OnceCell<Retained<NSStackView>>, window: OnceCell<Retained<NSWindow>>,
}

define_class!(
    #[unsafe(super(NSObject))]
    #[thread_kind = MainThreadOnly]
    #[ivars = State]
    struct App;
    unsafe impl NSObjectProtocol for App {}
    unsafe impl NSApplicationDelegate for App {
        #[unsafe(method(applicationDidFinishLaunching:))]
        fn launched(&self, _n: &NSNotification) { self.build() }
        #[unsafe(method(applicationShouldTerminateAfterLastWindowClosed:))]
        fn last(&self, _a: &NSApplication) -> bool { true }
    }
    impl App {
        #[unsafe(method(pick:))]
        fn pick(&self, b: &NSButton) { self.show(&b.title().to_string()) }
        #[unsafe(method(look:))]
        fn look(&self, _t: &NSTimer) { self.refresh() }
    }
);

impl App {
    fn new(mtm: MainThreadMarker, s: State) -> Retained<Self> { let this = Self::alloc(mtm).set_ivars(s); unsafe { msg_send![super(this), init] } }

    fn build(&self) {
        let (mtm, s) = (self.mtm(), self.ivars());
        let size = NSRect::new(NSPoint::new(0., 0.), NSSize::new(640., 420.));
        let window = unsafe { NSWindow::initWithContentRect_styleMask_backing_defer(NSWindow::alloc(mtm), size, NSWindowStyleMask::Titled | NSWindowStyleMask::Closable | NSWindowStyleMask::Resizable, NSBackingStoreType::Buffered, false) };
        unsafe { window.setReleasedWhenClosed(false) };
        window.setTitle(&NSString::from_str("ファイル変換"));
        let bar = NSStackView::initWithFrame(NSStackView::alloc(mtm), NSRect::new(NSPoint::new(12., 380.), NSSize::new(616., 32.)));
        let text = NSTextView::initWithFrame(NSTextView::alloc(mtm), NSRect::new(NSPoint::new(12., 12.), NSSize::new(616., 356.)));
        text.setEditable(false);
        text.setString(&NSString::from_str("上のボタンで変換します"));
        let content = window.contentView().unwrap();
        content.addSubview(&bar);
        content.addSubview(&text);
        window.center();
        if s.check.is_none() { window.makeKeyAndOrderFront(None) } else { window.orderBack(None) }
        let _ = (s.text.set(text), s.bar.set(bar), s.window.set(window));
        self.refresh();
        unsafe { NSTimer::scheduledTimerWithTimeInterval_target_selector_userInfo_repeats(0.3, self, sel!(look:), None, true) };
    }

    /// A button for every module that is new in the folder.
    fn refresh(&self) {
        let s = self.ivars();
        let mut found: Vec<String> = std::fs::read_dir(&s.folder).into_iter().flatten().flatten().filter_map(|e| e.file_name().into_string().ok()?.strip_suffix(".wasm").map(String::from)).collect();
        found.sort();
        for name in found {
            if s.names.borrow().contains(&name) { continue }
            let button = unsafe { NSButton::buttonWithTitle_target_action(&NSString::from_str(&name), Some(self), Some(sel!(pick:)), self.mtm()) };
            s.bar.get().unwrap().addArrangedSubview(&button);
            s.names.borrow_mut().push(name);
            // The check presses the button, as a person would.
            if s.check.is_some() { unsafe { button.performClick(None) } }
        }
    }

    fn show(&self, name: &str) {
        let s = self.ivars();
        let said = match convert(&s.engine, &s.folder.join(format!("{name}.wasm")), &s.input) {
            Ok(b) => String::from_utf8_lossy(&b).into_owned(),
            Err(e) => format!("{name} は変換できませんでした: {e:#}"),
        };
        let text = s.text.get().unwrap();
        text.setString(&NSString::from_str(&said));
        if let Some(n) = s.check {
            use std::io::Write;
            println!("{name}\t{}", text.string().to_string().bytes().map(|b| format!("{b:02x}")).collect::<String>());
            let _ = std::io::stdout().flush();
            s.done.set(s.done.get() + 1);
            if s.done.get() >= n { NSApplication::sharedApplication(self.mtm()).terminate(None) }
        }
    }
}

fn main() {
    let a: Vec<String> = std::env::args().collect();
    if a.len() < 3 { eprintln!("usage: atlas-converter MODULES INPUT [--check N]"); std::process::exit(2) }
    let input = std::fs::read(&a[2]).unwrap_or_else(|e| { eprintln!("{}: {e}", a[2]); std::process::exit(1) });
    let engine = Engine::new(Config::new().consume_fuel(true)).expect("engine");
    let check = (a.get(3).map(String::as_str) == Some("--check")).then(|| a.get(4).and_then(|n| n.parse().ok()).unwrap_or(1));
    let mtm = MainThreadMarker::new().unwrap();
    let app = NSApplication::sharedApplication(mtm);
    app.setActivationPolicy(if check.is_some() { NSApplicationActivationPolicy::Accessory } else { NSApplicationActivationPolicy::Regular });
    let delegate = App::new(mtm, State { engine, folder: a[1].clone().into(), input, check, names: vec![].into(), done: 0.into(), text: OnceCell::new(), bar: OnceCell::new(), window: OnceCell::new() });
    app.setDelegate(Some(objc2::runtime::ProtocolObject::from_ref(&*delegate)));
    app.run();
}
