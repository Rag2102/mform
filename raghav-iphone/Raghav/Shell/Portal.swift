import UIKit
import WebKit

/// IMS, opened inside the app. You sign in on IMS's own page. The app looks there only for the attendance table, and takes it only when you press the button.
final class Portal: UIViewController, WKNavigationDelegate, WKUIDelegate {
    static let start = URL(string: "https://www.imsnsit.org/imsnsit/student.htm")!, hosts: Set = ["www.imsnsit.org", "imsnsit.org"]
    static let world = WKContentWorld.world(name: "attendance"), accent = UIColor(red: 0.98, green: 0.76, blue: 0.36, alpha: 1)
    /// Kept in memory only, so nothing from IMS stays on this iPhone once the app is closed.
    private static let store = WKWebsiteDataStore.nonPersistent()

    private let read: String, take: ([[String]]) -> Void
    private(set) var pages = [WKWebView](), found = false
    private var watch: Task<Void, Never>?, busy: NSKeyValueObservation?
    let area = UIView(), hint = UILabel(), bring = UIButton(configuration: .filled()), wheel = UIActivityIndicatorView(style: .medium)
    private lazy var backItem = UIBarButtonItem(image: UIImage(systemName: "chevron.backward"), primaryAction: UIAction { [weak self] _ in self?.goBack() })

    init(read: String, take: @escaping ([[String]]) -> Void) { self.read = read; self.take = take; super.init(nibName: nil, bundle: nil) }
    required init?(coder: NSCoder) { nil }
    static func ims(_ u: URL?) -> Bool { u?.scheme == "https" && hosts.contains(u?.host ?? "") }

    override func viewDidLoad() {
        super.viewDidLoad(); view.backgroundColor = .systemBackground; title = "IMS"
        navigationItem.leftBarButtonItem = UIBarButtonItem(systemItem: .close, primaryAction: UIAction { [weak self] _ in self?.dismiss(animated: true) })
        backItem.accessibilityLabel = "Back"; let again = UIBarButtonItem(systemItem: .refresh, primaryAction: UIAction { [weak self] _ in self?.again() })
        navigationItem.rightBarButtonItems = [again, backItem, UIBarButtonItem(customView: wheel)]
        hint.font = .preferredFont(forTextStyle: .subheadline); hint.adjustsFontForContentSizeCategory = true; hint.numberOfLines = 0; hint.textAlignment = .center
        bring.configuration?.title = "Bring in attendance"; bring.configuration?.buttonSize = .large; bring.configuration?.cornerStyle = .capsule; bring.configuration?.baseBackgroundColor = Self.accent; bring.configuration?.baseForegroundColor = .black
        bring.addAction(UIAction { [weak self] _ in Task { await self?.finish() } }, for: .primaryActionTriggered)
        let foot = UIStackView(arrangedSubviews: [hint, bring]); foot.axis = .vertical; foot.spacing = 10
        for v in [area, foot] { v.translatesAutoresizingMaskIntoConstraints = false; view.addSubview(v) }
        let s = view.safeAreaLayoutGuide
        NSLayoutConstraint.activate([area.topAnchor.constraint(equalTo: s.topAnchor), area.leadingAnchor.constraint(equalTo: view.leadingAnchor), area.trailingAnchor.constraint(equalTo: view.trailingAnchor), area.bottomAnchor.constraint(equalTo: foot.topAnchor, constant: -12),
            foot.leadingAnchor.constraint(equalTo: s.leadingAnchor, constant: 20), foot.trailingAnchor.constraint(equalTo: s.trailingAnchor, constant: -20), foot.bottomAnchor.constraint(equalTo: s.bottomAnchor, constant: -10)])
        let c = WKWebViewConfiguration(); c.websiteDataStore = Self.store; add(c).load(URLRequest(url: Self.start)); show(false)
    }
    override func viewDidAppear(_ animated: Bool) {
        super.viewDidAppear(animated); watch?.cancel()
        // IMS changes pages inside frames, which don't report when they've finished, so look about once a second.
        watch = Task { [weak self] in while !Task.isCancelled { await self?.look(); try? await Task.sleep(nanoseconds: 900_000_000) } }
    }
    override func viewWillDisappear(_ animated: Bool) { super.viewWillDisappear(animated); watch?.cancel() }

    @discardableResult private func add(_ c: WKWebViewConfiguration) -> WKWebView {
        let w = WKWebView(frame: area.bounds, configuration: c); w.autoresizingMask = [.flexibleWidth, .flexibleHeight]; w.navigationDelegate = self; w.uiDelegate = self; w.allowsBackForwardNavigationGestures = true
        area.addSubview(w); pages.append(w); follow(); return w
    }
    private func follow() { busy = pages.last?.observe(\.isLoading, options: [.initial, .new]) { [weak self] w, _ in Task { @MainActor in guard let self else { return }; w.isLoading ? self.wheel.startAnimating() : self.wheel.stopAnimating(); self.buttons() } } }
    private func buttons() { backItem.isEnabled = pages.count > 1 || pages.last?.canGoBack == true }
    private func goBack() { if let w = pages.last, w.canGoBack { w.goBack() } else { drop() } }
    private func drop() { guard pages.count > 1 else { return }; pages.removeLast().removeFromSuperview(); follow() }
    private func again() { contentUnavailableConfiguration = nil; if let w = pages.last, w.url != nil { w.reload() } else { pages.last?.load(URLRequest(url: Self.start)) } }

    // Finding the table

    private func table() async -> [[String]]? {
        guard let w = pages.last, Self.ims(w.url) else { return nil }
        return try? await w.callAsyncJavaScript("return (\(read))(window)", arguments: [:], in: nil, contentWorld: Self.world) as? [[String]]
    }
    private func look() async { let t = await table() != nil; buttons(); if t != found { show(t) } }
    private func show(_ yes: Bool) {
        found = yes; bring.isEnabled = yes; hint.text = yes ? "Your attendance is on screen." : "Sign in, then open My Activities and your attendance."
        if yes { UIImpactFeedbackGenerator(style: .light).impactOccurred(); UIAccessibility.post(notification: .announcement, argument: hint.text) }
    }
    private func finish() async { guard let rows = await table() else { return show(false) }; watch?.cancel(); dismiss(animated: true) { [take] in take(rows) } }

    // Staying on IMS

    func webView(_ w: WKWebView, decidePolicyFor a: WKNavigationAction) async -> WKNavigationActionPolicy {
        guard let u = a.request.url else { return .cancel }
        if Self.ims(u) || u.scheme == "about" { return .allow }
        guard a.targetFrame?.isMainFrame ?? true || a.navigationType == .linkActivated else { return .cancel }
        if u.scheme == "http", Self.hosts.contains(u.host ?? ""), var c = URLComponents(url: u, resolvingAgainstBaseURL: false) { c.scheme = "https"; if let safe = c.url { w.load(URLRequest(url: safe)) } }
        else if ["http", "https", "mailto", "tel"].contains(u.scheme ?? "") { await UIApplication.shared.open(u) }
        return .cancel
    }
    /// Pages IMS opens in a new window are stacked on top. Back takes them away.
    func webView(_ w: WKWebView, createWebViewWith c: WKWebViewConfiguration, for a: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
        if let u = a.request.url, !u.absoluteString.isEmpty, u.scheme != "about", !Self.ims(u) { if ["http", "https"].contains(u.scheme ?? "") { UIApplication.shared.open(u) }; return nil }
        return add(c)
    }
    func webViewDidClose(_ w: WKWebView) { if w === pages.last { drop() } }
    func webViewWebContentProcessDidTerminate(_ w: WKWebView) { w.reload() }
    func webView(_ w: WKWebView, didFailProvisionalNavigation n: WKNavigation!, withError e: Error) {
        let e = e as NSError; if e.code == NSURLErrorCancelled || e.domain == "WebKitErrorDomain" { return }
        var c = UIContentUnavailableConfiguration.empty(); c.image = UIImage(systemName: "wifi.exclamationmark"); c.text = "IMS didn't open"; c.secondaryText = "Check your internet, then try again. IMS itself may be down for a while."; c.background.backgroundColor = .systemBackground
        c.button = .filled(); c.button.title = "Try again"; c.button.baseBackgroundColor = Self.accent; c.button.baseForegroundColor = .black; c.buttonProperties.primaryAction = UIAction { [weak self] _ in self?.again() }; contentUnavailableConfiguration = c
    }

    // IMS's own messages, such as a wrong security number

    func webView(_ w: WKWebView, runJavaScriptAlertPanelWithMessage m: String, initiatedByFrame f: WKFrameInfo) async { _ = await say(m, choice: false) }
    func webView(_ w: WKWebView, runJavaScriptConfirmPanelWithMessage m: String, initiatedByFrame f: WKFrameInfo) async -> Bool { await say(m, choice: true) }
    private func say(_ m: String, choice: Bool) async -> Bool {
        guard presentedViewController == nil, view.window != nil else { return false }
        return await withCheckedContinuation { c in
            let a = UIAlertController(title: "IMS says", message: m, preferredStyle: .alert)
            if choice { a.addAction(UIAlertAction(title: "Cancel", style: .cancel) { _ in c.resume(returning: false) }) }
            a.addAction(UIAlertAction(title: "OK", style: .default) { _ in c.resume(returning: true) }); present(a, animated: true)
        }
    }
}
