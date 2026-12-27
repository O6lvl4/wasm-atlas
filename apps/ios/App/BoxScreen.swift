import NautraKit
import SwiftUI

/// 38: a Linux arm64 command run by NautraKit. Its input and output are passed on as they are.
struct BoxScreen: View {
    @State private var text = "実行中…"
    var body: some View {
        VStack(alignment: .leading, spacing: 16) { Text("店ごとの売上").font(.title.bold()); Text(text).font(.title2.monospaced()); Spacer() }.padding(24).frame(maxWidth: .infinity, alignment: .leading).task { await run() }
    }
    private func run() async {
        let app = Bundle.main.url(forResource: "app", withExtension: nil)!, start = ContinuousClock.now
        do {
            try await Task.sleep(for: .milliseconds(300))       // the window has to be there
            let r = try await NautraBox(image: .init(layer: app.appending(path: "data/box.tar"))).run(["/bin/sales"], input: Data(contentsOf: app.appending(path: "data/sales.csv")))
            text = r.text
            Report.add(["kind": "box", "code": r.exitCode, "output": r.text, "error": String(decoding: r.standardError, as: UTF8.self), "ms": (ContinuousClock.now - start) / .milliseconds(1)])
        } catch NautraError.unsupported {
            text = "この iOS では未対応です"
            Report.add(["kind": "box", "unsupported": true, "text": text])
        } catch { text = "\(error)"; Report.add(["kind": "box", "error": text]) }
    }
}
