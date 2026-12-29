// Usage: swift test/run.swift   (run from the project root)
import WebKit

// Test lists, so results don't depend on your own blocked-*.txt files.
let filter = try! String(contentsOfFile: "CleanSocial/filter.js", encoding: .utf8)
    .replacingOccurrences(of: "/*LISTS*/{}", with: ##"{instagram: "# comment\nBlocked_Account", marketplace: "sofa\npiano\nlamp"}"##)
let app = NSApplication.shared
var failures = 0

func pump(_ seconds: Double) { RunLoop.main.run(until: Date().addingTimeInterval(seconds)) }

func load(host: String?, _ body: (WKWebView) -> Void) -> WKWebView {
    let config = WKWebViewConfiguration()
    config.websiteDataStore = .nonPersistent()
    let pre = host.map { "window.__csHost = '\($0)';" } ?? ""
    config.userContentController.addUserScript(
        WKUserScript(source: pre + filter, injectionTime: .atDocumentStart, forMainFrameOnly: true))
    let web = WKWebView(frame: NSRect(x: 0, y: 0, width: 390, height: 844), configuration: config)
    body(web)
    return web
}

func eval(_ web: WKWebView, _ js: String) -> String {
    var out: String?
    web.evaluateJavaScript(js) { result, error in out = error.map { "ERR \($0)" } ?? "\(result ?? "nil")" }
    while out == nil { pump(0.05) }
    return out!
}

for (host, file) in [("www.instagram.com", "instagram"), ("m.facebook.com", "facebook"),
                     ("www.facebook.com", "facebook-desktop"), ("m.facebook.com", "marketplace")] {
    let html = try! String(contentsOfFile: "test/\(file).html", encoding: .utf8)
    let web = load(host: host) { $0.loadHTMLString(html, baseURL: URL(string: "https://fixture.invalid/" + (file == "marketplace" ? "marketplace/" : ""))) }
    pump(2)
    let wrong = eval(web, """
        [...document.querySelectorAll('[data-expect]')]
          .filter(e => (e.offsetHeight <= 1 || getComputedStyle(e).visibility === 'hidden') !== (e.dataset.expect === 'hidden'))
          .map(e => e.id).join(',') + '|' + document.querySelectorAll('[data-expect]').length
        """)
    let ok = wrong.hasPrefix("|") && wrong != "|0"
    if !ok { failures += 1 }
    print("\(ok ? "PASS" : "FAIL") \(file) fixture (wrong|total: \(wrong))")
}

// Live, logged-out YouTube.
let yt = load(host: nil) {
    $0.customUserAgent = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1"
    $0.load(URLRequest(url: URL(string: "https://m.youtube.com/results?search_query=funny+cats")!))
}
pump(10)
print("youtube:", eval(yt, """
    (() => {
      const all = [...document.querySelectorAll('a[href^="/shorts"]')];
      const videos = [...document.querySelectorAll('a[href^="/watch"]')];
      const visible = e => e.getClientRects().length > 0;
      return JSON.stringify({url: location.href, shortsLinks: all.length,
        shortsVisible: all.filter(visible).length, videoLinksVisible: videos.filter(visible).length});
    })()
    """))
exit(failures == 0 ? 0 : 1)
