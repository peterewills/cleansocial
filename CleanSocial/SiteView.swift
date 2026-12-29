import SwiftUI
import WebKit

struct SiteView: UIViewRepresentable {
    let site: Site

    func makeCoordinator() -> Coordinator { Coordinator(site: site) }

    func makeUIView(context: Context) -> WKWebView {
        let config = WKWebViewConfiguration()
        config.websiteDataStore = .default() // keeps you logged in
        config.allowsInlineMediaPlayback = true

        let url = Bundle.main.url(forResource: "filter", withExtension: "js")!
        var lists: [String: String] = [:]
        for name in ["instagram", "marketplace"] { // absent in a fresh clone
            if let file = Bundle.main.url(forResource: "blocked-\(name)", withExtension: "txt") {
                lists[name] = try? String(contentsOf: file, encoding: .utf8)
            }
        }
        let json = String(decoding: try! JSONEncoder().encode(lists), as: UTF8.self)
        let source = try! String(contentsOf: url, encoding: .utf8)
            .replacingOccurrences(of: "/*LISTS*/{}", with: json)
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

        if site == .youtube { context.coordinator.addBackButton(to: webView) }

        webView.load(URLRequest(url: site.home))
        return webView
    }

    func updateUIView(_ webView: WKWebView, context: Context) {}

    final class Coordinator: NSObject, WKNavigationDelegate, WKUIDelegate {
        let site: Site
        init(site: Site) { self.site = site }

        private var backObservation: NSKeyValueObservation?

        /// Floats above the site's bottom bar, and only shows when there is somewhere to go back to.
        func addBackButton(to webView: WKWebView) {
            var style = UIButton.Configuration.gray()
            style.image = UIImage(systemName: "chevron.backward")
            style.cornerStyle = .capsule
            style.baseForegroundColor = .label
            style.background.visualEffect = UIBlurEffect(style: .systemMaterial)
            let button = UIButton(configuration: style, primaryAction: UIAction { [weak webView] _ in
                webView?.goBack()
            })
            button.accessibilityLabel = "Back"
            button.translatesAutoresizingMaskIntoConstraints = false
            webView.addSubview(button)
            NSLayoutConstraint.activate([
                button.widthAnchor.constraint(equalToConstant: 44),
                button.heightAnchor.constraint(equalToConstant: 44),
                button.leadingAnchor.constraint(equalTo: webView.safeAreaLayoutGuide.leadingAnchor, constant: 12),
                button.bottomAnchor.constraint(equalTo: webView.safeAreaLayoutGuide.bottomAnchor, constant: -64),
            ])
            backObservation = webView.observe(\.canGoBack, options: [.initial, .new]) { [weak button] webView, _ in
                MainActor.assumeIsolated { button?.isHidden = !webView.canGoBack }
            }
        }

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
