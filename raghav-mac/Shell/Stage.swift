import AppKit
import WebKit

/// Holds the app's page and, while a match is on, the video: beside the page, over the whole window, or small in a corner. Every size can be dragged.
@MainActor final class Stage: NSView {
    enum Place: String { case side, full, small }
    struct Plan: Equatable { var show = NSRect.zero, page = NSRect.zero, stacked = false }
    /// The smallest the page and the video may be when they share the window.
    static let page = 380.0, video = 420.0, gap = 18.0

    var web: WKWebView? { didSet { if let web { addSubview(web, positioned: .below, relativeTo: shade); arrange() } } }
    var show: Watch? { didSet { oldValue?.pane.removeFromSuperview(); if let show { addSubview(show.pane, positioned: .above, relativeTo: shade) }; addSubview(grip, positioned: .above, relativeTo: nil); arrange() } }
    var place = Place.side { didSet { if place != oldValue { arrange(); changed?() } } }
    /// The height of the strip with the window's three buttons. Full screen has none.
    var up = 28.0 { didSet { if up != oldValue { arrange() } } }
    /// Called when the place changes, and after a drag.
    var changed: (() -> Void)?
    private(set) var plan = Plan()
    private let grip = Grip(), shade = NSView()

    /// How the space is shared, kept between matches: the page's width beside the video, the video's height above the page, the small video's width, and its corner (0 bottom right, 1 bottom left, 2 top right, 3 top left).
    private var beside = kept("watch-beside", 470), above = kept("watch-above", 0), small = kept("watch-small", 420), corner = Int(kept("watch-corner", 0))
    private static func kept(_ k: String, _ or: Double) -> Double { UserDefaults.standard.object(forKey: k) as? Double ?? or }

    override init(frame: NSRect) {
        super.init(frame: frame); wantsLayer = true; shade.wantsLayer = true; shade.isHidden = true
        shade.layer?.shadowColor = .black; shade.layer?.shadowOpacity = 0.55; shade.layer?.shadowRadius = 22; shade.layer?.shadowOffset = CGSize(width: 0, height: -8); addSubview(shade); addSubview(grip)
        grip.moved = { [weak self] p in self?.divide(p) }; grip.done = { [weak self] in self?.keep() }
    }
    required init?(coder: NSCoder) { nil }
    override var isFlipped: Bool { true }
    override func resizeSubviews(withOldSize o: NSSize) { arrange() }

    static func plan(_ s: NSSize, _ place: Place, beside: Double, above: Double, small: Double, corner: Int, bar: Double, up: Double) -> Plan {
        let all = NSRect(origin: .zero, size: s)
        switch place {
        case .full: return Plan(show: all, page: all)
        case .small:
            let w = min(max(small, 280), max(280, s.width * 0.72), max(280, (s.height * 0.72 - bar) * 16 / 9), s.width - 2 * gap), h = (w * 9 / 16).rounded() + bar
            return Plan(show: NSRect(x: corner % 2 == 0 ? s.width - w - gap : gap, y: corner < 2 ? s.height - h - gap : up + 10, width: w.rounded(), height: h), page: all)
        case .side where s.width >= video + page:
            let p = min(max(beside, page), s.width - video).rounded()
            return Plan(show: NSRect(x: 0, y: 0, width: s.width - p, height: s.height), page: NSRect(x: s.width - p, y: 0, width: p, height: s.height))
        case .side:
            let natural = s.width * 9 / 16 + bar + up, h = min(max(above > 0 ? above : natural, 200 + up), max(200 + up, s.height - 220)).rounded()
            return Plan(show: NSRect(x: 0, y: 0, width: s.width, height: h), page: NSRect(x: 0, y: h, width: s.width, height: s.height - h), stacked: true)
        }
    }
    func arrange() {
        guard let web else { return }
        guard let show else { plan = Plan(page: bounds); web.frame = bounds; web.isHidden = false; grip.isHidden = true; shade.isHidden = true; return }
        let was = plan.stacked; plan = Self.plan(bounds.size, place, beside: beside, above: above, small: small, corner: corner, bar: Watch.bar, up: up)
        web.isHidden = place == .full; if place != .full, web.frame != plan.page { web.frame = plan.page }
        CATransaction.begin(); CATransaction.setDisableActions(true)
        show.pane.settle(plan.show, place, up: place == .small ? 0 : up); shade.isHidden = place != .small; shade.frame = plan.show; shade.layer?.shadowPath = CGPath(roundedRect: shade.bounds, cornerWidth: 16, cornerHeight: 16, transform: nil)
        CATransaction.commit()
        grip.isHidden = place != .side; grip.across = plan.stacked; let e = plan.show; grip.frame = plan.stacked ? NSRect(x: 0, y: e.maxY - 5, width: e.width, height: 10) : NSRect(x: e.maxX - 5, y: 0, width: 10, height: e.height); window?.invalidateCursorRects(for: grip)
        if was != plan.stacked { changed?() }
    }

    // Dragging

    private func divide(_ p: NSPoint) { if plan.stacked { above = Double(p.y) } else { beside = Double(bounds.width - p.x) }; arrange() }
    private var from: (NSPoint, NSRect)?
    /// Moves the small video with the pointer. Let go, and it settles in the nearest corner.
    func carry(_ e: NSEvent) {
        guard place == .small, let show else { return }; let p = convert(e.locationInWindow, from: nil)
        switch e.type {
        case .leftMouseDown: from = (p, plan.show)
        case .leftMouseDragged: guard let from else { return }
            let r = from.1.offsetBy(dx: p.x - from.0.x, dy: p.y - from.0.y); CATransaction.begin(); CATransaction.setDisableActions(true); show.pane.frame = r; shade.frame = r; CATransaction.commit()
        default: guard from != nil else { return }; from = nil; let r = show.pane.frame
            corner = (r.midX < bounds.midX ? 1 : 0) + (r.midY < bounds.midY ? 2 : 0); let to = Self.plan(bounds.size, place, beside: beside, above: above, small: small, corner: corner, bar: Watch.bar, up: up).show
            NSAnimationContext.runAnimationGroup({ $0.duration = NSWorkspace.shared.accessibilityDisplayShouldReduceMotion ? 0 : 0.22; $0.timingFunction = CAMediaTimingFunction(name: .easeOut); show.pane.animator().frame = to; shade.animator().frame = to }, completionHandler: { [weak self] in MainActor.assumeIsolated { self?.arrange(); self?.keep() } })
        }
    }
    /// Resizes the small video from the edge that faces the middle of the window.
    func stretch(_ p: NSPoint) { let x = convert(p, from: nil).x; small = Double(corner % 2 == 0 ? plan.show.maxX - x : x - plan.show.minX); small = max(280, small); arrange(); small = Double(plan.show.width) }
    var onRight: Bool { corner % 2 == 0 }; var below: Bool { corner < 2 }
    func keep() { let d = UserDefaults.standard; d.set(beside, forKey: "watch-beside"); d.set(above, forKey: "watch-above"); d.set(small, forKey: "watch-small"); d.set(Double(corner), forKey: "watch-corner"); changed?() }
    /// Used by View menu keys: a step larger or smaller, in whichever place it is.
    func step(_ n: Double) { switch place { case .small: small = max(280, Double(plan.show.width) + n * 60); case .side where plan.stacked: above = Double(plan.show.height) + n * 50; case .side: beside = Double(plan.page.width) - n * 60; case .full: return }; arrange(); if place == .small { small = Double(plan.show.width) } else if plan.stacked { above = Double(plan.show.height) } else { beside = Double(plan.page.width) }; keep() }
}

/// The line between the video and the page. Drag it to share the space differently.
@MainActor final class Grip: NSView {
    var across = false, moved: ((NSPoint) -> Void)?, done: (() -> Void)?
    private let line = CALayer(); private var over = false { didSet { paint() } }
    override init(frame: NSRect) { super.init(frame: frame); wantsLayer = true; layer?.addSublayer(line); line.cornerRadius = 2; paint(); toolTip = "Drag to resize"; setAccessibilityElement(true); setAccessibilityRole(.splitter); setAccessibilityLabel("Size of the video") }
    required init?(coder: NSCoder) { nil }
    override var isFlipped: Bool { true }
    override func resetCursorRects() { addCursorRect(bounds, cursor: across ? .resizeUpDown : .resizeLeftRight) }
    override func setFrameSize(_ s: NSSize) { super.setFrameSize(s); paint() }
    private func paint() { CATransaction.begin(); CATransaction.setDisableActions(true); let n = over ? 72.0 : 40.0; line.frame = across ? NSRect(x: bounds.midX - n / 2, y: bounds.midY - 2, width: n, height: 4) : NSRect(x: bounds.midX - 2, y: bounds.midY - n / 2, width: 4, height: n); line.backgroundColor = NSColor(white: 0.62, alpha: over ? 0.95 : 0.6).cgColor; CATransaction.commit() }
    override func updateTrackingAreas() { super.updateTrackingAreas(); trackingAreas.forEach(removeTrackingArea); addTrackingArea(NSTrackingArea(rect: .zero, options: [.mouseEnteredAndExited, .activeInActiveApp, .inVisibleRect], owner: self)) }
    override func mouseEntered(with e: NSEvent) { over = true }
    override func mouseExited(with e: NSEvent) { over = false }
    override func mouseDown(with e: NSEvent) {}
    override func mouseDragged(with e: NSEvent) { if let superview { moved?(superview.convert(e.locationInWindow, from: nil)) } }
    override func mouseUp(with e: NSEvent) { done?() }
}
