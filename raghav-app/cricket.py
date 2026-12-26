"""One cricket match in detail: scorecard, latest balls and tactics worked out from the numbers.

The figures and commentary come from ESPNcricinfo's public feed and are shown with a link back
to it. Nothing is stored; each answer is kept in memory for a few seconds.
"""
import json, re, threading, time
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime
from refresh import get, iso, pause, text

BASE = "https://site.web.api.espn.com/apis/site/v2/sports/cricket/%s/%s?event=%s&region=in&lang=en"
SPIN = re.compile(r"break|orthodox|googly|wrist|spin|chinaman", re.I)
TOSS = re.compile(r"(.+?) ?, elected to (bat|field)\b")
# The Big Bash names twelve: one of them only bats and one only fields.
ONLY = re.compile(r"(.+?): \(Designated batter - (.+?)\), \(Designated fielder - (.+?)\)$")
cache, locks, guard = {}, {}, threading.Lock()


def num(v, kind=float):
    try:
        return kind(float(v))
    except (TypeError, ValueError):
        return 0


def balls_of(overs):
    """12.4 overs is 76 balls."""
    whole, _, part = str(overs or 0).partition(".")
    return num(whole, int) * 6 + num(part[:1] or 0, int)


def rate(runs, balls):
    return round(6 * runs / balls, 2) if balls else 0


def ball(i):
    """The parts of one delivery the app uses."""
    over, inn, who, by, kind = i.get("over") or {}, i.get("innings") or {}, i.get("batsman") or {}, i.get("bowler") or {}, (i.get("playType") or {}).get("description", "")
    out = bool((i.get("dismissal") or {}).get("dismissal"))
    legal = "wide" not in kind and "no ball" not in kind
    return {"p": i.get("period") or 0, "over": over.get("overs") or 0, "short": text(i.get("shortText"), 90), "text": text(i.get("text"), 260), "runs": num(i.get("scoreValue"), int),
            "out": out, "how": text((i.get("dismissal") or {}).get("text"), 120) if out else "", "legal": legal, "kind": kind,
            "bat": ((who.get("athlete") or {}).get("displayName")) or "", "batR": num(who.get("totalRuns"), int), "batB": num(who.get("faced"), int),
            "bowl": ((by.get("athlete") or {}).get("displayName")) or "", "bowlId": str((by.get("athlete") or {}).get("id") or ""), "batId": str((who.get("athlete") or {}).get("id") or ""),
            "other": (((i.get("otherBatsman") or {}).get("athlete") or {}).get("displayName")) or "", "otherR": num((i.get("otherBatsman") or {}).get("totalRuns"), int), "otherB": num((i.get("otherBatsman") or {}).get("faced"), int),
            "fig": "%s/%s in %s" % (by.get("wickets", 0), by.get("conceded", 0), re.sub(r"\.0$", "", str(by.get("overs", 0)))),
            "total": num(inn.get("runs"), int), "wkts": num(inn.get("wickets"), int), "target": num(inn.get("target"), int), "left": num(inn.get("remainingBalls"), int), "limit": num(inn.get("ballLimit"), int)}


def toss_of(s):
    """Who won the toss and what they chose, once it has been made."""
    m = TOSS.match(next((text(n.get("text"), 120) for n in s.get("notes") or [] if n.get("type") == "toss"), ""))
    return {"team": m.group(1), "chose": m.group(2)} if m else None


def elevens(s):
    """The players named for this match, in the order they are listed to bat."""
    only, out = {}, []
    for n in s.get("notes") or []:
        m = ONLY.match(text(n.get("text"), 200))
        if m:
            only[m.group(1)] = (m.group(2), m.group(3))
    for r in s.get("rosters") or []:
        team, names = r["team"].get("displayName", ""), []
        bats, fields = only.get(team, ("", ""))
        for p in r.get("roster") or []:
            a = p.get("athlete") or {}
            name = a.get("displayName", "")
            style = lambda k: next((x.get("description", "") for x in a.get("style") or [] if x.get("type") == k), "")
            names.append({"name": name, "c": bool(p.get("captain")), "k": (p.get("position") or {}).get("name") == "Wicketkeeper", "role": text((a.get("position") or {}).get("name"), 40), "bats": text(style("batting"), 40), "bowls": text(style("bowling"), 40),
                          "only": "bat" if name and name == bats else "field" if name and name == fields else "", "off": bool(p.get("subbedOut")), "on": bool(p.get("subbedIn"))})
        if names:
            out.append({"team": team, "abbr": r["team"].get("abbreviation", ""), "names": names})
    return out


def innings_list(s, named=()):
    cannot = {(q["team"], p["name"]) for q in named for p in q["names"] if p["only"] == "field" or p["off"]}
    comp = s["header"]["competitions"][0]
    teams = {c["team"]["displayName"]: c for c in comp["competitors"]}
    out = []
    for c in comp["competitors"]:
        for l in c.get("linescores") or []:
            if not l.get("isBatting"):
                continue
            out.append({"n": l["period"], "team": c["team"]["displayName"], "abbr": c["team"].get("abbreviation", ""), "runs": num(l.get("runs"), int), "wkts": num(l.get("wickets"), int),
                        "overs": l.get("overs") or 0, "end": l.get("description") or "", "target": num(l.get("target"), int), "bat": [], "bowl": [], "yet": []})
    for r in s.get("rosters") or []:
        side = r["team"].get("displayName")
        for p in r.get("roster") or []:
            a = p.get("athlete") or {}
            for ls in p.get("linescores") or []:
                inn = next((x for x in out if x["n"] == ls.get("period")), None)
                for part in ls.get("linescores") or []:
                    st = {x["name"]: x.get("displayValue") for c in (part.get("statistics") or {}).get("categories") or [] for x in c.get("stats") or []}
                    if not inn:
                        continue
                    if inn["team"] == side and st.get("batted") == "1":
                        how = (((part.get("statistics") or {}).get("batting") or {}).get("outDetails") or {}).get("shortText")
                        inn["bat"].append({"name": a.get("displayName", ""), "c": bool(p.get("captain")), "pos": num(st.get("battingPosition"), int) or 99, "r": num(st.get("runs"), int), "b": num(st.get("ballsFaced"), int), "f": num(st.get("fours"), int), "s": num(st.get("sixes"), int),
                                           "how": text(how, 90) or ("not out" if st.get("outs", "0") == "0" else "out"), "in": st.get("outs", "0") == "0"})
                    elif inn["team"] == side and st.get("batted") == "0" and (side, a.get("displayName", "")) not in cannot:
                        inn["yet"].append((num(st.get("battingPosition"), int) or 99, a.get("displayName", "")))
                    elif inn["team"] != side and st.get("bowled") == "1":
                        inn["bowl"].append({"name": a.get("displayName", ""), "o": st.get("overs", ""), "m": num(st.get("maidens"), int), "r": num(st.get("conceded"), int), "w": num(st.get("wickets"), int), "e": st.get("economyRate", ""), "d": num(st.get("dots"), int)})
    # The feed sometimes gives a summary card before the player lines are filled in.
    for m in s.get("matchcards") or []:
        inn = next((x for x in out if str(x["n"]) == str(m.get("inningsNumber"))), None)
        if not inn:
            continue
        rows = m.get("playerDetails") or []
        if m.get("headline") == "Batting":
            inn["extras"] = text(m.get("extras"), 40)
            if not inn["bat"]:
                inn["bat"] = [{"name": x["playerName"], "c": False, "pos": k, "r": num(x["runs"], int), "b": num(x["ballsFaced"], int), "f": num(x["fours"], int), "s": num(x["sixes"], int), "how": text(x.get("dismissal"), 60), "in": x.get("dismissal") == "not out"} for k, x in enumerate(rows) if x.get("dismissal")]
        elif m.get("headline") == "Bowling" and not inn["bowl"]:
            inn["bowl"] = [{"name": x["playerName"], "o": x.get("overs", ""), "m": num(x.get("maidens"), int), "r": num(x.get("conceded"), int), "w": num(x.get("wickets"), int), "e": x.get("economyRate", ""), "d": 0} for x in rows]
    for inn in out:
        inn["bat"].sort(key=lambda x: x["pos"])
        inn["bowl"].sort(key=lambda x: (-x["w"], x["r"]))
        inn["yet"] = [name for _, name in sorted(inn["yet"], key=lambda x: x[0])]
    return sorted(out, key=lambda x: x["n"])


def tactics(s, inn, balls, state, limit, whole):
    """Plain statements worked out from the balls bowled. No predictions."""
    out = []
    say = lambda head, body: out.append({"head": head, "text": body})
    toss = next((text(n["text"], 120) for n in s.get("notes") or [] if n.get("type") == "toss"), "")
    if toss:
        say("Toss", re.sub(r"\s+,", ",", toss) + ".")
    style = {}
    for r in s.get("rosters") or []:
        for p in r.get("roster") or []:
            bowl = [x.get("description", "") for x in (p.get("athlete") or {}).get("style") or [] if x.get("type") == "bowling"]
            if bowl:
                style[str(p["athlete"]["id"])] = "spin" if SPIN.search(bowl[0]) else "pace"
    if not balls or not inn:
        return out
    last, live = balls[-1], state == "in"
    team = {x["n"]: x["team"] for x in inn}
    batting, now = team.get(last["p"], ""), [b for b in balls if b["p"] == last["p"]]
    if limit and last["target"] and live:
        need, left = last["target"] - last["total"], last["left"]
        if need > 0 and left > 0:
            have, want = rate(last["total"], limit - left), rate(need, left)
            hard = "They are ahead of the rate." if want <= have else "They need to score faster than they have so far." if want < have + 3 else "They need boundaries almost every over."
            say("The chase", "%s need %d from %d balls: %s an over, against %s so far. %s" % (batting, need, left, want, have, hard))
    elif live and not limit and len(inn) > 1:
        a = sum(x["runs"] for x in inn if x["team"] == batting)
        b = sum(x["runs"] for x in inn if x["team"] != batting)
        say("Match position", "%s %s." % (batting, "lead by %d" % (a - b) if a > b else "trail by %d" % (b - a) if b > a else "are level"))
        over = int(last["over"])
        if 65 <= over < 80:
            say("New ball", "It is available in %d overs, so expect the main fast bowlers to be kept fresh for it." % (80 - over))
    if limit and whole:
        cut = [(1, 6, "Powerplay"), (7, 15, "Middle overs"), (16, 20, "Last five")] if limit <= 120 else [(1, 10, "Powerplay"), (11, 40, "Middle overs"), (41, 50, "Last ten")]
        rows = []
        for n in sorted(team):
            row = []
            for a, z, name in cut:
                part = [b for b in balls if b["p"] == n and a <= int(b["over"] - 1e-9 if b["over"] else 0) + 1 <= z]
                if part:
                    row.append({"name": name, "runs": sum(b["runs"] for b in part), "wkts": sum(b["out"] for b in part), "rate": rate(sum(b["runs"] for b in part), sum(b["legal"] for b in part))})
            if row:
                rows.append({"team": team[n], "parts": row})
        if rows:
            out.append({"head": "Phase by phase", "phases": rows})
    recent = now[-30:]
    if live and len(recent) >= 12:
        r, w = sum(b["runs"] for b in recent), sum(b["out"] for b in recent)
        so_far = rate(last["total"], balls_of(last["over"]))
        pace = rate(r, sum(b["legal"] for b in recent))
        say("Momentum", "Last %d balls: %d runs, %s. %s are scoring at %s, %s their %s for the innings." % (len(recent), r, "no wicket" if not w else "1 wicket" if w == 1 else "%d wickets" % w, batting, pace, "above" if pace > so_far else "below" if pace < so_far else "level with", so_far))
    part_of = "" if whole else " (latest overs only)"
    for n in sorted({b["p"] for b in balls} & set(team))[-2:]:
        kinds = {}
        for b in balls:
            if b["p"] == n and style.get(b["bowlId"]):
                k = kinds.setdefault(style[b["bowlId"]], [0, 0, 0])
                k[0] += b["runs"]; k[1] += b["legal"]; k[2] += b["out"]
        if len(kinds) == 2 and min(k[1] for k in kinds.values()) >= 12:
            p, q = kinds["pace"], kinds["spin"]
            better = "spin" if rate(q[0], q[1]) < rate(p[0], p[1]) else "pace"
            say("Pace or spin against %s%s" % (team[n], part_of), "Pace: %d for %d at %s an over. Spin: %d for %d at %s. %s has been harder to score off." % (p[2], p[0], rate(p[0], p[1]), q[2], q[0], rate(q[0], q[1]), better.capitalize()))
    duel = {}
    for b in balls:
        if b["bat"] and b["bowl"] and b["legal"]:
            k = duel.setdefault((b["bat"], b["bowl"]), [0, 0, 0])
            k[0] += b["runs"]; k[1] += 1; k[2] += b["out"]
    big = [(k, v) for k, v in duel.items() if v[1] >= 8]
    if big:
        (bat, bowl), v = max(big, key=lambda x: x[1][0] / x[1][1])
        best = (bat, bowl) if v[0] >= v[1] else None
        if best:
            say("Batter on top" + part_of, "%s has %d from %d balls off %s." % (bat, v[0], v[1], bowl))
        tough = sorted(big, key=lambda x: (-x[1][2], x[1][0] / x[1][1]))[0]
        (bat, bowl), v = tough
        if (bat, bowl) != best and (v[2] or v[0] / v[1] < .6):
            say("Bowler on top" + part_of, "%s has kept %s to %d from %d balls%s." % (bowl, bat, v[0], v[1], " and got them out" if v[2] else ""))
    legal = [b for b in now if b["legal"]]
    if len(legal) >= 30:
        dots, fours = sum(b["runs"] == 0 for b in legal), sum(b["runs"] in (4, 6) and ("four" in b["kind"] or "six" in b["kind"]) for b in now)
        say("Pressure" + part_of, "%d%% of balls to %s were dots, %s." % (round(100 * dots / len(legal)), batting, "with a boundary every %d balls" % round(len(legal) / fours) if fours else "with no boundaries"))
    return out


def deliveries(series, event):
    """The balls bowled, and whether that is every ball. A Test has thousands, so it gets the latest 500."""
    url = BASE % (series, "playbyplay", event) + "&limit=100&page=%d"

    def page(p):
        for _ in range(2):
            try:
                return json.loads(get(url % p))["commentary"]
            except (KeyError, ValueError, OSError):
                continue
        return None
    first = page(1)
    if not first:
        return [], False
    n = first.get("pageCount") or 1
    want = range(2, n + 1) if n <= 8 else range(n - 4, n + 1)
    with ThreadPoolExecutor(4) as ex:
        more = list(ex.map(page, want))
    items = (first.get("items") or []) if n <= 8 else []
    return items + [x for part in more if part for x in part.get("items") or []], n <= 8 and None not in more


def load(series, event):
    s = json.loads(get(BASE % (series, "summary", event)))
    comp = s["header"]["competitions"][0]
    state = comp["status"]["type"]["state"]
    items, whole = [], False
    if state != "pre":
        items, whole = deliveries(series, event)
    items.sort(key=lambda i: (i.get("period") or 0, i.get("sequence") or 0))
    balls = [ball(i) for i in items]
    named = elevens(s)
    inn = innings_list(s, named)
    limit = max([b["limit"] for b in balls] or [0])
    info, last = s.get("gameInfo") or {}, balls[-1] if balls else None
    note = lambda t: next((text(n["text"], 160) for n in s.get("notes") or [] if n.get("type") == t), "")
    status = comp["status"]
    chase = {"need": last["target"] - last["total"], "balls": last["left"]} if last and state == "in" and limit and last["target"] > last["total"] and last["left"] > 0 else None
    return {"id": event, "title": s["header"].get("name", "").replace(" v ", " vs "), "detail": text(s["header"].get("description"), 160), "state": state,
            "summary": text(status.get("longSummary") or status.get("summary"), 200), "pause": pause(status), "day": text(status.get("session"), 20), "limit": limit, "chase": chase,
            "batting": next((c["team"]["displayName"] for c in comp["competitors"] if state == "in" and str(c["team"].get("id")) == str(status.get("battingTeamId"))), ""), "start": iso(comp.get("date")), "venue": (info.get("venue") or {}).get("fullName", ""), "country": ((info.get("venue") or {}).get("address") or {}).get("country") or "",
            "series": note("seriesnote"), "teams": [{"name": c["team"]["displayName"], "abbr": c["team"].get("abbreviation", ""), "score": text(c.get("score"), 60), "home": c.get("homeAway") == "home", "won": str(c.get("winner")).lower() == "true"} for c in comp["competitors"]],
            "toss": toss_of(s), "elevens": named, "innings": inn, "tactics": tactics(s, inn, balls, state, limit, whole),
            "now": {k: last[k] for k in ("bat", "batR", "batB", "other", "otherR", "otherB", "bowl", "fig", "over", "p")} if last and state == "in" else None,
            "balls": [{k: b[k] for k in ("p", "over", "short", "text", "runs", "out", "how", "kind")} for b in balls[-36:]][::-1],
            "wickets": [{k: b[k] for k in ("p", "over", "how", "total", "wkts")} for b in balls if b["out"]][-10:][::-1],
            "squads": [{"team": q["team"].get("displayName", ""), "names": [p.get("displayName", "") + (" (captain)" if p.get("captain") else "") for p in q.get("athletes") or []][:30]} for q in (s.get("squads") or [])],
            "url": next((l["href"] for l in s["header"].get("links") or [] if "summary" in (l.get("rel") or []) and str(l.get("href", "")).startswith("https://")), "https://www.espncricinfo.com/live-cricket-score"), "at": time.time()}


def keep_for(m):
    """How many seconds an answer stays good: 12 in play, 45 when play has stopped or the toss is near, and longer otherwise."""
    if m["state"] == "in":
        return 45 if m["pause"] else 12
    if m["state"] == "post":
        return 600
    return 45 if m["start"] and datetime.fromisoformat(m["start"]).timestamp() - time.time() < 4500 else 120


def match(series, event):
    """A match, fetched only as often as keep_for allows."""
    with guard:
        lock = locks.setdefault(event, threading.Lock())
    with lock:
        old = cache.get(event)
        if old and time.time() - old["at"] < keep_for(old):
            return old
        new = load(series, event)
        if len(cache) > 40:
            cache.clear()
        cache[event] = new
        return new


def table(league):
    """A league's points table, best team first."""
    d = json.loads(get("https://site.web.api.espn.com/apis/v2/sports/cricket/%s/standings?region=in&lang=en" % league))
    out = []
    for group in d.get("children") or []:
        for e in (group.get("standings") or {}).get("entries") or []:
            s = {x.get("name"): x for x in e.get("stats") or []}
            val = lambda k: (s.get(k) or {}).get("displayValue") or "0"
            out.append({"team": text(e["team"].get("displayName"), 60), "abbr": text(e["team"].get("abbreviation"), 8), "group": text(group.get("name"), 40), "rank": int((s.get("rank") or {}).get("value") or 99),
                        "played": val("matchesPlayed"), "won": val("matchesWon"), "lost": val("matchesLost"), "points": val("matchPoints"), "nrr": val("netrr")})
    return sorted(out, key=lambda t: t["rank"])
