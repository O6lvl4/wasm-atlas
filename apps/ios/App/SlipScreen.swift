import SwiftUI
import WebKit

/// 37: the page works out a slip's totals and sends them; this card shows them. Whether a message may
/// reach the card, and the text it becomes, is decided by the Almide module in `gate.html`, a web view
/// only this object holds. A message is anything at all, so Swift hands it on as JSON text and reads back four strings.
@MainActor @Observable final class Slip {
    struct Shown: Equatable { var slip, net, tax, total: String }
    private(set) var shown: Shown?
    private(set) var refused = 0
    @ObservationIgnored private(set) var page: Page!
    @ObservationIgnored private var gate: Page!
    @ObservationIgnored private var waiting = Task { @MainActor in }

    init() {
        gate = Page("gate.html", onReport: { [weak self] m in
            guard let self, page == nil, m.contains("\"gate\"") else { return Report.add(m) }
            page = Page("slip.html", onReport: { [weak self] m in Report.add(m); if m.contains("\"ready\"") { self?.up = true } }, onCard: { [weak self] in self?.heard($0) })
            ready = true
        })
    }
    private(set) var ready = false
    @ObservationIgnored private var up = false
    var gateView: WKWebView { gate.view }

    /// One after another, in the order they came.
    private func heard(_ body: Any) {
        let before = waiting
        waiting = Task { @MainActor in
            await before.value
            guard let text = Self.json(body), let r = try? await gate.view.callAsyncJavaScript("return admit(m)", arguments: ["m": text], contentWorld: .page) as? [String: Any],
                  let slip = r["slip"] as? String, let net = r["net"] as? String, let tax = r["tax"] as? String, let total = r["total"] as? String else { refused += 1; return }
            shown = Shown(slip: slip, net: net, tax: tax, total: total)
        }
    }
    private static func json(_ body: Any) -> String? {
        guard JSONSerialization.isValidJSONObject([body]), let d = try? JSONSerialization.data(withJSONObject: body, options: .fragmentsAllowed) else { return nil }
        return String(decoding: d, as: UTF8.self)
    }

    /// The check's side: each number written to Documents/step is passed to the page's step().
    func follow() async {
        let file = URL.documentsDirectory.appending(path: "step")
        var last = ""
        while !Task.isCancelled {
            if up, let n = try? String(contentsOf: file, encoding: .utf8), n != last, let k = Int(n) {
                last = n
                _ = try? await page.view.callAsyncJavaScript("step(k)", arguments: ["k": k], contentWorld: .page)
                try? await Task.sleep(for: .seconds(1))
                await waiting.value
                Report.add(["kind": "step", "step": k, "refused": refused, "shown": shown.map { ["slip": $0.slip, "net": $0.net, "tax": $0.tax, "total": $0.total] } ?? [:]])
            }
            try? await Task.sleep(for: .milliseconds(100))
        }
    }
}

struct SlipScreen: View {
    @State private var slip: Slip?          // made once, when the screen is there; an initial value would be made at every redraw
    var body: some View {
        VStack(spacing: 0) {
            if let slip {
                ZStack { Hidden(view: slip.gateView).frame(width: 1, height: 1); if slip.ready { PageView(page: slip.page) } }
                VStack(alignment: .leading, spacing: 10) {
                    if let s = slip.shown {
                        Text("伝票 \(s.slip)").font(.headline)
                        ForEach([("小計", s.net), ("消費税", s.tax), ("合計", s.total)], id: \.0) { k, v in HStack { Text(k); Spacer(); Text(v).monospacedDigit().font(.title2.bold()) } }
                    } else { Text("まだ集計がありません") }
                }.padding(24).frame(maxWidth: .infinity, alignment: .leading).background(.thinMaterial, in: .rect(cornerRadius: 20)).padding()
            }
        }.task { let s = Slip(); slip = s; await s.follow() }
    }
}

private struct Hidden: UIViewRepresentable {
    let view: WKWebView
    func makeUIView(context: Context) -> WKWebView { view }
    func updateUIView(_ v: WKWebView, context: Context) {}
}
