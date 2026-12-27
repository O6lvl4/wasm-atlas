import SwiftUI

/// Shows the page named by `-page`, as `simctl launch … -page print.html`, or a list to pick from.
@main struct AtlasApp: App {
    @State private var page = UserDefaults.standard.string(forKey: "page")
    init() { Report.start() }
    var body: some Scene {
        WindowGroup {
            switch page {
            case nil: List(["print.html", "slip.html", "suite.html", "box"], id: \.self) { p in Button(p) { page = p } }
            case "slip.html": SlipScreen()
            case "box": BoxScreen()
            case let p?: PageView(page: Page(p)).ignoresSafeArea(edges: .bottom)
            }
        }
    }
}

/// Lines of JSON in Documents/report.jsonl, for the checks to read.
enum Report {
    static let file = URL.documentsDirectory.appending(path: "report.jsonl")
    static func start() { try? Data().write(to: file) }
    static func add(_ json: String) {
        guard let h = try? FileHandle(forWritingTo: file) else { return }
        h.seekToEndOfFile(); h.write(Data((json + "\n").utf8)); try? h.close()
    }
    static func add(_ value: [String: Any]) { add(String(decoding: try! JSONSerialization.data(withJSONObject: value), as: UTF8.self)) }
}
