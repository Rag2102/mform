import Foundation

/// One cricket match in detail: scorecard, latest balls and tactics worked out from the numbers.
/// The figures and commentary come from ESPNcricinfo's public feed, are shown with a link back to it, and aren't stored.
enum Cricket {
    private static func address(_ series: String, _ what: String, _ event: String) -> String { "https://site.web.api.espn.com/apis/site/v2/sports/cricket/\(series)/\(what)?event=\(event)&region=in&lang=en" }
    private static let spin = Rx("break|orthodox|googly|wrist|spin|chinaman", ignoringCase: true), comma = Rx("\\s+,")
    /// The Big Bash names twelve: one of them only bats and one only fields.
    private static let tossed = Rx("^(.+?) ?, elected to (bat|field)\\b"), only = Rx("^(.+?): \\(Designated batter - (.+?)\\), \\(Designated fielder - (.+?)\\)$")

    /// Runs an over, to two places, the way a scorecard writes it.
    static func rate(_ runs: Int, _ balls: Int) -> Double { balls == 0 ? 0 : Double(String(format: "%.2f", 6 * Double(runs) / Double(balls)))! }
    private static func say(_ r: Double, _ balls: Int) -> String { balls == 0 ? "0" : "\(r)" }

    struct Ball {
        let p: Int, over: Double, short, text: String, runs: Int, out: Bool, how: String, legal: Bool, kind, bat: String, batR, batB: Int, bowl, bowlId, other: String, otherR, otherB: Int, fig: String, total, wkts, target, left, limit: Int
        init(_ i: J) {
            let inn = i["innings"], who = i["batsman"], by = i["bowler"], end = i["otherBatsman"]
            p = i["period"].int; over = i["over"]["overs"].num; short = Words.plain(i["shortText"], 90); text = Words.plain(i["text"], 260); runs = i["scoreValue"].int
            kind = i["playType"]["description"].str; out = i["dismissal"]["dismissal"].yes; how = out ? Words.plain(i["dismissal"]["text"], 120) : ""; legal = !kind.contains("wide") && !kind.contains("no ball")
            bat = who["athlete"]["displayName"].str; batR = who["totalRuns"].int; batB = who["faced"].int; bowl = by["athlete"]["displayName"].str; bowlId = by["athlete"]["id"].str
            other = end["athlete"]["displayName"].str; otherR = end["totalRuns"].int; otherB = end["faced"].int
            fig = "\(by["wickets"].there ? by["wickets"].str : "0")/\(by["conceded"].there ? by["conceded"].str : "0") in \(by["overs"].there ? by["overs"].str : "0")"
            total = inn["runs"].int; wkts = inn["wickets"].int; target = inn["target"].int; left = inn["remainingBalls"].int; limit = inn["ballLimit"].int
        }
    }
    struct Batter { let name: String, c: Bool, pos, r, b, f, s: Int, how: String, notOut: Bool }
    struct Bowler { let name, o: String, m, r, w: Int, e: String, d: Int }
    struct Innings { let n: Int, team, abbr: String, runs, wkts: Int, overs: Double, end: String, target: Int; var extras: String?, bat = [Batter](), bowl = [Bowler](), yet = [(pos: Int, name: String)]() }

    /// Who won the toss and what they chose, once it has been made.
    private static func toss(_ s: J) -> [String: Any?]? {
        guard let n = s["notes"].list.first(where: { $0["type"].str == "toss" }), let m = tossed.parts(Words.plain(n["text"], 120)) else { return nil }
        return ["team": m[0], "chose": m[1]]
    }
    struct Player { let name: String, c, k: Bool, role, bats, bowls, only: String, off, on: Bool }
    struct Side { let team, abbr: String, names: [Player] }
    /// The players named for this match, in the order they are listed to bat.
    private static func elevens(_ s: J) -> [Side] {
        var jobs = [String: (bats: String, fields: String)](); for n in s["notes"].list { if let m = only.parts(Words.plain(n["text"], 200)) { jobs[m[0]] = (m[1], m[2]) } }
        return s["rosters"].list.compactMap { r in
            let team = r["team"]["displayName"].str, job = jobs[team]
            let names = r["roster"].list.map { p -> Player in
                let a = p["athlete"], name = a["displayName"].str, style = { (k: String) in Words.plain(a["style"].list.first { $0["type"].str == k }?["description"] ?? J(nil), 40) }
                return Player(name: name, c: p["captain"].yes, k: p["position"]["name"].str == "Wicketkeeper", role: Words.plain(a["position"]["name"], 40), bats: style("batting"), bowls: style("bowling"),
                              only: name.isEmpty ? "" : name == job?.bats ? "bat" : name == job?.fields ? "field" : "", off: p["subbedOut"].yes, on: p["subbedIn"].yes)
            }
            return names.isEmpty ? nil : Side(team: team, abbr: r["team"]["abbreviation"].str, names: names)
        }
    }

    private static func innings(_ s: J, _ named: [Side]) -> [Innings] {
        var out = [Innings](); let cannot = Set(named.flatMap { q in q.names.filter { $0.only == "field" || $0.off }.map { q.team + "\n" + $0.name } })
        for c in s["header"]["competitions"][0]["competitors"].list {
            for l in c["linescores"].list where l["isBatting"].yes {
                out.append(Innings(n: l["period"].int, team: c["team"]["displayName"].str, abbr: c["team"]["abbreviation"].str, runs: l["runs"].int, wkts: l["wickets"].int, overs: l["overs"].num, end: l["description"].str, target: l["target"].int))
            }
        }
        for r in s["rosters"].list {
            let side = r["team"]["displayName"].str
            for p in r["roster"].list {
                let name = p["athlete"]["displayName"].str
                for ls in p["linescores"].list {
                    guard let i = out.firstIndex(where: { $0.n == ls["period"].int }) else { continue }
                    for part in ls["linescores"].list {
                        var st = [String: J](); for x in part["statistics"]["categories"].list.flatMap({ $0["stats"].list }) { st[x["name"].str] = x["displayValue"] }
                        let n = { (k: String) in st[k]?.int ?? 0 }, t = { (k: String) in st[k]?.str ?? "" }
                        if out[i].team == side, t("batted") == "1" {
                            let how = Words.plain(part["statistics"]["batting"]["outDetails"]["shortText"], 90), still = st["outs"] == nil || t("outs") == "0"
                            out[i].bat.append(Batter(name: name, c: p["captain"].yes, pos: n("battingPosition") == 0 ? 99 : n("battingPosition"), r: n("runs"), b: n("ballsFaced"), f: n("fours"), s: n("sixes"), how: how.isEmpty ? still ? "not out" : "out" : how, notOut: still))
                        } else if out[i].team == side, t("batted") == "0", !cannot.contains(side + "\n" + name) {
                            out[i].yet.append((n("battingPosition") == 0 ? 99 : n("battingPosition"), name))
                        } else if out[i].team != side, t("bowled") == "1" {
                            out[i].bowl.append(Bowler(name: name, o: t("overs"), m: n("maidens"), r: n("conceded"), w: n("wickets"), e: t("economyRate"), d: n("dots")))
                        }
                    }
                }
            }
        }
        // The feed sometimes gives a summary card before the player lines are filled in.
        for m in s["matchcards"].list {
            guard let i = out.firstIndex(where: { String($0.n) == m["inningsNumber"].str }) else { continue }
            let rows = m["playerDetails"].list
            if m["headline"].str == "Batting" {
                out[i].extras = Words.plain(m["extras"], 40)
                if out[i].bat.isEmpty { out[i].bat = rows.enumerated().filter { $1["dismissal"].yes }.map { k, x in Batter(name: x["playerName"].str, c: false, pos: k, r: x["runs"].int, b: x["ballsFaced"].int, f: x["fours"].int, s: x["sixes"].int, how: Words.plain(x["dismissal"], 60), notOut: x["dismissal"].str == "not out") } }
            } else if m["headline"].str == "Bowling", out[i].bowl.isEmpty {
                out[i].bowl = rows.map { x in Bowler(name: x["playerName"].str, o: x["overs"].str, m: x["maidens"].int, r: x["conceded"].int, w: x["wickets"].int, e: x["economyRate"].str, d: 0) }
            }
        }
        for i in out.indices { out[i].bat = out[i].bat.ordered { $0.pos < $1.pos }; out[i].bowl = out[i].bowl.ordered { ($1.w, $0.r) < ($0.w, $1.r) }; out[i].yet = out[i].yet.ordered { $0.pos < $1.pos } }
        return out.ordered { $0.n < $1.n }
    }

    /// Plain statements worked out from the balls bowled. No predictions.
    private static func tactics(_ s: J, _ inn: [Innings], _ balls: [Ball], live: Bool, limit: Int, whole: Bool) -> [[String: Any?]] {
        var out = [[String: Any?]](); func tell(_ head: String, _ text: String) { out.append(["head": head, "text": text]) }
        let toss = s["notes"].list.first { $0["type"].str == "toss" }.map { Words.plain($0["text"], 120) } ?? ""
        if !toss.isEmpty { tell("Toss", comma.replace(toss, ",") + ".") }
        var style = [String: String]()
        for a in s["rosters"].list.flatMap({ $0["roster"].list }).map({ $0["athlete"] }) { if let b = a["style"].list.first(where: { $0["type"].str == "bowling" }) { style[a["id"].str] = spin.has(b["description"].str) ? "spin" : "pace" } }
        guard let last = balls.last, !inn.isEmpty else { return out }
        let team = Dictionary(inn.map { ($0.n, $0.team) }) { $1 }, batting = team[last.p] ?? "", now = balls.filter { $0.p == last.p }
        let runs = { (b: [Ball]) in b.reduce(0) { $0 + $1.runs } }, legal = { (b: [Ball]) in b.filter(\.legal).count }, outs = { (b: [Ball]) in b.filter(\.out).count }
        if limit > 0, last.target > 0, live {
            let need = last.target - last.total, left = last.left
            if need > 0, left > 0 {
                let have = rate(last.total, limit - left), want = rate(need, left)
                tell("The chase", "\(batting) need \(need) from \(left) balls: \(want) an over, against \(say(have, limit - left)) so far. " + (want <= have ? "They are ahead of the rate." : want < have + 3 ? "They need to score faster than they have so far." : "They need boundaries almost every over."))
            }
        } else if live, limit == 0, inn.count > 1 {
            let a = inn.filter { $0.team == batting }.reduce(0) { $0 + $1.runs }, b = inn.filter { $0.team != batting }.reduce(0) { $0 + $1.runs }, over = Int(last.over)
            tell("Match position", "\(batting) \(a > b ? "lead by \(a - b)" : b > a ? "trail by \(b - a)" : "are level").")
            if (65..<80).contains(over) { tell("New ball", "It is available in \(80 - over) overs, so expect the main fast bowlers to be kept fresh for it.") }
        }
        if limit > 0, whole {
            let cut = limit <= 120 ? [(1, 6, "Powerplay"), (7, 15, "Middle overs"), (16, 20, "Last five")] : [(1, 10, "Powerplay"), (11, 40, "Middle overs"), (41, 50, "Last ten")]
            let rows = team.keys.sorted().compactMap { n -> [String: Any?]? in
                let row = cut.compactMap { a, z, name -> [String: Any?]? in
                    let part = balls.filter { b in b.p == n && (a...z).contains(Int(b.over > 0 ? b.over - 1e-9 : 0) + 1) }
                    return part.isEmpty ? nil : ["name": name, "runs": runs(part), "wkts": outs(part), "rate": rate(runs(part), legal(part))]
                }
                return row.isEmpty ? nil : ["team": team[n]!, "parts": row]
            }
            if !rows.isEmpty { out.append(["head": "Phase by phase", "phases": rows]) }
        }
        let recent = Array(now.suffix(30))
        if live, recent.count >= 12 {
            let w = outs(recent), bowled = Int(last.over) * 6 + (Int((last.over - last.over.rounded(.down)) * 10 + 0.5)), usual = rate(last.total, bowled), pace = rate(runs(recent), legal(recent))
            tell("Momentum", "Last \(recent.count) balls: \(runs(recent)) runs, \(w == 0 ? "no wicket" : w == 1 ? "1 wicket" : "\(w) wickets"). \(batting) are scoring at \(say(pace, legal(recent))), \(pace > usual ? "above" : pace < usual ? "below" : "level with") their \(say(usual, bowled)) for the innings.")
        }
        let partly = whole ? "" : " (latest overs only)"
        for n in Set(balls.map(\.p)).intersection(team.keys).sorted().suffix(2) {
            let of = { (k: String) in balls.filter { $0.p == n && style[$0.bowlId] == k } }, p = of("pace"), q = of("spin")
            if min(legal(p), legal(q)) >= 12 {
                let a = rate(runs(p), legal(p)), b = rate(runs(q), legal(q))
                tell("Pace or spin against \(team[n]!)\(partly)", "Pace: \(outs(p)) for \(runs(p)) at \(a) an over. Spin: \(outs(q)) for \(runs(q)) at \(b). \(b < a ? "Spin" : "Pace") has been harder to score off.")
            }
        }
        struct Duel { let bat, bowl: String; var r = 0, b = 0, w = 0; var each: Double { Double(r) / Double(b) } }
        var duels = [Duel](), at = [String: Int]()
        for b in balls where !b.bat.isEmpty && !b.bowl.isEmpty && b.legal {
            let k = b.bat + "\n" + b.bowl; if at[k] == nil { at[k] = duels.count; duels.append(Duel(bat: b.bat, bowl: b.bowl)) }
            duels[at[k]!].r += b.runs; duels[at[k]!].b += 1; duels[at[k]!].w += b.out ? 1 : 0
        }
        let big = duels.filter { $0.b >= 8 }
        if let top = big.ordered({ $0.each > $1.each }).first, let tough = big.ordered({ $0.w != $1.w ? $0.w > $1.w : $0.each < $1.each }).first {
            let good = top.r >= top.b; if good { tell("Batter on top" + partly, "\(top.bat) has \(top.r) from \(top.b) balls off \(top.bowl).") }
            if !(good && top.bat == tough.bat && top.bowl == tough.bowl), tough.w > 0 || tough.each < 0.6 { tell("Bowler on top" + partly, "\(tough.bowl) has kept \(tough.bat) to \(tough.r) from \(tough.b) balls\(tough.w > 0 ? " and got them out" : "").") }
        }
        let fair = now.filter(\.legal)
        if fair.count >= 30 {
            let dots = fair.filter { $0.runs == 0 }.count, fours = now.filter { ($0.runs == 4 || $0.runs == 6) && ($0.kind.contains("four") || $0.kind.contains("six")) }.count, whole = { (d: Double) in Int(d.rounded(.toNearestOrEven)) }
            tell("Pressure" + partly, "\(whole(100 * Double(dots) / Double(fair.count)))% of balls to \(batting) were dots, \(fours > 0 ? "with a boundary every \(whole(Double(fair.count) / Double(fours))) balls" : "with no boundaries").")
        }
        return out
    }

    /// The balls bowled, and whether that is every ball. A Test has thousands, so it gets the latest 500.
    private static func deliveries(_ series: String, _ event: String) async -> ([J], Bool) {
        func page(_ p: Int) async -> J? {
            for _ in 0..<2 { if let c = try? await Web.json(address(series, "playbyplay", event) + "&limit=100&page=\(p)")["commentary"], c.there { return c } }
            return nil
        }
        guard let first = await page(1), first.yes else { return ([], false) }
        let n = max(1, first["pageCount"].int), more = await together(Array(n <= 8 ? 2..<(n + 1) : (n - 4)..<(n + 1)), limit: 4) { await page($0) }
        return ((n <= 8 ? first["items"].list : []) + more.compactMap { $0 }.flatMap { $0["items"].list }, n <= 8 && !more.contains { $0 == nil })
    }

    /// How many seconds an answer stays good: 12 in play, 45 when play has stopped or the toss is near, and longer otherwise.
    static func keep(_ m: J) -> Double {
        switch m["state"].str {
        case "in": return m["pause"].yes ? 45 : 12
        case "post": return 600
        default: return m["start"].yes && m["start"].str < Day.write(Date().addingTimeInterval(4500)) ? 45 : 120
        }
    }

    static func load(_ series: String, _ event: String) async throws -> [String: Any?] {
        let s = try await Web.json(address(series, "summary", event)), head = s["header"], comp = head["competitions"][0], status = comp["status"], state = status["type"]["state"].str
        guard !state.isEmpty else { throw WebTrouble(description: "no match") }
        let (items, whole) = state == "pre" ? ([], false) : await deliveries(series, event), live = state == "in"
        let balls = items.ordered { ($0["period"].int, $0["sequence"].num) < ($1["period"].int, $1["sequence"].num) }.map(Ball.init), named = elevens(s), inn = innings(s, named), limit = balls.map(\.limit).max() ?? 0, last = balls.last, venue = s["gameInfo"]["venue"]
        let chase: [String: Any?]? = last.flatMap { live && limit > 0 && $0.target > $0.total && $0.left > 0 ? ["need": $0.target - $0.total, "balls": $0.left] : nil }
        let batting = live ? comp["competitors"].list.first { $0["team"]["id"].str == status["battingTeamId"].str }?["team"]["displayName"].str ?? "" : ""
        func brief(_ b: Ball) -> [String: Any?] { ["p": b.p, "over": b.over, "short": b.short, "text": b.text, "runs": b.runs, "out": b.out, "how": b.how, "kind": b.kind] }
        let cards = inn.map { i -> [String: Any?] in
            var d: [String: Any?] = ["n": i.n, "team": i.team, "abbr": i.abbr, "runs": i.runs, "wkts": i.wkts, "overs": i.overs, "end": i.end, "target": i.target]
            d["bat"] = i.bat.map { ["name": $0.name, "c": $0.c, "pos": $0.pos, "r": $0.r, "b": $0.b, "f": $0.f, "s": $0.s, "how": $0.how, "in": $0.notOut] as [String: Any?] }
            d["bowl"] = i.bowl.map { ["name": $0.name, "o": $0.o, "m": $0.m, "r": $0.r, "w": $0.w, "e": $0.e, "d": $0.d] as [String: Any?] }
            d["yet"] = i.yet.map(\.name)
            if let x = i.extras { d["extras"] = x }
            return d
        }
        let sides = named.map { q -> [String: Any?] in ["team": q.team, "abbr": q.abbr, "names": q.names.map { ["name": $0.name, "c": $0.c, "k": $0.k, "role": $0.role, "bats": $0.bats, "bowls": $0.bowls, "only": $0.only, "off": $0.off, "on": $0.on] as [String: Any?] }] }
        return ["id": event, "title": head["name"].str.replacingOccurrences(of: " v ", with: " vs "), "detail": Words.plain(head["description"], 160), "state": state, "summary": Words.plain(status["longSummary"].yes ? status["longSummary"] : status["summary"], 200),
                "pause": Feeds.pause(status), "day": Words.plain(status["session"], 20), "limit": limit, "chase": chase, "batting": batting,
                "start": Day.ist(comp["date"]), "venue": venue["fullName"].str, "country": venue["address"]["country"].str, "series": s["notes"].list.first { $0["type"].str == "seriesnote" }.map { Words.plain($0["text"], 160) } ?? "",
                "teams": comp["competitors"].list.map { c in ["name": c["team"]["displayName"].str, "abbr": c["team"]["abbreviation"].str, "score": Words.plain(c["score"], 60), "home": c["homeAway"].str == "home", "won": c["winner"].str.lowercased() == "true"] as [String: Any?] },
                "toss": toss(s), "elevens": sides, "innings": cards, "tactics": tactics(s, inn, balls, live: live, limit: limit, whole: whole),
                "now": live ? last.map { ["bat": $0.bat, "batR": $0.batR, "batB": $0.batB, "other": $0.other, "otherR": $0.otherR, "otherB": $0.otherB, "bowl": $0.bowl, "fig": $0.fig, "over": $0.over, "p": $0.p] as [String: Any?] } : nil,
                "balls": Array(balls.suffix(36).reversed().map(brief)), "wickets": Array(balls.filter(\.out).suffix(10).reversed().map { ["p": $0.p, "over": $0.over, "how": $0.how, "total": $0.total, "wkts": $0.wkts] as [String: Any?] }),
                "squads": s["squads"].list.map { q in ["team": q["team"]["displayName"].str, "names": q["athletes"].list.prefix(30).map { $0["displayName"].str + ($0["captain"].yes ? " (captain)" : "") }] as [String: Any?] },
                "url": head["links"].list.first { $0["rel"].list.contains { $0.str == "summary" } && $0["href"].str.hasPrefix("https://") }?["href"].str ?? "https://www.espncricinfo.com/live-cricket-score", "at": Date().timeIntervalSince1970]
    }

    /// A league's points table, best team first.
    static func table(_ league: String) async throws -> [[String: Any?]] {
        try await Web.json(Feeds.table(league))["children"].list.flatMap { g in g["standings"]["entries"].list.map { e -> (Int, [String: Any?]) in
            var s = [String: J](); for x in e["stats"].list { s[x["name"].str] = x }
            let val = { (k: String) in s[k]?["displayValue"].yes == true ? s[k]!["displayValue"].str : "0" }, rank = s["rank"]?["value"].int ?? 0, r = rank == 0 ? 99 : rank
            return (r, ["team": Words.plain(e["team"]["displayName"], 60), "abbr": Words.plain(e["team"]["abbreviation"], 8), "group": Words.plain(g["name"], 40), "rank": r, "played": val("matchesPlayed"), "won": val("matchesWon"), "lost": val("matchesLost"), "points": val("matchPoints"), "nrr": val("netrr")])
        } }.ordered { $0.0 < $1.0 }.map(\.1)
    }
}

/// Keeps each web answer for a short while, and never asks for the same thing twice at once.
actor Memory {
    private var kept = [String: (at: Date, data: Data)](), going = [String: Task<Data, Error>]()
    func get(_ key: String, for age: @escaping (Data) -> Double, _ make: @escaping () async throws -> Data) async throws -> Data {
        if let k = kept[key], Date().timeIntervalSince(k.at) < age(k.data) { return k.data }
        if let g = going[key] { return try await g.value }
        let t = Task { try await make() }; going[key] = t; defer { going[key] = nil }
        let d = try await t.value; if kept.count > 40 { kept.removeAll() }; kept[key] = (Date(), d); return d
    }
}
