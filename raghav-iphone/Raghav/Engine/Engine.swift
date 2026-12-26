import Foundation

/// Answers what the screens ask for. This does inside the iPhone and Mac apps what the small server does for the browser.
final class Engine {
    struct Reply { var code = 200, type = "application/json", body = Data(), keep = false }
    let store: Store, web: URL, extra: URL?
    private let memory = Memory(), finder = PhotoFinder(), gate = NSLock()
    private var refreshing = false
    static let stale = 6.0 * 3600, damaged = "Your saved data can't be read. Open Me and restore a backup."
    static let types = ["html": "text/html; charset=utf-8", "css": "text/css; charset=utf-8", "js": "text/javascript; charset=utf-8", "json": "application/json", "jpg": "image/jpeg", "svg": "image/svg+xml", "webmanifest": "application/manifest+json", "txt": "text/plain; charset=utf-8"]

    /// `web` holds the screens, `extra` the few files only the app uses.
    init(web: URL, extra: URL? = nil, data: URL) throws { self.web = web; self.extra = extra; store = try Store(data) }

    private func ok(_ v: Any?) -> Reply { Reply(body: JSONText.data(v)) }
    private func no(_ code: Int, _ why: String) -> Reply { Reply(code: code, body: JSONText.data(["error": why])) }

    func answer(_ method: String, _ path: String, app: Bool, body: Data = Data()) async -> Reply {
        if method != "GET" && !app { return no(403, "blocked") }
        switch method {
        case "GET": return await get(path)
        case "PUT" where path == "/api/state":
            do {
                switch try store.save(body) {
                case .saved(let rev): return ok(["rev": rev])
                case .stale(let now): return Reply(code: 409, body: now)
                case .bad: return no(400, "bad data")
                }
            } catch is Store.Damaged { return no(500, Self.damaged) } catch { return no(507, "There isn't enough free space to save that.") }
        case "POST": return await post(path, body)
        case "DELETE" where path.hasPrefix("/api/photos/") && Store.photoName.fits(String(path.dropFirst(12))): store.removePhoto(String(path.dropFirst(12))); return ok(["ok": true])
        default: return no(403, "blocked")
        }
    }

    private static let match = Rx("^/api/match/(\\d{1,9})/(\\d{1,9})$")
    private func get(_ path: String) async -> Reply {
        switch path {
        case "/api/state":
            do { return Reply(body: try store.load()) } catch { return no(500, Self.damaged) }
        case "/api/feed": return Reply(body: (try? Data(contentsOf: store.feed)) ?? JSONText.data(["updated": nil, "sources": [String: Any?](), "matches": [Any?](), "hackathons": [Any?]()] as [String: Any?]))
        case "/api/live":
            do { return Reply(body: try await memory.get("live", for: { _ in 20 }) { JSONText.data(try await Feeds.cricketPage()) }) } catch { return no(502, "scores unavailable") }
        case "/api/band": return ok(["setup": false, "on": false, "again": false, "last": nil, "sees": [Any?]()] as [String: Any?])
        case "/api/photos": return ok(store.photoList())
        default: break
        }
        if let m = Self.match.parts(path) {
            let age = { (d: Data) -> Double in let j = try? J(data: d), s = j?["state"].str; return j?["pause"].yes == true ? 45 : s == "in" ? 12 : s == "post" ? 600 : 120 }
            do { return Reply(body: try await memory.get("match/" + m[1], for: age) { JSONText.data(try await Cricket.load(m[0], m[1])) }) } catch { return no(502, "The scorecard couldn't be loaded. Try again in a moment.") }
        }
        if path.hasPrefix("/api/table/"), let cup = Feeds.cups.first(where: { path == "/api/table/" + $0.key }) {
            do { return Reply(body: try await memory.get("table/" + cup.key, for: { _ in 600 }) { JSONText.data(try await Cricket.table(cup.number)) }) } catch { return no(502, "The points table couldn't be loaded.") }
        }
        if path.hasPrefix("/photos/") { return store.photo(String(path.dropFirst(8))).map { Reply(type: "image/jpeg", body: $0, keep: true) } ?? no(404, "not found") }
        if path.hasPrefix("/api/") { return no(404, "not found") }
        return file(path == "/" ? "index.html" : String(path.dropFirst()))
    }
    private func file(_ name: String) -> Reply {
        for root in [web, extra].compactMap({ $0?.resolvingSymlinksInPath() }) {
            let u = root.appendingPathComponent(name).standardizedFileURL.resolvingSymlinksInPath()
            if u.path.hasPrefix(root.path + "/"), let d = try? Data(contentsOf: u) { return Reply(type: Self.types[u.pathExtension] ?? "application/octet-stream", body: d) }
        }
        return no(404, "not found")
    }

    private static let odd = Rx("[^\\w\\s'-]+")
    private func post(_ path: String, _ body: Data) async -> Reply {
        if path.hasPrefix("/api/part/") { return store.addPart(String(path.dropFirst(10)), body) ? ok(["ok": true]) : no(400, "That file is too large.") }
        switch path {
        case "/api/refresh": return ok(["ran": await refresh()])
        case "/api/photos":
            guard !body.isEmpty, body.count <= Store.photoMax else { return no(400, "Photo is too large.") }
            guard Store.isJPEG(body) else { return no(400, "Not a photo.") }
            do { return ok(["name": try store.addPhoto(body)]) } catch { return no(507, "There isn't enough free space for that photo.") }
        case "/api/find-photo":
            guard let ask = try? J(data: body), ask["q"].v is [Any], ask["q"].list.allSatisfy({ $0.v is String }) else { return no(400, "bad data") }
            let q = ask["q"].list.prefix(4).map { Words.cut(Self.odd.replace($0.str, " "), 80).trimmingCharacters(in: .whitespaces) }.filter { !$0.isEmpty }
            do {
                guard let (x, raw) = try await finder.find(q, seen: ask["seen"].list.map(\.str).suffix(60)) else { return no(404, "No photo found.") }
                return ok(["title": x.title, "by": x.by, "licence": x.licence, "page": x.page, "key": x.key, "f": try store.addPhoto(raw)])
            } catch is PhotoFinder.Busy { return no(503, "The photo library is busy.") } catch { return no(502, "The photo library couldn't be reached.") }
        case "/api/restore":
            do { return ok(["photos": try store.restore(body)]) } catch { return no(400, "That file isn't a backup from this app.") }
        default: return no(404, "not found")
        }
    }

    /// Fetches the listings again. Returns false when that is already happening.
    @discardableResult func refresh() async -> Bool {
        guard gate.withLock({ let free = !refreshing; refreshing = true; return free }) else { return false }
        defer { gate.withLock { refreshing = false } }
        let feed = await Feeds.refresh((try? J(data: Data(contentsOf: store.feed))) ?? J(nil))
        try? JSONText.data(feed).write(to: store.feed, options: .atomic); return true
    }
    /// Refreshes when the last listings are more than six hours old. True when there is something new.
    @discardableResult func keepFresh() async -> Bool {
        let at = (try? FileManager.default.attributesOfItem(atPath: store.feed.path))?[.modificationDate] as? Date ?? .distantPast
        return Date().timeIntervalSince(at) > Self.stale ? await refresh() : false
    }
}
