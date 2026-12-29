// Mac window for tuning filter.js against the real, logged-in mobile sites.
// Usage: cleansocial-tune <command-dir>
// It evaluates <command-dir>/{facebook,instagram,youtube}.cmd.js and writes <site>.out.
import WebKit

let dir = URL(fileURLWithPath: CommandLine.arguments[1])
// Pass --desktop to see the sites as Firefox on a Mac would.
let desktop = CommandLine.arguments.contains("--desktop")
let app = NSApplication.shared
app.setActivationPolicy(.regular)

// Edit menu, so that paste works for passwords.
let menu = NSMenu(), appItem = NSMenuItem(), editItem = NSMenuItem()
menu.addItem(appItem); menu.addItem(editItem)
appItem.submenu = NSMenu()
appItem.submenu!.addItem(withTitle: "Quit", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q")
editItem.submenu = NSMenu(title: "Edit")
for (title, action, key) in [("Cut", "cut:", "x"), ("Copy", "copy:", "c"), ("Paste", "paste:", "v"), ("Select All", "selectAll:", "a")] {
    editItem.submenu!.addItem(withTitle: title, action: Selector(action), keyEquivalent: key)
}
app.mainMenu = menu

final class Popups: NSObject, WKUIDelegate {
    func webView(_ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration,
                 for action: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
        webView.load(action.request); return nil
    }
}
let popups = Popups()

var views: [String: WKWebView] = [:]
var windows: [NSWindow] = []
for (i, (name, home)) in [("facebook", desktop ? "https://www.facebook.com/" : "https://m.facebook.com/"), ("instagram", "https://www.instagram.com/"), ("youtube", desktop ? "https://www.youtube.com/" : "https://m.youtube.com/")].enumerated() {
    let config = WKWebViewConfiguration()
    config.websiteDataStore = .default()
    var lists: [String: String] = [:]
    for list in ["instagram", "marketplace"] {
        lists[list] = try? String(contentsOfFile: "CleanSocial/blocked-\(list).txt", encoding: .utf8)
    }
    let json = String(decoding: try! JSONEncoder().encode(lists), as: UTF8.self)
    let source = try! String(contentsOfFile: "CleanSocial/filter.js", encoding: .utf8)
        .replacingOccurrences(of: "/*LISTS*/{}", with: json)
    config.userContentController.addUserScript(
        WKUserScript(source: source, injectionTime: .atDocumentStart, forMainFrameOnly: true))
    // Optional extra script for investigating a site: <command-dir>/<site>.probe.js
    if let probe = try? String(contentsOf: dir.appendingPathComponent("\(name).probe.js"), encoding: .utf8) {
        config.userContentController.addUserScript(
            WKUserScript(source: probe, injectionTime: .atDocumentStart, forMainFrameOnly: true))
    }
    let web = WKWebView(frame: NSRect(x: 0, y: 0, width: desktop ? 1200 : 390, height: 800), configuration: config)
    web.customUserAgent = desktop
        ? "Mozilla/5.0 (Macintosh; Intel Mac OS X 10.15; rv:140.0) Gecko/20100101 Firefox/140.0"
        : "Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1"
    web.configuration.preferences.isElementFullscreenEnabled = true
    web.uiDelegate = popups
    // Sites stop loading in covered windows, which would skew scroll tests.
    web.setValue(false, forKey: "windowOcclusionDetectionEnabled")
    web.isInspectable = true
    let window = NSWindow(contentRect: web.frame, styleMask: [.titled, .closable, .miniaturizable],
                          backing: .buffered, defer: false)
    window.title = "Tuning: \(name)"
    window.contentView = web
    window.isReleasedWhenClosed = false
    window.setFrameOrigin(NSPoint(x: 120 + i * (desktop ? 60 : 420), y: 100))
    window.makeKeyAndOrderFront(nil)
    web.load(URLRequest(url: URL(string: home)!))
    views[name] = web
    windows.append(window)
}

Timer.scheduledTimer(withTimeInterval: 0.5, repeats: true) { _ in
    for (name, web) in views {
        let cmd = dir.appendingPathComponent("\(name).cmd.js")
        guard let js = try? String(contentsOf: cmd, encoding: .utf8) else { continue }
        try? FileManager.default.removeItem(at: cmd)
        web.evaluateJavaScript(js) { result, error in
            let out = error.map { "ERR \($0)" } ?? "\(result ?? "nil")"
            try? out.write(to: dir.appendingPathComponent("\(name).out"), atomically: true, encoding: .utf8)
        }
    }
}
app.activate(ignoringOtherApps: true)
app.run()
