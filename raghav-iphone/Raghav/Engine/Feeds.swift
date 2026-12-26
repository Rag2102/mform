import Foundation

/// Collects cricket, F1, football and hackathon listings. If a source fails, what it gave last time is kept.
enum Feeds {
    static let cups: [(key: String, number: String, name: String)] = [("ipl", "8048", "Indian Premier League"), ("bbl", "8044", "Big Bash League"), ("wpl", "21282", "Women's Premier League"), ("sa20", "21275", "SA20")]
    private static let scores = "https://site.web.api.espn.com/apis/personalized/v2/scoreboard/header?sport=cricket&region=in&lang=en"
    private static let near = Rx("\\b(new delhi|delhi|noida|gurugram|gurgaon|faridabad|ghaziabad|sonipat|sonepat|dwarka|iiit-?d|dtu|nsut|igdtuw|ggsipu|jamia)\\b", ignoringCase: true)
    private static let ahead = 75, back = 5
    // Men's internationals: the ten highest-ranked Test nations. Women's: only when one of these four is playing.
    private static let men = Rx("India|Australia|England|South Africa|New Zealand|Pakistan|Sri Lanka|West Indies|Bangladesh|Afghanistan"), women = Rx("(India|South Africa|Australia|England) Women")
    private static let young = Rx("Under-19|\\bA vs\\b")
    static func table(_ number: String) -> String { "https://site.web.api.espn.com/apis/v2/sports/cricket/\(number)/standings?region=in&lang=en" }

    // Why play has stopped, in the source's own words. "Live" and anything else that isn't a stoppage is left out.
    private static let stopped = Rx("rain|delay|light|wet|stump|lunch|\\btea\\b|dinner|drinks|break|stopp|suspend|interrupt|time ?out", ignoringCase: true)
    static func pause(_ status: J) -> String { let said = Words.plain(status["type"]["description"], 60); return status["type"]["state"].str == "in" && stopped.has(said) ? said : "" }

    private static func match(_ league: J, _ e: J) -> [String: Any?]? {
        let sides = e["competitors"].list.prefix(2), names = sides.map { $0["displayName"].str }, series = league["name"].str
        let cup = cups.first { league["id"].str == $0.number || series == $0.name }?.key ?? ""
        let kind = e["class"]["internationalClassId"].str, hers = ["8", "9", "10"].contains(kind), his = ["1", "2", "3"].contains(kind)
        let w = hers || names.contains { $0.hasSuffix(" Women") } || cup == "wpl", top = w ? hers && names.contains(where: women.fits) : his && names.contains(where: men.fits)
        guard !cup.isEmpty || top, !young.has(names.joined(separator: " vs ") + " " + series), let start = Day.ist(e["date"]) else { return nil }
        let s = e["fullStatus"]
        return ["id": "cricket-" + e["id"].str, "sport": "cricket", "title": e["name"].str.replacingOccurrences(of: " v ", with: " vs "), "series": series, "detail": Words.plain(e["description"], 120),
                "start": start, "end": Day.ist(e["endDate"]), "venue": e["location"].str, "url": e["link"].str, "state": e["status"].v as? String, "summary": Words.plain(s["longSummary"].yes ? s["longSummary"] : s["summary"], 160), "pause": pause(s),
                "teams": sides.map { ["name": $0["displayName"].str, "abbr": $0["abbreviation"].str, "score": Words.plain($0["score"], 40)] as [String: Any?] },
                "india": top && names.contains { $0 == "India" || $0 == "India Women" }, "top": top, "cup": cup, "women": w, "event": e["id"].str, "league": league["id"].str]
    }
    static func cricketPage(_ day: String? = nil) async throws -> [[String: Any?]] {
        try await Web.json(scores + (day.map { "&dates=" + $0 } ?? ""))["sports"].list.flatMap { $0["leagues"].list }.flatMap { l in l["events"].list.compactMap { match(l, $0) } }
    }
    private static func cricket() async throws -> [[String: Any?]] {
        let now = Date(), days = (-back..<ahead).map { i in Day.write(Day.calendar.date(byAdding: .day, value: i, to: now)!).prefix(10).replacingOccurrences(of: "-", with: "") }
        let pages = await together(days, limit: 6) { try? await cricketPage($0) }, failed = pages.filter { $0 == nil }.count
        if failed > ahead / 4 { throw WebTrouble(description: "\(failed) of \(ahead) days could not be read") }
        var seen = [String: Int](), out = [[String: Any?]]()
        for m in pages.compactMap({ $0 }).joined() { let id = m["id"] as! String; if let i = seen[id] { out[i] = m } else { seen[id] = out.count; out.append(m) } }
        return out
    }
    /// When each league's season runs, so its page has something to say between seasons.
    private static func seasons() async -> [String: Any?] {
        let got = await together(cups, limit: 4) { c -> [String: Any?]? in
            guard let s = try? await Web.json(table(c.number))["season"], let a = Day.ist(s["startDate"]), let b = Day.ist(s["endDate"]) else { return nil }
            return ["start": String(a.prefix(10)), "end": String(b.prefix(10))]
        }
        return Dictionary(uniqueKeysWithValues: zip(cups, got).compactMap { c, v in v.map { (c.key, $0 as Any?) } })
    }
    private static func f1() async throws -> [[String: Any?]] {
        let year = Day.calendar.component(.year, from: Date()); var out = [[String: Any?]]()
        for y in [year, year + 1] {
            let d = try await Web.json("https://site.api.espn.com/apis/site/v2/sports/racing/f1/scoreboard?dates=\(y)")
            guard d["leagues"][0].there else { throw WebTrouble(description: "no season") }
            for c in d["leagues"][0]["calendar"].list where c["startDate"].yes {
                out.append(["id": "f1-\(y)-\(c["startDate"].str.prefix(10))", "sport": "f1", "title": c["label"].str, "series": "Formula 1 \(y)", "detail": "Race weekend", "start": Day.ist(c["startDate"]), "end": Day.ist(c["endDate"]), "venue": "", "url": "https://www.formula1.com/en/racing/\(y)", "teams": [Any?](), "weekend": true])
            }
        }
        return out
    }
    private static func football() async throws -> [[String: Any?]] {
        let c = Day.calendar.dateComponents([.year, .month], from: Date()), y = c.year!, m = c.month!; var out = [[String: Any?]]()
        for (y, m) in [(y, m), m == 12 ? (y + 1, 1) : (y, m + 1)] {  // this feed only accepts whole months
            for e in try await Web.json("https://site.api.espn.com/apis/site/v2/sports/soccer/eng.1/scoreboard?limit=100&dates=" + String(format: "%04d%02d", y, m))["events"].list {
                let comp = e["competitions"][0], names = comp["competitors"].list.ordered { $0["homeAway"].str == "home" && $1["homeAway"].str != "home" }.map { $0["team"]["displayName"].str }
                out.append(["id": "epl-" + e["id"].str, "sport": "football", "title": names.isEmpty ? e["name"].str : names.joined(separator: " vs "), "series": "Premier League", "detail": "", "start": Day.ist(e["date"]), "end": nil,
                            "venue": comp["venue"]["fullName"].str, "url": "https://www.espn.in/football/match/_/gameId/" + e["id"].str, "teams": [Any?]()])
            }
        }
        return out
    }
    private static func devfolio() async throws -> [[String: Any?]] {
        var out = [[String: Any?]]()
        for start in [0, 20, 40] {
            let d = try await Web.json("https://api.devfolio.co/api/search/hackathons", body: ["type": "application_open", "from": start, "size": 20])["hits"]["hits"]
            guard d.there else { throw WebTrouble(description: "unexpected answer") }
            for s in d.list.map({ $0["_source"] }) {
                let place = [s["city"].str, s["state"].str].filter { !$0.isEmpty }.joined(separator: ", ")
                out.append(["id": "devfolio-" + s["slug"].str, "title": Words.plain(s["name"]), "source": "Devfolio", "url": "https://\(s["slug"].str).devfolio.co/", "online": s["is_online"].yes, "place": place, "start": Day.ist(s["starts_at"]), "end": Day.ist(s["ends_at"]),
                            "deadline": Day.ist(s["hackathon_setting"]["reg_ends_at"]), "note": Words.plain(s["tagline"]), "ncr": near.has(place + " " + s["name"].str)])
            }
            if d.list.count < 20 { break }
        }
        return out
    }
    private static func unstop() async throws -> [[String: Any?]] {
        var out = [[String: Any?]]()
        for page in 1...4 {
            let d = try await Web.json("https://unstop.com/api/public/opportunity/search-result?opportunity=hackathons&oppstatus=open&per_page=30&page=\(page)")["data"]["data"]
            guard d.there else { throw WebTrouble(description: "unexpected answer") }
            for x in d.list {
                let a = x["address_with_country_logo"], org = Words.plain(x["organisation"]["name"], 90), place = [a["city"].str, a["state"].str].filter { !$0.isEmpty }.joined(separator: ", "), online = x["region"].str == "online"
                out.append(["id": "unstop-" + x["id"].str, "title": Words.plain(x["title"]), "source": "Unstop", "url": x["seo_url"].yes ? x["seo_url"].str : "https://unstop.com/" + x["public_url"].str, "online": online, "place": place, "start": nil, "end": Day.ist(x["end_date"]),
                            "deadline": Day.ist(x["regnRequirements"]["end_regn_dt"]), "note": org, "ncr": !online && near.has([place, org, x["title"].str].joined(separator: " "))])
            }
            if d.list.count < 30 { break }
        }
        return out
    }

    private static func stillOn(_ x: [String: Any?], _ today: String) -> Bool {
        ["start", "end", "deadline"].compactMap { x[$0] as? String }.filter { !$0.isEmpty }.max().map { $0.prefix(10) >= today } ?? true
    }
    /// Fetches everything again and saves it. `old` is the last saved listing.
    static func refresh(_ old: J) async -> [String: Any?] {
        let now = Day.write(Date()), today = String(now.prefix(10))
        let sources: [(key: String, bucket: String, get: () async throws -> [[String: Any?]])] = [("cricket", "matches", cricket), ("f1", "matches", f1), ("football", "matches", football), ("devfolio", "hackathons", devfolio), ("unstop", "hackathons", unstop)]
        async let season = seasons()
        let got = await together(sources, limit: sources.count) { s -> Result<[[String: Any?]], Error> in
            do { let items = try await s.get(); return items.isEmpty ? .failure(WebTrouble(description: "no items returned")) : .success(items) } catch { return .failure(error) }
        }
        var buckets = ["matches": [Any?](), "hackathons": [Any?]()], states = [String: Any?]()
        for (s, r) in zip(sources, got) {
            var state: [String: Any?], items: [[String: Any?]]
            switch r {
            case .success(let new): items = new; state = ["ok": true, "at": now]
            case .failure(let why):
                items = old[s.bucket].list.compactMap { $0.v as? [String: Any] }.filter { $0["from"] as? String == s.key }
                state = ["ok": false, "at": old["sources"][s.key]["at"].v, "error": Words.cut((why as? WebTrouble)?.description ?? (why as? URLError)?.localizedDescription ?? "unexpected answer", 160)]
            }
            items = items.filter { stillOn($0, today) }.map { $0.merging(["from": s.key]) { $1 } }
            state["count"] = items.count; states[s.key] = state; buckets[s.bucket]! += items as [Any?]
        }
        let runs = await season
        return ["updated": now, "sources": states, "matches": buckets["matches"]!, "hackathons": buckets["hackathons"]!, "seasons": runs.isEmpty ? old["seasons"].v ?? [String: Any?]() : runs]
    }
}
