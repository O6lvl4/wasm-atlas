// 41: a window that shows the totals of a CSV dropped on it. The file's text goes to csv.html as it is;
// reading it as CSV, adding up and formatting are the Almide module's.
//   atlas-mac APPDIR                       the app
//   atlas-mac APPDIR --check REPORT FILE…  drops each file on the window, writes what the page then shows, quits
import AppKit
import WebKit

final class Files: NSObject, WKURLSchemeHandler {
    let root: URL
    init(_ root: URL) { self.root = root.standardizedFileURL }
    static let types = ["html": "text/html", "js": "text/javascript", "wasm": "application/wasm", "css": "text/css"]
    func webView(_ v: WKWebView, start task: any WKURLSchemeTask) {
        let url = task.request.url!, file = root.appending(path: url.path()).standardizedFileURL
        guard file.path.hasPrefix(root.path + "/"), let data = try? Data(contentsOf: file) else { return task.didFailWithError(URLError(.fileDoesNotExist)) }
        task.didReceive(HTTPURLResponse(url: url, statusCode: 200, httpVersion: nil, headerFields: ["Content-Type": Self.types[file.pathExtension] ?? "application/octet-stream"])!)
        task.didReceive(data); task.didFinish()
    }
    func webView(_ v: WKWebView, stop task: any WKURLSchemeTask) {}
}

/// Takes file drops itself, where a WKWebView would open the file as a page.
final class DropView: WKWebView {
    private func files(_ i: any NSDraggingInfo) -> [URL] { i.draggingPasteboard.readObjects(forClasses: [NSURL.self], options: [.urlReadingFileURLsOnly: true]) as? [URL] ?? [] }
    override func draggingEntered(_ i: any NSDraggingInfo) -> NSDragOperation { files(i).isEmpty ? [] : .copy }
    override func draggingUpdated(_ i: any NSDraggingInfo) -> NSDragOperation { files(i).isEmpty ? [] : .copy }
    override func prepareForDragOperation(_ i: any NSDraggingInfo) -> Bool { !files(i).isEmpty }
    override func performDragOperation(_ i: any NSDraggingInfo) -> Bool {
        guard let file = files(i).first, let data = try? Data(contentsOf: file) else { return false }
        // Excel on Japanese Windows still saves Shift_JIS.
        guard let text = String(data: data, encoding: .utf8) ?? String(data: data, encoding: .shiftJIS) else { return false }
        callAsyncJavaScript("open_csv(name, text)", arguments: ["name": file.lastPathComponent, "text": text], in: nil, in: .page)
        return true
    }
}

/// What AppKit hands to a drop target when the mouse is let go, made by hand for the check.
@MainActor final class Drop: NSObject, @preconcurrency NSDraggingInfo {
    let draggingPasteboard = NSPasteboard(name: .init("dev.almide.atlas.check"))
    let draggingDestinationWindow: NSWindow?
    init(_ file: URL, on window: NSWindow) { draggingDestinationWindow = window; super.init(); draggingPasteboard.clearContents(); draggingPasteboard.writeObjects([file as NSURL]) }
    let draggingSourceOperationMask = NSDragOperation.copy, draggingLocation = NSPoint(x: 100, y: 100), draggedImageLocation = NSPoint.zero, draggedImage: NSImage? = nil
    let draggingSource: Any? = nil, draggingSequenceNumber = 1, springLoadingHighlight = NSSpringLoadingHighlight.none
    var draggingFormation = NSDraggingFormation.default, animatesToDestination = false, numberOfValidItemsForDrop = 1
    func slideDraggedImage(to p: NSPoint) {}
    func enumerateDraggingItems(options: NSDraggingItemEnumerationOptions, for view: NSView?, classes: [AnyClass], searchOptions: [NSPasteboard.ReadingOptionKey: Any], using block: (NSDraggingItem, Int, UnsafeMutablePointer<ObjCBool>) -> Void) {}
    func resetSpringLoading() {}
}

final class App: NSObject, NSApplicationDelegate, WKScriptMessageHandler {
    var window: NSWindow!, view: DropView!, lines: [String] = []
    let dir = URL(fileURLWithPath: CommandLine.arguments[1]), check = CommandLine.arguments.count > 3 && CommandLine.arguments[2] == "--check"
    lazy var todo = check ? CommandLine.arguments.dropFirst(4).map { URL(fileURLWithPath: $0) } : []

    func applicationDidFinishLaunching(_ n: Notification) {
        let setup = WKWebViewConfiguration()
        setup.setURLSchemeHandler(Files(dir), forURLScheme: "atlas"); setup.websiteDataStore = .nonPersistent()
        setup.userContentController.add(self, name: "atlas")
        window = NSWindow(contentRect: NSRect(x: 0, y: 0, width: 720, height: 520), styleMask: [.titled, .closable, .resizable, .miniaturizable], backing: .buffered, defer: false)
        window.title = "CSV の集計"
        view = DropView(frame: window.contentLayoutRect, configuration: setup)
        window.contentView = view; window.center()
        if check { window.orderBack(nil) } else { window.makeKeyAndOrderFront(nil); NSApp.activate() }
        view.load(URLRequest(url: URL(string: "atlas://app/csv.html")!))
    }
    func applicationShouldTerminateAfterLastWindowClosed(_ a: NSApplication) -> Bool { true }

    func userContentController(_ c: WKUserContentController, didReceive m: WKScriptMessage) {
        guard check, let s = m.body as? String else { return }
        lines.append(s)
        guard !todo.isEmpty else {
            try! (lines.joined(separator: "\n") + "\n").write(to: URL(fileURLWithPath: CommandLine.arguments[3]), atomically: true, encoding: .utf8)
            return NSApp.terminate(nil)
        }
        let drop = Drop(todo.removeFirst(), on: window)
        // The calls AppKit makes, in its order, on the view the window has under that point.
        guard let at = window.contentView?.hitTest(drop.draggingLocation), at.isDescendant(of: view), view.draggingEntered(drop) == .copy, view.prepareForDragOperation(drop), view.performDragOperation(drop) else { fatalError("the drop was refused") }
    }
}

guard CommandLine.arguments.count > 1 else { print("usage: atlas-mac APPDIR"); exit(2) }
let app = NSApplication.shared, delegate = App()
app.setActivationPolicy(delegate.check ? .accessory : .regular)
app.delegate = delegate
app.run()
