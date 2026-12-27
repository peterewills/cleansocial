import SwiftUI
import WebKit

struct SiteView: UIViewRepresentable {
    let site: Site
    let active: Bool

    func makeCoordinator() -> Coordinator { Coordinator(site: site) }

    func makeUIView(context: Context) -> WKWebView {
        let config = WKWebViewConfiguration()
        config.websiteDataStore = .default() // keeps you logged in
        config.allowsInlineMediaPlayback = true

        let url = Bundle.main.url(forResource: "filter", withExtension: "js")!
        let source = try! String(contentsOf: url, encoding: .utf8)
        config.userContentController.addUserScript(
            WKUserScript(source: source, injectionTime: .atDocumentStart, forMainFrameOnly: true))

        let webView = WKWebView(frame: .zero, configuration: config)
        // Look like Mobile Safari: some sign-in pages reject embedded web views.
        webView.customUserAgent = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1"
        webView.allowsBackForwardNavigationGestures = true
        webView.navigationDelegate = context.coordinator
        webView.uiDelegate = context.coordinator
        #if DEBUG
        webView.isInspectable = true // Safari > Develop > your iPhone
        #endif

        let refresh = UIRefreshControl()
        refresh.addAction(UIAction { [weak webView, weak refresh] _ in
            webView?.reload()
            refresh?.endRefreshing()
        }, for: .valueChanged)
        webView.scrollView.refreshControl = refresh

        webView.load(URLRequest(url: site.home))
        return webView
    }

    func updateUIView(_ webView: WKWebView, context: Context) {
        // Don't let a site you've switched away from keep playing.
        if !active { webView.pauseAllMediaPlayback(completionHandler: nil) }
    }

    final class Coordinator: NSObject, WKNavigationDelegate, WKUIDelegate {
        let site: Site
        init(site: Site) { self.site = site }

        func webView(_ webView: WKWebView,
                     decidePolicyFor action: WKNavigationAction) async -> WKNavigationActionPolicy {
            guard let url = action.request.url else { return .allow }
            // Never bounce out to the native apps.
            guard url.scheme == "https" || url.scheme == "about" else { return .cancel }
            if action.navigationType == .linkActivated, !site.isInternal(url) {
                await UIApplication.shared.open(url)
                return .cancel
            }
            return .allow
        }

        // target="_blank" links
        func webView(_ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration,
                     for action: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
            if let url = action.request.url {
                if site.isInternal(url) {
                    webView.load(action.request)
                } else {
                    UIApplication.shared.open(url)
                }
            }
            return nil
        }
    }
}
