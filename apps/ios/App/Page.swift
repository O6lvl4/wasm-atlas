import SwiftUI
import UniformTypeIdentifiers
import WebKit

/// One of the bundled pages in a WKWebView. Files come from the app under `atlas://app/`; nothing goes to the network.
@MainActor final class Page: NSObject, WKScriptMessageHandler, WKNavigationDelegate {
    let view: WKWebView
    private let onReport: (String) -> Void, onCard: ((Any) -> Void)?

    init(_ page: String, onReport: @escaping (String) -> Void = Report.add, onCard: ((Any) -> Void)? = nil) {
        (self.onReport, self.onCard) = (onReport, onCard)
        let setup = WKWebViewConfiguration(), files = Files()
        setup.setURLSchemeHandler(files, forURLScheme: "atlas")
        setup.websiteDataStore = .nonPersistent()
        view = WKWebView(frame: .zero, configuration: setup)
        super.init()
        setup.userContentController.add(self, name: "atlas")
        if onCard != nil { setup.userContentController.add(self, name: "card") }
        view.navigationDelegate = self
        // WebKit itself refuses anything but the app's own files, so a page behaves the same with and without a network.
        Task {
            let block = #"[{"trigger":{"url-filter":"^https?:"},"action":{"type":"block"}},{"trigger":{"url-filter":"^wss?:"},"action":{"type":"block"}}]"#
            guard let rules = try? await WKContentRuleListStore.default().compileContentRuleList(forIdentifier: "own-files", encodedContentRuleList: block) else { return Report.add(["kind": "error", "why": "no rule list"]) }
            setup.userContentController.add(rules)
            view.load(URLRequest(url: URL(string: "atlas://app/\(page)")!))
        }
    }

    func userContentController(_ c: WKUserContentController, didReceive m: WKScriptMessage) {
        if m.name == "card" { onCard?(m.body) } else if let s = m.body as? String { onReport(s) }
    }

    /// Only the app's own pages open here.
    func webView(_ v: WKWebView, decidePolicyFor a: WKNavigationAction) async -> WKNavigationActionPolicy { a.request.url?.scheme == "atlas" ? .allow : .cancel }
}

final class Files: NSObject, WKURLSchemeHandler {
    static let types = ["html": "text/html", "js": "text/javascript", "wasm": "application/wasm", "css": "text/css", "json": "application/json", "csv": "text/csv", "jpg": "image/jpeg", "mp4": "video/mp4"]
    func webView(_ v: WKWebView, start task: any WKURLSchemeTask) {
        let url = task.request.url!, root = Bundle.main.url(forResource: "app", withExtension: nil)!.standardizedFileURL
        let file = root.appending(path: url.path()).standardizedFileURL
        guard file.path.hasPrefix(root.path + "/"), let data = try? Data(contentsOf: file) else { return task.didFailWithError(URLError(.fileDoesNotExist)) }
        task.didReceive(HTTPURLResponse(url: url, statusCode: 200, httpVersion: nil, headerFields: ["Content-Type": Self.types[file.pathExtension] ?? "application/octet-stream", "Content-Length": "\(data.count)"])!)
        task.didReceive(data)
        task.didFinish()
    }
    func webView(_ v: WKWebView, stop task: any WKURLSchemeTask) {}
}

struct PageView: UIViewRepresentable {
    @State var page: Page
    func makeUIView(context: Context) -> WKWebView { page.view }
    func updateUIView(_ v: WKWebView, context: Context) {}
}
