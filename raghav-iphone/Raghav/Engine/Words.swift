import Foundation

/// A pattern to look for in text.
struct Rx {
    private let r: NSRegularExpression
    init(_ pattern: String, ignoringCase: Bool = false) {
        r = try! NSRegularExpression(pattern: pattern, options: ignoringCase ? [.caseInsensitive] : [])
    }
    private func all(_ s: String) -> NSRange { NSRange(s.startIndex..., in: s) }
    func has(_ s: String) -> Bool { r.firstMatch(in: s, range: all(s)) != nil }
    /// True when the pattern covers the whole text.
    func fits(_ s: String) -> Bool { r.firstMatch(in: s, options: .anchored, range: all(s))?.range == all(s) }
    /// The bracketed parts of the first match.
    func parts(_ s: String) -> [String]? {
        guard let m = r.firstMatch(in: s, range: all(s)) else { return nil }
        return (1..<max(1, m.numberOfRanges)).map { Range(m.range(at: $0), in: s).map { String(s[$0]) } ?? "" }
    }
    func finds(_ s: String) -> [String] { r.matches(in: s, range: all(s)).compactMap { Range($0.range, in: s).map { String(s[$0]) } } }
    func replace(_ s: String, _ with: String) -> String { r.stringByReplacingMatches(in: s, range: all(s), withTemplate: with) }
    func before(_ s: String) -> String { r.firstMatch(in: s, range: all(s)).flatMap { Range($0.range, in: s) }.map { String(s[..<$0.lowerBound]) } ?? s }
}

/// A value from a web answer that may or may not be there, so a missing piece never crashes the app.
struct J {
    let v: Any?
    init(_ v: Any?) { self.v = v is NSNull ? nil : v }
    init(data: Data) throws { self.init(try JSONSerialization.jsonObject(with: data, options: .fragmentsAllowed)) }
    subscript(_ k: String) -> J { J((v as? [String: Any])?[k]) }
    subscript(_ i: Int) -> J { let a = v as? [Any] ?? []; return J(a.indices.contains(i) ? a[i] : nil) }
    var list: [J] { (v as? [Any] ?? []).map(J.init) }
    var there: Bool { v != nil }
    var str: String {
        if let s = v as? String { return s }
        guard let n = v as? NSNumber else { return "" }
        return CFGetTypeID(n) == CFBooleanGetTypeID() ? (n.boolValue ? "true" : "false") : n.stringValue
    }
    var num: Double { (v as? NSNumber)?.doubleValue ?? Double((v as? String ?? "").trimmingCharacters(in: .whitespaces)) ?? 0 }
    var int: Int { let n = num; return n.isFinite && abs(n) < 1e15 ? Int(n) : 0 }
    var yes: Bool { if let n = v as? NSNumber { return n.doubleValue != 0 }; return !(v as? String ?? "").isEmpty || !list.isEmpty || !((v as? [String: Any]) ?? [:]).isEmpty }
}

enum Words {
    private static let tags = Rx("<[^>]+>"), gaps = Rx("\\s+"), entity = try! NSRegularExpression(pattern: "&(?:#([0-9]{1,7});?|#[xX]([0-9a-fA-F]{1,6});?|([A-Za-z][A-Za-z0-9]{1,30})(;?))")
    private static let names: [String: UInt32] = Dictionary(uniqueKeysWithValues: ENTITIES.split(separator: " ").map { let p = $0.split(separator: ":"); return (String(p[0]), UInt32(p[1], radix: 16)!) })

    private static func old(_ name: String) -> Bool { names[name].map { $0 < 256 || name == "lt" || name == "gt" } ?? false }
    /// Turns &amp; and the like back into characters.
    static func unescape(_ s: String) -> String {
        guard s.contains("&") else { return s }
        var out = "", at = s.startIndex
        for m in entity.matches(in: s, range: NSRange(s.startIndex..., in: s)) {
            let r = Range(m.range, in: s)!, g = { (i: Int) in Range(m.range(at: i), in: s).map { String(s[$0]) } }
            var code = g(1).flatMap { UInt32($0) } ?? g(2).flatMap { UInt32($0, radix: 16) }, rest = ""
            if let name = g(3) {
                if g(4) == ";", let c = name == "apos" ? 39 : names[name] { code = c }
                else if let k = stride(from: name.count, through: 2, by: -1).first(where: { old(String(name.prefix($0))) }) { code = names[String(name.prefix(k))]; rest = name.dropFirst(k) + (g(4) ?? "") }  // older pages leave out the semicolon
            }
            if let c = code, (128...159).contains(c), let old = String(data: Data([UInt8(c)]), encoding: .windowsCP1252)?.unicodeScalars.first { code = old.value }
            guard let c = code, let u = Unicode.Scalar(c) else { continue }
            out += s[at..<r.lowerBound]; out.unicodeScalars.append(u); out += rest; at = r.upperBound
        }
        return out + s[at...]
    }
    /// Plain words from a piece of a web page, on one line and no longer than `n`.
    static func plain(_ s: String, _ n: Int = 140) -> String {
        cut(gaps.replace(unescape(tags.replace(s, " ")), " ").trimmingCharacters(in: .whitespacesAndNewlines), n)
    }
    static func plain(_ j: J, _ n: Int = 140) -> String { plain(j.str, n) }
    static func cut(_ s: String, _ n: Int) -> String { s.unicodeScalars.count <= n ? s : String(String.UnicodeScalarView(s.unicodeScalars.prefix(n))) }
}

/// Dates are kept in Indian time, written like 2026-12-26T05:00+05:30.
enum Day {
    static let ist = TimeZone(secondsFromGMT: 19800)!
    static let calendar: Calendar = { var c = Calendar(identifier: .gregorian); c.timeZone = ist; return c }()
    private static let shape = Rx("^(\\d{4})-(\\d\\d)-(\\d\\d)(?:.(\\d\\d)(?::(\\d\\d)(?::(\\d\\d))?)?)?(?:([+-])(\\d\\d):(\\d\\d))?$"), fraction = Rx("\\.\\d+")

    static func write(_ d: Date) -> String {
        let c = calendar.dateComponents([.year, .month, .day, .hour, .minute], from: d)
        return String(format: "%04d-%02d-%02dT%02d:%02d+05:30", c.year!, c.month!, c.day!, c.hour!, c.minute!)
    }
    static func ist(_ j: J) -> String? {
        guard j.yes, let p = shape.parts(fraction.replace(j.str, "").replacingOccurrences(of: "Z", with: "+00:00")) else { return nil }
        let n = p.map { Int($0) ?? 0 }
        var c = DateComponents(calendar: calendar, year: n[0], month: n[1], day: n[2], hour: n[3], minute: n[4], second: n[5])
        guard c.isValidDate else { return nil }
        c.timeZone = p[6].isEmpty ? ist : TimeZone(secondsFromGMT: (p[6] == "-" ? -1 : 1) * (n[7] * 3600 + n[8] * 60))
        return calendar.date(from: c).map(write)
    }
    /// The date on this phone, for naming copies.
    static func here(_ format: String = "yyyy-MM-dd", _ d: Date = Date()) -> String {
        let f = DateFormatter(); f.locale = Locale(identifier: "en_US_POSIX"); f.dateFormat = format; return f.string(from: d)
    }
}

extension Sequence {
    /// Sorts without disturbing the order of equal items.
    func ordered(_ before: (Element, Element) -> Bool) -> [Element] {
        enumerated().sorted { before($0.element, $1.element) || (!before($1.element, $0.element) && $0.offset < $1.offset) }.map(\.element)
    }
}

/// Does up to `limit` things at once and gives the results back in order.
func together<T, R>(_ items: [T], limit: Int, _ work: @escaping (T) async -> R) async -> [R] {
    await withTaskGroup(of: (Int, R).self) { group in
        var next = 0, out = [Int: R]()
        func more() { if next < items.count { let i = next; next += 1; group.addTask { (i, await work(items[i])) } } }
        for _ in 0..<limit { more() }
        while let (i, r) = await group.next() { out[i] = r; more() }
        return items.indices.map { out[$0]! }
    }
}

enum JSONText {
    /// Writes a value as JSON. Numbers come out the way they were read, so 3.3 stays 3.3.
    static func data(_ v: Any?) -> Data { var s = ""; put(v, &s); return Data(s.utf8) }
    private static func put(_ v: Any?, _ s: inout String) {
        switch v {
        case let j as J: put(j.v, &s)
        case let x as String: quote(x, &s)
        case let x as Bool where !(v is NSNumber) || CFGetTypeID(v as! NSNumber) == CFBooleanGetTypeID(): s += x ? "true" : "false"
        case let x as Int: s += String(x)
        case let x as Double: s += x.isFinite ? (x == x.rounded() && abs(x) < 1e15 ? String(Int(x)) : "\(x)") : "null"
        case let x as NSNumber: s += x.stringValue
        case let x as [String: Any?]: s += "{"; var first = true; for k in x.keys.sorted() { if !first { s += "," }; first = false; quote(k, &s); s += ":"; put(x[k]!, &s) }; s += "}"
        case let x as [Any?]: s += "["; for (i, e) in x.enumerated() { if i > 0 { s += "," }; put(e, &s) }; s += "]"
        default: s += "null"
        }
    }
    private static func quote(_ x: String, _ s: inout String) {
        s += "\""
        for u in x.unicodeScalars {
            switch u {
            case "\"": s += "\\\""
            case "\\": s += "\\\\"
            case "\n": s += "\\n"
            default: if u.value < 32 || u.value == 0x2028 || u.value == 0x2029 { s += String(format: "\\u%04x", u.value) } else { s.unicodeScalars.append(u) }
            }
        }
        s += "\""
    }
    /// Where each value of a JSON object sits in the text, so saved data can be kept letter for letter.
    static func places(_ d: Data) -> [String: Range<Int>] {
        d.withUnsafeBytes { (b: UnsafeRawBufferPointer) in
            let n = b.count; var out = [String: Range<Int>](), i = 0
            func skip() { while i < n, b[i] == 32 || b[i] == 10 || b[i] == 13 || b[i] == 9 { i += 1 } }
            func string() { i += 1; while i < n, b[i] != 34 { i += b[i] == 92 ? 2 : 1 }; i += 1 }
            skip(); guard i < n, b[i] == 123 else { return out }; i += 1
            while i < n {
                skip(); guard i < n, b[i] == 34 else { break }
                let k = i + 1; string(); let key = String(decoding: b[k..<max(k, min(n, i - 1))], as: UTF8.self)
                skip(); i += 1; skip(); let from = i; var depth = 0
                scan: while i < n {
                    switch b[i] {
                    case 34: string(); continue scan
                    case 123, 91: depth += 1
                    case 125, 93: if depth == 0 { break scan }; depth -= 1
                    case 44 where depth == 0: break scan
                    default: break
                    }
                    i += 1
                }
                var to = min(i, n); while to > from, b[to - 1] <= 32 { to -= 1 }
                out[key] = from..<to
                guard i < n, b[i] == 44 else { break }; i += 1
            }
            return out
        }
    }
}
