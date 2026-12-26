import AppKit
import WebKit

/// IMS, opened in a window of its own. You sign in on IMS's own page. The app looks there only for the attendance table, and takes it only when you press the button.
@MainActor final class Portal: NSObject, NSWindowDelegate, NSToolbarDelegate, WKNavigationDelegate, WKUIDelegate {
    static let start = URL(string: "https://www.imsnsit.org/imsnsit/student.htm")!, hosts: Set = ["www.imsnsit.org", "imsnsit.org"]
    static let world = WKContentWorld.world(name: "attendance")
    /// Kept in memory only, so nothing from IMS stays on this Mac once the app is closed.
    private static let store = WKWebsiteDataStore.nonPersistent()

    let window = NSWindow(contentRect: NSRect(x: 0, y: 0, width: 1000, height: 760), styleMask: [.titled, .closable, .miniaturizable, .resizable], backing: .buffered, defer: false)
    let hint = NSTextField(labelWithString: ""), bring = NSButton(title: "Bring in attendance", target: nil, action: nil), trouble = NSStackView()
    private(set) var pages = [WKWebView](), found = false
    private let read: String, area = NSView(), wheel = NSProgressIndicator()
    /// Called once, with the table, or with nothing if the window was closed.
    private var take: (([[String]]?) -> Void)?, watch: Task<Void, Never>?, busy: NSKeyValueObservation?
    private lazy var backItem = self.tool("back", "Back", "chevron.backward", #selector(goBack))
    private lazy var againItem = self.tool("again", "Reload", "arrow.clockwise", #selector(again))

    init(read: String, over: NSWindow, take: @escaping ([[String]]?) -> Void) {
        self.read = read; self.take = take; super.init()
        window.title = "IMS"; window.isReleasedWhenClosed = false; window.delegate = self; window.minSize = NSSize(width: 560, height: 420); window.tabbingMode = .disallowed
        let bar = NSToolbar(identifier: "ims"); bar.delegate = self; bar.displayMode = .iconOnly; window.toolbar = bar; window.toolbarStyle = .unifiedCompact
        bring.target = self; bring.action = #selector(finish); bring.bezelStyle = .rounded; bring.controlSize = .large; bring.keyEquivalent = "\r"; hint.font = .systemFont(ofSize: 13); hint.lineBreakMode = .byWordWrapping; hint.maximumNumberOfLines = 0; hint.setContentCompressionResistancePriority(.defaultLow, for: .horizontal)
        wheel.style = .spinning; wheel.controlSize = .small; wheel.isDisplayedWhenStopped = false
        let title = NSTextField(labelWithString: "IMS didn't open"), more = NSTextField(wrappingLabelWithString: "Check your internet, then try again. IMS itself may be down for a while."); title.font = .boldSystemFont(ofSize: 17); more.alignment = .center; more.textColor = .secondaryLabelColor
        trouble.orientation = .vertical; trouble.spacing = 10; [title, more, NSButton(title: "Try again", target: self, action: #selector(again))].forEach(trouble.addArrangedSubview); trouble.isHidden = true
        let room = NSView(); room.setContentHuggingPriority(.init(1), for: .horizontal); let foot = NSStackView(views: [hint, room, wheel, bring]); foot.spacing = 12; let v = window.contentView!
        for x in [area, foot, trouble] as [NSView] { x.translatesAutoresizingMaskIntoConstraints = false; v.addSubview(x) }
        NSLayoutConstraint.activate([area.topAnchor.constraint(equalTo: v.topAnchor), area.leadingAnchor.constraint(equalTo: v.leadingAnchor), area.trailingAnchor.constraint(equalTo: v.trailingAnchor), area.bottomAnchor.constraint(equalTo: foot.topAnchor, constant: -12),
            foot.leadingAnchor.constraint(equalTo: v.leadingAnchor, constant: 20), foot.trailingAnchor.constraint(equalTo: v.trailingAnchor, constant: -20), foot.bottomAnchor.constraint(equalTo: v.bottomAnchor, constant: -12),
            trouble.centerXAnchor.constraint(equalTo: area.centerXAnchor), trouble.centerYAnchor.constraint(equalTo: area.centerYAnchor), more.widthAnchor.constraint(equalToConstant: 320)])
        let c = WKWebViewConfiguration(); c.websiteDataStore = Self.store; add(c).load(URLRequest(url: Self.start)); show(false)
        let o = over.frame; window.setFrameOrigin(NSPoint(x: o.midX - window.frame.width / 2, y: o.midY - window.frame.height / 2)); window.makeKeyAndOrderFront(nil)
        // IMS changes pages inside frames, which don't report when they've finished, so look about once a second.
        watch = Task { [weak self] in while !Task.isCancelled { await self?.look(); try? await Task.sleep(nanoseconds: 900_000_000) } }
    }
    static func ims(_ u: URL?) -> Bool { u?.scheme == "https" && hosts.contains(u?.host ?? "") }
    func windowWillClose(_ n: Notification) { end(nil) }
    private func end(_ rows: [[String]]?) { watch?.cancel(); busy = nil; let t = take; take = nil; pages.forEach { $0.stopLoading() }; t?(rows) }

    @discardableResult private func add(_ c: WKWebViewConfiguration) -> WKWebView {
        let w = WKWebView(frame: area.bounds, configuration: c); w.autoresizingMask = [.width, .height]; w.navigationDelegate = self; w.uiDelegate = self; w.allowsBackForwardNavigationGestures = true
        area.addSubview(w); pages.append(w); follow(); window.makeFirstResponder(w); return w
    }
    private func follow() { busy = pages.last?.observe(\.isLoading, options: [.initial, .new]) { [weak self] w, _ in Task { @MainActor in guard let self else { return }; w.isLoading ? self.wheel.startAnimation(nil) : self.wheel.stopAnimation(nil); self.buttons() } } }
    private func buttons() { backItem.isEnabled = pages.count > 1 || pages.last?.canGoBack == true }
    @objc func goBack() { if let w = pages.last, w.canGoBack { w.goBack() } else { drop() } }
    private func drop() { guard pages.count > 1 else { return }; pages.removeLast().removeFromSuperview(); follow() }
    @objc func again() { trouble.isHidden = true; if let w = pages.last, w.url != nil { w.reload() } else { pages.last?.load(URLRequest(url: Self.start)) } }

    private func tool(_ id: String, _ name: String, _ image: String, _ action: Selector) -> NSToolbarItem {
        let i = NSToolbarItem(itemIdentifier: .init(id)); i.label = name; i.toolTip = name; i.image = NSImage(systemSymbolName: image, accessibilityDescription: name); i.isBordered = true; i.isNavigational = true; i.target = self; i.action = action; i.autovalidates = false; return i
    }
    func toolbarDefaultItemIdentifiers(_ t: NSToolbar) -> [NSToolbarItem.Identifier] { [.init("back"), .init("again")] }
    func toolbarAllowedItemIdentifiers(_ t: NSToolbar) -> [NSToolbarItem.Identifier] { toolbarDefaultItemIdentifiers(t) }
    func toolbar(_ t: NSToolbar, itemForItemIdentifier i: NSToolbarItem.Identifier, willBeInsertedIntoToolbar f: Bool) -> NSToolbarItem? { i.rawValue == "back" ? backItem : againItem }

    // Finding the table

    private func table() async -> [[String]]? {
        guard let w = pages.last, Self.ims(w.url) else { return nil }
        return try? await w.callAsyncJavaScript("return (\(read))(window)", arguments: [:], in: nil, contentWorld: Self.world) as? [[String]]
    }
    private func look() async { let t = await table() != nil; buttons(); if t != found { show(t) } }
    private func show(_ yes: Bool) {
        found = yes; bring.isEnabled = yes; hint.stringValue = yes ? "Your attendance is on screen." : "Sign in, then open My Activities and your attendance."
        if yes { NSAccessibility.post(element: window, notification: .announcementRequested, userInfo: [.announcement: hint.stringValue, .priority: NSAccessibilityPriorityLevel.high.rawValue]) }
    }
    @objc func finish() { Task { guard let rows = await table() else { return show(false) }; end(rows); window.close() } }

    // Staying on IMS

    func webView(_ w: WKWebView, decidePolicyFor a: WKNavigationAction) async -> WKNavigationActionPolicy {
        guard let u = a.request.url else { return .cancel }
        if Self.ims(u) || u.scheme == "about" { return .allow }
        guard a.targetFrame?.isMainFrame ?? true || a.navigationType == .linkActivated else { return .cancel }
        if u.scheme == "http", Self.hosts.contains(u.host ?? ""), var c = URLComponents(url: u, resolvingAgainstBaseURL: false) { c.scheme = "https"; if let safe = c.url { w.load(URLRequest(url: safe)) } }
        else if ["http", "https", "mailto", "tel"].contains(u.scheme ?? "") { NSWorkspace.shared.open(u) }
        return .cancel
    }
    /// Pages IMS opens in a new window are stacked on top. Back takes them away.
    func webView(_ w: WKWebView, createWebViewWith c: WKWebViewConfiguration, for a: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
        if let u = a.request.url, !u.absoluteString.isEmpty, u.scheme != "about", !Self.ims(u) { if ["http", "https"].contains(u.scheme ?? "") { NSWorkspace.shared.open(u) }; return nil }
        return add(c)
    }
    func webViewDidClose(_ w: WKWebView) { if w === pages.last { drop() } }
    func webViewWebContentProcessDidTerminate(_ w: WKWebView) { w.reload() }
    func webView(_ w: WKWebView, didFailProvisionalNavigation n: WKNavigation!, withError e: Error) {
        let e = e as NSError; if e.code == NSURLErrorCancelled || e.domain == "WebKitErrorDomain" { return }
        trouble.isHidden = false; w.isHidden = true
    }
    func webView(_ w: WKWebView, didCommit n: WKNavigation!) { trouble.isHidden = true; w.isHidden = false }

    // IMS's own messages, such as a wrong security number

    func webView(_ w: WKWebView, runJavaScriptAlertPanelWithMessage m: String, initiatedByFrame f: WKFrameInfo) async { _ = await say(m, choice: false) }
    func webView(_ w: WKWebView, runJavaScriptConfirmPanelWithMessage m: String, initiatedByFrame f: WKFrameInfo) async -> Bool { await say(m, choice: true) }
    private func say(_ m: String, choice: Bool) async -> Bool {
        let a = NSAlert(); a.messageText = "IMS says"; a.informativeText = m; a.addButton(withTitle: "OK"); if choice { a.addButton(withTitle: "Cancel") }
        return await a.beginSheetModal(for: window) == .alertFirstButtonReturn
    }
}
