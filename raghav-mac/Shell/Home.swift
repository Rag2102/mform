import AppKit
import UniformTypeIdentifiers
import WebKit

/// The whole app is one page. This holds it in a window, and lends it the things only a Mac app can do.
@MainActor final class Home: NSObject, NSWindowDelegate, WKScriptMessageHandlerWithReply, WKNavigationDelegate, WKUIDelegate {
    static let dark = NSColor(srgbRed: 0.106, green: 0.098, blue: 0.09, alpha: 1), zoom = "zoom"
    let window = NSWindow(contentRect: NSRect(x: 0, y: 0, width: 1240, height: 860), styleMask: [.titled, .closable, .miniaturizable, .resizable, .fullSizeContentView], backing: .buffered, defer: false)
    private(set) var web: WKWebView?, portal: Portal?
    private(set) var ready = false { didSet { if ready, let f = first { first = nil; follow(f.0, f.1) } } }
    private var engine: Engine?, first: (String, String)?, awake: NSObjectProtocol?, notes: NSWindow?
    private let listener = Listener(), speaker = Speaker(), reminders = Reminders()

    override init() {
        super.init()
        window.title = "Raghav"; window.titleVisibility = .hidden; window.titlebarAppearsTransparent = true; window.titlebarSeparatorStyle = .none; window.isReleasedWhenClosed = false; window.backgroundColor = Self.dark; window.appearance = NSAppearance(named: .darkAqua)
        window.minSize = NSSize(width: 420, height: 560); window.tabbingMode = .disallowed; window.collectionBehavior = .fullScreenPrimary; window.delegate = self; window.center(); window.setFrameAutosaveName("Main")
        reminders.open = { [weak self] link, tab in self?.follow(link, tab) }
        listener.tell = { [weak self] kind, words in self?.call("hear", kind, words) }
        speaker.done = { [weak self] id in self?.call("spoken", id) }
        do { let e = try Self.makeEngine(); engine = e; Task { build(e, notify: await reminders.status()) } } catch {
            let l = NSTextField(wrappingLabelWithString: "The app couldn't open its storage. Free some space on this Mac, then open the app again."); l.alignment = .center; l.textColor = .white; l.font = .systemFont(ofSize: 15)
            let v = window.contentView!; l.translatesAutoresizingMaskIntoConstraints = false; v.addSubview(l); NSLayoutConstraint.activate([l.centerXAnchor.constraint(equalTo: v.centerXAnchor), l.centerYAnchor.constraint(equalTo: v.centerYAnchor), l.widthAnchor.constraint(equalToConstant: 340)])
        }
    }
    /// Your data lives in Library/Application Support/Raghav in your home folder.
    static func makeEngine() throws -> Engine {
        let files = Bundle.main.resourceURL!, data = try FileManager.default.url(for: .applicationSupportDirectory, in: .userDomainMask, appropriateFor: nil, create: true).appendingPathComponent("Raghav", isDirectory: true)
        return try Engine(web: files.appendingPathComponent("web"), extra: files.appendingPathComponent("mac"), data: data)
    }
    private func build(_ engine: Engine, notify: String) {
        let c = WKWebViewConfiguration(); c.setURLSchemeHandler(Screens(engine), forURLScheme: Screens.scheme); c.mediaTypesRequiringUserActionForPlayback = []
        c.userContentController.addScriptMessageHandler(self, contentWorld: .page, name: "phone")
        c.userContentController.addUserScript(WKUserScript(source: "window.phoneNotify = \"\(notify)\"", injectionTime: .atDocumentStart, forMainFrameOnly: true))
        let v = window.contentView!, w = WKWebView(frame: v.bounds, configuration: c); w.autoresizingMask = [.width, .height]; w.navigationDelegate = self; w.uiDelegate = self
        w.underPageBackgroundColor = Self.dark; w.allowsLinkPreview = false; w.alphaValue = 0; w.pageZoom = UserDefaults.standard.object(forKey: Self.zoom) as? Double ?? 1
        v.addSubview(w); web = w; w.load(URLRequest(url: Screens.home)); window.makeFirstResponder(w); back()
    }

    // The window

    func show() { if window.isMiniaturized { window.deminiaturize(nil) }; window.makeKeyAndOrderFront(nil); if let web { window.makeFirstResponder(web) } }
    private func appear() { NSAnimationContext.runAnimationGroup { $0.duration = 0.35; web?.animator().alphaValue = 1 } }
    func visit(_ tab: String) { show(); call("visit", tab) }
    /// Makes everything larger or smaller, and remembers it.
    func size(_ step: Int) { guard let web else { return }; let z = step == 0 ? 1 : min(2, max(0.6, web.pageZoom + Double(step) * 0.1)); web.pageZoom = z; UserDefaults.standard.set(z, forKey: Self.zoom); full() }
    func windowDidEnterFullScreen(_ n: Notification) { full() }
    func windowDidExitFullScreen(_ n: Notification) { full() }
    /// The screens leave room at the top for the three window buttons, which full screen doesn't have.
    private func full() { call("frame", window.styleMask.contains(.fullScreen) ? 0 : 28 / (web?.pageZoom ?? 1)) }
    /// The app has come to the front: look for new matches and hackathons, and check whether reminders are still allowed.
    func back() {
        if let engine { Task { if await engine.keepFresh() { call("fresh") } } }
        call("back"); Task { call("notify", await reminders.status()) }
    }
    /// Saves what's left to save, but never keeps you waiting for more than three seconds.
    func leave(_ done: @escaping () -> Void) {
        var end: (() -> Void)? = done; let finish = { end?(); end = nil }
        guard ready, let web else { return DispatchQueue.main.async { finish() } }
        listener.drop(); speaker.quiet(); web.callAsyncJavaScript("await window.phone.leave()", arguments: [:], in: nil, in: .page) { _ in finish() }
        DispatchQueue.main.asyncAfter(deadline: .now() + 3) { finish() }
    }
    private func call(_ what: String, _ args: Any...) {
        guard ready else { return }
        web?.callAsyncJavaScript("window.phone[what](...args)", arguments: ["what": what, "args": args], in: nil, in: .page) { _ in }
    }
    private func follow(_ link: String, _ tab: String) {
        guard ready else { first = (link, tab); return }
        if let u = URL(string: link), ["http", "https"].contains(u.scheme) { NSWorkspace.shared.open(u) } else { visit(tab.isEmpty ? "today" : tab) }
    }

    // What the page asks for

    func userContentController(_ c: WKUserContentController, didReceive m: WKScriptMessage) async -> (Any?, String?) {
        guard m.frameInfo.isMainFrame, m.frameInfo.securityOrigin.protocol == Screens.scheme else { return (nil, "blocked") }
        let j = J(m.body)
        switch j["do"].str {
        case "ready": ready = true; full(); appear()
        case "look": let back = Self.colour(j["back"]) ?? Self.dark; web?.underPageBackgroundColor = back; window.backgroundColor = back; window.appearance = NSAppearance(named: j["light"].yes ? .aqua : .darkAqua)
        case "listen": speaker.quiet(); await listener.start(j["names"].list.prefix(80).map(\.str))
        case "unlisten": listener.stop()
        case "hush": listener.drop()
        case "speak": speaker.say(j["text"].str, j["id"].int)
        case "quiet": speaker.quiet()
        case "ask-notify": return (await reminders.ask(), nil)
        case "settings": settings(j["what"].str)
        case "plan": await reminders.plan(j["list"].list)
        case "planned": return (await reminders.planned(), nil)
        case "portal":
            if let portal { portal.window.makeKeyAndOrderFront(nil); break }
            portal = Portal(read: j["read"].str, over: window) { [weak self] rows in guard let self else { return }; portal = nil; if let rows { show(); call("ims", rows) } }
        case "awake": stayAwake(j["on"].yes)
        case "tap": break
        case "share": return (share(j["name"].str, j["text"].str), nil)
        case "backup": backup()
        default: return (nil, "unknown")
        }
        return (nil, nil)
    }
    private static func colour(_ j: J) -> NSColor? { j.list.count == 3 ? NSColor(srgbRed: j[0].num / 255, green: j[1].num / 255, blue: j[2].num / 255, alpha: 1) : nil }
    private func settings(_ what: String) {
        let to = what == "notify" ? "com.apple.Notifications-Settings.extension?id=\(Bundle.main.bundleIdentifier ?? "")" : what == "keyboard" ? "com.apple.Keyboard-Settings.extension" : "com.apple.settings.PrivacySecurity.extension?Privacy_Microphone"
        if let u = URL(string: "x-apple.systempreferences:" + to) { NSWorkspace.shared.open(u) }
    }
    /// Keeps the screen on during a workout.
    private func stayAwake(_ on: Bool) {
        if let awake { ProcessInfo.processInfo.endActivity(awake); self.awake = nil }
        if on { awake = ProcessInfo.processInfo.beginActivity(options: [.idleDisplaySleepDisabled, .userInitiated], reason: "Workout") }
    }

    // Files

    func backup() {
        guard let engine else { return }
        Task { do { let u = try await Task.detached { try engine.store.backup() }.value; save(u) } catch { say("Couldn't make the backup.", "There may not be enough free space on this Mac.") } }
    }
    /// Calendar files open in Calendar. Everything else asks where to be saved.
    private func share(_ name: String, _ text: String) -> Bool {
        let u = FileManager.default.temporaryDirectory.appendingPathComponent((name as NSString).lastPathComponent)
        guard (try? Data(text.utf8).write(to: u, options: .atomic)) != nil else { return false }
        if u.pathExtension == "ics" { return NSWorkspace.shared.open(u) }
        save(u); return true
    }
    private func save(_ from: URL) {
        let p = NSSavePanel(); p.nameFieldStringValue = from.lastPathComponent; p.canCreateDirectories = true; if let t = UTType(filenameExtension: from.pathExtension) { p.allowedContentTypes = [t] }
        show(); p.beginSheetModal(for: window) { [weak self] r in
            defer { try? FileManager.default.removeItem(at: from) }; guard r == .OK, let to = p.url else { return }
            if let why = Self.put(from, to) { self?.say("Couldn't save it there.", why) }
        }
    }
    /// Copies the file into place. An older file of the same name is replaced only once the new one is complete.
    static func put(_ from: URL, _ to: URL) -> String? {
        do { let near = try FileManager.default.url(for: .itemReplacementDirectory, in: .userDomainMask, appropriateFor: to, create: true), new = near.appendingPathComponent(to.lastPathComponent)
            defer { try? FileManager.default.removeItem(at: near) }
            try FileManager.default.copyItem(at: from, to: new)
            if FileManager.default.fileExists(atPath: to.path) { _ = try FileManager.default.replaceItemAt(to, withItemAt: new) } else { try FileManager.default.moveItem(at: new, to: to) }
            return nil
        } catch { return error.localizedDescription }
    }
    private func say(_ title: String, _ more: String) { let a = NSAlert(); a.messageText = title; a.informativeText = more; show(); a.beginSheetModal(for: window) }
    func webView(_ w: WKWebView, runOpenPanelWith o: WKOpenPanelParameters, initiatedByFrame f: WKFrameInfo) async -> [URL]? {
        let p = NSOpenPanel(); p.allowsMultipleSelection = o.allowsMultipleSelection; p.canChooseDirectories = false; return await p.beginSheetModal(for: window) == .OK ? p.urls : nil
    }

    // Links leave the app: YouTube, scorecards, hackathon pages and class links open in your browser.

    func webView(_ w: WKWebView, decidePolicyFor a: WKNavigationAction) async -> WKNavigationActionPolicy {
        guard let u = a.request.url else { return .cancel }
        if u.scheme == Screens.scheme { return a.targetFrame == nil || a.targetFrame!.isMainFrame ? .allow : .cancel }
        if ["http", "https", "mailto", "tel"].contains(u.scheme ?? ""), a.navigationType == .linkActivated || a.targetFrame == nil { NSWorkspace.shared.open(u) }
        return .cancel
    }
    func webView(_ w: WKWebView, createWebViewWith c: WKWebViewConfiguration, for a: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
        guard let u = a.request.url else { return nil }
        if ["http", "https"].contains(u.scheme ?? "") { NSWorkspace.shared.open(u) } else if u.scheme == Screens.scheme, let engine { Task { read(await engine.answer("GET", u.path, app: true)) } }
        return nil
    }
    /// Shows a plain text page, such as the licences.
    private func read(_ r: Engine.Reply) {
        guard r.type.hasPrefix("text/plain") else { return }
        let s = NSTextView.scrollableTextView(), t = s.documentView as! NSTextView; t.string = String(decoding: r.body, as: UTF8.self); t.isEditable = false; t.font = .systemFont(ofSize: 12); t.textContainerInset = NSSize(width: 14, height: 14)
        let n = notes ?? NSWindow(contentRect: NSRect(x: 0, y: 0, width: 560, height: 560), styleMask: [.titled, .closable, .resizable], backing: .buffered, defer: false)
        if notes == nil { n.isReleasedWhenClosed = false; n.title = "Licences"; n.center(); notes = n }; n.contentView = s; n.makeKeyAndOrderFront(nil)
    }
    /// If macOS closes the page to free memory, open it again. Your data is already saved.
    func webViewWebContentProcessDidTerminate(_ w: WKWebView) { ready = false; listener.drop(); w.load(URLRequest(url: Screens.home)) }
    func webView(_ w: WKWebView, decideMediaCapturePermissionsFor o: WKSecurityOrigin, initiatedBy f: WKFrameInfo, type: WKMediaCaptureType) async -> WKPermissionDecision { .deny }
}
