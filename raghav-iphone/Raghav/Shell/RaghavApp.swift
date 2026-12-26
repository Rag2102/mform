import QuickLook
import UIKit
import WebKit

@main final class RaghavApp: UIResponder, UIApplicationDelegate {
    func application(_ app: UIApplication, configurationForConnecting s: UISceneSession, options: UIScene.ConnectionOptions) -> UISceneConfiguration {
        let c = UISceneConfiguration(name: nil, sessionRole: s.role); c.delegateClass = Window.self; return c
    }
}

final class Window: UIResponder, UIWindowSceneDelegate {
    var window: UIWindow?
    func scene(_ scene: UIScene, willConnectTo session: UISceneSession, options: UIScene.ConnectionOptions) {
        guard let s = scene as? UIWindowScene else { return }
        let w = UIWindow(windowScene: s); w.backgroundColor = Home.dark; w.rootViewController = Home(); window = w; w.makeKeyAndVisible()
    }
    func sceneWillEnterForeground(_ scene: UIScene) { (window?.rootViewController as? Home)?.back() }
}

/// The whole app is one page. This holds it, and lends it the things only an iPhone app can do.
final class Home: UIViewController, WKScriptMessageHandlerWithReply, WKNavigationDelegate, WKUIDelegate, QLPreviewControllerDataSource {
    static let dark = UIColor(red: 0.106, green: 0.098, blue: 0.09, alpha: 1)
    private var engine: Engine?, web: WKWebView?, light = false, shown: URL?, first: (String, String)?
    private var ready = false { didSet { if ready, let f = first { first = nil; follow(f.0, f.1) } } }
    private let listener = Listener(), speaker = Speaker(), reminders = Reminders(), bump = UIImpactFeedbackGenerator(style: .light)

    override var preferredStatusBarStyle: UIStatusBarStyle { light ? .darkContent : .lightContent }
    override var supportedInterfaceOrientations: UIInterfaceOrientationMask { .allButUpsideDown }

    override func viewDidLoad() {
        super.viewDidLoad(); view.backgroundColor = Self.dark
        reminders.open = { [weak self] link, tab in self?.follow(link, tab) }
        listener.tell = { [weak self] kind, words in self?.call("hear", kind, words) }
        speaker.done = { [weak self] id in self?.call("spoken", id) }
        do {
            let engine = try Self.makeEngine(); self.engine = engine
            Task { build(engine, notify: await reminders.status()) }
        } catch {
            let l = UILabel(); l.text = "The app couldn't open its storage. Free some space on this iPhone, then open the app again."; l.numberOfLines = 0; l.textAlignment = .center; l.textColor = .white; l.font = .preferredFont(forTextStyle: .body)
            l.frame = view.bounds.insetBy(dx: 32, dy: 0); l.autoresizingMask = [.flexibleWidth, .flexibleHeight]; view.addSubview(l)
        }
    }
    /// Your data lives in the app's own private folder, which is part of the iPhone's normal backup.
    static func makeEngine() throws -> Engine {
        let b = Bundle.main, files = b.resourceURL!, data = try FileManager.default.url(for: .applicationSupportDirectory, in: .userDomainMask, appropriateFor: nil, create: true).appendingPathComponent("Raghav", isDirectory: true)
        let e = try Engine(web: files.appendingPathComponent("web"), extra: files.appendingPathComponent("phone"), data: data)
        // The very first time, start with the copy of your data that was packed when the app was built.
        if e.store.empty, let z = b.url(forResource: "start", withExtension: "zip"), let raw = try? Data(contentsOf: z, options: .alwaysMapped) { _ = try? e.store.restore(raw) }
        return e
    }
    private func build(_ engine: Engine, notify: String) {
        let c = WKWebViewConfiguration(); c.setURLSchemeHandler(Screens(engine), forURLScheme: Screens.scheme); c.allowsInlineMediaPlayback = true; c.mediaTypesRequiringUserActionForPlayback = []
        c.userContentController.addScriptMessageHandler(self, contentWorld: .page, name: "phone")
        c.userContentController.addUserScript(WKUserScript(source: "window.phoneNotify = \"\(notify)\"", injectionTime: .atDocumentStart, forMainFrameOnly: true))
        let w = WKWebView(frame: view.bounds, configuration: c); w.autoresizingMask = [.flexibleWidth, .flexibleHeight]; w.navigationDelegate = self; w.uiDelegate = self
        w.isOpaque = false; w.backgroundColor = Self.dark; w.underPageBackgroundColor = Self.dark; w.scrollView.contentInsetAdjustmentBehavior = .never; w.allowsLinkPreview = false; w.alpha = 0
        #if DEBUG
        w.isInspectable = true
        #endif
        view.addSubview(w); web = w; w.load(URLRequest(url: Screens.home)); back()
    }
    /// The app has come to the front: look for new matches and hackathons, and check whether reminders are still allowed.
    func back() {
        if let engine { Task { if await engine.keepFresh() { call("fresh") } } }
        Task { call("notify", await reminders.status()) }
    }
    private func call(_ what: String, _ args: Any...) {
        guard ready else { return }
        web?.callAsyncJavaScript("window.phone[what](...args)", arguments: ["what": what, "args": args], in: nil, in: .page) { _ in }
    }
    private func follow(_ link: String, _ tab: String) {
        guard ready else { first = (link, tab); return }
        if let u = URL(string: link), ["http", "https"].contains(u.scheme) { UIApplication.shared.open(u) } else if !tab.isEmpty { call("visit", tab) }
    }

    // What the page asks for

    func userContentController(_ c: WKUserContentController, didReceive m: WKScriptMessage) async -> (Any?, String?) {
        guard m.frameInfo.isMainFrame, m.frameInfo.securityOrigin.protocol == Screens.scheme else { return (nil, "blocked") }
        let j = J(m.body)
        switch j["do"].str {
        case "ready": ready = true; UIView.animate(withDuration: 0.35) { self.web?.alpha = 1 }
        case "look": light = j["light"].yes; let c = Self.colour(j["back"]) ?? Self.dark; web?.underPageBackgroundColor = c; view.backgroundColor = c; UIView.animate(withDuration: 0.3) { self.setNeedsStatusBarAppearanceUpdate() }
        case "listen": speaker.quiet(); await listener.start(j["names"].list.prefix(80).map(\.str))
        case "unlisten": listener.stop()
        case "hush": listener.drop()
        case "speak": speaker.say(j["text"].str, j["id"].int)
        case "quiet": speaker.quiet()
        case "ask-notify": return (await reminders.ask(), nil)
        case "settings": if let u = URL(string: j["what"].str == "notify" ? UIApplication.openNotificationSettingsURLString : UIApplication.openSettingsURLString) { await UIApplication.shared.open(u) }
        case "plan": await reminders.plan(j["list"].list)
        case "planned": return (await reminders.planned(), nil)
        case "portal":
            guard presentedViewController == nil else { break }
            let p = Portal(read: j["read"].str) { [weak self] rows in self?.call("ims", rows) }, n = UINavigationController(rootViewController: p)
            n.modalPresentationStyle = .fullScreen; n.overrideUserInterfaceStyle = light ? .light : .dark; present(n, animated: true)
        case "awake": UIApplication.shared.isIdleTimerDisabled = j["on"].yes
        case "tap": bump.impactOccurred()
        case "share": return (share(j["name"].str, j["text"].str), nil)
        case "backup":
            guard let engine else { return (nil, "no storage") }
            do { let u = try await Task.detached { try engine.store.backup() }.value; send(u) } catch { return (nil, "Couldn't make the backup.") }
        default: return (nil, "unknown")
        }
        return (nil, nil)
    }
    private static func colour(_ j: J) -> UIColor? { j.list.count == 3 ? UIColor(red: j[0].num / 255, green: j[1].num / 255, blue: j[2].num / 255, alpha: 1) : nil }

    /// Calendar files open in a preview with an "Add All" button. Everything else goes to the share sheet.
    private func share(_ name: String, _ text: String) -> Bool {
        let u = FileManager.default.temporaryDirectory.appendingPathComponent((name as NSString).lastPathComponent)
        guard (try? Data(text.utf8).write(to: u, options: .atomic)) != nil else { return false }
        if u.pathExtension == "ics" { shown = u; let q = QLPreviewController(); q.dataSource = self; present(q, animated: true) } else { send(u) }
        return true
    }
    private func send(_ u: URL) {
        let s = UIActivityViewController(activityItems: [u], applicationActivities: nil); s.popoverPresentationController?.sourceView = view; s.popoverPresentationController?.sourceRect = CGRect(x: view.bounds.midX, y: view.bounds.maxY - 80, width: 1, height: 1); present(s, animated: true)
    }
    func numberOfPreviewItems(in c: QLPreviewController) -> Int { shown == nil ? 0 : 1 }
    func previewController(_ c: QLPreviewController, previewItemAt i: Int) -> QLPreviewItem { shown! as NSURL }

    // Links leave the app: YouTube, scorecards, hackathon pages and class links open where they belong.

    func webView(_ w: WKWebView, decidePolicyFor a: WKNavigationAction) async -> WKNavigationActionPolicy {
        guard let u = a.request.url else { return .cancel }
        if u.scheme == Screens.scheme { return a.targetFrame == nil || a.targetFrame!.isMainFrame ? .allow : .cancel }
        if ["http", "https", "mailto", "tel"].contains(u.scheme ?? ""), a.navigationType == .linkActivated || a.targetFrame == nil { await UIApplication.shared.open(u) }
        return .cancel
    }
    func webView(_ w: WKWebView, createWebViewWith c: WKWebViewConfiguration, for a: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
        guard let u = a.request.url else { return nil }
        if ["http", "https"].contains(u.scheme ?? "") { UIApplication.shared.open(u) } else if u.scheme == Screens.scheme, let engine { Task { read(await engine.answer("GET", u.path, app: true)) } }
        return nil
    }
    /// Shows a plain text page, such as the licences.
    private func read(_ r: Engine.Reply) {
        guard r.type.hasPrefix("text/plain") else { return }
        let t = UITextView(); t.text = String(decoding: r.body, as: UTF8.self); t.isEditable = false; t.font = .preferredFont(forTextStyle: .footnote); t.textContainerInset = UIEdgeInsets(top: 16, left: 14, bottom: 16, right: 14)
        let v = UIViewController(); v.view = t; v.title = "Licences"; v.navigationItem.rightBarButtonItem = UIBarButtonItem(systemItem: .done, primaryAction: UIAction { [weak self] _ in self?.dismiss(animated: true) }); present(UINavigationController(rootViewController: v), animated: true)
    }
    /// iPhones close a page that has been in the background for long. Your data is already saved, so just open it again.
    func webViewWebContentProcessDidTerminate(_ w: WKWebView) { ready = false; listener.drop(); w.load(URLRequest(url: Screens.home)) }
    func webView(_ w: WKWebView, decideMediaCapturePermissionsFor o: WKSecurityOrigin, initiatedBy f: WKFrameInfo, type: WKMediaCaptureType) async -> WKPermissionDecision { .deny }
}
