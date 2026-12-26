import Foundation

/// Finds a freely licensed photo for a few words, from Wikimedia Commons and Wikipedia.
/// Only the search words are sent, and the author, licence and page always come back with the picture.
actor PhotoFinder {
    struct Busy: Error {}
    private static let commons = "commons.wikimedia.org", wiki = "en.wikipedia.org", agent = "PersonalPlanner/1.0 (personal phone app)"
    private static let best = " haswbstatement:P6731=Q63348069|P6731=Q63348049"  // featured and quality pictures, as judged by Commons
    private static let free = Rx("^(cc0|cc.by(.sa)?\\b|public domain|pd\\b|no restrictions|fal\\b|gfdl)", ignoringCase: true)
    private static let dull = Rx("\\b(map|maps|logo|diagram|chart|plan|flag|coat of arms|seal|poster|stamp|banknote|screenshot|graph|icon|drawing|painting|engraving|lithograph|manuscript|scan|newspaper|cover|cemetery|grave|funeral|corpse|accident|crash|crime|wreckage|satellite|landsat|sentinel|view of earth|iss\\d+|1[78]\\d\\d|19[0-6]\\d)\\b", ignoringCase: true)
    private static let notIt = Rx("\\((?!.*(sport|mountain|lake|city|music)).*\\)$|^list of|^history of|^outline of|\\b(discography|filmography|video game|album)\\b", ignoringCase: true)
    private static let rude = Rx("nud(e|ity|ist)|naked|topless|erotic|porn|sex|fetish|genital|penis|vulva|breasts?\\b|lingerie|bdsm", ignoringCase: true)
    private static let made = Rx("^(this |the )?(photo|picture|image|file)( was| is|graph)?( taken| made| shot)?( by|:)\\s*", ignoringCase: true), more = Rx("\\s*(?: \\. |(?<=[a-z]{2})\\. (?=[A-Z])|\\(|https?:|, (?:please|licen[cs]ed)|\\| )"), space = Rx("\\s+([.,;])")
    private static let marks = Rx("[_\\-.,()]+"), jpg = Rx("\\.jpe?g$", ignoringCase: true), word = Rx("\\p{L}{3,}")
    private static let info = [("prop", "imageinfo"), ("iiprop", "url|size|mime|extmetadata"), ("iiurlwidth", "1280"), ("iiextmetadatafilter", "LicenseShortName|Artist|Categories|Assessments")]
    private var last = Date.distantPast, tail: Task<(Shot, Data)?, Error>?
    static var pause = 1.1

    struct Shot { let src, title, by, licence, page, key: String; let rank: Int }

    private func fetch(_ address: String, tries: Int = 3) async throws -> Data {
        for i in 0..<tries {  // one request at a time, about a second apart
            let wait = last.timeIntervalSinceNow + Self.pause; if wait > 0 { try await Task.sleep(nanoseconds: UInt64(wait * 1e9)) }
            last = Date()
            do { let d = try await Web.get(address, as: Self.agent); if d.count > 12_000_000 { throw WebTrouble(description: "too large") }; return d } catch let e as WebTrouble where e.code == 429 || e.code == 503 {
                if i == tries - 1 { throw Busy() }
                try await Task.sleep(nanoseconds: UInt64(min(8, e.retry > 0 ? e.retry : 3 * Double(i + 1)) * 1e9))
            }
        }
        throw Busy()
    }
    private static let plainText = CharacterSet(charactersIn: "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789_.-~ ")
    private func ask(_ host: String, _ q: [(String, String)], tries: Int = 3) async throws -> [J] {
        let text = (q + [("action", "query"), ("format", "json"), ("formatversion", "2")]).map { $0.0 + "=" + $0.1.addingPercentEncoding(withAllowedCharacters: Self.plainText)!.replacingOccurrences(of: " ", with: "+") }.joined(separator: "&")
        let d = try J(data: await fetch("https://\(host)/w/api.php?\(text)", tries: tries)); if d["error"].there { throw Busy() }  // their search is overloaded now and then, and says so here
        return d["query"]["pages"].list.ordered { $0["index"].int < $1["index"].int }
    }
    static func author(_ s: String) -> String {
        let one = space.replace(more.before(made.replace(Words.plain(s, 400), "")), "$1"), edge = CharacterSet(charactersIn: " .,;:")
        return Words.cut(one.trimmingCharacters(in: edge), 70).trimmingCharacters(in: .whitespaces)
    }
    /// The picture's details if it is a large, free, landscape photograph.
    private static func usable(_ p: J) -> Shot? {
        let i = p["imageinfo"][0], meta = { (k: String) in i["extmetadata"][k]["value"] }, w = i["width"].num, h = max(1, i["height"].num), r = w / h
        let name = p["title"].str.replacingOccurrences(of: "File:", with: ""), licence = Words.plain(meta("LicenseShortName"), 40), words = marks.replace(name, " "), src = i["thumburl"].str
        guard i["mime"].str == "image/jpeg", w >= 1200, (1.15...2.6).contains(r), free.has(licence), !dull.has(words), !rude.has(words + " " + meta("Categories").str), src.hasPrefix("https://upload.wikimedia.org/") || src.hasPrefix("https://thumb.wikimedia.org/") else { return nil }
        let a = meta("Assessments").str, by = author(meta("Artist").str)
        return Shot(src: src, title: Words.cut(jpg.replace(name, ""), 120), by: by.isEmpty ? "Wikimedia Commons" : by, licence: licence, page: i["descriptionurl"].str, key: name, rank: (a.contains("featured") ? 3 : a.contains("quality") ? 2 : 0) + ((1.3...1.9).contains(r) ? 1 : 0) + (w >= 2400 ? 1 : 0))
    }
    private static func stems(_ s: String) -> Set<String> { Set(word.finds(s.lowercased()).map { String($0.prefix(5)) }) }

    private func search(_ words: String, _ extra: String = "", tries: Int = 2) async throws -> [Shot] {
        try await ask(Self.commons, [("generator", "search"), ("gsrsearch", words + " filetype:bitmap" + extra), ("gsrnamespace", "6"), ("gsrlimit", "30")] + Self.info, tries: tries).compactMap(Self.usable).prefix(12).ordered { $0.rank > $1.rank }
    }
    /// Photos used in the Wikipedia articles that match best.
    private func article(_ words: String) async throws -> [Shot] {
        let hits = try await ask(Self.wiki, [("generator", "search"), ("gsrsearch", words), ("gsrlimit", "6"), ("prop", "info")]).map { $0["title"].str }, want = Self.stems(words); var out = [Shot]()
        for name in hits.enumerated().filter({ n, t in !Self.notIt.has(t) && (n == 0 || !Self.stems(t).isDisjoint(with: want)) }).map(\.element).prefix(2) {
            let near = want.union(Self.stems(name)), score = { (x: Shot) in x.rank + 2 * Self.stems(x.title).intersection(near).count }
            out += try await ask(Self.wiki, [("titles", name), ("generator", "images"), ("gimlimit", "60")] + Self.info).compactMap(Self.usable).ordered { score($0) > score($1) }
        }
        return out
    }
    /// The first good photo for any of the queries that hasn't been seen. Searches wait for each other.
    func find(_ queries: [String], seen: [String]) async throws -> (Shot, Data)? {
        let before = tail, mine = Task { _ = await before?.result; return try await self.look(queries, seen) }
        tail = mine; return try await mine.value
    }
    private func look(_ queries: [String], _ seen: [String]) async throws -> (Shot, Data)? {
        var busy = 0; let stop = Date().addingTimeInterval(40)
        for q in queries {
            for how in 0..<3 {
                if busy > 1 && how != 1 { continue }  // their search is overloaded, so go straight to the articles
                if Date() > stop { throw Busy() }
                do {
                    for x in try await how == 0 ? search(q, Self.best, tries: 1) : how == 1 ? article(q) : search(q) where !seen.contains(x.key) {
                        let raw = try await fetch(x.src); if Store.isJPEG(raw) { return (x, raw) }
                    }
                } catch { busy += 1 }
            }
        }
        if busy > 0 { throw Busy() }
        return nil
    }
}
