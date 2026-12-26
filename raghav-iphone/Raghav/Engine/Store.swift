import Foundation

/// Everything you type is kept here: my-data.json, your photos, and a copy for each of the last 14 days you used the app.
final class Store {
    struct Damaged: Error {}
    static let stateMax = 20_000_000, photoMax = 15_000_000, backupMax = 600_000_000
    static let photoName = Rx("[0-9a-f]{12}\\.jpg"), daily = Rx("my-data-\\d{4}-\\d\\d-\\d\\d\\.json")
    let root: URL, mine: URL, photos: URL, backups: URL, feed: URL, parts: URL
    private let lock = NSLock(), files = FileManager.default

    init(_ root: URL) throws {
        self.root = root; mine = root.appendingPathComponent("my-data.json"); feed = root.appendingPathComponent("feed.json")
        photos = root.appendingPathComponent("photos", isDirectory: true); backups = root.appendingPathComponent("backups", isDirectory: true)
        parts = files.temporaryDirectory.appendingPathComponent("raghav-parts-\(ProcessInfo.processInfo.processIdentifier)", isDirectory: true)
        for d in [photos, backups, parts] { try files.createDirectory(at: d, withIntermediateDirectories: true) }
    }

    struct Saved { var rev: Int, state: Data }  // the state is kept as the text it was saved as
    static func parse(_ raw: Data) -> Saved? {
        guard let all = try? JSONSerialization.jsonObject(with: raw) as? [String: Any], let rev = all["rev"] as? Int, all["state"] is [String: Any] || all["state"] is NSNull,
              let at = JSONText.places(raw)["state"] else { return nil }
        return Saved(rev: rev, state: raw.subdata(in: at))
    }
    private func file(_ s: Saved) -> Data { Data("{\"rev\": \(s.rev), \"state\": ".utf8) + s.state + Data("}".utf8) }

    private func read() throws -> Saved {
        guard files.fileExists(atPath: mine.path) else { return Saved(rev: 0, state: Data("null".utf8)) }
        guard let raw = try? Data(contentsOf: mine), let s = Self.parse(raw) else { throw Damaged() }
        return s
    }
    /// If the saved file can't be read, it is put aside and the newest readable copy takes its place.
    private func readOrRecover() throws -> (Saved, String?) {
        do { return (try read(), nil) } catch {
            for name in copies().filter(Self.daily.fits).reversed() {
                guard let raw = try? Data(contentsOf: backups.appendingPathComponent(name)), let s = Self.parse(raw) else { continue }
                try? files.moveItem(at: mine, to: backups.appendingPathComponent("damaged-\(Day.here("yyyy-MM-dd-HHmmss")).json"))
                try file(s).write(to: mine, options: .atomic)
                return (s, String(name.dropFirst(8).prefix(10)))
            }
            throw Damaged()
        }
    }
    private func copies() -> [String] { ((try? files.contentsOfDirectory(atPath: backups.path)) ?? []).sorted() }
    private func keepCopy(_ label: String? = nil) {
        guard files.fileExists(atPath: mine.path) else { return }
        let to = backups.appendingPathComponent("my-data-\(label ?? Day.here()).json")
        if label != nil || !files.fileExists(atPath: to.path) { if let raw = try? Data(contentsOf: mine) { try? raw.write(to: to, options: .atomic) } }
        for old in copies().filter(Self.daily.fits).dropLast(14) { try? files.removeItem(at: backups.appendingPathComponent(old)) }
    }

    func load() throws -> Data {
        lock.lock(); defer { lock.unlock() }
        let (s, from) = try readOrRecover(); guard let from else { return file(s) }
        return file(s).dropLast() + Data(", \"recovered\": \"\(from)\"}".utf8)
    }
    var empty: Bool { !files.fileExists(atPath: mine.path) }

    enum Change { case saved(Int), stale(Data), bad }
    func save(_ raw: Data) throws -> Change {
        guard raw.count <= Self.stateMax, let new = Self.parse(raw), new.state.first == 123 else { return .bad }
        lock.lock(); defer { lock.unlock() }
        let now = try read(); guard new.rev == now.rev else { return .stale(file(now)) }
        keepCopy(); try file(Saved(rev: now.rev + 1, state: new.state)).write(to: mine, options: .atomic)
        return .saved(now.rev + 1)
    }

    // Photos

    func photoList() -> [String] { ((try? files.contentsOfDirectory(atPath: photos.path)) ?? []).filter(Self.photoName.fits).sorted() }
    func photo(_ name: String) -> Data? { Self.photoName.fits(name) ? try? Data(contentsOf: photos.appendingPathComponent(name)) : nil }
    static func isJPEG(_ d: Data) -> Bool { d.prefix(3).elementsEqual([0xff, 0xd8, 0xff]) }
    func addPhoto(_ raw: Data) throws -> String {
        let name = (0..<6).map { _ in String(format: "%02x", UInt8.random(in: 0...255)) }.joined() + ".jpg"
        try raw.write(to: photos.appendingPathComponent(name), options: .atomic); return name
    }
    func removePhoto(_ name: String) { if Self.photoName.fits(name) { try? files.removeItem(at: photos.appendingPathComponent(name)) } }

    // Backups. The file is the same as the Mac version's, so either one can open the other's.

    func backup() throws -> URL {
        let s = try { lock.lock(); defer { lock.unlock() }; return try read() }()
        let to = files.temporaryDirectory.appendingPathComponent("raghav-app-backup-\(Day.here()).zip"); try? files.removeItem(at: to)
        let mine = file(s), shots = photos
        try Zip.write(to: to, [("my-data.json", { mine })] + photoList().map { n in ("photos/" + n, { try Data(contentsOf: shots.appendingPathComponent(n)) }) })
        return to
    }
    /// Checks the whole file before anything is changed. Returns how many photos came with it.
    func restore(_ raw: Data) throws -> Int {
        guard raw.count <= Self.backupMax else { throw BadZip() }
        let all = try Zip.list(raw); guard let main = all.first(where: { $0.name == "my-data.json" }), main.size <= Self.stateMax else { throw BadZip() }
        let text = try Zip.read(raw, main); guard let state = Self.parse(text)?.state, state.first == 123 else { throw BadZip() }
        let shots = all.filter { $0.name.hasPrefix("photos/") && Self.photoName.fits(String($0.name.dropFirst(7))) }
        guard shots.allSatisfy({ $0.size <= Self.photoMax }), shots.reduce(0, { $0 + $1.size }) <= Self.backupMax else { throw BadZip() }
        for e in shots { try autoreleasepool { _ = try Zip.read(raw, e) } }
        lock.lock(); defer { lock.unlock() }
        let rev = (try? read())?.rev ?? 0; keepCopy("before-restore-" + Day.here("yyyy-MM-dd-HHmmss")); var n = 0
        for e in shots { try autoreleasepool { let d = try Zip.read(raw, e); if Self.isJPEG(d) { try d.write(to: photos.appendingPathComponent(String(e.name.dropFirst(7))), options: .atomic); n += 1 } } }
        try file(Saved(rev: rev + 1, state: state)).write(to: mine, options: .atomic)
        return n
    }

    // Large files arrive from the screen in pieces and are joined here.

    private static let partName = Rx("[0-9a-f]{8,32}")
    func addPart(_ id: String, _ raw: Data) -> Bool {
        guard Self.partName.fits(id) else { return false }
        let u = parts.appendingPathComponent(id); if !files.fileExists(atPath: u.path) { files.createFile(atPath: u.path, contents: nil) }
        guard let h = try? FileHandle(forWritingTo: u) else { return false }; defer { try? h.close() }
        guard let end = try? h.seekToEnd(), end + UInt64(raw.count) <= UInt64(Self.backupMax) else { return false }
        return (try? h.write(contentsOf: raw)) != nil
    }
    func takeParts(_ id: String) -> Data? {
        guard Self.partName.fits(id) else { return nil }
        let u = parts.appendingPathComponent(id); defer { try? files.removeItem(at: u) }  // the open file stays readable until it's done with
        return try? Data(contentsOf: u, options: .alwaysMapped)
    }
}
