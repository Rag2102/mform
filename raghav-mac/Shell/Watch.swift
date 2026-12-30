import AppKit
import WebKit

/// Plays a match from FanCode, JioHotstar or Sony LIV inside the window, on their own pages and in their own players. You sign in there yourself. The sites remember you in a store of their own, apart from everything else in this app.
@MainActor final class Watch: NSObject, WKNavigationDelegate, WKUIDelegate, WKScriptMessageHandler {
    /// Where to look for a match that's on now, and for one that hasn't started.
    struct Site { let name: String, live: [String], later: [String], hosts: [String] }
    static let sites = [
        "fancode": Site(name: "FanCode", live: ["https://www.fancode.com/live-now/cricket", "https://www.fancode.com/cricket"], later: ["https://www.fancode.com/cricket", "https://www.fancode.com/tour-listing/cricket"], hosts: ["fancode.com"]),
        "hotstar": Site(name: "JioHotstar", live: ["https://www.hotstar.com/in/sports/cricket"], later: ["https://www.hotstar.com/in/sports/cricket"], hosts: ["hotstar.com", "jiohotstar.com"]),
        "sony": Site(name: "Sony LIV", live: ["https://www.sonyliv.com/custompage/sports-2245"], later: ["https://www.sonyliv.com/custompage/sports-2245"], hosts: ["sonyliv.com"])
    ]
    /// Signing in may pass through these, so they stay inside too.
    static let doors = ["accounts.google.com", "appleid.apple.com", "facebook.com", "jio.com"]
    static let bar = 56.0, world = WKContentWorld.world(name: "watch"), fillKey = "watch-fill"
    static let store = WKWebsiteDataStore(forIdentifier: UUID(uuidString: "6F1D3C52-9B0E-4B1C-8A57-2E4C7D90A1F3")!)
    /// The sites only play in browsers they know. This is the same engine as Safari's, so it goes by Safari's name and version.
    private static let safari = "Version/" + (Bundle(path: "/Applications/Safari.app")?.infoDictionary?["CFBundleShortVersionString"] as? String ?? "18.0") + " Safari/605.1.15"

    let pane = Pane()
    private(set) var pages = [Picture](), key = "", event = "", title = "", state = (video: false, playing: false, filled: false, silent: false, behind: 0)
    /// Called when a match is opened, moved or closed, so the page beside it can keep up.
    var changed: (() -> Void)?
    private unowned let stage: Stage
    private var match: [String: Any]?, todo = [URL](), found: URL?, finding = false, hush = Set<String>(), turn = 0
    var site: Site { Self.sites[key] ?? Self.sites["fancode"]! }
    var fill: Bool { get { UserDefaults.standard.object(forKey: Self.fillKey) as? Bool ?? true } set { UserDefaults.standard.set(newValue, forKey: Self.fillKey); tell("fill", small || newValue); pane.paint(self) } }
    private var small: Bool { stage.place == .small }

    init(stage: Stage) {
        self.stage = stage; super.init(); pane.watch = self; pane.stage = stage
        pane.again.target = self; pane.again.action = #selector(reload)
    }

    // Opening and closing

    /// match: the two teams, the series and which match of it this is, or nil to open the site itself.
    func open(_ k: String, _ m: [String: Any]?) {
        guard let s = Self.sites[k] else { return }; let id = m?["event"] as? String ?? ""
        if k == key, id == event, let u = pages.first?.url, m == nil || u == found { if stage.place == .full { stage.place = .side }; return }
        key = k; event = id; match = m; found = nil; title = m?["title"] as? String ?? ""; todo = ((m?["state"] as? String) == "pre" ? s.later : s.live).compactMap(URL.init(string:)); state = (false, false, false, false, 0)
        while pages.count > 1 { pages.removeLast().removeFromSuperview() }
        if pages.isEmpty { let c = WKWebViewConfiguration(); c.websiteDataStore = Self.store; add(c).alphaValue = 0 }
        finding = m != nil; next(); changed?(); pane.paint(self)
    }
    func close() {
        turn += 1; finding = false
        for w in pages { w.stopLoading(); w.configuration.userContentController.removeAllScriptMessageHandlers(); w.navigationDelegate = nil; w.uiDelegate = nil; w.closeAllMediaPresentations {}; w.loadHTMLString("", baseURL: nil); w.removeFromSuperview() }
        pages = []; stage.show = nil; let c = changed; changed = nil; c?()
    }
    @discardableResult private func add(_ c: WKWebViewConfiguration) -> Picture {
        c.applicationNameForUserAgent = Self.safari; c.preferences.isElementFullscreenEnabled = true; c.mediaTypesRequiringUserActionForPlayback = []; c.allowsAirPlayForMediaPlayback = true
        let u = WKUserContentController(); c.userContentController = u; u.add(self, contentWorld: Self.world, name: "watch")
        u.addUserScript(WKUserScript(source: Self.script, injectionTime: .atDocumentEnd, forMainFrameOnly: true, in: Self.world))
        let w = Picture(frame: pane.room.bounds, configuration: c); w.autoresizingMask = [.width, .height]; w.navigationDelegate = self; w.uiDelegate = self; w.allowsBackForwardNavigationGestures = true; w.underPageBackgroundColor = .black
        w.under = { [weak self] in guard let self, small, state.filled else { return nil }; return stage.web }
        pane.room.addSubview(w); pages.append(w); pane.arrange(); return w
    }
    private static let script = Bundle.main.url(forResource: "watch", withExtension: "js", subdirectory: "watch").flatMap { try? String(contentsOf: $0, encoding: .utf8) } ?? ""

    // Finding the match. It looks through the site's own list, and stops as soon as you do something there yourself.

    private func next() { turn += 1; guard !todo.isEmpty else { finding = false; return pane.paint(self) }; pages.first?.load(URLRequest(url: todo.removeFirst())) }
    private func look() {
        guard finding, let w = pages.first, let match, let from = w.url else { return }; turn += 1; let mine = turn
        Task { [weak self] in
            let r = try? await w.callAsyncJavaScript("return await tv.find(m)", arguments: ["m": match], in: nil, contentWorld: Self.world) as? [String: Any]
            guard let self, mine == turn, finding, w.url == from else { return }
            if r?["busy"] != nil { finding = false }
            else if let u = (r?["match"] as? String).flatMap(URL.init(string:)), Self.at(u, site.hosts) { found = u; finding = false; w.load(URLRequest(url: u)) }
            else if let u = (r?["series"] as? String).flatMap(URL.init(string:)), Self.at(u, site.hosts) { todo = [u]; next() }
            else { next() }
            pane.paint(self)
        }
    }
    func again() { let m = match; let k = key; key = ""; open(k, m) }

    // The buttons

    func press(_ what: String) { Task { _ = try? await pages.last?.callAsyncJavaScript("return await tv.press(what)", arguments: ["what": what], in: nil, contentWorld: Self.world) } }
    @objc func reload() { pane.trouble.isHidden = true; if let w = pages.last, w.url != nil { w.reload() } else { again() } }
    func back() { if let w = pages.last, w.canGoBack { w.goBack() } else { drop() } }
    var canBack: Bool { pages.count > 1 || pages.last?.canGoBack == true }
    func outside() { if let u = pages.last?.url, ["http", "https"].contains(u.scheme ?? "") { NSWorkspace.shared.open(u) } }
    /// Quiet while you speak to the app, or it answers. Each reason ends on its own.
    func hush(_ why: String, _ on: Bool) { let was = hush.isEmpty; if on { hush.insert(why) } else { hush.remove(why) }; if was != hush.isEmpty { tell("hush", !hush.isEmpty) } }
    private func tell(_ what: String, _ yes: Bool) { for w in pages { w.callAsyncJavaScript("tv[what](yes)", arguments: ["what": what, "yes": yes], in: nil, in: Self.world) { _ in } } }
    func moved() { tell("fill", small || fill); pane.paint(self) }
    private func drop() { guard pages.count > 1 else { return }; pages.removeLast().removeFromSuperview(); state = (false, false, false, false, 0); tell("say", true); pane.paint(self) }
    static func at(_ u: URL?, _ hosts: [String]) -> Bool { guard let u, u.scheme == "https", let h = u.host?.lowercased() else { return false }; return hosts.contains { h == $0 || h.hasSuffix("." + $0) } }

    // What the pages say and do

    func userContentController(_ c: WKUserContentController, didReceive m: WKScriptMessage) {
        guard m.webView === pages.last, let j = m.body as? [String: Any] else { return }
        state = (j["video"] as? Bool ?? false, j["playing"] as? Bool ?? false, j["filled"] as? Bool ?? false, j["silent"] as? Bool ?? false, (j["behind"] as? NSNumber)?.intValue ?? 0); pane.paint(self)
    }
    func webView(_ w: WKWebView, decidePolicyFor a: WKNavigationAction) async -> WKNavigationActionPolicy {
        guard let u = a.request.url else { return .cancel }; let s = u.scheme ?? ""
        if ["about", "blob", "data"].contains(s) { return .allow }
        guard ["http", "https"].contains(s) else { if a.navigationType == .linkActivated, ["mailto", "tel"].contains(s) { NSWorkspace.shared.open(u) }; return .cancel }
        // A link you press that leads away from the site, such as an advert or a social page, opens in your browser.
        if a.navigationType == .linkActivated, a.targetFrame?.isMainFrame ?? true, !Self.at(u, site.hosts + Self.doors) { NSWorkspace.shared.open(u); return .cancel }
        return .allow
    }
    /// Pages the site opens in a new window, such as a sign-in, are stacked on top. Back takes them away.
    func webView(_ w: WKWebView, createWebViewWith c: WKWebViewConfiguration, for a: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
        if let u = a.request.url, ["http", "https"].contains(u.scheme ?? ""), a.navigationType == .linkActivated, !Self.at(u, site.hosts + Self.doors) { NSWorkspace.shared.open(u); return nil }
        if a.navigationType == .linkActivated, let u = a.request.url, Self.at(u, site.hosts) { w.load(a.request); return nil }
        let n = add(c); pane.paint(self); return n
    }
    func webViewDidClose(_ w: WKWebView) { if w === pages.last { drop() } }
    func webView(_ w: WKWebView, didCommit n: WKNavigation!) { pane.trouble.isHidden = true; w.alphaValue = 1; if w === pages.last { state = (false, false, false, false, 0) }; pane.paint(self) }
    func webView(_ w: WKWebView, didFinish n: WKNavigation!) { tell("fill", small || fill); tell("say", true); if !hush.isEmpty { tell("hush", true) }; if w === pages.first { look() }; pane.paint(self) }
    func webView(_ w: WKWebView, didFailProvisionalNavigation n: WKNavigation!, withError e: Error) {
        let e = e as NSError; if e.code == NSURLErrorCancelled || e.domain == "WebKitErrorDomain" { return }
        finding = false; pane.trouble.isHidden = false; pane.paint(self)
    }
    func webViewWebContentProcessDidTerminate(_ w: WKWebView) { w.reload() }
    func webView(_ w: WKWebView, decideMediaCapturePermissionsFor o: WKSecurityOrigin, initiatedBy f: WKFrameInfo, type: WKMediaCaptureType) async -> WKPermissionDecision { .deny }
    func webView(_ w: WKWebView, runJavaScriptAlertPanelWithMessage m: String, initiatedByFrame f: WKFrameInfo) async { _ = await say(m, choice: false) }
    func webView(_ w: WKWebView, runJavaScriptConfirmPanelWithMessage m: String, initiatedByFrame f: WKFrameInfo) async -> Bool { await say(m, choice: true) }
    private func say(_ m: String, choice: Bool) async -> Bool {
        guard let over = pane.window else { return false }
        let a = NSAlert(); a.messageText = site.name + " says"; a.informativeText = m; a.addButton(withTitle: "OK"); if choice { a.addButton(withTitle: "Cancel") }
        return await a.beginSheetModal(for: over) == .alertFirstButtonReturn
    }

    /// The words on the bar.
    var words: (String, String) {
        let name = title.isEmpty ? site.name : title
        if !pane.trouble.isHidden { return (name, "Not connected") }
        if finding { return (name, "Finding it on \(site.name)…") }
        if state.behind > 0 { return (name, state.behind < 60 ? "\(state.behind) seconds behind live" : "\(state.behind / 60) min behind live") }
        if match?["state"] as? String == "pre", !state.video { return (name, "It hasn't started yet") }
        if match != nil, found == nil, !state.video { return (name, "Choose it on this page") }
        return (name, title.isEmpty ? "" : "On " + site.name)
    }
}

/// The site's page. When the picture is small it lets scrolling through to the app's page under it.
@MainActor final class Picture: WKWebView {
    var under: (() -> WKWebView?)?
    override func scrollWheel(with e: NSEvent) { if let w = under?() { w.scrollWheel(with: e) } else { super.scrollWheel(with: e) } }
}

/// The video with its bar of buttons.
@MainActor final class Pane: NSView {
    weak var watch: Watch?, stage: Stage?
    let room = NSView(), bar = Bar(), trouble = NSStackView(), again = NSButton(title: "Try again", target: nil, action: nil), tug = Tug()
    let play = Key("play.fill", "Play", big: true), sound = Key("speaker.wave.2.fill", "Sound off"), live = NSButton(title: "Go to live", target: nil, action: nil)
    let side = Key("rectangle.split.2x1", "Beside the app"), full = Key("arrow.up.left.and.arrow.down.right", "Fill the window"), small = Key("pip", "Small, in a corner"), more = Key("ellipsis", "More"), shut = Key("xmark", "Close the video")
    private let name = NSTextField(labelWithString: ""), sub = NSTextField(labelWithString: ""), row = NSStackView(), wheel = NSProgressIndicator()
    private var place = Stage.Place.side, up = 0.0, hide: DispatchWorkItem?, over = false

    init() {
        super.init(frame: .zero); wantsLayer = true; layer?.backgroundColor = .black; layer?.masksToBounds = true; appearance = NSAppearance(named: .darkAqua); setAccessibilityElement(true); setAccessibilityRole(.group); setAccessibilityLabel("Match video")
        name.font = .systemFont(ofSize: 13, weight: .semibold); sub.font = .systemFont(ofSize: 11.5); sub.textColor = .secondaryLabelColor
        for l in [name, sub] { l.lineBreakMode = .byTruncatingTail; l.setContentCompressionResistancePriority(.init(1), for: .horizontal); l.setContentHuggingPriority(.init(1), for: .horizontal) }
        let words = NSStackView(views: [name, sub]); words.orientation = .vertical; words.alignment = .leading; words.spacing = 1; words.setHuggingPriority(.init(1), for: .horizontal)
        live.bezelStyle = .rounded; live.controlSize = .regular; live.bezelColor = .systemRed; live.isHidden = true; wheel.style = .spinning; wheel.controlSize = .small; wheel.isDisplayedWhenStopped = false
        row.setViews([play, sound, words, wheel, live, side, full, small, more, shut], in: .leading); row.spacing = 6; row.setCustomSpacing(10, after: sound); row.setCustomSpacing(12, after: words); row.setCustomSpacing(12, after: small); row.edgeInsets = NSEdgeInsets(top: 0, left: 10, bottom: 0, right: 10); row.distribution = .fill; row.detachesHiddenViews = true
        row.translatesAutoresizingMaskIntoConstraints = false; bar.addSubview(row); NSLayoutConstraint.activate([row.leadingAnchor.constraint(equalTo: bar.leadingAnchor), row.trailingAnchor.constraint(equalTo: bar.trailingAnchor), row.centerYAnchor.constraint(equalTo: bar.centerYAnchor)])
        let title = NSTextField(labelWithString: "It didn't open"), why = NSTextField(wrappingLabelWithString: "Check your internet, then try again."); title.font = .boldSystemFont(ofSize: 17); why.alignment = .center; why.textColor = .secondaryLabelColor
        trouble.orientation = .vertical; trouble.spacing = 10; [title, why, again].forEach(trouble.addArrangedSubview); trouble.isHidden = true
        for v in [room, trouble, bar, tug] as [NSView] { addSubview(v) }
        for (k, a) in [(play, #selector(doPlay)), (sound, #selector(doSound)), (side, #selector(doSide)), (full, #selector(doFull)), (small, #selector(doSmall)), (more, #selector(doMore)), (shut, #selector(doShut))] { k.target = self; k.action = a }; live.target = self; live.action = #selector(doLive)
        bar.carry = { [weak self] e in self?.stage?.carry(e) }; tug.pull = { [weak self] p in self?.stage?.stretch(p) }; tug.done = { [weak self] in self?.stage?.keep() }
    }
    required init?(coder: NSCoder) { nil }
    override var isFlipped: Bool { true }
    @objc private func doPlay() { watch?.press("play") }
    @objc private func doSound() { watch?.press("sound") }
    @objc private func doLive() { watch?.press("live") }
    @objc private func doSide() { stage?.place = .side }
    @objc private func doFull() { stage?.place = place == .full ? .side : .full }
    @objc private func doSmall() { stage?.place = .small }
    @objc private func doShut() { watch?.close() }
    @objc private func doMore() {
        guard let watch else { return }; let m = NSMenu(); m.autoenablesItems = false
        func add(_ t: String, _ on: Bool = true, _ f: @escaping () -> Void) { let i = Doing(t, f); i.isEnabled = on; m.addItem(i); if t == "Only the Video" { i.state = watch.fill ? .on : .off } }
        add("Only the Video") { watch.fill.toggle() }; m.addItem(.separator()); add("Back", watch.canBack) { watch.back() }; add("Reload") { watch.reload() }; add("Find the Match Again", !watch.event.isEmpty) { watch.again() }; m.addItem(.separator()); add("Open in Your Browser") { watch.outside() }
        m.popUp(positioning: nil, at: NSPoint(x: 0, y: more.isFlipped ? -6 : more.bounds.height + 6), in: more)
    }

    func settle(_ f: NSRect, _ p: Stage.Place, up u: Double) { let was = place; place = p; up = u; if frame != f { frame = f }; layer?.cornerRadius = p == .small ? 16 : 0; arrange(); if was != p { watch?.moved(); wake() } }
    override func resizeSubviews(withOldSize o: NSSize) { arrange() }
    func arrange() {
        let b = bounds; guard b.width > 0 else { return }
        bar.glass = place == .full
        if place == .full {
            room.frame = NSRect(x: 0, y: up, width: b.width, height: b.height - up); let w = min(680, b.width - 32); bar.frame = NSRect(x: (b.width - w) / 2, y: up + 14, width: w, height: Watch.bar); bar.layer?.cornerRadius = Watch.bar / 2
        } else { room.frame = NSRect(x: 0, y: up, width: b.width, height: max(0, b.height - up - Watch.bar)); bar.frame = NSRect(x: 0, y: b.height - Watch.bar, width: b.width, height: Watch.bar); bar.layer?.cornerRadius = 0; bar.isHidden = false; bar.alphaValue = 1 }
        trouble.frame = NSRect(x: room.frame.midX - 150, y: room.frame.midY - 60, width: 300, height: 120)
        let tight = b.width < 600; side.isHidden = place == .side || (tight && place == .full); small.isHidden = place == .small; full.isHidden = place == .small && b.width < 380; more.isHidden = place == .small && b.width < 460; sub.isHidden = false
        // The page is laid out as if it had a normal window, so making the video small never makes the site rebuild its player.
        for w in room.subviews.compactMap({ $0 as? WKWebView }) { let z = min(1, max(0.3, (room.bounds.width / 900 * 100).rounded() / 100)); if w.pageZoom != z { w.pageZoom = z } }
        tug.isHidden = place != .small; if let stage, place == .small { tug.right = !stage.onRight; tug.low = !stage.below; tug.frame = NSRect(x: tug.right ? b.width - 26 : 0, y: tug.low ? b.height - 26 : 0, width: 26, height: 26) }
    }
    func paint(_ w: Watch) {
        room.isHidden = !trouble.isHidden
        let s = w.state, t = w.words; if name.stringValue != t.0 { name.stringValue = t.0 }; if sub.stringValue != t.1 { sub.stringValue = t.1 }; sub.isHidden = t.1.isEmpty
        play.isEnabled = s.video; play.look(s.playing ? "pause.fill" : "play.fill", s.playing ? "Pause" : "Play"); sound.isEnabled = s.video; sound.look(s.silent ? "speaker.slash.fill" : "speaker.wave.2.fill", s.silent ? "Sound on" : "Sound off"); live.isHidden = s.behind == 0
        full.look(place == .full ? "arrow.down.right.and.arrow.up.left" : "arrow.up.left.and.arrow.down.right", place == .full ? "Back beside the app" : "Fill the window")
        t.1.hasPrefix("Finding") ? wheel.startAnimation(nil) : wheel.stopAnimation(nil)
    }

    // Over the whole window, the bar steps aside while you watch and comes back when the pointer moves.

    override func updateTrackingAreas() { super.updateTrackingAreas(); trackingAreas.forEach(removeTrackingArea); addTrackingArea(NSTrackingArea(rect: .zero, options: [.mouseMoved, .mouseEnteredAndExited, .activeInActiveApp, .inVisibleRect], owner: self)) }
    override func mouseMoved(with e: NSEvent) { wake() }
    override func mouseEntered(with e: NSEvent) { over = true; tug.show(true); wake() }
    override func mouseExited(with e: NSEvent) { over = false; tug.show(false) }
    func wake() {
        hide?.cancel(); hide = nil; guard place == .full else { return }; if bar.isHidden || bar.alphaValue < 1 { bar.isHidden = false; fade(1) }
        let h = DispatchWorkItem { [weak self] in guard let self, place == .full, watch?.state.playing == true, trouble.isHidden, !NSWorkspace.shared.isVoiceOverEnabled else { return }; let p = bar.convert(window?.mouseLocationOutsideOfEventStream ?? .zero, from: nil); if over, bar.bounds.contains(p) { return wake() }; fade(0) }
        hide = h; DispatchQueue.main.asyncAfter(deadline: .now() + 2.6, execute: h)
    }
    private func fade(_ to: Double) { NSAnimationContext.runAnimationGroup({ $0.duration = 0.2; bar.animator().alphaValue = to }, completionHandler: { [weak self] in MainActor.assumeIsolated { if let self, to == 0, self.place == .full, self.bar.alphaValue < 0.05 { self.bar.isHidden = true } } }) }
}

/// The strip the buttons sit on. When the video is small, dragging it moves the video.
@MainActor final class Bar: NSVisualEffectView {
    var carry: ((NSEvent) -> Void)?
    private let tint = NSView()
    /// Solid under the video. Glass over it, dark enough to read on any picture.
    var glass = false { didSet { if glass != oldValue { dress() } } }
    init() { super.init(frame: .zero); material = .hudWindow; blendingMode = .withinWindow; wantsLayer = true; layer?.masksToBounds = true; tint.wantsLayer = true; tint.autoresizingMask = [.width, .height]; addSubview(tint); dress() }
    private func dress() { state = glass ? .active : .inactive; tint.layer?.backgroundColor = NSColor(white: 0.07, alpha: glass ? 0.68 : 1).cgColor }
    required init?(coder: NSCoder) { nil }
    override func mouseDown(with e: NSEvent) { carry?(e) }
    override func mouseDragged(with e: NSEvent) { carry?(e) }
    override func mouseUp(with e: NSEvent) { carry?(e) }
}

/// The corner that resizes the small video.
@MainActor final class Tug: NSView {
    var right = false { didSet { needsDisplay = true } }
    var low = false { didSet { needsDisplay = true } }
    var pull: ((NSPoint) -> Void)?, done: (() -> Void)?
    override init(frame: NSRect) { super.init(frame: frame); wantsLayer = true; alphaValue = 0.35; toolTip = "Drag to resize"; setAccessibilityElement(true); setAccessibilityRole(.handle); setAccessibilityLabel("Resize the video") }
    required init?(coder: NSCoder) { nil }
    override var isFlipped: Bool { true }
    func show(_ on: Bool) { animator().alphaValue = on ? 1 : 0.35 }
    override func draw(_ r: NSRect) {
        let p = NSBezierPath(), x = right ? bounds.width - 8 : 8, y = low ? bounds.height - 8 : 8, dx = right ? -1.0 : 1, dy = low ? -1.0 : 1
        p.move(to: NSPoint(x: x + dx * 11, y: y)); p.line(to: NSPoint(x: x + dx * 4, y: y)); p.curve(to: NSPoint(x: x, y: y + dy * 4), controlPoint1: NSPoint(x: x + dx, y: y), controlPoint2: NSPoint(x: x, y: y + dy)); p.line(to: NSPoint(x: x, y: y + dy * 11))
        p.lineCapStyle = .round; NSColor(white: 0, alpha: 0.55).setStroke(); p.lineWidth = 5; p.stroke(); NSColor.white.setStroke(); p.lineWidth = 2.5; p.stroke()
    }
    override func resetCursorRects() { if #available(macOS 15.0, *) { addCursorRect(bounds, cursor: .frameResize(position: right ? (low ? .bottomRight : .topRight) : (low ? .bottomLeft : .topLeft), directions: .all)) } else { addCursorRect(bounds, cursor: .crosshair) } }
    override func mouseDown(with e: NSEvent) {}
    override func mouseDragged(with e: NSEvent) { pull?(e.locationInWindow) }
    override func mouseUp(with e: NSEvent) { done?() }
}

/// A round button with a picture on it.
@MainActor final class Key: NSButton {
    private var shows = "", big = false
    private var over = false { didSet { needsDisplay = true } }
    init(_ symbol: String, _ label: String, big: Bool = false) {
        super.init(frame: .zero); self.big = big; isBordered = false; bezelStyle = .regularSquare; imagePosition = .imageOnly; setButtonType(.momentaryChange); look(symbol, label); let s = big ? 42.0 : 34.0
        translatesAutoresizingMaskIntoConstraints = false; NSLayoutConstraint.activate([widthAnchor.constraint(equalToConstant: s), heightAnchor.constraint(equalToConstant: s)]); setContentCompressionResistancePriority(.required, for: .horizontal)
    }
    required init?(coder: NSCoder) { nil }
    func look(_ symbol: String, _ label: String) {
        guard symbol != shows else { return }; shows = symbol; image = NSImage(systemSymbolName: symbol, accessibilityDescription: label)?.withSymbolConfiguration(.init(pointSize: big ? 17 : 14, weight: big ? .bold : .medium)); contentTintColor = big ? .black : .white; toolTip = label; setAccessibilityLabel(label)
    }
    override func draw(_ r: NSRect) {
        let on = isEnabled, p = NSBezierPath(ovalIn: bounds.insetBy(dx: 0.5, dy: 0.5)); (big ? NSColor(white: 1, alpha: on ? (isHighlighted ? 0.75 : over ? 1 : 0.94) : 0.3) : NSColor(white: 1, alpha: isHighlighted ? 0.26 : over && on ? 0.16 : 0)).setFill(); p.fill(); super.draw(r)
    }
    override func updateTrackingAreas() { super.updateTrackingAreas(); trackingAreas.forEach(removeTrackingArea); addTrackingArea(NSTrackingArea(rect: .zero, options: [.mouseEnteredAndExited, .activeInActiveApp, .inVisibleRect], owner: self)) }
    override func mouseEntered(with e: NSEvent) { over = true }
    override func mouseExited(with e: NSEvent) { over = false }
    override func acceptsFirstMouse(for e: NSEvent?) -> Bool { true }
    override var alignmentRectInsets: NSEdgeInsets { NSEdgeInsets() }
}

/// A menu item that does one thing.
@MainActor final class Doing: NSMenuItem {
    private let f: () -> Void
    init(_ t: String, _ f: @escaping () -> Void) { self.f = f; super.init(title: t, action: #selector(go), keyEquivalent: ""); target = self }
    required init(coder: NSCoder) { fatalError() }
    @objc private func go() { f() }
}
