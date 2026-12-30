import AppKit
import WebKit

@main enum Start {
    @MainActor static func main() { let app = NSApplication.shared, me = RaghavApp(); app.delegate = me; app.setActivationPolicy(.regular); withExtendedLifetime(me) { app.run() } }
}

@MainActor final class RaghavApp: NSObject, NSApplicationDelegate, NSMenuItemValidation {
    let home = Home()
    private static let places = [("Today", "today"), ("Calendar", "calendar"), ("Tasks", "tasks"), ("Habits", "habits"), ("College", "college"), ("Fitness", "fitness"), ("Money", "money"), ("Cricket", "cricket"), ("Sports", "sports"), ("Hackathons", "hackathons"), ("Travel", "travel"), ("Bucket list", "bucket"), ("Activity", "activity")]

    func applicationDidFinishLaunching(_ n: Notification) {
        menu(); home.show(); NSApp.activate()
        // The app can stay open for days, so it looks for new matches and hackathons by itself too.
        Timer.scheduledTimer(withTimeInterval: 1800, repeats: true) { [weak home] _ in Task { @MainActor in home?.back() } }
    }
    func applicationDidBecomeActive(_ n: Notification) { home.back() }
    /// Closing the window keeps the app in the Dock. Pressing it there brings the window back.
    func applicationShouldTerminateAfterLastWindowClosed(_ a: NSApplication) -> Bool { false }
    func applicationShouldHandleReopen(_ a: NSApplication, hasVisibleWindows some: Bool) -> Bool { if !some { home.show() }; return true }
    func applicationSupportsSecureRestorableState(_ a: NSApplication) -> Bool { true }
    /// Anything typed a moment ago is saved before the app closes.
    func applicationShouldTerminate(_ a: NSApplication) -> NSApplication.TerminateReply { home.leave { a.reply(toApplicationShouldTerminate: true) }; return .terminateLater }

    private func menu() {
        func item(_ t: String, _ a: Selector?, _ k: String = "", _ m: NSEvent.ModifierFlags = .command, _ to: AnyObject? = nil, _ r: Any? = nil) -> NSMenuItem { let i = NSMenuItem(title: t, action: a, keyEquivalent: k); i.keyEquivalentModifierMask = m; i.target = to; i.representedObject = r; return i }
        func add(_ t: String, _ items: [NSMenuItem]) -> NSMenu { let m = NSMenu(title: t); items.forEach(m.addItem); let i = NSMenuItem(); i.submenu = m; bar.addItem(i); return m }
        let bar = NSMenu(), line = { NSMenuItem.separator() }
        _ = add("Raghav", [item("About Raghav", #selector(NSApplication.orderFrontStandardAboutPanel(_:))), line(), item("Settings…", #selector(go), ",", .command, self, "me"), line(),
            item("Hide Raghav", #selector(NSApplication.hide(_:)), "h"), item("Hide Others", #selector(NSApplication.hideOtherApplications(_:)), "h", [.command, .option]), item("Show All", #selector(NSApplication.unhideAllApplications(_:))), line(), item("Quit Raghav", #selector(NSApplication.terminate(_:)), "q")])
        _ = add("File", [item("Save a Backup…", #selector(backup), "s", [.command, .shift], self), line(), item("Close Window", #selector(NSWindow.performClose(_:)), "w")])
        _ = add("Edit", [item("Undo", Selector(("undo:")), "z"), item("Redo", Selector(("redo:")), "z", [.command, .shift]), line(), item("Cut", #selector(NSText.cut(_:)), "x"), item("Copy", #selector(NSText.copy(_:)), "c"), item("Paste", #selector(NSText.paste(_:)), "v"), item("Select All", #selector(NSText.selectAll(_:)), "a")])
        _ = add("Go", Self.places.enumerated().map { i, p in item(p.0, #selector(go), i < 9 ? "\(i + 1)" : "", .command, self, p.1) })
        let plus = item("Zoom In", #selector(size), "=", .command, self, 1); plus.isHidden = true; plus.allowsKeyEquivalentWhenHidden = true  // so Command and = works without Shift
        _ = add("View", [item("Actual Size", #selector(size), "0", .command, self, 0), item("Zoom In", #selector(size), "+", .command, self, 1), plus, item("Zoom Out", #selector(size), "-", .command, self, -1), line(), item("Enter Full Screen", #selector(NSWindow.toggleFullScreen(_:)), "f", [.command, .control])])
        let far: NSEvent.ModifierFlags = [.command, .option]
        _ = add("Watch", Watch.sites.sorted { $0.value.name < $1.value.name }.map { item("Open " + $0.value.name, #selector(site), "", .command, self, $0.key) } + [line(), item("Play or Pause", #selector(watch), "p", far, self, "play"), item("Sound On or Off", #selector(watch), "m", far, self, "sound"), item("Go to Live", #selector(watch), "l", far, self, "live"), line(),
            item("Beside the App", #selector(watch), "1", far, self, "side"), item("Fill the Window", #selector(watch), "2", far, self, "full"), item("Small, in a Corner", #selector(watch), "3", far, self, "small"), item("Larger", #selector(watch), "+", far, self, "larger"), item("Smaller", #selector(watch), "-", far, self, "smaller"), line(),
            item("Find the Match Again", #selector(watch), "", .command, self, "again"), item("Close the Video", #selector(watch), "w", far, self, "close"), line(), item("Sign Out of These Sites…", #selector(forget), "", .command, self)])
        let w = add("Window", [item("Minimise", #selector(NSWindow.performMiniaturize(_:)), "m"), item("Zoom", #selector(NSWindow.performZoom(_:))), line(), item("Show Raghav", #selector(open), "1", [.command, .shift], self)])
        NSApp.mainMenu = bar; NSApp.windowsMenu = w
    }
    @objc private func go(_ i: NSMenuItem) { home.visit(i.representedObject as? String ?? "today") }
    @objc private func size(_ i: NSMenuItem) { home.size(i.representedObject as? Int ?? 0) }
    @objc private func open(_ i: NSMenuItem) { home.show() }
    @objc private func backup(_ i: NSMenuItem) { home.backup() }
    @objc private func site(_ i: NSMenuItem) { home.open(i.representedObject as? String ?? "", nil) }
    @objc private func forget(_ i: NSMenuItem) { home.forget() }
    @objc private func watch(_ i: NSMenuItem) {
        guard let w = home.watch, let what = i.representedObject as? String else { return }
        switch what { case "again": w.again(); case "close": w.close(); case "larger": home.stage.step(1); case "smaller": home.stage.step(-1); case "side", "full", "small": home.stage.place = .init(rawValue: what)!; default: w.press(what) }
    }
    func validateMenuItem(_ i: NSMenuItem) -> Bool {
        guard i.action == #selector(watch) else { return home.ready || i.action == #selector(open) }
        guard let w = home.watch, let what = i.representedObject as? String else { return false }
        if ["side", "full", "small"].contains(what) { i.state = home.stage.place.rawValue == what ? .on : .off }
        return switch what { case "play", "sound": w.state.video; case "live": w.state.behind > 0; case "again": !w.event.isEmpty; case "larger", "smaller": home.stage.place != .full; default: true }
    }
}
